import { MetadataRoute } from "next";
import { createServerClient } from "@/lib/supabase/server";
import { SHOP_NAV } from "@/lib/nav";
import { BASE_URL } from "@/lib/seo";
import { publishedGuides } from "@/lib/traffic/guides";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const supabase = createServerClient();

  const [guides, { data: hiddenCategories }, { data: hiddenCollections }, { data: products }] = await Promise.all([
    publishedGuides(),
    supabase.from("category_visibility").select("category").eq("is_visible", false),
    supabase.from("collection_visibility").select("category, subcategory").eq("is_visible", false),
    supabase
      .from("products")
      .select("slug, category, collection, subcategory, created_at")
      .eq("is_visible", true)
      .not("slug", "is", null),
  ]);

  // Static pages
  const staticRoutes: MetadataRoute.Sitemap = [
    { url: BASE_URL,                         changeFrequency: "weekly",  priority: 1.0 },
    { url: `${BASE_URL}/shop`,               changeFrequency: "daily",   priority: 0.9 },
    { url: `${BASE_URL}/build-your-hamper`,  changeFrequency: "monthly", priority: 0.7 },
    { url: `${BASE_URL}/fragrance-guide`,    changeFrequency: "monthly", priority: 0.6 },
    { url: `${BASE_URL}/about`,              changeFrequency: "monthly", priority: 0.5 },
    { url: `${BASE_URL}/contact`,            changeFrequency: "yearly",  priority: 0.3 },
  ];

  // Hidden means switched off in admin. A collection with no row there is live, as on the shop pages.
  const hidden = new Set([
    ...(hiddenCategories ?? []).map((r) => r.category),
    ...(hiddenCollections ?? []).map((r) => `${r.category}/${r.subcategory}`),
  ]);
  const nav = SHOP_NAV.filter((c) => !hidden.has(c.category)).map((c) => ({
    ...c,
    subcategories: c.subcategories.filter((s) => !hidden.has(`${c.category}/${s.slug}`)),
  }));
  const liveProducts = (products ?? [])
    .map((p) => ({ ...p, path: `${p.category}/${p.collection ?? p.subcategory ?? ""}` }))
    .filter((p) => !hidden.has(p.category) && !hidden.has(p.path));

  // Category pages, plus collection pages that have something to show.
  // The wedding page is a hamper landing page, so it counts without products.
  const stockedCollections = new Set(liveProducts.map((p) => p.path));
  stockedCollections.add("gift/wedding");
  const categoryRoutes: MetadataRoute.Sitemap = nav.flatMap((c) => {
    const collections = c.subcategories.filter((s) =>
      stockedCollections.has(`${c.category}/${s.slug}`)
    );
    if (collections.length === 0) return [];
    return [c.href, ...collections.map((s) => s.href)].map((href) => ({
      url: `${BASE_URL}${href}`,
      changeFrequency: "weekly" as const,
      priority: 0.8,
    }));
  });

  const productRoutes: MetadataRoute.Sitemap = liveProducts.map((p) => ({
    url: `${BASE_URL}/shop/${p.path}/${p.slug}`,
    lastModified: p.created_at ? new Date(p.created_at) : undefined,
    changeFrequency: "monthly" as const,
    priority: 0.7,
  }));

  // The journal is listed once it has something to read
  const guideRoutes: MetadataRoute.Sitemap = guides.map((g) => ({
    url: `${BASE_URL}/journal/${g.slug}`,
    lastModified: g.published_at ? new Date(g.published_at) : undefined,
    changeFrequency: "monthly" as const,
    priority: 0.7,
  }));
  if (guides.length > 0) {
    guideRoutes.unshift({ url: `${BASE_URL}/journal`, changeFrequency: "weekly", priority: 0.7 });
  }

  return [...staticRoutes, ...categoryRoutes, ...productRoutes, ...guideRoutes];
}
