import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";
import { adminClient, loadCatalogue } from "@/lib/agent/catalogue";
import type { CostMeter } from "@/lib/marketing/cost";
import { googleNumbers } from "@/lib/marketing/google";
import { daysAgo, getMode, latestPlan, leadsWith, must } from "@/lib/marketing/store";
import { teamReport } from "@/lib/marketing/team";
import { writesEmails, type Numbers, type WeekPlan } from "@/lib/marketing/types";

// Runs once a week and only reads a page of numbers, so the best model costs a few cents.
const MODEL = process.env.DHYOM_MANAGER_MODEL || "claude-opus-5-6";

const Plan = z.object({
  summary: z.string().describe("2 to 3 sentences: what changed last week and what that means"),
  tasks: z
    .array(
      z.object({
        title: z.string().describe("Starts with a verb, under 10 words"),
        steps: z.string().describe("What to do, in 1 to 3 short sentences a beginner can follow"),
        minutes: z.number().int(),
      })
    )
    .describe("Exactly 3, most important first"),
  whatsapp: z.object({
    status_posts: z
      .array(
        z.object({
          day: z.string().describe("Weekday to post it"),
          show: z.string().describe("The photo or reel to use, in one line"),
          text: z.string().describe("Status text, under 30 words"),
        })
      )
      .describe("Exactly 3 posts for WhatsApp Status, each about a different product or use"),
    messages: z
      .array(
        z.object({
          when: z.string().describe("Who to send it to and when, in a few words"),
          text: z.string().describe("Under 45 words, with [name] where the name goes"),
        })
      )
      .describe("Exactly 3: a reply to a new enquiry, a follow-up to someone who asked but did not buy, and a check-in after delivery"),
  }),
});

const systemPrompt = (emailsOn: boolean) => `You are the marketing manager and head of all marketing agents for Dhyom (dhyom.in), a small, new Indian shop for incense, soy candles, Ganesha idols, Navagraha bracelets and gift hampers. The owner is a beginner with no marketing budget and very little time. Each Monday you read last week's numbers and choose the 3 tasks that matter most.

What already runs, and what each part needs from the owner. The "team" list in the message is each agent's newest report, so trust it over this list when they differ. An agent marked stale has not reported lately, so do not assume it is working:
- Search guides: written every Monday, needs approval. Pinterest pins follow by themselves.
${
  emailsOn
    ? "- Outreach emails: the agent finds creators, gifting partners and companies and writes to them. The owner approves each email and answers replies personally."
    : "- Outreach to creators, gift shops and companies happens on Instagram only. The owner has switched outreach emails off, so never suggest emailing anyone."
}
- Backlinks: the agent looks for new places every week and sends nothing before the owner says yes in the app. Never suggest buying links.
- Instagram reels: made and posted by the reels agent. People who comment get a product link once that is switched on.
- Instagram numbers: how many people reels reach, how many skip in the first 3 seconds, and taps on the profile link. Use them to choose what to post next.
- Creators and WhatsApp offers: each has its own agent. The owner packs the creator boxes and approves each day's offers.
- Email series for new subscribers: runs by itself.
- Google product listings: free and always on.
- AI search check: how many of 6 buyer questions bring up dhyom.in in one AI search tool. Results vary between runs, so only a change over several weeks means something.

Free channels worth the owner's time, best first. Dhyom is in Patna, Bihar:
1. Personal WhatsApp messages to people the owner knows, up to 5 a day, with hand delivery and a request for an honest review.
2. Housing society and family groups, with the group admin's okay.
3. A stall at a local fair, such as the Patna Shopping Festival planned for 23 to 31 January 2027. Its stall registration must be checked first.
4. Hamper makers and gift packers, then pandits, interior designers and property agents for housewarming sets, then yoga studios.
5. Reposting finished reels to YouTube Shorts and Facebook.

Rules:
- Use only the numbers given. Counts this small move by chance, so do not read a trend into a few visits, and say so when it matters. Never invent a number or a cause.
- Visitor numbers count only people who accepted cookies, and counting started on 24 December 2026. Zero visitors before that date means "not counted", never "nobody came" and never growth since then.
- "google" holds Google Analytics and Google Search numbers. Analytics includes the owner's own visits and some bots. Use the sources to say which channel brings people, and the searches to learn what buyers look for. Its visitor count can differ a little from the website's own counter.
- A reply from a real person always comes first. Next comes anything an agent needs from the owner that is blocking it.
- The 3 tasks together take at most 60 minutes for the week. Choose what only the owner can do: a quick approval, a reply, a packed box or a personal message. Never ask them to film, design, edit a profile or write posts, because their agents do that. Prefer finishing or repeating what works over starting something new. If a task was left undone last week, decide if it still matters.
- WhatsApp posts and messages are sent by the owner by hand, only to people who have written to Dhyom or bought from it. Warm, short and personal, in simple English with natural Hindi words. Product facts come only from the product list. Give no prices, discounts, stock claims or delivery promises.
- No paid ads, and no mass or automatic messages on Instagram. A first message to someone there is written and sent by the owner by hand.
- Simple English, no marketing jargon.`;

