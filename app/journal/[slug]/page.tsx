export const dynamic = "force-dynamic";

import { cache, Fragment } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import GuideFigure from "@/components/GuideFigure";
import JsonLd from "@/components/JsonLd";
import PolicyLayout from "@/components/PolicyLayout";
import ProductCard from "@/components/ProductCard";
import { loadCatalogue } from "@/lib/agent/catalogue";
import { BASE_URL, breadcrumbJsonLd, pageMetadata, truncate } from "@/lib/seo";
import { paragraphs, publishedGuide, type Guide } from "@/lib/traffic/guides";
import { guidePhotos, photoAfterSection } from "@/lib/traffic/photos";

interface PageProps {
  params: { slug: string };
}

const getGuide = cache(publishedGuide);

// Shared by generateMetadata and the page, so each visit loads the products once
const getProductsAndPhotos = cache(async (slug: string) => {
  const slugs = (await getGuide(slug))?.content.product_slugs ?? [];
  try {
    const { products } = await loadCatalogue();
    return {
      products: slugs.flatMap((s) => products.find((p) => p.slug === s) ?? []),
      photos: await guidePhotos(slugs, products),
    };
  } catch {
    return { products: [], photos: [] }; // the guide still reads well without them
  }
});

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const guide = await getGuide(params.slug);
  if (!guide) return {};
  const { photos } = await getProductsAndPhotos(params.slug);
  return pageMetadata(
    { title: guide.title, description: truncate(guide.content.meta_description) },
    `/journal/${guide.slug}`,
    photos.map((p) => p.src)
  );
}

function articleJsonLd(guide: Guide, images: string[]) {
  return {
    "@context": "https://schema.org",
    "@type": "Article",
    headline: guide.title,
    description: guide.content.meta_description,
    datePublished: guide.published_at,
    ...(images.length ? { image: images } : {}),
    mainEntityOfPage: `${BASE_URL}/journal/${guide.slug}`,
    author: { "@id": `${BASE_URL}/#organization` },
    publisher: { "@type": "Organization", "@id": `${BASE_URL}/#organization`, name: "Dhyom", url: BASE_URL },
  };
}

function Body({ text }: { text: string }) {
  return (
    <>
      {paragraphs(text).map((p, i) => (
        <p key={i} className="font-body font-light text-[rgba(245,237,224,0.78)] text-lg leading-[1.8]">{p}</p>
      ))}
    </>
  );
}

const H2 = "font-display text-ivory text-xl leading-snug";

export default async function GuidePage({ params }: PageProps) {
  const guide = await getGuide(params.slug);
  if (!guide) notFound();

  const { intro, sections, faq, sources } = guide.content;
  const { products, photos } = await getProductsAndPhotos(params.slug);

  return (
    <PolicyLayout eyebrow="Journal" title={guide.title}>
      <JsonLd data={articleJsonLd(guide, photos.map((p) => p.src))} />
      <JsonLd
        data={breadcrumbJsonLd([
          { name: "Journal", path: "/journal" },
          { name: guide.title, path: `/journal/${guide.slug}` },
        ])}
      />
      <Body text={intro} />
      {photos[0] && <GuideFigure photo={photos[0]} priority />}
      {sections.map((s, i) => {
        const photo = photoAfterSection(photos, i);
        return (
          <Fragment key={s.heading}>
            <section className="flex flex-col gap-4">
              <h2 className={H2}>{s.heading}</h2>
              <Body text={s.body} />
            </section>
            {photo && <GuideFigure photo={photo} />}
          </Fragment>
        );
      })}

      {products.length > 0 && (
        <section className="flex flex-col gap-5">
          <h2 className={H2}>From Dhyom</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
            {products.map((p) => (
              <ProductCard
                key={p.id}
                id={p.id}
                slug={p.slug}
                name={p.name}
                category={p.category}
                subcategorySlug={p.subcategorySlug}
                label={p.label}
                price={p.price}
                imageUrl={p.imageUrl || undefined}
              />
            ))}
          </div>
        </section>
      )}

      {faq.length > 0 && (
        <section className="flex flex-col gap-6">
          <h2 className={H2}>Common questions</h2>
          {faq.map((f) => (
            <div key={f.question} className="flex flex-col gap-2">
              <h3 className="font-display text-brass text-base leading-snug">{f.question}</h3>
              <Body text={f.answer} />
            </div>
          ))}
        </section>
      )}

      {sources.length > 0 && (
        <section className="flex flex-col gap-2 border-t border-[rgba(196,163,115,0.14)] pt-8">
          <h2 className="font-display text-[0.62rem] tracking-[0.22em] uppercase text-[rgba(196,163,115,0.60)]">Sources</h2>
          <ul className="flex flex-col gap-1">
            {sources.map((s) => (
              <li key={s.url}>
                <a href={s.url} rel="noopener nofollow" target="_blank" className="font-body text-sm text-[rgba(245,237,224,0.55)] underline hover:text-ivory">
                  {s.title}
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}
    </PolicyLayout>
  );
}
