import { adminClient } from "@/lib/checkout/pricing";
import type { Coupon } from "@/lib/checkout/discount";

/** The code can't be used. The message is shown to the customer. */
export class CouponError extends Error {}

export async function findCoupon(rawCode: string): Promise<Coupon> {
  const { data, error } = await adminClient()
    .from("coupons")
    .select("code,discount_type,discount_value,usage_limit,times_used,valid_from,valid_until")
    .eq("code", rawCode.trim().toUpperCase())
    .eq("active", true)
    .maybeSingle();
  if (error) throw new Error(`Coupon lookup failed: ${error.message}`);
  if (!data) throw new CouponError("This code is not valid.");

  const now = new Date();
  if (data.valid_from && new Date(data.valid_from) > now) throw new CouponError("This code is not yet active.");
  if (data.valid_until && new Date(data.valid_until) < now) throw new CouponError("This code has expired.");
  if (data.usage_limit !== null && data.times_used >= data.usage_limit) {
    throw new CouponError("This code has reached its usage limit.");
  }
  return { code: data.code, type: data.discount_type, value: Number(data.discount_value) };
}

/** Adds one to the coupon's use count. Retries if another order counted at the same moment. */
export async function countCouponUse(code: string): Promise<void> {
  const sb = adminClient();
  for (let attempt = 0; attempt < 5; attempt++) {
    const { data, error } = await sb.from("coupons").select("times_used").eq("code", code).maybeSingle();
    if (error) throw new Error(error.message);
    if (!data) return; // deleted since the order was paid
    const { data: updated, error: updateErr } = await sb
      .from("coupons")
      .update({ times_used: data.times_used + 1 })
      .eq("code", code)
      .eq("times_used", data.times_used)
      .select("code");
    if (updateErr) throw new Error(updateErr.message);
    if (updated.length > 0) return;
  }
  throw new Error(`Could not count a use of ${code}`);
}
