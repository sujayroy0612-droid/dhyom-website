import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { adminClient } from "@/lib/agent/catalogue";
import { STEPS } from "@/lib/visits/client";
import { deviceLabel, isBot, isProbablyRobot, pageLabel, placeLabel, sourceLabel, type Item } from "@/lib/visits/describe";

export const dynamic = "force-dynamic";

const Seen = z.union([
  z.strictObject({ step: z.enum(STEPS) }),
  z.strictObject({
    page: z.string().startsWith("/").max(200),
    /** Only on the first page of a visit. */
    from: z.strictObject({ referrer: z.string().max(500), search: z.string().max(1000) }).optional(),
  }),
]);

/** Every page of the shop calls this. It only adds to the day's totals and saves nothing about the visitor. */
export async function POST(req: NextRequest) {
  const done = new NextResponse(null, { status: 204 });
  const agent = req.headers.get("user-agent") ?? "";
  if (isBot(agent) || req.headers.get("sec-fetch-site") !== "same-origin") return done;
  const parsed = Seen.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Not a visit" }, { status: 400 });

  const seen = parsed.data;
  const items: Item[] = [];
  if (isProbablyRobot(req.headers)) {
    if ("step" in seen || !seen.from) return done;
    items.push({ kind: "robot", value: "all" });
  } else if ("step" in seen) items.push({ kind: "step", value: seen.step });
  else {
    items.push({ kind: "page", value: pageLabel(seen.page) });
    if (seen.from) {
      items.push(
        { kind: "visit", value: "all" },
        { kind: "source", value: sourceLabel(seen.from.referrer, seen.from.search) },
        { kind: "place", value: placeLabel(req.headers) },
        { kind: "device", value: deviceLabel(agent) }
      );
    }
  }
  const { error } = await adminClient().rpc("add_visit_counts", { items });
  if (error) console.error("[visit]", error.message);
  return done;
}
