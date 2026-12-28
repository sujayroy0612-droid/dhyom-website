import { NextRequest, NextResponse } from "next/server";
import { websiteSales, indianDay } from "@/lib/admin/reports";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const from = searchParams.get("from") ?? indianDay(new Date(Date.now() - 30 * 86_400_000));
  const to = searchParams.get("to") ?? indianDay(new Date());
  try {
    return NextResponse.json(await websiteSales(from, to));
  } catch (err) {
    console.error("[admin/reports/sales]", err);
    return NextResponse.json({ error: err instanceof Error ? err.message : "Failed" }, { status: 500 });
  }
}
