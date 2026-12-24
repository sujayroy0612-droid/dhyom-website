import { NextRequest, NextResponse } from "next/server";
import { adminClient } from "@/lib/checkout/pricing";

// What the offer pages shown right after payment need to know about the order.
// The random order number is the key, as on the order confirmation page.
export async function GET(_req: NextRequest, { params }: { params: { orderNumber: string } }) {
  const { data, error } = await adminClient()
    .from("orders")
    .select("order_number,customer_name,email,phone,items")
    .eq("order_number", params.orderNumber)
    .maybeSingle();
  if (error) {
    console.error("[order-offer]", error);
    return NextResponse.json({ error: "Unable to load the order" }, { status: 500 });
  }
  if (!data) return NextResponse.json({ error: "Order not found" }, { status: 404 });
  return NextResponse.json({ order: data }, { headers: { "Cache-Control": "no-store" } });
}
