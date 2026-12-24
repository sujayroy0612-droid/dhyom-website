import { NextRequest, NextResponse } from "next/server";
import { adminClient } from "@/lib/checkout/pricing";
import { fetchRazorpayOrder, isPaymentSignatureValid } from "@/lib/checkout/razorpay";

// Adds a paid add-on (offer or downsell) to an existing order. What was bought and
// for how much comes from the Razorpay order that /api/create-order made.
export async function POST(req: NextRequest) {
  try {
    const { orderNumber, razorpayOrderId, razorpayPaymentId, razorpaySignature } = await req.json();
    if (![orderNumber, razorpayOrderId, razorpayPaymentId, razorpaySignature].every((v) => typeof v === "string" && v)) {
      return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
    }
    if (!isPaymentSignatureValid(razorpayOrderId, razorpayPaymentId, razorpaySignature)) {
      console.error("[create-upsell-order] Signature mismatch");
      return NextResponse.json({ error: "Payment signature verification failed" }, { status: 400 });
    }

    const payment = await fetchRazorpayOrder(razorpayOrderId);
    if (payment.notes?.kind !== "add_on" || payment.receipt !== orderNumber) {
      console.error("[create-upsell-order] Payment does not belong to this add-on");
      return NextResponse.json({ error: "Payment does not match this order" }, { status: 400 });
    }
    const price = payment.amount / 100;

    const sb = adminClient();
    const [{ data: current, error: orderErr }, { data: product, error: productErr }] = await Promise.all([
      sb.from("orders").select("items,subtotal,total").eq("order_number", orderNumber).single(),
      sb.from("products").select("id,name,image_url,category").eq("id", payment.notes.product_id).single(),
    ]);
    if (orderErr || !current || productErr || !product) {
      console.error("[create-upsell-order]", orderErr ?? productErr);
      return NextResponse.json({ error: "Order not found" }, { status: 404 });
    }

    const items = (current.items as Record<string, unknown>[]) ?? [];
    if (items.some((i) => i.addOnPaymentId === razorpayPaymentId)) {
      return NextResponse.json({ ok: true, orderNumber }); // already added by an earlier call
    }

    const { error: updateErr } = await sb
      .from("orders")
      .update({
        items: [
          ...items,
          {
            id: product.id,
            name: product.name,
            price,
            quantity: 1,
            label: "",
            imageUrl: product.image_url ?? "",
            category: product.category,
            addOnPaymentId: razorpayPaymentId,
          },
        ],
        subtotal: Number(current.subtotal) + price,
        total: Number(current.total) + price,
      })
      .eq("order_number", orderNumber);
    if (updateErr) throw new Error(updateErr.message);

    return NextResponse.json({ ok: true, orderNumber });
  } catch (err) {
    console.error("[create-upsell-order]", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
