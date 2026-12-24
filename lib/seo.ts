import type { Metadata } from "next";
import type { DbProduct } from "@/lib/supabase/types";

export const BASE_URL = "https://www.dhyom.in";
export const SITE_NAME = "Dhyom";

interface SeoText {
  title: string;
  description: string;
}

/* ─── Category + collection copy ──────────────────────── */
export const CATEGORY_SEO: Record<string, SeoText> = {
  candle: {
    title: "Scented Candles in Jars and Tins",
    description:
      "Scented candles in sandalwood, lavender, vanilla, coffee and citrus. Choose the Nakshatra glass jar or the Mandala travel tin.",
  },
  idol: {
    title: "God Idols for Home and Pooja",
    description:
      "Ganesha idols for the home mandir, pooja corner or as a housewarming gift.",
  },
  bracelet: {
    title: "Navagraha Gemstone Bracelets by Birth Date",
    description:
      "Nine gemstone bracelets, each linked to a ruling planet. Find yours through your Mulank, the number of your birth day.",
  },
  gift: {
    title: "Pooja and Festive Gift Sets",
    description:
      "Gift boxes and hampers of candles, incense and pooja décor for weddings, Diwali and Indian festivals.",
  },
  "pooja-essentials": {
    title: "Pooja Essentials and Incense",
    description:
      "Hand-rolled incense sticks and essentials for daily pooja, in sandalwood and lavender.",
  },
};

export const SUBCATEGORY_SEO: Record<string, SeoText> = {
  nakshatra: {
    title: "Nakshatra Scented Jar Candles",
    description:
      "Scented candles in constellation-etched glass jars. Sandalwood, lavender, vanilla, coffee and citrus.",
  },
  mandala: {
    title: "Mandala Scented Tin Candles",
    description:
      "Scented candles in portable travel tins. Sandalwood, lavender, coffee and citrus.",
  },
  ganesha: {
    title: "Ganesha Idols for Home",
    description:
      "Ganesha idols for the home mandir, entrance or pooja corner, and for gifting at new beginnings.",
  },
  lakshmi: {
    title: "Lakshmi Idols for Home",
    description: "Lakshmi idols for the home mandir and pooja corner.",
  },
  navagraha: {
    title: "Navagraha Bracelets: Nine Planet Gemstones",
    description:
      "Nine gemstone bracelets for the nine Grahas, from red garnet for Surya to carnelian for Mangal.",
  },
  diwali: {
    title: "Diwali Gift Boxes",
    description: "Diwali gift boxes of light and fragrance for family, friends and teams.",
  },
  rakhi: {
    title: "Rakhi Gift Sets",
    description: "Raksha Bandhan gift sets of fragrance and pooja décor.",
  },
  chhath: {
    title: "Chhath Puja Gift Sets",
    description: "Sacred items gathered for Chhath Puja.",
  },
  "ganesh-chaturthi": {
    title: "Ganesh Chaturthi Gift Sets",
    description: "Gift sets for welcoming Ganesha home at Ganesh Chaturthi.",
  },
  dussehra: {
    title: "Dussehra Gift Sets",
    description: "Gift sets of fragrance and pooja décor for Dussehra.",
  },
  corporate: {
    title: "Corporate Gift Sets",
    description: "Corporate gift sets rooted in Indian tradition, for teams and clients.",
  },
  wedding: {
    title: "Wedding Gift Hampers",
    description: "Wedding gift hampers for the couple, the family and every guest.",
  },
  "incense-sticks": {
    title: "Incense Sticks (Agarbatti)",
    description:
      "Hand-rolled incense sticks in sandalwood and lavender, slow to burn, for daily pooja and quiet evenings.",
  },
  "incense-cones": {
    title: "Incense Cones (Dhoop)",
    description: "Incense cones for the pooja corner.",
  },
  "ghee-batti": {
    title: "Ghee Batti for Diya",
    description: "Ghee batti for the daily diya and aarti.",
  },
  camphor: {
    title: "Camphor for Aarti",
    description: "Camphor for the aarti flame.",
  },
};

/* ─── Text helpers ────────────────────────────────────── */
export function withBrand(title: string): string {
  return /dhyom/i.test(title) ? title : `${title} | ${SITE_NAME}`;
}

function clean(text: string | null | undefined): string {
  return (text ?? "").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
}

/** Shorten to a whole word, so search results never cut mid-word. */
export function truncate(text: string, max = 158): string {
  if (text.length <= max) return text;
  const cut = text.slice(0, max - 1);
  const lastSpace = cut.lastIndexOf(" ");
  return `${cut.slice(0, lastSpace > 0 ? lastSpace : cut.length).replace(/[\s,;:.—-]+$/, "")}…`;
}

