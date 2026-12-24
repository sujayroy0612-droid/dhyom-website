import { NextRequest, NextResponse } from "next/server";
import { CouponError, findCoupon } from "@/lib/checkout/coupons";

// Checks a code typed in the cart. /api/create-order checks it again before charging.
export async function POST(req: NextRequest) {
  try {
    const { code } = await req.json();
    if (typeof code !== "string" || !code.trim() || code.length > 50) {
      return NextResponse.json({ error: "This code is not valid." }, { status: 400 });
    }
    return NextResponse.json({ coupon: await findCoupon(code) });
  } catch (err) {
    if (err instanceof CouponError) return NextResponse.json({ error: err.message }, { status: 404 });
    console.error("[coupon]", err);
    return NextResponse.json({ error: "Something went wrong. Please try again." }, { status: 500 });
  }
}
