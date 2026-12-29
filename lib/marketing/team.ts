import { adminClient } from "@/lib/agent/catalogue";
import { backlinks } from "@/lib/marketing/backlinks";
import { calendarPosts } from "@/lib/marketing/calendar";
import { googleNumbers, type GoogleNumbers } from "@/lib/marketing/google";
import { sendRequest } from "@/lib/marketing/requests";
import { daysAgo, getMode, must } from "@/lib/marketing/store";
import { AGENT_NAMES, writesEmails, type AgentKey, type AgentLine, type AgentStatus, type Backlink } from "@/lib/marketing/types";
import { BASE_URL } from "@/lib/seo";
import { reviewUrl } from "@/lib/traffic/guides";

/** Agents that run outside this website and send their own report. `staleAfter` is in days. */
export const REPORTING = {
  reels: { name: AGENT_NAMES.reels, job: "Writes, makes and posts your Instagram reels", staleAfter: 3 },
  instagram: { name: AGENT_NAMES.instagram, job: "Checks how your reels and profile are doing", staleAfter: 8 },
  comment_dm: { name: AGENT_NAMES.comment_dm, job: "Sends a product link to people who comment on a reel", staleAfter: 3 },
  creators: { name: AGENT_NAMES.creators, job: "Finds small creators and follows up on their reels", staleAfter: 4 },
  pinterest: { name: AGENT_NAMES.pinterest, job: "Turns your products and guides into pins", staleAfter: 8 },
  whatsapp_offers: { name: AGENT_NAMES.whatsapp_offers, job: "Sends an offer to buyers who said yes, after you approve", staleAfter: 3 },
} as const;
export type ReportingAgent = keyof typeof REPORTING;

interface ReportRow {
  agent: ReportingAgent;
  status: AgentStatus;
  summary: string;
  needs_you: string | null;
  link: string | null;
  numbers: Record<string, number>;
  updated_at: string;
}

const many = (n: number, one: string, more = `${one}s`) => `${n} ${n === 1 ? one : more}`;

async function outreachLine(): Promise<AgentLine> {
  const [mode, leads] = await Promise.all([
    getMode(),
    adminClient().from("outreach_leads").select("status,sent_at"),
  ]);
  const rows = must("Read outreach", leads) as { status: string; sent_at: string | null }[];
  const having = (status: string) => rows.filter((r) => r.status === status).length;
  const on = writesEmails(mode);
  // Drafts written before the emails were switched off need nothing from the owner
  const drafts = on ? having("draft") : 0;
  const replied = having("replied");
  const needs = [
    replied > 0 && `Answer ${many(replied, "person", "people")} who replied`,
    drafts > 0 && `Approve or skip ${many(drafts, "email")}`,
  ].filter(Boolean);
  return {
    key: "outreach",
    name: AGENT_NAMES.outreach,
    job: "Finds gift shops, companies and creators, and writes to them",
    status: !on ? "off" : drafts > 0 ? "waiting" : "working",
    summary: `${many(rows.filter((r) => r.sent_at).length, "email")} sent so far. ${on ? `${many(drafts, "draft")} ready.` : "Switched off, so no new emails are written."}`,
    needsYou: needs.join(". ") || null,
    link: `${BASE_URL}/admin/marketing-agent#approve`,
    updatedAt: null,
    stale: false,
  };
}

async function calendarLine(): Promise<AgentLine> {
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
  const open = (await calendarPosts()).filter((p) => p.state !== "posted" && p.state !== "on_hold");
  const planned = open.filter((p) => p.post_date && p.post_date >= today);
  const missed = open.filter((p) => p.post_date && p.post_date < today).length;
  const undated = open.filter((p) => !p.post_date).length;
  const next = planned[0];
  const summary = [
    next
      ? `Next: ${next.title}, on ${new Date(next.post_date!).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" })}. ${many(planned.length, "post")} planned.`
      : "Nothing is planned from today on.",
    undated > 0 && `${many(undated, "idea")} without a day.`,
    missed > 0 && `${many(missed, "post")} from past days not marked as posted.`,
  ].filter(Boolean).join(" ");
  return {
    key: "calendar",
    name: AGENT_NAMES.calendar,
    job: "Shows which reel, post or story goes out on which day",
    status: next ? "working" : "waiting",
    summary,
    needsYou: null,
    link: `${BASE_URL}/admin/marketing-agent#calendar`,
    updatedAt: null,
    stale: false,
  };
}

