import Anthropic from "@anthropic-ai/sdk";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { loadCatalogue, MAX_QUANTITY, type Catalogue } from "@/lib/agent/catalogue";
import { whatsappUrl, type AgentEvent, type ChatRequest } from "@/lib/agent/events";
import { SYSTEM_PROMPT } from "@/lib/agent/knowledge";
import { allow } from "@/lib/agent/rate-limit";
import { buildTools } from "@/lib/agent/tools";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

// Haiku keeps a chat at a fraction of a rupee. Set DHYOM_AGENT_MODEL to try another model.
const MODEL = process.env.DHYOM_AGENT_MODEL || "claude-haiku-5-5";
const MAX_STEPS = 8;
const HISTORY = 16;
const MINUTE = 60_000;

const Body = z.object({
  messages: z
    .array(z.object({ role: z.enum(["user", "assistant"]), content: z.string().trim().min(1).max(2000) }))
    .min(1)
    .max(200),
  cart: z.array(z.object({ id: z.string().max(60), quantity: z.number().int().min(1).max(MAX_QUANTITY) })).max(50),
  path: z.string().max(300),
}) satisfies z.ZodType<ChatRequest>;

const SORRY =
  "Sorry, I'm having trouble right now. Our team can help you on WhatsApp, 9 AM to 6 PM.";

/** What the visitor has in the cart and which product page is open, using our own product names. */
function visitorContext({ products }: Catalogue, { cart, path }: ChatRequest): string {
  const inCart = cart.flatMap((c) => {
    const product = products.find((p) => p.id === c.id);
    return product ? [`${c.quantity} x ${product.name}`] : [];
  });
  const viewing = products.find((p) => p.slug && path.endsWith(`/${p.slug}`));
  const today = new Date().toLocaleDateString("en-IN", { dateStyle: "full", timeZone: "Asia/Kolkata" });
  return [
    `Today is ${today}.`,
    `Visitor's cart: ${inCart.join(", ") || "empty"}.`,
    viewing ? `Visitor is viewing: ${viewing.name} (product_id ${viewing.id}).` : "",
  ].filter(Boolean).join("\n");
}

export async function POST(req: NextRequest) {
  if (!process.env.ANTHROPIC_API_KEY) {
    return NextResponse.json({ error: "Chat is not switched on." }, { status: 503 });
  }

  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success || parsed.data.messages.at(-1)?.role !== "user") {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }
  const body = parsed.data;

  const ip = req.headers.get("x-forwarded-for")?.split(",")[0].trim() || "unknown";
  if (!allow(`chat:${ip}`, 10, MINUTE) || !allow(`chat-day:${ip}`, 100, 24 * 60 * MINUTE)) {
    return NextResponse.json({ error: "Too many messages. Please wait a minute." }, { status: 429 });
  }

  const history = body.messages.slice(-HISTORY);
  while (history[0].role !== "user") history.shift();

  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let open = true;
      const send = (event: AgentEvent) => {
        if (!open) return;
        try {
          controller.enqueue(encoder.encode(JSON.stringify(event) + "\n"));
        } catch {
          open = false; // the visitor closed the page
        }
      };
      const apologise = () => {
        send({ type: "text", text: SORRY });
        send({ type: "whatsapp", url: whatsappUrl("Hi! I have a question about Dhyom products.") });
      };

      try {
        const catalogue = await loadCatalogue();
        const client = new Anthropic({ maxRetries: 1, timeout: 45_000 });
        const runner = client.beta.messages.toolRunner(
          {
            model: MODEL,
            max_tokens: 4000,
            max_iterations: MAX_STEPS,
            output_config: { effort: "low" },
            cache_control: { type: "ephemeral" },
            system: [{ type: "text", text: SYSTEM_PROMPT, cache_control: { type: "ephemeral" } }],
            tools: buildTools({
              catalogue,
              cart: body.cart.map((c) => ({ ...c })),
              send,
              allowOrderLookup: () => allow(`order:${ip}`, 5, 10 * MINUTE),
            }),
            messages: [...history, { role: "system", content: visitorContext(catalogue, body) }],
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
          // Tool names and token counts only: no customer text goes into the logs.
          console.log("[chat]", JSON.stringify({
            tools: content.flatMap((b) => (b.type === "tool_use" ? [b.name] : [])),
            input: usage.input_tokens,
            cached: usage.cache_read_input_tokens,
            output: usage.output_tokens,
          }));
        }
        if (!wrote || stopReason !== "end_turn") apologise();
      } catch (err) {
        if (!req.signal.aborted) {
          if (err instanceof Anthropic.APIError) console.error(`[chat] Claude API ${err.status}:`, err.message);
          else console.error("[chat]", err);
          apologise();
        }
      } finally {
        send({ type: "done" });
        if (open) controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store" },
  });
}
