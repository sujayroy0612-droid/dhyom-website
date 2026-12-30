import type { CatalogueItem } from "@/lib/agent/catalogue";
import { BASE_URL, productTitle, truncate } from "@/lib/seo";
import type { Guide } from "@/lib/traffic/guides";

export interface Pin {
  id: string;
  title: string;
  description: string;
  link: string;
  image: string;
  date: string;
}

/** Tall 2:3 image for Pinterest, made by Cloudinary from the product photo. */
export function pinImage(photo: string, headline?: string): string {
  if (!photo.includes("res.cloudinary.com") || !photo.includes("/upload/")) return photo;
  // Padded, not cropped, so no product is cut off
  const steps = ["c_pad,b_auto,w_1000,h_1500,q_auto,f_jpg"];
  // Commas, slashes, % and ? have special meaning inside a Cloudinary text layer
  const words = headline?.replace(/[,/%?#\\]/g, " ").replace(/\s+/g, " ").trim();
  if (words) {
    steps.push(
      `l_text:Georgia_76_bold_center:${encodeURIComponent(words)},co_rgb:F5EDE0,b_rgb:1A0A14,bo_40px_solid_rgb:1A0A14,w_860,c_fit`,
      "fl_layer_apply,g_south,y_90"
    );
  }
  return photo.replace("/upload/", `/upload/${steps.join("/")}/`);
}

function tracked(path: string, campaign: string): string {
  return `${BASE_URL}${path}?utm_source=pinterest&utm_medium=social&utm_campaign=${encodeURIComponent(campaign)}`;
}

/** Pinterest blocked dhyom.in on 30 December 2026 and refused the appeal, so later guides get no pins. */
const PINS_STOPPED = Date.parse("2026-12-30T00:00:00Z");

export function buildPins(guides: Guide[], products: CatalogueItem[]): Pin[] {
  const live = products.filter((p) => p.slug && p.imageUrl && p.inStock);

  const productPins = live.map((p) => ({
    id: `product-${p.id}`,
    title: truncate(
      productTitle({ name: p.name, category: p.category as never, subcategory: p.subcategorySlug, fragrance: p.fragrance }),
      100
    ),
    description: truncate(`${p.details} ₹${p.price} at dhyom.in.`.trim(), 480),
    link: tracked(p.href, "product"),
    image: pinImage(p.imageUrl),
    date: "2026-12-24T00:00:00Z",
  }));

  const guidePins = guides.flatMap((g) => {
    if (Date.parse(g.published_at ?? g.created_at) >= PINS_STOPPED) return [];
    const photos = g.content.product_slugs
      .map((slug) => live.find((p) => p.slug === slug)?.imageUrl)
      .filter((u): u is string => !!u);
    if (photos.length === 0) return [];
    return g.content.pins.map((pin, i) => ({
      id: `guide-${g.id}-${i + 1}`,
      title: truncate(pin.title, 100),
      description: truncate(pin.description, 480),
      link: tracked(`/journal/${g.slug}`, g.slug),
      image: pinImage(photos[i % photos.length], pin.headline),
      date: g.published_at ?? g.created_at,
    }));
  });

  return [...guidePins, ...productPins];
}
