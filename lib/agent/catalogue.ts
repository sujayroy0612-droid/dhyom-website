import { createClient } from "@supabase/supabase-js";
import { createServerClient } from "@/lib/supabase/server";
import type { DbProduct } from "@/lib/supabase/types";
import type { AgentProduct } from "@/lib/agent/events";

const DEFAULT_FREE_SHIPPING = 1500;
export const MAX_QUANTITY = 10; // same limit as the cart

export type CatalogueItem = AgentProduct & {
  fragrance: string | null;
  mrp: number | null;
  slug: string | null;
  details: string;
  photos: string[];
};

export interface Catalogue {
  products: CatalogueItem[];
  freeShippingFrom: number;
}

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

function titleCase(s: string): string {
  return s.split("-").map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(" ");
}

function toItem(p: DbProduct): CatalogueItem {
  const sub = p.collection ?? p.subcategory ?? "";
  return {
    id: p.id,
    name: p.variant_label && !p.name.toLowerCase().includes(p.variant_label.toLowerCase())
      ? `${p.name} (${p.variant_label})`
      : p.name,
    price: Number(p.price),
    mrp: p.mrp === null ? null : Number(p.mrp),
    label: [titleCase(sub || p.type), p.fragrance].filter(Boolean).join(" · "),
    category: p.category,
    subcategorySlug: sub,
    imageUrl: p.image_url || p.image_urls?.[0] || "",
    href: `/shop/${p.category}/${sub}/${p.slug ?? p.id}`,
    inStock: p.stock > 0,
    fragrance: p.fragrance,
    slug: p.slug,
    details: (p.short_description || p.description || "").slice(0, 300),
    photos: [p.image_url, ...(p.image_urls ?? [])].filter((u): u is string => !!u),
  };
}

/** Live products a visitor can actually open on the site, plus the free-shipping limit. */
export async function loadCatalogue(): Promise<Catalogue> {
  const sb = createServerClient();
  const [products, categories, collections, settings] = await Promise.all([
    sb
      .from("products")
      .select(
        "id,slug,name,category,type,subcategory,collection,fragrance,price,mrp,stock," +
          "description,short_description,image_url,image_urls,variant_label"
      )
      .eq("is_visible", true)
      .order("created_at"),
    sb.from("category_visibility").select("category").eq("is_visible", false),
    sb.from("collection_visibility").select("category,subcategory").eq("is_visible", false),
    adminClient().from("store_settings").select("value").eq("key", "free_shipping_threshold").maybeSingle(),
  ]);
  if (products.error) throw new Error(`Could not load products: ${products.error.message}`);

  const hiddenCategories = new Set((categories.data ?? []).map((r) => r.category));
  const hiddenCollections = new Set(
    (collections.data ?? []).map((r) => `${r.category}/${r.subcategory}`)
  );

  return {
    products: (products.data as unknown as DbProduct[])
      .map(toItem)
      .filter(
        (p) =>
          !hiddenCategories.has(p.category) &&
          !hiddenCollections.has(`${p.category}/${p.subcategorySlug}`)
      ),
    freeShippingFrom: Number(settings.data?.value ?? DEFAULT_FREE_SHIPPING),
  };
}
