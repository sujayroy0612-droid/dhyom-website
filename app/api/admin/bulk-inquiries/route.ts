import { NextResponse } from "next/server";
import { adminClient } from "@/lib/agent/catalogue";

export const dynamic = "force-dynamic";

/** middleware.ts lets only the shop owner reach /api/admin routes. */
export async function GET() {
  const { data, error } = await adminClient()
    .from("contacts")
    .select("id,name,phone,email,message,captured_at")
    .eq("tag", "bulk_inquiry")
    .order("captured_at", { ascending: false });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json(data);
}