function joinUnique(parts: (string | null | undefined)[]): string {
  const seen: string[] = [];
  for (const part of parts.map(clean)) {
    if (part && !seen.some((s) => s.includes(part))) seen.push(part);
  }
  return seen.join(" ");
}

/* ─── Product copy ────────────────────────────────────── */
type NamedProduct = Pick<DbProduct, "name" | "category" | "subcategory" | "fragrance"> & {
  variant_label?: string | null;
};

/** Product name plus the plain words shoppers search for. */
export function productTitle(p: NamedProduct): string {
  let title = clean(p.name);
  if (p.category === "idol" && !/\bhome\b/i.test(title)) {
    title = title.replace(/\bidol\b/i, "$& for Home and Pooja");
  }
  const variant = clean(p.variant_label) || clean(p.fragrance);
  if (variant && !title.toLowerCase().includes(variant.toLowerCase())) {
    title += ` - ${variant}`;
  }
  const lower = title.toLowerCase();
  if (p.subcategory === "incense-sticks" && !lower.includes("agarbatti")) title += " (Agarbatti)";
  if (p.category === "candle" && !lower.includes("scented")) title += " - Scented Candle";
  if (p.subcategory === "navagraha" && !lower.includes("navagraha")) title += " - Navagraha Gemstone";
  return title;
}

type DescribedProduct = Pick<DbProduct, "description" | "short_description" | "bullet_points">;

export function productDescription(p: DescribedProduct): string {
  const bullets = (p.bullet_points ?? "")
    .split("\n")
    .map(clean)
    .filter(Boolean)
    .map((b) => (/[.!?]$/.test(b) ? b : `${b}.`))
    .join(" ");
  return joinUnique([p.description, p.short_description, bullets]);
}

export function pageMetadata(
  text: SeoText,
  path: string,
  images?: string[]
): Metadata {
  const title = withBrand(text.title);
  const url = `${BASE_URL}${path}`;
  return {
    title,
    description: text.description,
    alternates: { canonical: url },
    openGraph: {
      title,
      description: text.description,
      url,
      siteName: SITE_NAME,
      locale: "en_IN",
      type: "website",
      ...(images?.length ? { images } : {}),
    },
  };
}

/* ─── Structured data (schema.org) ────────────────────── */
export function organizationJsonLd() {
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Organization",
        "@id": `${BASE_URL}/#organization`,
        name: SITE_NAME,
        url: BASE_URL,
        description:
          "Indian brand of incense, scented candles, idols and gemstone bracelets for the home and pooja.",
        address: {
          "@type": "PostalAddress",
          addressLocality: "Patna",
          addressRegion: "Bihar",
          addressCountry: "IN",
        },
        sameAs: ["https://www.instagram.com/dhyom.in/"],
      },
      {
        "@type": "WebSite",
        "@id": `${BASE_URL}/#website`,
        name: SITE_NAME,
        url: BASE_URL,
        publisher: { "@id": `${BASE_URL}/#organization` },
      },
    ],
  };
}

export function breadcrumbJsonLd(items: { name: string; path: string }[]) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: item.name,
      item: `${BASE_URL}${item.path}`,
    })),
  };
}

export function productJsonLd(product: DbProduct, images: string[], path: string) {
  const description = productDescription(product);
  return {
    "@context": "https://schema.org",
    "@type": "Product",
    name: product.name,
    ...(description ? { description } : {}),
    ...(images.length ? { image: images } : {}),
    // Same id as the Google product feed, so Google can match the two
    sku: product.id,
    brand: { "@type": "Brand", name: SITE_NAME },
    offers: {
      "@type": "Offer",
      url: `${BASE_URL}${path}`,
      priceCurrency: "INR",
      price: product.price,
      availability:
        product.stock > 0 ? "https://schema.org/InStock" : "https://schema.org/OutOfStock",
      itemCondition: "https://schema.org/NewCondition",
      hasMerchantReturnPolicy: {
        "@type": "MerchantReturnPolicy",
        applicableCountry: "IN",
        returnPolicyCategory: "https://schema.org/MerchantReturnFiniteReturnWindow",
        merchantReturnDays: 7,
        returnMethod: "https://schema.org/ReturnByMail",
        returnFees: "https://schema.org/ReturnFeesCustomerResponsibility",
        merchantReturnLink: `${BASE_URL}/return-refund-policy`,
      },
      seller: { "@id": `${BASE_URL}/#organization` },
    },
  };
}
