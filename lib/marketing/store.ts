import { adminClient } from "@/lib/agent/catalogue";
import type { Lead, Mode, PlanRun } from "@/lib/marketing/types";

export const DAILY_EMAIL_LIMIT = 5;
export const FOLLOWUP_AFTER_DAYS = 4;
/** No new paid work once the last 7 days have cost this much, in US dollars. */
export const WEEKLY_SPEND_LIMIT = 0.5;
/** The manager's chat has its own limit, so questions never use up the money for the weekly plan. */
export const WEEKLY_CHAT_LIMIT = 0.5;

export type Job = "leads" | "plan" | "chat";

const DAY = 86_400_000;
export const daysAgo = (n: number) => new Date(Date.now() - n * DAY).toISOString();

/** Midnight today in India, as a UTC timestamp. */
export function startOfToday(): string {
  const day = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
  return new Date(`${day}T00:00:00+05:30`).toISOString();
}

/** Returns the rows, or throws with what was being done when the database refused. */
export function must<T>(what: string, res: { data: T; error: { message: string } | null }): NonNullable<T> {
  if (res.error) throw new Error(`${what}: ${res.error.message}`);
  return res.data as NonNullable<T>;
}

export async function getMode(): Promise<Mode> {
  const row = must("Read the switch", await adminClient().from("marketing_settings").select("mode").maybeSingle());
  return ((row as { mode: Mode } | null)?.mode) ?? "off";
}

export async function leadsWith(statuses: Lead["status"][]): Promise<Lead[]> {
  return must(
    "Read leads",
    await adminClient().from("outreach_leads").select("*").in("status", statuses).order("created_at")
  ) as Lead[];
}

export async function spentThisWeek(jobs: Job[] = ["leads", "plan"]): Promise<number> {
  const rows = must(
    "Read spending",
    await adminClient().from("marketing_runs").select("cost_usd").in("job", jobs).gte("created_at", daysAgo(7))
  ) as { cost_usd: number }[];
  return rows.reduce((sum, r) => sum + Number(r.cost_usd), 0);
}

export async function latestPlan(): Promise<PlanRun | null> {
  return must(
    "Read the plan",
    await adminClient()
      .from("marketing_runs")
      .select("id,created_at,result")
      .eq("job", "plan")
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle()
  ) as PlanRun | null;
}

export async function logRun(job: Job, cost_usd: number, result: unknown): Promise<void> {
  must("Save the run", await adminClient().from("marketing_runs").insert({ job, cost_usd, result }));
}
