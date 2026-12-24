import { NextRequest, NextResponse } from "next/server";
import { adminClient, CartError, cartFingerprint, isCart, quoteCart } from "@/lib/checkout/pricing";
import { CouponError, findCoupon } from "@/lib/checkout/coupons";
import { createRazorpayOrder } from "@/lib/checkout/razorpay";

// Starts a payment. Two kinds of request:
//   cart:   { orderNumber, items, pincode, paymentType, couponCode?, expectedAmount }
//   add-on: { orderNumber, addOnProductId, expectedAmount }
// The amount charged always comes from the database. If it differs from what the
// customer was shown, nothing is charged and they get the new price first.
export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { orderNumber, expectedAmount } = body;
    if (typeof orderNumber !== "string" || !orderNumber || typeof expectedAmount !== "number") {
      return NextResponse.json({ error: "Please refresh the page and try again." }, { status: 400 });
    }

    if (typeof body.addOnProductId === "string") {
      const { data: product, error } = await adminClient()
        .from("products")
        .select("id,price")
        .eq("id", body.addOnProductId)
        .eq("is_visible", true)
        .maybeSingle();
      if (error) throw new Error(error.message);
      if (!product || Number(product.price) !== expectedAmount) {
        return NextResponse.json({ error: "This offer has changed. Please refresh the page." }, { status: 409 });
      }
      const order = await createRazorpayOrder(expectedAmount, orderNumber, {
        kind: "add_on",
        product_id: product.id,
      });
      return NextResponse.json({ razorpayOrderId: order.id, amount: order.amount, currency: order.currency });
    }

    const { items, pincode, paymentType, couponCode } = body;
    if (
      !isCart(items) ||
      typeof pincode !== "string" || !/^\d{6}$/.test(pincode) ||
      (paymentType !== "online" && paymentType !== "partial_cod") ||
      (couponCode != null && typeof couponCode !== "string")
    ) {
      return NextResponse.json({ error: "Please refresh the page and try again." }, { status: 400 });
    }

    const coupon = couponCode ? await findCoupon(couponCode) : null;
    const quote = await quoteCart(items, pincode, paymentType, coupon);
    if (quote.amountNow !== expectedAmount) {
      return NextResponse.json(
        { error: "A price has changed since you opened this page. Please check the new total and try again.", quote },
        { status: 409 }
      );
    }

    const order = await createRazorpayOrder(quote.amountNow, orderNumber, {
      kind: "cart",
      cart: cartFingerprint(quote.items, pincode, paymentType),
      payment_type: paymentType,
      subtotal: String(quote.subtotal),
      discount: String(quote.discount),
      coupon_code: quote.coupon?.code ?? "",
      shipping_fee: String(quote.shippingFee),
      shipping_rate: String(quote.shippingRate),
      cod_fee: String(quote.codFee),
      total: String(quote.total),
    });
    return NextResponse.json({
      razorpayOrderId: order.id, amount: order.amount, currency: order.currency, quote,
    });
  } catch (err) {
    if (err instanceof CouponError) {
      return NextResponse.json(
        { error: `${err.message} We have removed it, so please check the new total and try again.`, couponRejected: true },
        { status: 409 }
      );
    }
    if (err instanceof CartError) return NextResponse.json({ error: err.message }, { status: 409 });
    console.error("[create-order]", err);
    return NextResponse.json({ error: "Unable to initiate payment. Please try again." }, { status: 500 });
  }
}
