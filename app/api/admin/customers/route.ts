import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { adminClient } from "@/lib/agent/catalogue";
import { buildCustomers, type ChoiceRow, type ContactRow, type OrderRow } from "@/lib/customers/build";
import { saveChoice } from "@/lib/customers/choices";

export const dynamic = "force-dynamic";

// middleware.ts lets only the shop owner reach /api/admin routes.

const PAGE = 1000; // Supabase returns at most this many rows at a time

async function readAll<T>(table: string, columns: string, orderBy: string): Promise<T[]> {
  const rows: T[] = [];
  for (;;) {
    const { data, error } = await adminClient()
      .from(table).select(columns).order(orderBy).order("id").range(rows.length, rows.length + PAGE - 1);
    if (error) throw new Error(`Read ${table}: ${error.message}`);
    rows.push(...(data as T[]));
    if (data.length < PAGE) return rows;
  }
}

const fail = (err: unknown) => {
  console.error("[admin/customers]", err);
  return NextResponse.json({ error: err instanceof Error ? err.message : "Failed" }, { status: 500 });
};

export async function GET() {
  try {
    const [orders, contacts, choices] = await Promise.all([
      readAll<OrderRow>("orders", "customer_name,phone,email,shipping_city,shipping_state,items,total,order_status,parent_order_number,created_at", "created_at"),
      readAll<ContactRow>("contacts", "name,phone,email,tag,message,captured_at", "captured_at"),
      readAll<ChoiceRow>("whatsapp_choices", "id,choice,source,updated_at", "updated_at"),
    ]);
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
