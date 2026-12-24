// Shared by the cart, the checkout page and the server, so all three show and
// charge the same discount.

export interface Coupon {
  code: string;
  type: "percentage" | "fixed";
  value: number;
}

/** Whole rupees off. Leaves at least ₹1 to pay, because Razorpay can't take ₹0. */
export function discountFor(coupon: Coupon | null, subtotal: number): number {
  if (!coupon) return 0;
  const off = coupon.type === "percentage" ? (subtotal * coupon.value) / 100 : coupon.value;
  return Math.max(0, Math.min(Math.round(off), subtotal - 1));
}
