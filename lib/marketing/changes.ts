import { z } from "zod";
import { createOfflineSale } from "@/lib/admin/offline-sales";
import { adminClient } from "@/lib/agent/catalogue";
import { latestPlan, must } from "@/lib/marketing/store";
import { PostFields, calendarPosts, changePost } from "@/lib/marketing/calendar";
import { pickupTime, sendRequest } from "@/lib/marketing/requests";
import { AGENT_KEYS, AGENT_NAMES, STATE_NAMES } from "@/lib/marketing/types";
import type { ChangeCard } from "@/lib/marketing/chat-events";

// Changes the owner can make from the manager's chat. The AI only prepares one. It is saved when the owner taps
// Confirm, and only if the value on the card is still the current one.

const ORDER_STATUS = ["pending", "processing", "packed", "shipped", "delivered"] as const;
const FIELDS = {
  stock: { label: "Stock", money: false },
  price: { label: "Price", money: true },
  mrp: { label: "MRP", money: true },
  cost_price: { label: "Cost price", money: true },
  packaging_cost: { label: "Packaging cost", money: true },
} as const;

const amount = z.number().min(0).max(1_000_000);
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((d) => !Number.isNaN(Date.parse(d)), "Not a real date");

/** What the AI may ask for. */
export const Change = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("order_status"),
    order_number: z.string().min(1).max(60),
    status: z.enum(ORDER_STATUS).describe("Orders can't be cancelled here"),
  }),
  z.object({
    type: z.literal("product"),
    product_id: z.guid().describe("The id from get_products_and_stock"),
    field: z.enum(["stock", "price", "mrp", "cost_price", "packaging_cost"]),
    value: amount.describe("The new value itself, not how much to add"),
  }),
  z.object({
    type: z.literal("raw_material_stock"),
    material_id: z.guid().describe("The id from get_products_and_stock"),
    value: amount.describe("The new stock itself, not how much to add"),
  }),
  z.object({
    type: z.literal("task"),
    number: z.number().int().min(1).max(3).describe("1 for the first task in the weekly plan"),
    done: z.boolean(),
  }),
  z.object({
    type: z.literal("offline_sale"),
    sale_date: date,
    channel: z.enum(["wholesale", "corporate_gifting", "dm_order", "exhibition"]).describe("dm_order is a direct order by message, phone or in person"),
    customer_name: z.string().trim().min(1).max(120),
    payment_mode: z.enum(["cash", "upi", "bank_transfer", "pending"]),
    amount_paid: amount.describe("Money received so far, in rupees"),
    items: z
      .array(z.object({ product_id: z.guid(), quantity: z.number().int().min(1).max(10_000), unit_price: amount.describe("Rupees for one piece, as the owner said it") }))
      .min(1)
      .max(20),
  }),
  z.object({
    type: z.literal("calendar_add"),
    posts: z.array(PostFields.omit({ link: true })).min(1).max(31).describe("New posts for the Instagram calendar. Use state idea unless the owner says otherwise"),
  }),
  z.object({
    type: z.literal("calendar_change"),
    post_id: z.guid().describe("The id from get_calendar"),
    set: PostFields.partial().describe("Only the fields that change"),
  }),
  z.object({
    type: z.literal("agent_request"),
    agent: z.enum(AGENT_KEYS),
    request: z.string().trim().min(5).max(1500)
      .describe("What the owner wants, in the owner's own words, with which reel or thing it is about. Add nothing they did not say"),
  }),
]);
export type Change = z.infer<typeof Change>;

/** What Confirm sends back: the change, and the value the owner saw on the card. */
export const ConfirmedChange = z.object({
  change: Change,
  before: z.union([z.string().max(100), z.number(), z.boolean(), z.null()]),
  id: z.uuid(),
});
export type ConfirmedChange = z.infer<typeof ConfirmedChange>;

