import { createHash } from "crypto";
import { createClient } from "@supabase/supabase-js";
import { discountFor, type Coupon } from "@/lib/checkout/discount";

// Works out what a cart costs from the database. The browser's prices are only
// ever compared with these, never charged.

export const COD_FEE = 10;
const DEFAULT_SHIPPING = 99;
const DEFAULT_FREE_THRESHOLD = 999; // same fallback as /api/store-settings
const DEFAULT_ITEM_GRAMS = 200;

export type PaymentType = "online" | "partial_cod";

/** A cart line as sent by the browser. Extra fields (label, imageUrl, giftMessage...) are kept. */
export interface CartLine {
  id: string;
  cartItemId?: string;
  name: string;
  price: number;
  quantity: number;
  hamperGroupId?: string;
  isHamperBox?: boolean;
  [extra: string]: unknown;
}

export interface Quote {
  items: CartLine[];
  subtotal: number;
  coupon: Coupon | null;
  discount: number;
  /** Shipping rate for this pincode and weight, before free shipping is applied. */
  shippingRate: number;
  freeShippingThreshold: number;
  shippingFee: number;
  codFee: number;
  total: number;
  amountNow: number;
  amountDueCod: number;
}

/** A problem the customer can fix. The message is shown to them. */
export class CartError extends Error {}

export function adminClient() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    {
      auth: { persistSession: false },
      global: { fetch: (url, options) => fetch(url, { ...options, cache: "no-store" }) },
    }
  );
}

export function isCart(value: unknown): value is CartLine[] {
  return (
    Array.isArray(value) &&
    value.length > 0 &&
    value.length <= 100 &&
    value.every(
      (i) =>
        i !== null &&
        typeof i === "object" &&
        typeof i.id === "string" &&
        Number.isInteger(i.quantity) &&
        i.quantity >= 1 &&
        i.quantity <= 100
    )
  );
}

function must<T>(result: { data: T | null; error: { message: string } | null }): T {
  if (result.error || result.data === null) {
    throw new Error(`Pricing lookup failed: ${result.error?.message ?? "no data"}`);
  }
  return result.data;
}

type ProductRow = {
  id: string; name: string; price: number; hamper_price: number | null; weight_grams: number | null;
  variant_label: string | null;
};

/** Adds the variant when the name leaves it out, so packing can tell a pink idol from a green one. */
function fullName({ name, variant_label }: ProductRow): string {
  return variant_label && !name.toLowerCase().includes(variant_label.toLowerCase())
    ? `${name} (${variant_label})`
    : name;
}

export async function quoteCart(
  items: CartLine[],
  pincode: string,
  paymentType: PaymentType,
  coupon: Coupon | null = null
): Promise<Quote> {
  const sb = adminClient();
  const idsOf = (lines: CartLine[]) => Array.from(new Set(lines.map((i) => i.id)));
  const boxIds = idsOf(items.filter((i) => i.isHamperBox));
  const productIds = idsOf(items.filter((i) => !i.isHamperBox));

  const [productRes, boxRes, settingsRes, zoneRes, rateRes] = await Promise.all([
    sb.from("products").select("id,name,price,hamper_price,weight_grams,variant_label").in("id", productIds).eq("is_visible", true),
    sb.from("hamper_boxes").select("id,name,price").in("id", boxIds).eq("is_active", true),
    sb.from("store_settings").select("key,value").in("key", ["shipping_fee", "free_shipping_threshold"]),
    sb.from("shipping_zones").select("zone_name").eq("pincode_prefix", pincode.slice(0, 2)).limit(1),
    sb.from("shipping_rates").select("zone_name,min_weight_grams,max_weight_grams,rate").order("min_weight_grams"),
  ]);

  const products = new Map((must(productRes) as ProductRow[]).map((p) => [p.id, p]));
  const boxes = new Map(
    (must(boxRes) as { id: string; name: string; price: number }[]).map((b) => [b.id, b])
  );

  // Hamper prices are only for products packed with a hamper box.
  const boxedGroups = new Set(items.filter((i) => i.isHamperBox).map((i) => i.hamperGroupId));

  const priced = items.map((item) => {
    const row = item.isHamperBox ? boxes.get(item.id) : products.get(item.id);
    if (!row) {
      throw new CartError(
        `${item.name || "An item in your cart"} is no longer available. Please remove it from your cart and try again.`
      );
    }
    const hamperPrice =
      !item.isHamperBox && item.hamperGroupId && boxedGroups.has(item.hamperGroupId)
        ? (row as ProductRow).hamper_price
        : null;
    return { ...item, name: item.isHamperBox ? row.name : fullName(row as ProductRow), price: Number(hamperPrice ?? row.price) };
  });

  const settings = new Map(
    (must(settingsRes) as { key: string; value: string }[]).map((s) => [s.key, s.value])
  );
  const flatFee = Number(settings.get("shipping_fee") || DEFAULT_SHIPPING);
  const freeShippingThreshold = Number(settings.get("free_shipping_threshold") || DEFAULT_FREE_THRESHOLD);

  const zone = (must(zoneRes) as { zone_name: string }[])[0]?.zone_name ?? "National";
  const grams = priced.reduce(
    (sum, i) => sum + (products.get(i.id)?.weight_grams ?? DEFAULT_ITEM_GRAMS) * i.quantity,
    0
  );
  const rates = must(rateRes) as {
    zone_name: string; min_weight_grams: number; max_weight_grams: number | null; rate: number;
  }[];
  const rate = rates.find(
    (r) =>
      r.zone_name === zone &&
      r.min_weight_grams <= grams &&
      (r.max_weight_grams === null || grams <= r.max_weight_grams)
  );

  const subtotal = priced.reduce((sum, i) => sum + i.price * i.quantity, 0);
  const discount = discountFor(coupon, subtotal);
  const shippingRate = Number(rate?.rate ?? flatFee);
  const shippingFee = freeShippingThreshold > 0 && subtotal - discount >= freeShippingThreshold ? 0 : shippingRate;
  const codFee = paymentType === "partial_cod" ? COD_FEE : 0;
  const total = subtotal - discount + shippingFee + codFee;
  const amountNow = paymentType === "partial_cod" ? Math.round(total / 2) : total;

  return {
    items: priced, subtotal, coupon, discount, shippingRate, freeShippingThreshold, shippingFee, codFee,
    total, amountNow, amountDueCod: total - amountNow,
  };
}

/** Ties a payment to exactly what was priced, so the cart can't be swapped after paying. */
export function cartFingerprint(items: CartLine[], pincode: string, paymentType: PaymentType): string {
  const lines = items.map((i) => [
    i.id, i.name, i.price, i.quantity, i.hamperGroupId ?? null, i.isHamperBox ?? false,
  ]);
  return createHash("sha256").update(JSON.stringify([paymentType, pincode, lines])).digest("hex");
}