const AI_SEARCHES = [
  "best sandalwood incense sticks in India charcoal free",
  "cow dung incense sticks panchagavya charcoal free",
  "Navagraha gemstone bracelet by birth date",
  "can we gift a Ganesha idol for griha pravesh",
  "housewarming gift soy candle Indian brand under 500 rupees",
  "Dhyom incense candles",
];
const SEARCH_MODEL = "claude-haiku-5-5";

/** How many of the buyer questions bring up dhyom.in in Claude's web search. Other AI tools may answer differently. */
async function aiSearchesFindingDhyom(client: Anthropic, meter: CostMeter): Promise<number> {
  const found = await Promise.all(
    AI_SEARCHES.map(async (query) => {
      const response = await client.beta.messages.create({
        model: SEARCH_MODEL,
        max_tokens: 2000,
        output_config: { effort: "low" },
        tools: [
          {
            type: "web_search_20260318",
            name: "web_search",
            max_uses: 1,
            allowed_callers: ["direct"],
            user_location: { type: "approximate", country: "IN", timezone: "Asia/Kolkata" },
          },
        ],
        messages: [{ role: "user", content: `Search the web once for exactly this, then reply "done": ${query}` }],
      });
      meter.add(SEARCH_MODEL, response.usage);
      const results = response.content.flatMap((b) =>
        b.type === "web_search_tool_result" && Array.isArray(b.content) ? b.content : []
      );
      if (results.length === 0) throw new Error(`No search results for "${query}"`);
      return results.some((r) => /^https?:\/\/(www\.)?dhyom\.in(\/|$)/.test(r.url));
    })
  );
  return found.filter(Boolean).length;
}

const EVENTS = { visitors_who_viewed_products: "product_view", visitors_who_added_to_cart: "add_to_cart", visitors_who_started_checkout: "checkout_started" };

