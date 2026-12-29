import { createHash } from "crypto";
import { betaZodTool } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";
import { dayRange, indianDay, profitAndLoss, websiteSales } from "@/lib/admin/reports";
import { adminClient } from "@/lib/agent/catalogue";
import { buildCustomers, cleanPhone } from "@/lib/customers/build";
import { loadCustomerRows } from "@/lib/customers/load";
import type { Customer } from "@/lib/customers/types";
import { backlinks } from "@/lib/marketing/backlinks";
import { Change, proposeChange } from "@/lib/marketing/changes";
import { calendarPosts } from "@/lib/marketing/calendar";
import type { ManagerEvent } from "@/lib/marketing/chat-events";
import { googleNumbers } from "@/lib/marketing/google";
import { weeklyNumbers } from "@/lib/marketing/manager";
import { recentRequests } from "@/lib/marketing/requests";
import { getMode, latestPlan, must } from "@/lib/marketing/store";
import { visitors } from "@/lib/visits/report";
import { teamReport } from "@/lib/marketing/team";
import { AGENT_NAMES, DEPARTMENTS } from "@/lib/marketing/types";

// No tool changes anything: propose_change only puts a card on the screen. Phone numbers and emails never go to the AI: show_contact sends them straight to the owner's screen.

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((d) => !Number.isNaN(Date.parse(d)), "Not a real date");
const period = {
  from: day.describe("First day, as YYYY-MM-DD in Indian time"),
  to: day.describe("Last day, included"),
};
const MAX_ROWS = 30;

const has = (value: string | null | undefined, part: string) => (value ?? "").toLowerCase().includes(part.trim().toLowerCase());
const refOf = (id: string) => createHash("sha256").update(id).digest("hex").slice(0, 10);
const count = <T,>(rows: T[], key: (row: T) => string) =>
  rows.reduce<Record<string, number>>((sum, r) => ({ ...sum, [key(r)]: (sum[key(r)] ?? 0) + 1 }), {});

/** Customers sometimes type their number or email into a message. */
const withoutContacts = (text: string | null) =>
  text?.replace(/[^\s@]+@[^\s@]+/g, "[email]").replace(/\+?\d[\d\s-]{7,}\d/g, "[number]").slice(0, 400);

interface OfflineSale {
  sale_date: string;
  channel: string;
  customer_name: string;
  payment_status: string;
  amount_paid: number;
  offline_sales_items: { quantity: number; line_total: number; products: { name: string } | null }[];
}

async function offlineSales(from: string, to: string) {
  const rows = must(
    "Read offline sales",
    await adminClient()
      .from("offline_sales_orders")
      .select("sale_date,channel,customer_name,payment_status,amount_paid,offline_sales_items(quantity,line_total,products(name))")
      .gte("sale_date", from)
      .lte("sale_date", to)
      .order("sale_date", { ascending: false })
  ) as unknown as OfflineSale[];
  const sales = rows.map((o) => {
    const total = o.offline_sales_items.reduce((sum, i) => sum + Number(i.line_total), 0);
    return {
      date: o.sale_date,
      channel: o.channel,
      customer: o.customer_name,
      items: o.offline_sales_items.map((i) => `${i.quantity} x ${i.products?.name ?? "deleted product"}`),
      total,
      still_to_be_paid: o.payment_status === "paid" ? 0 : Math.max(0, total - Number(o.amount_paid)),
    };
  });
  const byChannel: Record<string, { sales: number; revenue: number }> = {};
  for (const s of sales) {
    const channel = (byChannel[s.channel] ??= { sales: 0, revenue: 0 });
    channel.sales++;
    channel.revenue += s.total;
  }
  return {
    count: sales.length,
    revenue: sales.reduce((sum, s) => sum + s.total, 0),
    still_to_be_paid: sales.reduce((sum, s) => sum + s.still_to_be_paid, 0),
    by_channel: byChannel,
    newest: sales.slice(0, MAX_ROWS),
  };
}

