import { NextRequest, NextResponse } from "next/server";
import { visitors } from "@/lib/visits/report";

export const dynamic = "force-dynamic";

// middleware.ts lets only the shop owner reach /api/admin routes.
export async function GET(req: NextRequest) {
  const days = Number(req.nextUrl.searchParams.get("days"));
  if (![1, 7, 28].includes(days)) return NextResponse.json({ error: "Choose 1, 7 or 28 days." }, { status: 400 });
  try {
    return NextResponse.json({ visitors: await visitors(days) });
  } catch (err) {
    console.error("[visitors]", err);
    return NextResponse.json({ error: "Your visitors could not be counted just now. Please try again." }, { status: 500 });
  }
}
