import { NextResponse } from "next/server";
import { adminClient } from "@/lib/agent/catalogue";

export const dynamic = "force-dynamic";

/** How many requests nobody has picked up yet. Only the number, so the team can check without a login. */
export async function GET() {
  const { count, error } = await adminClient().from("agent_requests").select("id", { count: "exact", head: true }).eq("status", "new");
  if (error) {
    console.error("[agents/requests]", error.message);
    return NextResponse.json({ error: "Could not count the requests" }, { status: 500 });
  }
  return NextResponse.json({ waiting: count ?? 0 }, { headers: { "Cache-Control": "no-store" } });
}
