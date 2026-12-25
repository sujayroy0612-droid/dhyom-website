import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { adminClient } from "@/lib/agent/catalogue";
import { must } from "@/lib/marketing/store";
import { sendTelegram, telegramChat } from "@/lib/marketing/telegram";
import { AGENT_NAMES, type AgentKey } from "@/lib/marketing/types";
import { BASE_URL } from "@/lib/seo";

export const dynamic = "force-dynamic";

const Answer = z.union([
  z.strictObject({ status: z.literal("working") }),
  z.strictObject({ text: z.string().trim().min(1).max(3000), link: z.url({ protocol: /^https$/ }).max(500).nullish() }),
]);

/** An agent answers one request of the owner here. The key in the address is the permission, and it opens only that request. */
export async function POST(req: NextRequest, { params }: { params: { key: string } }) {
  const key = z.guid().safeParse(params.key);
  if (!key.success) return NextResponse.json({ error: "No such request" }, { status: 404 });
  const parsed = Answer.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: z.prettifyError(parsed.error) }, { status: 400 });

  const answer = "text" in parsed.data ? parsed.data : null;
  const change = answer ? { status: "answered", reply: answer.text, link: answer.link ?? null } : { status: "working" };
  try {
    const rows = must(
      "Save the answer",
      await adminClient().from("agent_requests").update({ ...change, updated_at: new Date().toISOString() }).eq("reply_key", key.data).select("agent")
    ) as { agent: AgentKey }[];
    if (rows.length === 0) return NextResponse.json({ error: "No such request" }, { status: 404 });
    if (answer) await tellOwner(rows[0].agent, answer.text, answer.link).catch((err) => console.error("[agents/requests]", err));
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("[agents/requests]", err);
    return NextResponse.json({ error: "Could not save the answer" }, { status: 500 });
  }
}

async function tellOwner(agent: AgentKey, text: string, link?: string | null) {
  const chat = await telegramChat();
  if (!chat) return;
  await sendTelegram(chat, `${AGENT_NAMES[agent]} answered you\n\n${text}${link ? `\n\n${link}` : ""}`, {
    text: "Open your app",
    url: `${BASE_URL}/admin/marketing-agent#team`,
  });
}
