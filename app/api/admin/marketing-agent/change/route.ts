import { NextRequest, NextResponse } from "next/server";
import { ConfirmedChange, applyChange } from "@/lib/marketing/changes";

export const dynamic = "force-dynamic";

// middleware.ts lets only the shop owner reach /api/admin routes. Only a tap on Confirm calls this one, never the AI.
export async function POST(req: NextRequest) {
  const parsed = ConfirmedChange.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "That change could not be read. Please ask again." }, { status: 400 });
  try {
    const note = await applyChange(parsed.data);
    console.log("[manager-change]", parsed.data.change.type);
    return NextResponse.json({ ok: true, note });
  } catch (err) {
    console.error("[manager-change]", err);
    return NextResponse.json({ error: err instanceof Error ? err.message : "It could not be saved." }, { status: 409 });
  }
}
