export const dynamic = "force-dynamic";

import { cache } from "react";
import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import Link from "next/link";
import { createServerClient } from "@/lib/supabase/server";
import type { DbProduct } from "@/lib/supabase/types";
import ProductCard from "@/components/ProductCard";
import ProductActions from "@/components/ProductActions";
import ProductFacts from "@/components/ProductFacts";
import ProductGallery from "@/components/ProductGallery";
import FunnelTracker from "@/components/FunnelTracker";
import { MetaViewContent } from "@/components/MetaPixel";
import WishlistButton from "@/components/WishlistButton";
import JsonLd from "@/components/JsonLd";
import MobileStickyAddToCart from "@/components/MobileStickyAddToCart";
import {
  breadcrumbJsonLd,
  pageMetadata,
  productDescription,
  productJsonLd,
  productTitle,
  truncate,
} from "@/lib/seo";

/* ─── Display name maps ───────────────────────────────── */
const CATEGORY_NAMES: Record<string, string> = {
  candle: "Candles",
  idol: "Idols",
  bracelet: "Spiritual Bracelets",
  gift: "Gift Sets",
  "pooja-essentials": "Pooja Essentials",
};

const SUBCATEGORY_NAMES: Record<string, string> = {
  nakshatra: "Nakshatra Collection",
  mandala: "Mandala Collection",
  ganesha: "Ganesha",
  lakshmi: "Lakshmi",
  navagraha: "Navagraha Collection",
  rudraksh: "Rudraksh Mala",
  "rose-quartz": "Rose Quartz",
  diwali: "Diwali",
  rakhi: "Rakhi",
  chhath: "Chhath Puja",
  "ganesh-chaturthi": "Ganesh Chaturthi",
  dussehra: "Dussehra",
  corporate: "Corporate Gifting",
  wedding: "Wedding",
  "incense-sticks": "Incense Sticks",
  "incense-cones": "Incense Cones",
  "ghee-batti": "Ghee Batti",
  camphor: "Camphor",
};

/* ─── UUID detector ──────────────────────────────────── */
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/* ─── Helpers ─────────────────────────────────────────── */
function buildCardLabel(p: DbProduct): string {
  const first = p.collection
    ? p.collection.charAt(0).toUpperCase() + p.collection.slice(1)
    : p.type.charAt(0).toUpperCase() + p.type.slice(1);
  return [first, p.fragrance ?? null].filter(Boolean).join(" · ");
}

function buildDetailLabel(p: DbProduct): string {
  if (p.collection) {
    const col = p.collection.charAt(0).toUpperCase() + p.collection.slice(1);
    return [col + " Collection", p.fragrance].filter(Boolean).join(" · ");
  }
  if (p.subcategory) {
    const sub = p.subcategory
      .split("-")
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
      .join(" ");
    return [sub, p.fragrance].filter(Boolean).join(" · ");
  }
  const type = p.type.charAt(0).toUpperCase() + p.type.slice(1);
  return [type, p.fragrance].filter(Boolean).join(" · ");
}

function getSubcategorySlug(p: DbProduct): string {
  return p.collection ?? p.subcategory ?? "";
}

/* ─── Page ────────────────────────────────────────────── */
interface PageProps {
  params: { category: string; subcategory: string; slug: string };
}

const PRODUCT_COLS =
  "id,slug,name,type,subcategory,collection,fragrance,price,description,short_description,bullet_points,image_url,image_urls,category,stock,is_visible,created_at,variant_group,variant_label";