export async function weeklyNumbers(): Promise<Numbers> {
  const sb = adminClient();
  const twoWeeks = daysAgo(14);
  const week = new Date(daysAgo(7)).getTime();
  const [events, orders, contacts, guides, leads] = await Promise.all([
    sb.from("funnel_events").select("session_id,event_type,created_at").gte("created_at", twoWeeks).order("created_at", { ascending: false }).limit(10_000),
    sb.from("orders").select("total,created_at").neq("order_status", "cancelled").gte("created_at", twoWeeks),
    sb.from("contacts").select("captured_at").gte("captured_at", twoWeeks),
    sb.from("journal_guides").select("published_at").eq("status", "published").gte("published_at", twoWeeks),
    sb.from("outreach_leads").select("sent_at,replied_at").or(`sent_at.gte.${twoWeeks},replied_at.gte.${twoWeeks}`),
  ]);

  const split = <T,>(rows: T[], when: (row: T) => string | null, value: (rows: T[]) => number) => {
    const inWeek = (row: T, from: number, to: number) => {
      const t = when(row) ? new Date(when(row)!).getTime() : 0;
      return t >= from && t < to;
    };
    return {
      this_week: value(rows.filter((r) => inWeek(r, week, Infinity))),
      last_week: value(rows.filter((r) => inWeek(r, new Date(twoWeeks).getTime(), week))),
    };
  };
  const count = (rows: unknown[]) => rows.length;

  const eventRows = must("Read visits", events) as { session_id: string; event_type: string; created_at: string }[];
  const orderRows = must("Read orders", orders) as { total: number; created_at: string }[];
  const leadRows = must("Read outreach", leads) as { sent_at: string | null; replied_at: string | null }[];

  const numbers: Numbers = {};
  for (const [name, type] of Object.entries(EVENTS)) {
    numbers[name] = split(eventRows.filter((e) => e.event_type === type), (e) => e.created_at, (rows) => new Set(rows.map((r) => r.session_id)).size);
  }
  numbers.orders = split(orderRows, (o) => o.created_at, count);
  numbers.sales_in_rupees = split(orderRows, (o) => o.created_at, (rows) => Math.round(rows.reduce((sum, r) => sum + Number(r.total), 0)));
  numbers.new_contacts = split(must("Read contacts", contacts) as { captured_at: string }[], (c) => c.captured_at, count);
  numbers.guides_published = split(must("Read guides", guides) as { published_at: string }[], (g) => g.published_at, count);
  numbers.outreach_emails_sent = split(leadRows, (l) => l.sent_at, count);
  numbers.outreach_replies = split(leadRows, (l) => l.replied_at, count);
  return numbers;
}

export async function planWeek(meter: CostMeter): Promise<{ plan: WeekPlan; numbers: Numbers }> {
  const emailsOn = writesEmails(await getMode());
  const googleRead = googleNumbers();
  const [numbers, team, google, last, drafts, replied, { products }] = await Promise.all([
    weeklyNumbers(),
    teamReport(googleRead),
    // Without Google the week can still be planned, and the team line shows the problem
    googleRead.catch(() => null),
    latestPlan(),
    leadsWith(["draft"]),
    leadsWith(["replied"]),
    loadCatalogue(),
  ]);

  const client = new Anthropic({ maxRetries: 1, timeout: 120_000 });
  // An extra: without it the week can still be planned
  try {
    const name = "ai_searches_that_find_dhyom_out_of_6";
    const now = await aiSearchesFindingDhyom(client, meter);
    numbers[name] = { this_week: now, last_week: last?.result.numbers[name]?.this_week ?? 0 };
  } catch (err) {
    console.error("[marketing-agent] AI search check", err);
  }

  const response = await client.beta.messages.parse({
    model: MODEL,
    max_tokens: 8000,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    system: systemPrompt(emailsOn),
    output_config: { effort: "medium", format: betaZodOutputFormat(Plan) },
    messages: [
      {
        role: "user",
        content: JSON.stringify({
          today: new Date().toLocaleDateString("en-IN", { dateStyle: "full", timeZone: "Asia/Kolkata" }),
          numbers,
          team: team.map(({ name, status, summary, needsYou, stale }) => ({ name, status, summary, needs_owner: needsYou, stale })),
          google: google
            ? {
                analytics: google.analytics instanceof Error ? "could not be read" : google.analytics,
                search: google.search instanceof Error ? "could not be read" : google.search,
              }
            : "not available",
          products: products.filter((p) => p.inStock).map((p) => `${p.name} (${p.label}). ${p.details}`),
          last_week_plan: last?.result.plan ?? "This is the first week.",
          outreach_emails_waiting_for_approval: emailsOn ? drafts.length : 0,
          people_who_replied: replied.slice(-10).map((l) => ({ name: l.name, kind: l.kind, on: l.replied_at })),
        }),
      },
    ],
  });
  meter.add(MODEL, response.usage);
  if (response.stop_reason !== "end_turn" || !response.parsed_output) {
    throw new Error(`Manager stopped early: ${response.stop_reason}`);
  }
  const { summary, tasks, whatsapp } = response.parsed_output;
  return { numbers, plan: { summary, tasks: tasks.slice(0, 3).map((t) => ({ ...t, done: false })), whatsapp } };
}
