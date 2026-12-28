import type { CatalogueItem } from "@/lib/agent/catalogue";
import { createServerClient } from "@/lib/supabase/server";

export interface GuidePhoto {
  src: string;
  alt: string;
  caption: string;
  href: string;
}

/**
 * One photo from the shop for each product a guide names, in the guide's order.
 * Skips the first gallery photo, which the product card already shows, and moves one along
 * for each product, because similar products have near-identical photos in the same place.
 */
export async function guidePhotos(slugs: string[], products: CatalogueItem[]): Promise<GuidePhoto[]> {
  const chosen = slugs.flatMap((s) => products.find((p) => p.slug === s) ?? []);
  if (chosen.length === 0) return [];

  // The same source as the product page: the photo table first, then the product's own fields
  const { data, error } = await createServerClient()
    .from("product_images")
    .select("product_id,url")
    .in("product_id", chosen.map((p) => p.id))
    .order("display_order");
  if (error) console.error("[journal photos]", error.message);
  const rows = (data ?? []) as { product_id: string; url: string }[];

  const used = new Set<string>();
  return chosen.flatMap((p, i) => {
    const table = rows.filter((r) => r.product_id === p.id).map((r) => r.url);
    const gallery = table.length > 0 ? table : p.photos;
    const src = [gallery[i + 1], ...gallery.slice(1), gallery[0]].find((u) => u && !used.has(u));
    if (!src) return [];
    used.add(src);
    return [{ src, alt: `${p.name} by Dhyom`, caption: p.name, href: p.href }];
  });
}

/** Spreads the photos out: one after the introduction, then one after every second section. */
export function photoAfterSection(photos: GuidePhoto[], sectionIndex: number): GuidePhoto | undefined {
  return sectionIndex % 2 === 0 ? photos[1 + sectionIndex / 2] : undefined;
}