// Shared by generateMetadata and the page, so each visit reads the product once
const getProduct = cache((slug: string) =>
  createServerClient().from("products").select(PRODUCT_COLS).eq("slug", slug).single()
);

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { category, subcategory, slug } = params;
  if (UUID_RE.test(slug)) return {};

  const [{ data }, { data: custom }] = await Promise.all([
    getProduct(slug),
    createServerClient()
      .from("products")
      .select("meta_title,meta_description")
      .eq("slug", slug)
      .single(),
  ]);
  const product = data as DbProduct | null;
  if (!product || !product.is_visible || product.category !== category) return {};

  // Text typed into the admin's Meta Title / Meta Description fields always wins
  return pageMetadata(
    {
      title: custom?.meta_title?.trim() || productTitle(product),
      description: custom?.meta_description?.trim() || truncate(productDescription(product)),
    },
    `/shop/${category}/${getSubcategorySlug(product) || subcategory}/${slug}`,
    product.image_url ? [product.image_url] : undefined
  );
}

export default async function ProductDetailPage({ params }: PageProps) {
  const { category, subcategory, slug } = params;

  const supabase = createServerClient();

  // ── UUID redirect: old links like /shop/candle/mandala/{uuid} → 301 to slug URL ──
  if (UUID_RE.test(slug)) {
    const { data: byId } = await supabase
      .from("products")
      .select("slug, category, collection, subcategory")
      .eq("id", slug)
      .single();

    if (byId?.slug) {
      const subcat = (byId.collection ?? byId.subcategory) || subcategory;
      permanentRedirect(`/shop/${byId.category}/${subcat}/${byId.slug}`);
    }
    notFound();
  }

  // ── Normal slug lookup ──
  const [productRes, catVisRes, collVisRes] = await Promise.all([
    getProduct(slug),
    supabase
      .from("category_visibility")
      .select("is_visible")
      .eq("category", category)
      .single(),
    supabase
      .from("collection_visibility")
      .select("is_visible")
      .eq("category", category)
      .eq("subcategory", subcategory)
      .single(),
  ]);

  if (productRes.error || !productRes.data) notFound();

  const product = productRes.data as DbProduct;

  // Re-fetch product_images using actual UUID now that we have the product
  const { data: productImgData } = await supabase
    .from("product_images")
    .select("url, display_order, is_primary")
    .eq("product_id", product.id)
    .order("display_order");

  const productImgs = (productImgData ?? []) as { url: string; display_order: number; is_primary: boolean }[];

  // Build gallery images
  const galleryImages: string[] = productImgs.length > 0
    ? productImgs.map(i => i.url)
    : [product.image_url, ...(product.image_urls ?? [])].filter((u): u is string => !!u);

  if (product.category !== category) notFound();
  if (!product.is_visible) notFound();
  if (catVisRes.data?.is_visible === false) notFound();
  if (collVisRes.data?.is_visible === false) notFound();

  // Fetch variant siblings (same variant_group, different product)
  const variants: { slug: string; label: string; isCurrent: boolean }[] = [];
  if (product.variant_group) {
    const { data: variantData } = await supabase
      .from("products")
      .select("slug,variant_label,category,subcategory,collection")
      .eq("variant_group", product.variant_group)
      .eq("is_visible", true)
      .order("created_at");
    for (const v of variantData ?? []) {
      if (v.slug) {
        variants.push({ slug: v.slug, label: v.variant_label ?? v.slug, isCurrent: v.slug === slug });
      }
    }
  }

  // Fetch related products
  const relatedRes = await supabase
    .from("products")
    .select(PRODUCT_COLS)
    .eq("category", category)
    .eq("is_visible", true)
    .neq("id", product.id)
    .limit(3);

  const related = (relatedRes.data ?? []) as DbProduct[];

  const categoryName = CATEGORY_NAMES[category] ?? category;
  const subcategoryName = SUBCATEGORY_NAMES[subcategory] ?? subcategory;
  const detailLabel = buildDetailLabel(product);
  const inStock = product.stock > 0;
  const productPath = `/shop/${category}/${getSubcategorySlug(product) || subcategory}/${slug}`;

  return (
    <div className="min-h-screen bg-black-plum">
      <JsonLd data={productJsonLd(product, galleryImages, productPath)} />
      <JsonLd
        data={breadcrumbJsonLd([
          { name: "Shop", path: "/shop" },
          { name: categoryName, path: `/shop/${category}` },
          { name: subcategoryName, path: `/shop/${category}/${subcategory}` },
          { name: product.name, path: productPath },
        ])}
      />
      <FunnelTracker productId={product.id} />
      <MetaViewContent productId={product.id} price={product.price} />

      {/* ══ PRODUCT DETAIL ══════════════════════════════════ */}
      <section className="pt-20">
        <div className="max-w-6xl mx-auto px-6 py-14 lg:py-20">

          {/* Breadcrumb */}
          <nav aria-label="Breadcrumb" className="mb-10">
            <ol className="flex items-center gap-2 flex-wrap list-none m-0 p-0">
              <li>
                <Link
                  href="/shop"
                  className="font-display text-xs tracking-[0.2em] uppercase text-[rgba(245,237,224,0.50)] hover:text-[rgba(245,237,224,0.75)] transition-colors duration-200"
                >
                  Shop
                </Link>
              </li>
              <li aria-hidden="true" className="text-[rgba(196,163,115,0.38)] text-xs">›</li>
              <li>
                <Link
                  href={`/shop/${category}`}
                  className="font-display text-xs tracking-[0.2em] uppercase text-[rgba(245,237,224,0.50)] hover:text-[rgba(245,237,224,0.75)] transition-colors duration-200"
                >
                  {categoryName}
                </Link>
              </li>
              <li aria-hidden="true" className="text-[rgba(196,163,115,0.38)] text-xs">›</li>
              <li>
                <Link
                  href={`/shop/${category}/${subcategory}`}
                  className="font-display text-xs tracking-[0.2em] uppercase text-[rgba(245,237,224,0.50)] hover:text-[rgba(245,237,224,0.75)] transition-colors duration-200"
                >
                  {subcategoryName}
                </Link>
              </li>
              <li aria-hidden="true" className="text-[rgba(196,163,115,0.38)] text-xs">›</li>
              <li>
                <span className="font-display text-xs tracking-[0.2em] uppercase text-brass" aria-current="page">
                  {product.name}
                </span>
              </li>
            </ol>
          </nav>

          {/* Two-column layout */}
          <div className="flex flex-col lg:flex-row gap-12 lg:gap-20 items-start">

            {/* ── Left: image gallery ── */}
            <div className="w-full lg:w-1/2 flex-shrink-0">
              <ProductGallery
                images={galleryImages}
                alt={product.name}
              />
            </div>

            {/* ── Right: product info ── */}
            <div className="w-full lg:w-1/2 flex flex-col gap-7">

              {detailLabel && (
                <p className="font-display text-xs tracking-[0.24em] uppercase text-[rgba(196,163,115,0.62)]">
                  {detailLabel}
                </p>
              )}

              <div className="flex items-start gap-4">
                <h1
                  className="font-display text-ivory leading-tight flex-1"
                  style={{
                    fontSize: "clamp(1.7rem, 3.5vw, 2.6rem)",
                    letterSpacing: "0.05em",
                    lineHeight: 1.1,
                  }}
                >
                  {product.name}
                </h1>
                <WishlistButton productId={product.id} className="mt-1 flex-shrink-0" />
              </div>

              <div className="w-10 h-px bg-[rgba(196,163,115,0.30)]" />

              <p
                className="font-display text-brass"
                style={{ fontSize: "1.5rem", letterSpacing: "0.04em" }}
              >
                ₹{product.price.toLocaleString("en-IN")}
              </p>

              {/* Variant swatches */}
              {variants.length > 1 && (
                <div className="flex flex-col gap-2">
                  <p className="font-display text-xs tracking-[0.20em] uppercase text-[rgba(196,163,115,0.60)]">
                    Colour
                  </p>
                  <div className="flex items-center gap-2 flex-wrap">
                    {variants.map((v) => (
                      <Link
                        key={v.slug}
                        href={`/shop/${category}/${subcategory}/${v.slug}`}
                        className={[
                          "px-4 py-2 font-display text-xs tracking-[0.18em] uppercase transition-colors duration-200",
                          v.isCurrent
                            ? "border border-brass text-brass bg-[rgba(196,163,115,0.08)]"
                            : "border border-[rgba(196,163,115,0.22)] text-[rgba(245,237,224,0.45)] hover:border-[rgba(196,163,115,0.55)] hover:text-ivory",
                        ].join(" ")}
                      >
                        {v.label}
                      </Link>
                    ))}
                  </div>
                </div>
              )}

              {product.description && (
                <p className="font-display text-[rgba(245,237,224,0.72)] text-base leading-relaxed" style={{ letterSpacing: "0.02em" }}>
                  {product.description}
                </p>
              )}

              {product.short_description && (
                <p className="font-body font-light italic text-[rgba(245,237,224,0.50)] text-base leading-[1.9]">
                  {product.short_description}
                </p>
              )}

              {(() => {
                const bullets = product.bullet_points?.split("\n").map(s => s.trim()).filter(Boolean) ?? [];
                return bullets.length > 0 ? (
                  <ul className="flex flex-col gap-2.5">
                    {bullets.map((b, i) => (
                      <li key={i} className="flex items-start gap-3">
                        <span className="w-1.5 h-1.5 rounded-full bg-brass mt-[0.45rem] flex-shrink-0" />
                        <span className="font-body font-light text-[rgba(245,237,224,0.65)] text-[0.95rem] leading-[1.75]">{b}</span>
                      </li>
                    ))}
                  </ul>
                ) : null;
              })()}

              <div className="w-full h-px bg-[rgba(196,163,115,0.10)]" />

              <div id="product-actions-sentinel">
                <ProductActions
                  productId={product.id}
                  productName={product.name}
                  price={product.price}
                  inStock={inStock}
                  label={detailLabel}
                  imageUrl={product.image_url || ""}
                  category={product.category}
                  subcategorySlug={getSubcategorySlug(product)}
                />
              </div>

            </div>
          </div>
        </div>
      </section>

      <ProductFacts product={product} />

      {/* ══ YOU MAY ALSO LIKE ═══════════════════════════════ */}
      {related.length > 0 && (
        <section className="border-t border-[rgba(196,163,115,0.10)] py-20 px-6">
          <div className="max-w-6xl mx-auto">

            <div className="text-center mb-12">
              <p className="font-display text-xs tracking-[0.28em] uppercase text-[rgba(196,163,115,0.55)] mb-3">
                From the same collection
              </p>
              <h2
                className="font-display text-ivory"
                style={{ fontSize: "clamp(1.3rem, 2.5vw, 1.9rem)", letterSpacing: "0.05em" }}
              >
                You May Also Like
              </h2>
              <div className="mt-4 mx-auto w-8 h-px bg-[rgba(196,163,115,0.28)]" />
            </div>

            <div className="relative">
              <div
                className="scroll-strip flex gap-5 overflow-x-auto pb-4 -mx-6 px-6"
                style={{ scrollbarWidth: "none" }}
              >
                {related.map((p) => (
                  <div key={p.id} className="flex-shrink-0 w-64 md:w-72">
                    <ProductCard
                      id={p.id}
                      slug={p.slug}
                      name={p.name}
                      category={p.category}
                      subcategorySlug={getSubcategorySlug(p)}
                      label={buildCardLabel(p)}
                      price={p.price}
                      description={p.description || undefined}
                      imageUrl={p.image_url || undefined}
                    />
                  </div>
                ))}
              </div>
              <div
                aria-hidden="true"
                className="pointer-events-none absolute top-0 right-0 w-12 h-full bg-gradient-to-l from-black-plum to-transparent md:hidden"
              />
            </div>

          </div>
        </section>
      )}

      <MobileStickyAddToCart
        productId={product.id}
        productName={product.name}
        price={product.price}
        inStock={inStock}
        label={detailLabel}
        imageUrl={product.image_url || ""}
        category={product.category}
        subcategorySlug={getSubcategorySlug(product)}
      />
    </div>
  );
}