async function marketplaceUnits(from: string, to: string) {
  const rows = must(
    "Read marketplace units",
    await adminClient()
      .from("manual_channel_sales")
      .select("channel,quantity,period_from,period_to,products(name)")
      .lte("period_from", to)
      .gte("period_to", from)
      .order("period_to", { ascending: false })
  ) as unknown as { channel: string; quantity: number; period_from: string; period_to: string; products: { name: string } | null }[];
  return rows.map((r) => ({ channel: r.channel, product: r.products?.name, units: r.quantity, from: r.period_from, to: r.period_to }));
}

/** One broken source should not hide the others, and must not look like zero. */
const orNote = <T,>(what: string, work: Promise<T>): Promise<T | string> =>
  work.catch((err: unknown) => {
    console.error(`[manager-chat] ${what}`, err);
    return "Could not be read just now. Tell the owner this part is missing.";
  });

export function buildManagerTools(send: (event: ManagerEvent) => void) {
  const status = (text: string) => send({ type: "status", text });

  // Read once per question, however many tools need it. Test orders and people the owner hid are left out.
  let customers: Promise<Customer[]> | null = null;
  const loadCustomers = () =>
    (customers ??= loadCustomerRows().then((rows) => buildCustomers(...rows).filter((c) => c.choice !== "hidden")));

  return [
    betaZodTool({
      name: "get_team",
      description:
        "What every marketing agent is doing: reels, content calendar, Instagram, comment to DM, creators, search guides, backlinks, Pinterest, WhatsApp offers, " +
        "customer list, website and Google. Includes each agent's newest report and what it needs from the owner, plus this week's plan and tasks.",
      inputSchema: z.object({}),
      run: async () => {
        status("Asking your team");
        const [team, plan, mode] = await Promise.all([teamReport(), latestPlan(), getMode()]);
        return JSON.stringify({
          team: team.map((a) => ({
            agent: a.name,
            reports_to: DEPARTMENTS.find((d) => d.agents.some((k) => k === a.key))?.name,
            job: a.job,
            status: a.status,
            report: a.summary,
            needs_owner: a.needsYou,
            reported_on: a.updatedAt ? indianDay(a.updatedAt) : "live",
            overdue: a.stale || undefined,
          })),
          weekly_plan: plan
            ? { made_on: indianDay(plan.created_at), ...plan.result.plan }
            : mode === "off" ? "Planning is switched off." : "No plan yet. It is made on Monday morning.",
        });
      },
    }),

    betaZodTool({
      name: "get_requests",
      description: "The newest 20 requests the owner sent to the agents, with their status and the agent's answer, such as a new reel script or a link to the new video.",
      inputSchema: z.object({}),
      run: async () => {
        status("Reading your requests");
        const requests = await recentRequests();
        return JSON.stringify(requests.map((r) => ({
          agent: AGENT_NAMES[r.agent],
          asked_on: indianDay(r.created_at),
          request: r.request,
          status: { new: "sent, not picked up yet", working: "being worked on", answered: "answered" }[r.status],
          answer: r.reply ?? undefined,
          link: r.link ?? undefined,
        })));
      },
    }),

    betaZodTool({
      name: "get_calendar",
      description: "The Instagram calendar between two dates: every reel, post and story with its day, time, state and script or notes, plus all ideas without a day.",
      inputSchema: z.object(period),
      run: async ({ from, to }) => {
        status("Opening your calendar");
        const posts = await calendarPosts(from, to);
        return JSON.stringify(posts.map((p) => ({ ...p, updated_at: undefined, details: p.details.slice(0, 600) })));
      },
    }),

    betaZodTool({
      name: "get_backlinks",
      description:
        "Websites that link, or could link, to dhyom.in: why each fits, the text to send, the next step and its status. " +
        "ready waits for the owner's yes, approved is being done, sent waits for the website, live has the link.",
      inputSchema: z.object({}),
      run: async () => {
        status("Looking at your backlinks");
        const places = await backlinks();
        return JSON.stringify(places.slice(0, 60).map((p) => ({
          ...p,
          id: undefined,
          updated_at: undefined,
          message: p.message.slice(0, 600),
          changed_on: indianDay(p.updated_at),
        })));
      },
    }),

    betaZodTool({
      name: "get_sales",
      description:
        "Sales between two dates. Website sales come from real orders without cancelled ones. Offline sales (wholesale, exhibitions, direct messages, " +
        "company gifting) and Amazon, Flipkart or Meesho numbers are only what the owner typed into the website. " +
        "To compare two periods, call it once for each.",
      inputSchema: z.object(period),
      run: async ({ from, to }) => {
        status("Adding up your sales");
        const [website, offline, marketplaces] = await Promise.all([
          orNote("website sales", websiteSales(from, to).then((s) => ({
            totals: s.totals,
            by_day: s.revenueByDay.length <= 62 ? s.revenueByDay : "Too many days. Ask for a shorter period.",
            by_product: s.revenueByProduct.map(({ name, units, revenue }) => ({ name, units, revenue })),
            by_category: s.revenueByCategory.map(({ category, units, revenue }) => ({ category, units, revenue })),
            payment: s.paymentSplit,
          }))),
          orNote("offline sales", offlineSales(from, to)),
          orNote("marketplaces", marketplaceUnits(from, to)),
        ]);
        return JSON.stringify({
          currency: "INR",
          website,
          offline_sales_typed_in: offline,
          marketplace_units_typed_in: Array.isArray(marketplaces) && marketplaces.length === 0 ? "Nothing typed in for these dates." : marketplaces,
          note: "An Amazon, Flipkart or Meesho sale can be in both typed-in lists, so never add the two together. Each marketplace row covers its own dates.",
        });
      },
    }),

    betaZodTool({
      name: "get_profit",
      description:
        "Profit and loss of the website between two dates: revenue, product cost, packaging, shipping, payment fee, ad spend and net profit. " +
        "Leaves out Amazon, Flipkart, Meesho and offline sales. Ad spend counts whole months.",
      inputSchema: z.object(period),
      run: async ({ from, to }) => {
        status("Working out your profit");
        const { missingCostProducts, ...sums } = await profitAndLoss(from, to);
        return JSON.stringify({
          currency: "INR",
          ...sums,
          products_without_a_cost: missingCostProducts.map((p) => p.name),
          warning: missingCostProducts.length ? "The real profit is lower, because these products have no cost price entered." : undefined,
        });
      },
    }),

    betaZodTool({
      name: "find_orders",
      description:
        "Look up website orders, newest first, with items, amount, payment, delivery status and tracking. All filters are optional. " +
        "The counts cover every match, and the list shows the newest 30.",
      inputSchema: z.object({
        from: period.from.optional(),
        to: period.to.optional(),
        status: z.enum(["pending", "processing", "packed", "shipped", "delivered", "cancelled"]).optional()
          .describe("pending, processing and packed still have to be sent"),
        search: z.string().max(100).optional().describe("Customer name, order number, city, product, phone or email"),
      }),
      run: async ({ from, to, status: wanted, search }) => {
        status("Looking through your orders");
        let query = adminClient()
          .from("orders")
          .select("order_number,created_at,customer_name,phone,email,shipping_city,shipping_state,items,total,payment_type,payment_status,amount_paid_online,order_status,courier_name,awb_number,parent_order_number")
          .order("created_at", { ascending: false });
        if (from) query = query.gte("created_at", dayRange(from, from).start);
        if (to) query = query.lte("created_at", dayRange(to, to).end);
        if (wanted) query = query.eq("order_status", wanted);
        const rows = must("Read orders", await query) as {
          order_number: string; created_at: string; customer_name: string | null; phone: string | null; email: string | null;
          shipping_city: string | null; shipping_state: string | null; items: { name: string; quantity: number }[] | null;
          total: number; payment_type: string | null; payment_status: string | null; amount_paid_online: number | null;
          order_status: string; courier_name: string | null; awb_number: string | null; parent_order_number: string | null;
        }[];
        const phone = search ? cleanPhone(search) : null;
        const found = !search ? rows : rows.filter((o) =>
          [o.order_number, o.customer_name, o.email, o.shipping_city, o.shipping_state, ...(o.items ?? []).map((i) => i.name)].some((v) => has(v, search)) ||
          (phone !== null && cleanPhone(o.phone) === phone));
        return JSON.stringify({
          matching_orders: found.length,
          by_status: count(found, (o) => o.order_status),
          total_without_cancelled_inr: found.filter((o) => o.order_status !== "cancelled").reduce((sum, o) => sum + Number(o.total), 0),
          newest: found.slice(0, MAX_ROWS).map((o) => ({
            order: o.order_number,
            date: indianDay(o.created_at),
            customer: o.customer_name,
            place: [o.shipping_city, o.shipping_state].filter(Boolean).join(", "),
            items: (o.items ?? []).map((i) => `${i.quantity} x ${i.name}`),
            total_inr: Number(o.total),
            payment: o.payment_type === "partial_cod"
              ? `Part paid online (${Number(o.amount_paid_online ?? 0)}), rest on delivery`
              : o.payment_status,
            status: o.order_status,
            courier: o.courier_name ?? undefined,
            tracking: o.awb_number ?? undefined,
            added_to_order: o.parent_order_number ?? undefined,
          })),
        });
      },
    }),

    betaZodTool({
      name: "find_customers",
      description:
        "Look up people from the website: buyers, people who started checkout, and people who asked something or signed up. Gives city, products, " +
        "orders, money spent, their message and whether they agreed to WhatsApp offers. The counts cover every match, and the list shows the first 30. " +
        "Phone numbers are left out on purpose: use show_contact with the ref.",
      inputSchema: z.object({
        group: z.enum(["buyer", "checkout", "enquiry"]).optional()
          .describe("checkout means they started but did not buy; enquiry means they wrote or signed up"),
        whatsapp_offers: z.enum(["yes", "no", "not_asked"]).optional(),
        search: z.string().max(100).optional().describe("Name, city, state, product, phone, email or a word in their message"),
        sort: z.enum(["newest", "most_spent"]).optional(),
      }),
      run: async ({ group, whatsapp_offers, search, sort }) => {
        status("Looking through your customers");
        const all = await loadCustomers();
        const phone = search ? cleanPhone(search) : null;
        const found = all.filter((c) =>
          (!group || c.group === group) &&
          (!whatsapp_offers || (c.choice ?? "not_asked") === whatsapp_offers) &&
          (!search || [c.name, c.city, c.state, c.email, c.message, ...c.products].some((v) => has(v, search)) || (phone !== null && c.phone === phone)));
        if (sort === "most_spent") found.sort((a, b) => b.spent - a.spent);
        return JSON.stringify({
          matching_people: found.length,
          by_group: count(found, (c) => c.group),
          whatsapp_offers: count(found, (c) => c.choice ?? "not_asked"),
          bought_more_than_once: found.filter((c) => c.orders > 1).length,
          people: found.slice(0, MAX_ROWS).map((c) => ({
            ref: refOf(c.id),
            name: c.name || "No name",
            group: c.group,
            place: [c.city, c.state].filter(Boolean).join(", ") || undefined,
            products: c.products,
            orders: c.orders,
            spent_inr: c.spent,
            last_seen: indianDay(c.lastSeen),
            message: withoutContacts(c.message),
            whatsapp_offers: c.choice ?? "not_asked",
          })),
        });
      },
    }),

    betaZodTool({
      name: "show_contact",
      description:
        "Show the phone number and email of people on the owner's screen, with buttons to call or open WhatsApp. " +
        "Use it when the owner wants to contact someone. You will not see the numbers yourself.",
      inputSchema: z.object({ refs: z.array(z.string()).min(1).max(10).describe("The ref values from find_customers") }),
      run: async ({ refs }) => {
        const people = (await loadCustomers()).filter((c) => refs.includes(refOf(c.id)));
        if (people.length === 0) throw new Error("No person has that ref. Use one from find_customers.");
        send({ type: "contacts", people: people.map(({ name, phone, email }) => ({ name: name || "No name", phone, email })) });
        return `Now on the owner's screen: ${people.map((p) => p.name || "No name").join(", ")}. Nothing was sent to them.`;
      },
    }),

    betaZodTool({
      name: "get_products_and_stock",
      description: "Every product with price, cost, stock and whether it is on the website, plus raw materials in stock.",
      inputSchema: z.object({}),
      run: async () => {
        status("Checking your stock");
        const sb = adminClient();
        const [products, materials] = await Promise.all([
          sb.from("products").select("id,name,variant_label,category,price,mrp,stock,low_stock_threshold,cost_price,packaging_cost,is_visible").order("name"),
          orNote("raw materials", Promise.resolve(sb.from("raw_materials").select("id,name,unit,current_stock,low_stock_threshold").order("name")).then((r) => must("Read raw materials", r))),
        ]);
        const rows = must("Read products", products) as {
          id: string; name: string; variant_label: string | null; category: string; price: number; mrp: number | null; stock: number | null;
          low_stock_threshold: number | null; cost_price: number | null; packaging_cost: number | null; is_visible: boolean;
        }[];
        return JSON.stringify({
          currency: "INR",
          products: rows.map((p) => ({
            id: p.id,
            name: [p.name, p.variant_label].filter(Boolean).join(", "),
            category: p.category,
            price: Number(p.price),
            mrp: p.mrp ?? undefined,
            cost_price: Number(p.cost_price) || "not entered",
            packaging_cost: p.packaging_cost ?? undefined,
            stock: p.stock,
            low: (p.stock ?? 0) <= (p.low_stock_threshold ?? 0) || undefined,
            hidden_from_website: !p.is_visible || undefined,
          })),
          raw_materials: materials,
        });
      },
    }),

    betaZodTool({
      name: "get_website_visitors",
      description:
        "Every visit to dhyom.in, with or without cookies: where visits came from, places, devices and pages in the last 7 days, " +
        "steps to an order against the 7 days before, " +
        "plus Google Analytics and Google Search numbers when they are connected.",
      inputSchema: z.object({}),
      run: async () => {
        status("Counting your visitors");
        const [numbers, visits, google] = await Promise.all([weeklyNumbers(), visitors(7), orNote("google", googleNumbers())]);
        const part = <T,>(value: T | Error) => (value instanceof Error ? "Could not be read." : value);
        return JSON.stringify({
          week_by_week: numbers,
          visits_last_7_days: visits,
          google: google === null ? "Not connected yet."
            : typeof google === "string" ? google
            : { analytics: part(google.analytics), search: part(google.search) },
          note: "Our own count holds totals of visits, not people, and leaves out the owner. counting_since is its first day: earlier zeros mean not counted. " +
            "probably_robots are left out of the visits. Google Analytics sees only people who accept cookies, and includes the owner and robots.",
        });
      },
    }),

    betaZodTool({
      name: "propose_change",
      description:
        "Prepare one change and show it to the owner as a card with a Confirm button. Nothing is saved until they tap it. " +
        "It can change an order's status, a product's stock, price, MRP or costs, a raw material's stock, tick a weekly task, add an offline sale (not Amazon, Flipkart or Meesho: those units go on the Inventory page), " +
        "add or change posts in the Instagram calendar, or send a request to an agent, such as a change to a reel or its script. Ideas and drafts are not requests: write those in the chat. " +
        "Use it only when the owner's own message asks for the change and says what it should be. Look up the product or order first. Call it once for each change.",
      inputSchema: z.object({ change: Change }),
      run: async ({ change }) => {
        status("Preparing the change");
        const card = await proposeChange(change);
        send({ type: "change", card });
        return `Card shown: ${card.title}. ${card.lines.map((l) => `${l.label}: ${l.from ? `${l.from} to ` : ""}${l.to}`).join("; ")}. NOT saved yet: the owner has to tap Confirm.`;
      },
    }),
  ];
}
