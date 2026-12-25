import { NextRequest, NextResponse } from "next/server";
import { Resend } from "resend";
import { loadCatalogue } from "@/lib/agent/catalogue";
import { CostMeter } from "@/lib/marketing/cost";
import { gmailReady } from "@/lib/marketing/gmail";
import { planWeek } from "@/lib/marketing/manager";
import { recordAnswers, sendDue } from "@/lib/marketing/outreach";
import { findLeads } from "@/lib/marketing/prospector";
import { WEEKLY_SPEND_LIMIT, getMode, latestPlan, leadsWith, logRun, spentThisWeek, startOfToday } from "@/lib/marketing/store";
import { teamReport } from "@/lib/marketing/team";
import { sendTelegram, telegramChat } from "@/lib/marketing/telegram";
import { writesEmails, type AgentLine, type LeadKind } from "@/lib/marketing/types";
import { BASE_URL } from "@/lib/seo";
import { escapeHtml } from "@/lib/traffic/guides";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

const OWNER_EMAIL = "dhyomecom@gmail.com";
const MAX_WAITING = 5;
const KIND_BY_DAY: Record<string, LeadKind> = { Tue: "gifting", Wed: "creator", Thu: "corporate", Fri: "gifting", Sat: "creator" };

/** The manager's daily report: what needs the owner first, then one line per agent. */
async function sendReport(updates: string[], team: AgentLine[]): Promise<void> {
  const needs = team.filter((a) => a.needsYou);
  const quiet = (a: AgentLine) => (a.stale ? " (this report is old, so check it)" : "");
  const problems = team.filter((a) => a.status === "problem").length;
  const headline = needs.length
    ? `${needs.length} ${needs.length === 1 ? "thing needs" : "things need"} you`
    : problems ? "an agent has a problem" : "nothing needs you today";
  const title = `Dhyom daily report: ${headline}`;
  const sections = [
    { heading: "Needs you", items: needs.map((a) => ({ name: a.name, text: a.needsYou! })) },
    { heading: "New today", items: updates.map((text) => ({ name: "", text })) },
    { heading: "Your team", items: team.map((a) => ({ name: a.name, text: a.summary + quiet(a) })) },
  ].filter((s) => s.items.length > 0);
  const page = { text: "Open your marketing page", url: `${BASE_URL}/admin/marketing-agent#today` };

  let warning = "";
  try {
    const chat = await telegramChat();
    if (chat) {
      const text = sections.map((s) => `${s.heading.toUpperCase()}\n${s.items.map((i) => `• ${i.name && `${i.name}: `}${i.text}`).join("\n")}`);
      await sendTelegram(chat, [title, ...text].join("\n\n"), page);
      return;
    }
  } catch (err) {
    // The report still has to arrive, so it goes by email and says why
    console.error("[marketing-agent] Telegram", err);
    warning = `This came by email because Telegram did not work: ${err instanceof Error ? err.message : "unknown error"}`;
  }

  const list = (items: { name: string; text: string }[]) =>
    `<ul style="padding-left:18px">${items.map((i) => `<li style="margin-bottom:6px">${i.name && `<strong>${escapeHtml(i.name)}:</strong> `}${escapeHtml(i.text)}</li>`).join("")}</ul>`;
  const { error } = await new Resend(process.env.RESEND_API_KEY).emails.send({
    from: `Dhyom <${process.env.RESEND_FROM_EMAIL ?? "hello@dhyom.in"}>`,
    to: OWNER_EMAIL,
    subject: title,
    html: `<div style="font-family:Arial,sans-serif;font-size:15px;line-height:1.6;color:#222;max-width:560px">
${warning && `<p>${escapeHtml(warning)}</p>`}
${sections.map((s) => `<h2 style="font-size:17px">${s.heading}</h2>${list(s.items)}`).join("\n")}
<p><a href="${page.url}" style="background:#3D1428;color:#fff;padding:12px 20px;text-decoration:none;display:inline-block">${page.text}</a></p></div>`,
  });
  if (error) throw new Error(`Email failed: ${error.message}`);
}

/** Runs every morning except Sunday. Emails go out only if the switch is on "send" and the owner approved each one. */
export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const news: string[] = [];
  const problems: string[] = [];
  // One part failing must not stop the others
  const step = async (name: string, work: () => Promise<void>) => {
    try {
      await work();
    } catch (err) {
      console.error(`[marketing-agent] ${name}`, err);
      problems.push(`${name} did not work today: ${err instanceof Error ? err.message : "unknown error"}`);
    }
  };
  const paid = async (job: "leads" | "plan", work: (meter: CostMeter) => Promise<unknown>) => {
    const meter = new CostMeter();
    let result: unknown = { error: true };
    try {
      result = await work(meter);
    } finally {
      // A failed run is logged as 'leads', so it counts towards the limit but never shows as this week's plan
      const failed = (result as { error?: boolean }).error;
      await logRun(failed ? "leads" : job, meter.usd, result);
    }
  };

  let mode: Awaited<ReturnType<typeof getMode>>;
  try {
    mode = await getMode();
  } catch (err) {
    console.error("[marketing-agent]", err);
    return NextResponse.json({ error: "Could not read the switch" }, { status: 500 });
  }
  if (mode === "off") return NextResponse.json({ mode });

  if (gmailReady()) {
    await step("Email", async () => {
      const replied = await recordAnswers();
      if (replied.length) news.push(`${replied.map((l) => l.name).join(", ")} replied. Answer them today`);
      if (mode !== "send") return;
      const { sent, failed } = await sendDue();
      if (sent) news.push(`${sent} approved ${sent === 1 ? "email" : "emails"} sent`);
      if (failed) problems.push(`${failed} ${failed === 1 ? "email" : "emails"} could not be sent`);
    });
  }

  const day = new Date().toLocaleDateString("en-US", { weekday: "short", timeZone: "Asia/Kolkata" });
  await step(day === "Mon" ? "This week's plan" : "Finding people", async () => {
    if ((await spentThisWeek()) >= WEEKLY_SPEND_LIMIT) return;
    if (day === "Mon") {
      const last = await latestPlan();
      if (last && new Date(last.created_at) >= new Date(startOfToday())) return;
      await paid("plan", planWeek);
      news.push("Your 3 tasks for this week are ready");
      return;
    }
    const kind = KIND_BY_DAY[day];
    const count = MAX_WAITING - (await leadsWith(["draft"])).length;
    if (!writesEmails(mode) || !kind || count <= 0) return;
    const { products } = await loadCatalogue();
    await paid("leads", async (meter) => {
      const saved = await findLeads({ kind, count, products, meter });
      if (saved.length) news.push(`${saved.length} new ${saved.length === 1 ? "email" : "emails"} to approve`);
      return { kind, saved };
    });
  });

  await step("Your daily report", async () => sendReport([...news, ...problems], await teamReport()));
  return NextResponse.json({ mode, news, problems });
}