const rupees = (n: number) => `₹${n.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
const words = (key: string) => key.replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase());
const show = (value: number | null, money: boolean) => (value === null ? "Not set" : money ? rupees(value) : value.toLocaleString("en-IN"));
const num = (value: unknown) => (value === null || value === undefined ? null : Number(value));
const postDay = (date: string | null, time: string | null) =>
  [date ? new Date(date).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" }) : "No day yet", time].filter(Boolean).join(" ");
const moved = () => new Error("This changed since the card was made, so nothing was saved. Please ask again.");

interface Prepared {
  title: string;
  lines: ChangeCard["lines"];
  before: ConfirmedChange["before"];
  /** Saves it. Throws when the value is no longer `before`. May return something the owner should know. */
  save: (id: string) => Promise<string | null | void>;
}

async function prepare(change: Change): Promise<Prepared> {
  const sb = adminClient();
  const saved = (rows: unknown[]) => { if (rows.length === 0) throw moved(); };

  switch (change.type) {
    case "order_status": {
      const order = must("Read the order", await sb.from("orders").select("id,order_status,customer_name").eq("order_number", change.order_number.trim().toUpperCase()).maybeSingle()) as
        { id: string; order_status: string; customer_name: string | null } | null;
      if (!order) throw new Error("No order has that number.");
      if (order.order_status === "cancelled") throw new Error("That order is cancelled, so change it on the Orders page.");
      if (order.order_status === change.status) throw new Error(`That order is already ${change.status}.`);
      return {
        title: `Order ${change.order_number.trim().toUpperCase()}${order.customer_name ? `, ${order.customer_name}` : ""}`,
        lines: [{ label: "Status", from: words(order.order_status), to: words(change.status) }],
        before: order.order_status,
        save: async () => saved(must("Save the order", await sb.from("orders").update({ order_status: change.status }).eq("id", order.id).eq("order_status", order.order_status).select("id"))),
      };
    }

    case "product": {
      const { field, value } = change;
      const { label, money } = FIELDS[field];
      const row = must("Read the product", await sb.from("products").select("name,variant_label,stock,price,mrp,cost_price,packaging_cost").eq("id", change.product_id).maybeSingle()) as
        ({ name: string; variant_label: string | null } & Record<typeof field, number | null>) | null;
      if (!row) throw new Error("No product has that id. Use one from get_products_and_stock.");
      const before = num(row[field]);
      if (before === value) throw new Error(`${label} is already ${show(value, money)}.`);
      if (field === "stock" && !Number.isInteger(value)) throw new Error("Stock must be a whole number.");
      if ((field === "price" || field === "mrp") && value === 0) throw new Error(`${label} can't be zero.`);
      const mrp = field === "mrp" ? value : num(row.mrp);
      const price = field === "price" ? value : num(row.price);
      if ((field === "price" || field === "mrp") && mrp && price && price > mrp) throw new Error(`The price (${rupees(price)}) can't be above the MRP (${rupees(mrp)}).`);
      return {
        title: [row.name, row.variant_label].filter(Boolean).join(", "),
        lines: [{ label, from: show(before, money), to: show(value, money) }],
        before,
        save: async () => {
          const update = sb.from("products").update({ [field]: value }).eq("id", change.product_id);
          saved(must("Save the product", await (before === null ? update.is(field, null) : update.eq(field, before)).select("id")));
        },
      };
    }

    case "raw_material_stock": {
      const row = must("Read the material", await sb.from("raw_materials").select("name,unit,current_stock").eq("id", change.material_id).maybeSingle()) as
        { name: string; unit: string; current_stock: number } | null;
      if (!row) throw new Error("No raw material has that id. Use one from get_products_and_stock.");
      const before = Number(row.current_stock);
      if (before === change.value) throw new Error("It already has that stock.");
      return {
        title: row.name,
        lines: [{ label: "Stock", from: `${show(before, false)} ${row.unit}`, to: `${show(change.value, false)} ${row.unit}` }],
        before,
        save: async () => saved(must("Save the material", await sb.from("raw_materials").update({ current_stock: change.value }).eq("id", change.material_id).eq("current_stock", before).select("id"))),
      };
    }

    case "task": {
      const plan = await latestPlan();
      const task = plan?.result.plan.tasks[change.number - 1];
      if (!plan || !task) throw new Error("There is no task with that number this week.");
      if (task.done === change.done) throw new Error(`That task is already ${task.done ? "done" : "open"}.`);
      return {
        title: task.title,
        lines: [{ label: "Task", from: task.done ? "Done" : "Open", to: change.done ? "Done" : "Open" }],
        // Holds the plan too, because a new plan has different tasks under the same numbers
        before: `${plan.id} ${task.done}`,
        save: async () => {
          task.done = change.done;
          must("Save the task", await sb.from("marketing_runs").update({ result: plan.result }).eq("id", plan.id));
        },
      };
    }

    case "calendar_add":
      return {
        title: change.posts.length === 1 ? "New in your calendar" : `${change.posts.length} new posts in your calendar`,
        lines: change.posts.map((p) => ({ label: `${postDay(p.post_date, p.post_time)}, ${words(p.kind)}`, to: p.title })),
        before: null,
        save: async (id) => {
          const rows = change.posts.map((p, plan_index) => ({ ...p, plan_id: id, plan_index }));
          must("Save the plan", await sb.from("content_calendar").upsert(rows, { onConflict: "plan_id,plan_index", ignoreDuplicates: true }));
        },
      };

    case "calendar_change": {
      const post = (await calendarPosts()).find((p) => p.id === change.post_id);
      if (!post) throw new Error("No post has that id. Use one from get_calendar.");
      const { set } = change;
      const day = [postDay(post.post_date, post.post_time), postDay(set.post_date === undefined ? post.post_date : set.post_date, set.post_time === undefined ? post.post_time : set.post_time)];
      const lines: ChangeCard["lines"] = [
        ...(day[0] !== day[1] ? [{ label: "Day", from: day[0], to: day[1] }] : []),
        ...(set.title && set.title !== post.title ? [{ label: "Title", from: post.title, to: set.title }] : []),
        ...(set.kind && set.kind !== post.kind ? [{ label: "Type", from: words(post.kind), to: words(set.kind) }] : []),
        ...(set.state && set.state !== post.state ? [{ label: "State", from: STATE_NAMES[post.state], to: STATE_NAMES[set.state] }] : []),
        ...(set.details !== undefined && set.details !== post.details ? [{ label: "Script or notes", to: set.details || "Empty" }] : []),
        ...(set.link !== undefined && set.link !== post.link ? [{ label: "Link", from: post.link ?? "None", to: set.link ?? "None" }] : []),
      ];
      if (lines.length === 0) throw new Error("The post is already like that.");
      return {
        title: post.title,
        lines,
        before: post.updated_at,
        save: async () => { if (!(await changePost(post.id, post.updated_at, set))) throw moved(); },
      };
    }

    case "agent_request":
      return {
        title: `Send to ${AGENT_NAMES[change.agent]}`,
        lines: [
          { label: "Your request", to: change.request },
          { label: "When", to: pickupTime() },
        ],
        before: null,
        save: (id) => sendRequest(id, change.agent, change.request),
      };

    case "offline_sale": {
      const products = must("Read products", await sb.from("products").select("id,name,stock").in("id", change.items.map((i) => i.product_id))) as
        { id: string; name: string; stock: number | null }[];
      const lines = change.items.map((i) => {
        const product = products.find((p) => p.id === i.product_id);
        if (!product) throw new Error("No product has one of those ids. Use ids from get_products_and_stock.");
        return { product, ...i };
      });
      if (new Set(change.items.map((i) => i.product_id)).size < change.items.length) throw new Error("List each product once.");
      const total = lines.reduce((sum, l) => sum + l.quantity * l.unit_price, 0);
      if (change.amount_paid > total) throw new Error(`Money received can't be more than the total of ${rupees(total)}.`);
      if (change.amount_paid > 0 && change.payment_mode === "pending") throw new Error("Say how the money was received: cash, upi or bank_transfer.");
      const { sale_date, channel, customer_name, payment_mode, amount_paid } = change;
      return {
        title: `New sale: ${change.customer_name}`,
        lines: [
          { label: "Date", to: change.sale_date },
          { label: "Sold through", to: words(change.channel) },
          ...lines.map((l) => ({ label: l.product.name, to: `${l.quantity} x ${rupees(l.unit_price)}. Stock ${l.product.stock ?? 0} → ${Math.max(0, (l.product.stock ?? 0) - l.quantity)}` })),
          { label: "Total", to: rupees(total) },
          { label: "Received", to: change.amount_paid > 0 ? `${rupees(change.amount_paid)}, ${words(change.payment_mode)}` : "Nothing yet" },
        ],
        before: null,
        save: async (id) => {
          const payment_status = change.amount_paid >= total ? "paid" : change.amount_paid > 0 ? "partial" : "pending";
          await createOfflineSale({ sale_date, channel, customer_name, payment_mode, payment_status, amount_paid }, change.items, id);
        },
      };
    }
  }
}

/** The card for the owner. Every value on it is read from the database, not from the AI. */
export async function proposeChange(change: Change): Promise<ChangeCard> {
  const { title, lines, before } = await prepare(change);
  return { title, lines, confirm: { change, before, id: crypto.randomUUID() } };
}

export async function applyChange({ change, before, id }: ConfirmedChange): Promise<string | null> {
  const current = await prepare(change);
  if (current.before !== before) throw moved();
  return (await current.save(id)) ?? null;
}
