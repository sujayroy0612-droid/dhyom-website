import { adminClient } from "@/lib/agent/catalogue";
import { checkAnswers, openMailer } from "@/lib/marketing/gmail";
import { DAILY_EMAIL_LIMIT, FOLLOWUP_AFTER_DAYS, daysAgo, leadsWith, must, startOfToday } from "@/lib/marketing/store";
import type { Lead } from "@/lib/marketing/types";

async function setLead(id: string, change: Partial<Lead>): Promise<void> {
  must("Update lead", await adminClient().from("outreach_leads").update(change).eq("id", id));
}

/** Marks who has answered. If Gmail can't be read this throws, and nothing is sent that day. */
export async function recordAnswers(): Promise<Lead[]> {
  const waiting = (await leadsWith(["sent", "followed_up"])).filter((l) => l.sent_at! > daysAgo(60));
  const answers = await checkAnswers(waiting);
  const replied: Lead[] = [];
  for (const lead of waiting) {
    const answer = answers.get(lead.email);
    if (!answer) continue;
    await setLead(lead.id, { status: answer, ...(answer === "replied" ? { replied_at: new Date().toISOString() } : {}) });
    if (answer === "replied") replied.push(lead);
  }
  return replied;
}

async function sentToday(): Promise<number> {
  const today = startOfToday();
  const rows = must(
    "Count today's emails",
    await adminClient().from("outreach_leads").select("id,sent_at,followup_at").or(`sent_at.gte.${today},followup_at.gte.${today}`)
  ) as Pick<Lead, "sent_at" | "followup_at">[];
  const since = new Date(today).getTime();
  const isToday = (t: string | null) => !!t && new Date(t).getTime() >= since;
  return rows.reduce((n, r) => n + Number(isToday(r.sent_at)) + Number(isToday(r.followup_at)), 0);
}

/** Sends approved emails and the one follow-up each may get, within the daily limit. Call recordAnswers first. */
export async function sendDue(): Promise<{ sent: number; failed: number }> {
  const followups = (await leadsWith(["sent"])).filter((l) => l.sent_at! < daysAgo(FOLLOWUP_AFTER_DAYS));
  const approved = await leadsWith(["approved"]);
  const room = Math.max(0, DAILY_EMAIL_LIMIT - (await sentToday()));

  const due = [...followups, ...approved].slice(0, room);
  if (due.length === 0) return { sent: 0, failed: 0 };
  // Sign in before claiming anyone, so a wrong password leaves every email waiting
  const sendMail = await openMailer();

  let sent = 0;
  let failed = 0;
  for (const lead of due) {
    const isFollowup = lead.status === "sent";
    const now = new Date().toISOString();
    // Claim it first. If two runs overlap, only one gets the row; if this run dies, it is not sent again.
    const claimed = must(
      "Claim lead",
      await adminClient()
        .from("outreach_leads")
        .update({ status: "sending", ...(isFollowup ? { followup_at: now } : { sent_at: now }) })
        .eq("id", lead.id)
        .eq("status", lead.status)
        .select("id")
    );
    if (claimed.length === 0) continue;

    let messageId: string;
    try {
      messageId = await sendMail({
        to: lead.email,
        subject: isFollowup ? `Re: ${lead.subject}` : lead.subject,
        body: isFollowup ? lead.followup : lead.body,
        replyTo: isFollowup ? lead.message_id : null,
      });
    } catch (err) {
      console.error("[marketing-agent] send failed", lead.id, err);
      await setLead(lead.id, { status: "failed" });
      failed++;
      continue;
    }
    await setLead(lead.id, isFollowup ? { status: "followed_up" } : { status: "sent", message_id: messageId });
    sent++;
  }
  return { sent, failed };
}