async function guidesLine(): Promise<AgentLine> {
  const guides = must(
    "Read guides",
    await adminClient().from("journal_guides").select("id,title,status").order("created_at", { ascending: false })
  ) as { id: string; title: string; status: string }[];
  const published = guides.filter((g) => g.status === "published");
  const draft = guides.find((g) => g.status === "draft");
  return {
    key: "guides",
    name: AGENT_NAMES.guides,
    job: "Writes one guide a week so people find you on Google",
    status: draft ? "waiting" : "working",
    summary: published[0]
      ? `${many(published.length, "guide")} on your website. Newest: ${published[0].title}`
      : "No guide is on your website yet.",
    needsYou: draft ? `Read and approve: ${draft.title}` : null,
    link: draft ? reviewUrl(draft.id) : null,
    updatedAt: null,
    stale: false,
  };
}

/** The agent looks for new places once a week. */
const BACKLINKS_STALE_AFTER = 8;

async function backlinksLine(): Promise<AgentLine> {
  const places = await backlinks();
  const having = (status: Backlink["status"]) => places.filter((p) => p.status === status).length;
  const ready = having("ready");
  // The owner's own taps also count as a change, so an old list can look fresh for a few days
  const updatedAt = places[0]?.updated_at ?? null;
  return {
    key: "backlinks",
    name: AGENT_NAMES.backlinks,
    job: "Finds other websites that can link to dhyom.in, every week",
    status: ready > 0 || !updatedAt ? "waiting" : "working",
    summary: updatedAt
      ? `${many(having("live"), "link")} live, ${having("sent")} sent and waiting, ${having("approved")} being done, ${having("found")} being prepared.`
      : "The first list is being made.",
    needsYou: ready > 0 ? `Say yes or no to ${many(ready, "backlink")}` : null,
    link: `${BASE_URL}/admin/marketing-agent#backlinks`,
    updatedAt,
    stale: !!updatedAt && new Date(updatedAt) < new Date(daysAgo(BACKLINKS_STALE_AFTER)),
  };
}

async function websiteLine(): Promise<AgentLine> {
  const week = daysAgo(7);
  const sb = adminClient();
  const [events, orders] = await Promise.all([
    sb.from("funnel_events").select("session_id,event_type").gte("created_at", week).order("created_at", { ascending: false }).limit(10_000),
    sb.from("orders").select("id").neq("order_status", "cancelled").gte("created_at", week),
  ]);
  const rows = must("Read visits", events) as { session_id: string; event_type: string }[];
  const visitors = (type: string) => new Set(rows.filter((r) => r.event_type === type).map((r) => r.session_id)).size;
  return {
    key: "website",
    name: AGENT_NAMES.website,
    job: "Answers shoppers and takes orders on dhyom.in",
    status: "working",
    summary: `Last 7 days: ${many(visitors("product_view"), "visitor")} looked at products, ${visitors("add_to_cart")} added to cart, ${many(must("Read orders", orders).length, "order")}. Only visitors who accept cookies are counted.`,
    needsYou: null,
    link: `${BASE_URL}/admin/orders`,
    updatedAt: null,
    stale: false,
  };
}

async function customersLine(): Promise<AgentLine> {
  const rows = must("Read choices", await adminClient().from("whatsapp_choices").select("choice")) as { choice: string }[];
  const having = (choice: string) => rows.filter((r) => r.choice === choice).length;
  return {
    key: "customers",
    name: AGENT_NAMES.customers,
    job: "Collects your buyers and who agreed to WhatsApp offers",
    status: "working",
    summary: `${many(having("yes"), "person", "people")} said yes to offers, ${having("no")} said no.`,
    needsYou: null,
    link: `${BASE_URL}/admin/customers`,
    updatedAt: null,
    stale: false,
  };
}

