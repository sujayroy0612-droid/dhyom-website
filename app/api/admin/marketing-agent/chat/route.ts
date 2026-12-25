import Anthropic from "@anthropic-ai/sdk";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { MAX_WITH_NOTES, type ManagerChatRequest, type ManagerEvent } from "@/lib/marketing/chat-events";
import { CHAT_PROMPT, agentPrompt } from "@/lib/marketing/chat-prompt";
import { buildManagerTools } from "@/lib/marketing/chat-tools";
import { CostMeter } from "@/lib/marketing/cost";
import { WEEKLY_CHAT_LIMIT, logRun, spentThisWeek } from "@/lib/marketing/store";
import { TALKER_KEYS } from "@/lib/marketing/types";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

// middleware.ts lets only the shop owner reach /api/admin routes.

// The tools do the sums, so a small model answers well for a few paise. Set DHYOM_CHAT_MODEL to try another one.
const MODEL = process.env.DHYOM_CHAT_MODEL || "claude-haiku-5-5";
const MAX_STEPS = 8;
const HISTORY = 20;

const Body = z.object({
  agent: z.enum(TALKER_KEYS).optional(),
  messages: z.array(z.object({ role: z.enum(["user", "assistant"]), content: z.string().trim().min(1).max(6000) })).min(1).max(200),
}) satisfies z.ZodType<ManagerChatRequest>;

const SORRY = "Sorry, I could not finish that answer. Please ask again in a minute.";

const now = () =>
  `It is ${new Date().toLocaleString("en-IN", { dateStyle: "full", timeStyle: "short", timeZone: "Asia/Kolkata" })} in India. ` +
  `Today's date for the tools is ${new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" })}.`;

export async function POST(req: NextRequest) {
  if (!process.env.ANTHROPIC_API_KEY) {
    return NextResponse.json({ error: "The chat is not switched on." }, { status: 503 });
  }
  const parsed = Body.safeParse(await req.json().catch(() => null));
  const question = parsed.data?.messages.at(-1);
  if (!parsed.success || question?.role !== "user" || question.content.length > MAX_WITH_NOTES) {
    return NextResponse.json({ error: "That message could not be read. Please try a shorter one." }, { status: 400 });
  }

  try {
    if ((await spentThisWeek(["chat"])) >= WEEKLY_CHAT_LIMIT) {
      return NextResponse.json(
        { error: "The chat has used its money for this week, so it is resting. Your other tabs still work, and the chat comes back within a few days." },
        { status: 429 }
      );
    }
  } catch (err) {
    console.error("[manager-chat]", err);
    return NextResponse.json({ error: SORRY }, { status: 503 });
  }

  const { agent } = parsed.data;
  const history = parsed.data.messages.slice(-HISTORY);
  while (history[0].role !== "user") history.shift();

  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let open = true;
      const send = (event: ManagerEvent) => {
        if (!open) return;
        try {
          controller.enqueue(encoder.encode(JSON.stringify(event) + "\n"));
        } catch {
          open = false; // the owner closed the app
        }
      };

      const meter = new CostMeter();
      const used: string[] = [];
      try {
        const client = new Anthropic({ maxRetries: 1, timeout: 45_000 });
        const runner = client.beta.messages.toolRunner(
          {
            model: MODEL,
            max_tokens: 6000,
            max_iterations: MAX_STEPS,
            output_config: { effort: "medium" },
            cache_control: { type: "ephemeral" },
            system: [
              { type: "text", text: CHAT_PROMPT, cache_control: { type: "ephemeral" } },
              ...(agent ? [{ type: "text" as const, text: agentPrompt(agent) }] : []),
            ],
            tools: buildManagerTools(send),
            messages: [...history, { role: "system", content: now() }],
            thread: false, // send the whole chat each step, so no conversation is stored between them
            stream: true,
          },
          { signal: req.signal }
        );

        let wrote = false;
        let stopReason: string | null = null;
        for await (const messageStream of runner) {
          let newBlock = wrote;
          for await (const event of messageStream) {
            if (event.type === "content_block_delta" && event.delta.type === "text_delta") {
              send({ type: "text", text: newBlock ? `\n\n${event.delta.text}` : event.delta.text });
              newBlock = false;
              wrote = true;
            } else if (event.type === "message_delta") {
              stopReason = event.delta.stop_reason;
            }
          }
          const { usage, content } = await messageStream.finalMessage();
          meter.add(MODEL, usage);
          used.push(...content.flatMap((b) => (b.type === "tool_use" ? [b.name] : [])));
        }
        if (!wrote || stopReason !== "end_turn") send({ type: "text", text: wrote ? `\n\n${SORRY}` : SORRY });
      } catch (err) {
        if (!req.signal.aborted) {
          if (err instanceof Anthropic.APIError) console.error(`[manager-chat] Claude API ${err.status}:`, err.message);
          else console.error("[manager-chat]", err);
          send({ type: "text", text: SORRY });
        }
      } finally {
        // Tool names and cost only: no question, answer or customer goes into the record
        if (meter.usd > 0) {
          await logRun("chat", meter.usd, { tools: used }).catch((err) => console.error("[manager-chat]", err));
        }
        send({ type: "done" });
        if (open) controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store" },
  });
}
