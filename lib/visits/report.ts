import { adminClient } from "@/lib/agent/catalogue";
import { must } from "@/lib/marketing/store";
import type { Numbers } from "@/lib/marketing/types";
import type { Item } from "@/lib/visits/describe";
import type { Total, Visitors } from "@/lib/visits/types";

const DAY = 86_400_000;
/** YYYY-MM-DD in India, some days ago. */
const indianDate = (ago: number) => new Date(Date.now() - ago * DAY).toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });

/** The biggest totals of one kind between two days, given in days ago. */
async function totals(fromAgo: number, toAgo: number): Promise<(kind: Item["kind"]) => Total[]> {
  const rows = must("Read visits", await adminClient().rpc("visit_totals", { from_day: indianDate(fromAgo), to_day: indianDate(toAgo) })) as {
    kind: Item["kind"];
    value: string;
    n: number;
  }[];
  return (kind) => rows.filter((r) => r.kind === kind).map((r) => ({ name: r.value, n: r.n }));
}

/** Totals for the last `days` days, today included. */
export async function visitors(days: number): Promise<Visitors> {
  const sb = adminClient();
  const from = indianDate(days - 1);
  const before = indianDate(2 * days - 1);
  const [of, daily, first] = await Promise.all([
    totals(days - 1, 0),
    sb.rpc("visit_days", { from_day: before, to_day: indianDate(0) }),
    sb.from("visit_counts").select("day").order("day").limit(1).maybeSingle(),
  ]);
  const all = must("Read visits by day", daily) as { day: string; visits: number; pages: number; robots: number }[];
  const since = (must("Read the first day", first) as { day: string } | null)?.day ?? null;
  const now = all.filter((d) => d.day >= from);
  const sum = (key: "visits" | "pages" | "robots", list = now) => list.reduce((total, d) => total + d[key], 0);
  return {
    visits: sum("visits"),
    visits_before: since && since <= before ? sum("visits", all.filter((d) => d.day < from)) : null,
    pages_opened: sum("pages"),
    probably_robots: sum("robots"),
    by_day: Array.from({ length: days }, (_, i) => indianDate(days - 1 - i)).map((day) => ({ day, visits: now.find((d) => d.day === day)?.visits ?? 0 })),
    pages: of("page"),
    sources: of("source"),
    places: of("place"),
    devices: of("device"),
    steps: Object.fromEntries(of("step").map((s) => [s.name, s.n])),
    counting_since: since,
  };
}

/** Visits and the steps to an order, this week against last week. */
export async function visitWeeks(): Promise<Numbers> {
  const [now, before] = await Promise.all([totals(6, 0), totals(13, 7)]);
  const pair = (kind: Item["kind"], name: string) => {
    const n = (of: typeof now) => of(kind).find((t) => t.name === name)?.n ?? 0;
    return { this_week: n(now), last_week: n(before) };
  };
  return {
    website_visits: pair("visit", "all"),
    product_pages_opened: pair("step", "product_view"),
    times_added_to_cart: pair("step", "add_to_cart"),
    checkouts_started: pair("step", "checkout_started"),
  };
}
