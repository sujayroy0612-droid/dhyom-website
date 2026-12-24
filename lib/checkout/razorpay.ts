import { createHmac, timingSafeEqual } from "crypto";

export interface RazorpayOrder {
  id: string;
  amount: number; // paise
  currency: string;
  receipt: string | null;
  /** Written by our server when the order is created. Customers can't change them. */
  notes: Record<string, string>;
}

function authHeader(): string {
  const pair = `${process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID!}:${process.env.RAZORPAY_KEY_SECRET!}`;
  return `Basic ${Buffer.from(pair).toString("base64")}`;
}

export async function createRazorpayOrder(
  amountInr: number,
  receipt: string,
  notes: Record<string, string>
): Promise<RazorpayOrder> {
  const res = await fetch("https://api.razorpay.com/v1/orders", {
    method: "POST",
    headers: { Authorization: authHeader(), "Content-Type": "application/json" },
    body: JSON.stringify({ amount: Math.round(amountInr * 100), currency: "INR", receipt, notes }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(`Razorpay ${res.status}: ${data.error?.description ?? "order creation failed"}`);
  return data;
}

export async function fetchRazorpayOrder(id: string): Promise<RazorpayOrder> {
  const res = await fetch(`https://api.razorpay.com/v1/orders/${encodeURIComponent(id)}`, {
    headers: { Authorization: authHeader() },
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`Razorpay ${res.status}: could not fetch order`);
  return res.json();
}

/** Razorpay signs order_id|payment_id with the key secret when a payment succeeds. */
export function isPaymentSignatureValid(orderId: string, paymentId: string, signature: string): boolean {
  const expected = createHmac("sha256", process.env.RAZORPAY_KEY_SECRET!)
    .update(`${orderId}|${paymentId}`)
    .digest();
  const given = Buffer.from(signature, "hex");
  return given.length === expected.length && timingSafeEqual(given, expected);
}
