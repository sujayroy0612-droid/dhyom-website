import { NextRequest, NextResponse } from "next/server";
import { createHash } from "crypto";
import { adminClient, cartFingerprint, isCart, type PaymentType } from "@/lib/checkout/pricing";
import { countCouponUse } from "@/lib/checkout/coupons";
import { cleanPhone } from "@/lib/customers/build";
import { saveChoice } from "@/lib/customers/choices";
import { fetchRazorpayOrder, isPaymentSignatureValid } from "@/lib/checkout/razorpay";

function sha256hex(value: string): string {
  return createHash("sha256").update(value.trim().toLowerCase()).digest("hex");
}

async function sendMetaCAPIEvent(opts: {
  eventId:    string;
  eventTime:  number;
  value:      number;
  contentIds: string[];
  email?:     string | null;
  phone?:     string | null;
}): Promise<void> {
  const pixelId     = process.env.NEXT_PUBLIC_META_PIXEL_ID;
  const accessToken = process.env.META_CAPI_ACCESS_TOKEN;
  if (!pixelId || !accessToken) return;

  const userData: Record<string, string> = {};
  if (opts.email) userData.em = sha256hex(opts.email);
  if (opts.phone) {
    const digits     = opts.phone.replace(/\D/g, "");
    const normalized = digits.startsWith("91") ? digits : `91${digits}`;
    userData.ph      = sha256hex(normalized);
  }

  const payload = {
    data: [{
      event_name:        "Purchase",
      event_time:        opts.eventTime,
      event_id:          opts.eventId,
      action_source:     "website",
      event_source_url:  "https://www.dhyom.in/checkout",
      user_data:         userData,
      custom_data: {
        currency:     "INR",
        value:        opts.value,
        content_ids:  opts.contentIds,
        content_type: "product",
      },
    }],
  };

  const res = await fetch(
    `https://graph.facebook.com/v21.0/${pixelId}/events?access_token=${accessToken}`,
    { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) }
  );
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Meta CAPI ${res.status}: ${text.slice(0, 300)}`);
  }
}

// Contact and delivery details are the only order fields taken from the browser.
const TEXT_FIELDS = [
  "customer_name", "first_name", "last_name", "email", "phone", "address",
  "shipping_street", "shipping_city", "shipping_state", "shipping_pincode",
] as const;

export async function POST(req: NextRequest) {
  try {
    const { razorpayOrderId, razorpayPaymentId, razorpaySignature, base } = await req.json() as {
      razorpayOrderId:   string;
      razorpayPaymentId: string;
      razorpaySignature: string;
      base:              Record<string, unknown>;
    };

    if (
      ![razorpayOrderId, razorpayPaymentId, razorpaySignature].every(v => typeof v === "string" && v) ||
      !base || !isCart(base.items) || TEXT_FIELDS.some(f => typeof base[f] !== "string")
    ) {
      return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
    }

    // ── 1. Verify Razorpay signature ──────────────────────────────────────
    if (!isPaymentSignatureValid(razorpayOrderId, razorpayPaymentId, razorpaySignature)) {
      console.error("[verify-payment] Signature mismatch — possible tampered response");
      return NextResponse.json({ error: "Payment signature verification failed" }, { status: 400 });
    }

    // ── 2. Check the payment was for exactly this cart ────────────────────
    // /api/create-order priced the cart from the database and recorded it on the
    // Razorpay order. Every amount below comes from there, not from the browser.
    const payment = await fetchRazorpayOrder(razorpayOrderId);
    const notes = payment.notes ?? {};
    const paymentType = notes.payment_type as PaymentType;
    const items = base.items;
    if (
      notes.kind !== "cart" ||
      payment.receipt !== base.order_number ||
      notes.cart !== cartFingerprint(items, base.shipping_pincode as string, paymentType)
    ) {
      console.error(`[verify-payment] Payment ${razorpayPaymentId} does not match the submitted cart`);
      return NextResponse.json({ error: "Payment does not match this order" }, { status: 400 });
    }

    const orderNumber = payment.receipt as string;
    const total       = Number(notes.total);
    const amountPaid  = payment.amount / 100;
    const order = {
      ...Object.fromEntries(TEXT_FIELDS.map(f => [f, base[f] as string])) as Record<typeof TEXT_FIELDS[number], string>,
      order_number:         orderNumber,
      customer_id:          (base.customer_id as string | null) ?? null,
      order_notes:          (base.order_notes as string | null) ?? null,
      items,
      subtotal:             Number(notes.subtotal),
      shipping_fee:         Number(notes.shipping_fee),
      actual_shipping_cost: Number(notes.shipping_rate),
      preferred_courier_id: null,
      discount:             Number(notes.discount ?? 0),
      total,
      payment_method:       "online",
      payment_type:         paymentType,
      cod_convenience_fee:  Number(notes.cod_fee),
      amount_paid_online:   amountPaid,
      amount_due_cod:       total - amountPaid,
      order_status:         "pending",
      payment_status:       "paid",
      razorpay_order_id:    razorpayOrderId,
      razorpay_payment_id:  razorpayPaymentId,
    };

    // ── 3. Insert order via service role ──────────────────────────────────
    const sb = adminClient();
    const { data: existing, error: existingErr } = await sb
      .from("orders").select("id").eq("order_number", orderNumber).limit(1);
    if (existingErr) throw new Error(existingErr.message);
    // One payment makes one order, however many times this is called.
    if (existing.length > 0) return NextResponse.json({ ok: true });

    const { error: insertErr } = await sb.from("orders").insert(order);

    if (insertErr) {
      console.error("[verify-payment] Order insert error:", insertErr);
      return NextResponse.json({ error: "Order could not be saved" }, { status: 500 });
    }

    // ── 4. Deduct finished-goods stock for each ordered item ──────────────
    // For hampers: deduct each component individually using hamperComponents[].
    // For regular products: deduct by item.id.
    // Non-blocking — a stock deduction failure must never fail the order save.
    try {
      // Deduct stock for every item — boxes have price 0 and aren't in products table so skip them
      const deductions = items.filter(i => !i.isHamperBox);
      await Promise.all(
        deductions.map(d =>
          sb.rpc("decrement_product_stock", { p_product_id: d.id, p_quantity: d.quantity })
        )
      );
    } catch (stockErr) {
      console.error("[verify-payment] stock deduction error (non-fatal):", stockErr);
    }

    if (notes.coupon_code) {
      try {
        await countCouponUse(notes.coupon_code);
      } catch (couponErr) {
        console.error("[verify-payment] coupon count error (non-fatal):", couponErr);
      }
    }

    const phone = cleanPhone(order.phone);
    if (base.whatsapp_offers === true && phone) {
      try {
        await saveChoice(phone, "yes", "checkout");
      } catch (choiceErr) {
        console.error("[verify-payment] WhatsApp choice error (non-fatal):", choiceErr);
      }
    }

    // ── 5. Meta Conversions API — non-blocking, must never fail the order ──
    void (async () => {
      try {
        const contentIds = items
          .filter(i => !i.isHamperBox)
          .map(i => i.id);
        await sendMetaCAPIEvent({
          eventId:   razorpayPaymentId,
          eventTime: Math.floor(Date.now() / 1000),
          value:     total,
          contentIds,
          email:     order.email,
          phone:     order.phone,
        });
      } catch (capiErr) {
        console.error("[verify-payment] Meta CAPI error (non-fatal):", capiErr);
      }
    })();

    // ── 6. Fire founder notification (server-to-server, non-blocking) ─────
    const host     = req.headers.get("host") ?? "dhyom.in";
    const protocol = host.startsWith("localhost") ? "http" : "https";
    void fetch(`${protocol}://${host}/api/notify-order`, {
      method:  "POST",
      headers: {
        "Content-Type":  "application/json",
        "Authorization": `Bearer ${process.env.CRON_SECRET ?? ""}`,
      },
      body: JSON.stringify({
        orderNumber,
        customerName:       order.customer_name,
        firstName:          order.first_name,
        lastName:           order.last_name,
        phone:              order.phone,
        email:              order.email,
        address:            order.address,
        shippingStreet:     order.shipping_street,
        shippingCity:       order.shipping_city,
        shippingState:      order.shipping_state,
        shippingPincode:    order.shipping_pincode,
        items,
        subtotal:           order.subtotal,
        discount:           order.discount,
        couponCode:         notes.coupon_code || null,
        shippingFee:        order.shipping_fee,
        total,
        paymentStatus:      paymentType === "partial_cod" ? "Partial COD (50% paid online)" : "Paid (Razorpay)",
        paymentType,
        amountPaidOnline:   amountPaid,
        amountDueCod:       order.amount_due_cod,
        preferredCourierId: null,
      }),
    }).catch((err) => console.error("[verify-payment] notify-order error:", err));

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("[verify-payment]", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
