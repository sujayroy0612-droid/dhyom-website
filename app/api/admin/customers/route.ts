import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { buildCustomers } from "@/lib/customers/build";
import { saveChoice } from "@/lib/customers/choices";
import { loadCustomerRows } from "@/lib/customers/load";

export const dynamic = "force-dynamic";

// middleware.ts lets only the shop owner reach /api/admin routes.

const fail = (err: unknown) => {
  console.error("[admin/customers]", err);
  return NextResponse.json({ error: err instanceof Error ? err.message : "Failed" }, { status: 500 });
};

export async function GET() {
  try {
    const [orders, contacts, choices] = await loadCustomerRows();
    return NextResponse.json(buildCustomers(orders, contacts, choices));
  } catch (err) {
    return fail(err);
  }
}

const Body = z.object({ id: z.string().min(1).max(254), choice: z.enum(["yes", "no", "hidden"]) });

export async function POST(req: NextRequest) {
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: z.prettifyError(parsed.error) }, { status: 400 });
  try {
    await saveChoice(parsed.data.id, parsed.data.choice, "owner");
    return NextResponse.json({ ok: true });
  } catch (err) {
    return fail(err);
  }
}
