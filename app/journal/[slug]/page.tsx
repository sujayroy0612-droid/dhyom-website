export const dynamic = "force-dynamic";

import { cache } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import JsonLd from "@/components/JsonLd";
import PolicyLayout from "@/components/PolicyLayout";
import ProductCard from "@/components/ProductCard";
import { loadCatalogue } from "@/lib/agent/catalogue";
import { BASE_URL, breadcrumbJsonLd, pageMetadata, truncate } from "@/lib/seo";
import { paragraphs, publishedGuide, type Guide } from "@/lib/traffic/guides";

interface PageProps {
  params: { slug: string };
}

const getGuide = cache(publishedGuide);

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const guide = await getGuide(params.slug);
  if (!guide) return {};
  return pageMetadata(
    { title: guide.title, description: truncate(guide.content.meta_description) },
    `/journal/${guide.slug}`
  );
}

function articleJsonLd(guide: Guide) {
  return {
    "@context": "https://schema.org",
    "@type": "Article",
    headline: guide.title,
    description: guide.content.meta_description,
    datePublished: guide.published_at,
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

  const { intro, sections, faq, product_slugs, sources } = guide.content;
  const catalogue = await loadCatalogue().catch(() => ({ products: [] }));
  const products = product_slugs.flatMap((s) => catalogue.products.find((p) => p.slug === s) ?? []);

  return (
    <PolicyLayout eyebrow="Journal" title={guide.title}>
      <JsonLd data={articleJsonLd(guide)} />
      <JsonLd
        data={breadcrumbJsonLd([
          { name: "Journal", path: "/journal" },
          { name: guide.title, path: `/journal/${guide.slug}` },
        ])}
      />
      <Body text={intro} />
      {sections.map((s) => (
        <section key={s.heading} className="flex flex-col gap-4">
          <h2 className={H2}>{s.heading}</h2>
          <Body text={s.body} />
        </section>
      ))}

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