function googleLine(google: GoogleNumbers | null): AgentLine {
  const line = {
    key: "google" as const,
    name: AGENT_NAMES.google,
    job: "Shows where visitors come from and what people search on Google",
    needsYou: null,
    link: "https://analytics.google.com",
    updatedAt: null,
    stale: false,
  };
  if (!google) {
    return { ...line, status: "off", summary: "Not connected yet.", needsYou: "Connect Google once, so your manager can read these numbers", link: null };
  }
  const { analytics, search } = google;
  const parts: string[] = [];
  const refused: string[] = [];
  if (analytics instanceof Error) refused.push("Google Analytics");
  else {
    const { this_week, last_week } = analytics.visitors;
    const from = analytics.visits_by_source.slice(0, 3).map((s) => `${s.source === "(direct) / (none)" ? "direct or unknown" : s.source} ${s.visits}`).join(", ");
    parts.push(`Last 7 days: ${many(this_week, "visitor")}, ${last_week} the week before.${from && ` Visits by source: ${from}.`}`);
  }
  if (search instanceof Error) refused.push("Google Search");
  else parts.push(`Google Search in 28 days: shown ${many(search.times_shown, "time")}, ${many(search.clicks, "click")}.`);
  if (refused.length) parts.push(`${refused.join(" and ")} could not be read.`);
  return { ...line, status: refused.length ? "problem" : "working", summary: parts.join(" ") };
}

function reportedLine(key: ReportingAgent, row: ReportRow | undefined): AgentLine {
  const { name, job, staleAfter } = REPORTING[key];
  if (!row) {
    return { key, name, job, status: "waiting", summary: "No report yet.", needsYou: null, link: null, updatedAt: null, stale: false };
  }
  return {
    key,
    name,
    job,
    status: row.status,
    summary: row.summary,
    needsYou: row.needs_you,
    canTick: !!row.needs_you,
    link: row.link,
    updatedAt: row.updated_at,
    // An agent that is switched off has nothing new to say
    stale: row.status !== "off" && new Date(row.updated_at) < new Date(daysAgo(staleAfter)),
  };
}

/** Takes a finished item off the list and tells the agent. False if the agent asks for something else by now. */
export async function tickNeed(agent: ReportingAgent, need: string): Promise<boolean> {
  const change = (from: string | null, to: string | null) => {
    const update = adminClient().from("agent_reports").update({ needs_you: to }).eq("agent", agent);
    return (from === null ? update.is("needs_you", null) : update.eq("needs_you", from)).select("agent");
  };
  if (must("Save that it is done", await change(need, null)).length === 0) return false;
  try {
    await sendRequest(crypto.randomUUID(), agent, `I have done this: ${need}`);
  } catch (err) {
    // The agent would not know, so put it back and let the owner tap again
    must("Put it back", await change(null, need));
    throw err;
  }
  return true;
}

/** One line per agent. Those on this website are read live, the others show their last report. */
export async function teamReport(google: Promise<GoogleNumbers | null> = googleNumbers()): Promise<AgentLine[]> {
  const failed = (key: AgentKey) => (err: unknown): AgentLine => {
    console.error(`[marketing-team] ${key}`, err);
    return { key, name: AGENT_NAMES[key], job: "", status: "problem", summary: "Its numbers could not be read just now.", needsYou: null, link: null, updatedAt: null, stale: false };
  };
  const [reports, calendar, outreach, guides, links, website, customers, googleReport] = await Promise.all([
    adminClient().from("agent_reports").select("*"),
    calendarLine().catch(failed("calendar")),
    outreachLine().catch(failed("outreach")),
    guidesLine().catch(failed("guides")),
    backlinksLine().catch(failed("backlinks")),
    websiteLine().catch(failed("website")),
    customersLine().catch(failed("customers")),
    google.then(googleLine).catch(failed("google")),
  ]);
  const rows = must("Read agent reports", reports) as ReportRow[];
  const reported = (key: ReportingAgent) => reportedLine(key, rows.find((r) => r.agent === key));
  return [
    reported("reels"),
    calendar,
    reported("instagram"),
    reported("comment_dm"),
    reported("creators"),
    guides,
    links,
    reported("pinterest"),
    googleReport,
    reported("whatsapp_offers"),
    website,
    customers,
    outreach,
  ];
}
