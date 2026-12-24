export const dynamic = "force-dynamic";

import Link from "next/link";
import PolicyLayout from "@/components/PolicyLayout";
import { pageMetadata } from "@/lib/seo";
import { publishedGuides } from "@/lib/traffic/guides";

export const metadata = pageMetadata(
  {
    title: "Journal: Pooja, Fragrance and Gifting Guides",
    description: "Simple guides to incense, candles, idols, gemstone bracelets and gifting for the Indian home.",
  },
  "/journal"
);

export default async function JournalPage() {
  const guides = await publishedGuides();
  return (
    <PolicyLayout eyebrow="Journal" title="Guides for the Sacred Home">
      {guides.length === 0 && (
        <p className="font-body font-light italic text-[rgba(245,237,224,0.55)] text-center">The first guide is on its way.</p>
      )}
      {guides.map((g) => (
        <Link
          key={g.id}
          href={`/journal/${g.slug}`}
          className="group flex flex-col gap-3 border-b border-[rgba(196,163,115,0.14)] pb-8"
        >
          <h2 className="font-display text-ivory group-hover:text-brass transition-colors duration-200 text-xl leading-snug">{g.title}</h2>
          <p className="font-body font-light text-[rgba(245,237,224,0.65)] leading-relaxed">{g.content.meta_description}</p>
        </Link>
      ))}
    </PolicyLayout>
  );
}
