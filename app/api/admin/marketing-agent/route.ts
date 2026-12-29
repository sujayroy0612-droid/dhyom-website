import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { adminClient } from "@/lib/agent/catalogue";
import { gmailReady } from "@/lib/marketing/gmail";
import { WEEKLY_CHAT_LIMIT, WEEKLY_SPEND_LIMIT, getMode, latestPlan, must, spentThisWeek } from "@/lib/marketing/store";
import { recentRequests } from "@/lib/marketing/requests";
import { REPORTING, teamReport, tickNeed, type ReportingAgent } from "@/lib/marketing/team";
import type { DashboardData, Lead } from "@/lib/marketing/types";
import { reviewUrl } from "@/lib/traffic/guides";

export const dynamic = "force-dynamic";

// middleware.ts lets only the shop owner reach /api/admin routes.

const text = z.string().trim().min(1).max(3000);
const Action = z.discriminatedUnion("action", [
  z.object({ action: z.literal("mode"), mode: z.enum(["off", "prepare", "send"]) }),
  z.object({ action: z.literal("approve"), id: z.uuid(), subject: text, body: text, followup: text }),
  z.object({ action: z.literal("skip"), id: z.uuid() }),
  z.object({ action: z.literal("task"), id: z.uuid(), index: z.number().int().min(0).max(2), done: z.boolean() }),
  z.object({ action: z.literal("need_done"), agent: z.enum(Object.keys(REPORTING) as [ReportingAgent, ...ReportingAgent[]]), need: z.string().min(1).max(300) }),
]);

const fail = (err: unknown) => {
  console.error("[admin/marketing-agent]", err);
  return NextResponse.json({ error: err instanceof Error ? err.message : "Failed" }, { status: 500 });
};

export async function GET() {
  try {
    const sb = adminClient();
    const [team, requests, mode, plan, spent, chatSpent, guide, leads] = await Promise.all([
      teamReport(),
      recentRequests(),
      getMode(),
      latestPlan(),
      spentThisWeek(),
      spentThisWeek(["chat"]),
      sb.from("journal_guides").select("id,title").eq("status", "draft").order("created_at").limit(1).maybeSingle(),
      sb.from("outreach_leads").select("*").neq("status", "skipped").order("created_at", { ascending: false }).limit(200),
    ]);
    const waiting = must("Read the guide", guide) as { id: string; title: string } | null;
    return NextResponse.json({
      team,
      requests,
      mode,
      gmailReady: gmailReady(),
      plan,
      guide: waiting && { title: waiting.title, url: reviewUrl(waiting.id) },
      leads: must("Read leads", leads) as Lead[],
      spentThisWeek: spent,
      weeklyLimit: WEEKLY_SPEND_LIMIT,
      chatSpentThisWeek: chatSpent,
      weeklyChatLimit: WEEKLY_CHAT_LIMIT,
    } satisfies DashboardData);
  } catch (err) {
    return fail(err);
  }
}

export async function POST(req: NextRequest) {
  const parsed = Action.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: z.prettifyError(parsed.error) }, { status: 400 });
  const input = parsed.data;
  const sb = adminClient();

  try {
    if (input.action === "mode") {
      if (input.mode === "send" && !gmailReady()) {
        return NextResponse.json({ error: "Connect Gmail first: add GMAIL_APP_PASSWORD in Vercel." }, { status: 409 });
      }
      must("Save the switch", await sb.from("marketing_settings").upsert({ id: true, mode: input.mode }));
    } else if (input.action === "task") {
      const plan = await latestPlan();
      const task = plan?.id === input.id ? plan.result.plan.tasks[input.index] : undefined;
      if (!plan || !task) return NextResponse.json({ error: "That plan has been replaced. Reload the page." }, { status: 409 });
      task.done = input.done;
      must("Save the task", await sb.from("marketing_runs").update({ result: plan.result }).eq("id", plan.id));
    } else if (input.action === "need_done") {
      if (!(await tickNeed(input.agent, input.need))) {
        return NextResponse.json({ error: "This one has already changed. Reload the page." }, { status: 409 });
      }
    } else {
      const approve = input.action === "approve";
      const rows = must(
        "Save your choice",
        await sb
          .from("outreach_leads")
          .update(approve ? { status: "approved", subject: input.subject, body: input.body, followup: input.followup } : { status: "skipped" })
          .eq("id", input.id)
          .in("status", approve ? ["draft"] : ["draft", "approved"])
          .select("id")
      );
      if (rows.length === 0) return NextResponse.json({ error: "This one has already moved on. Reload the page." }, { status: 409 });
    }
    return NextResponse.json({ ok: true });
  } catch (err) {
    return fail(err);
  }
}
