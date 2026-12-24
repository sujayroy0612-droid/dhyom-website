import { NextResponse } from "next/server";
import { loadCatalogue } from "@/lib/agent/catalogue";
import { BASE_URL } from "@/lib/seo";
import { escapeHtml, publishedGuides } from "@/lib/traffic/guides";
import { buildPins } from "@/lib/traffic/pins";

export const dynamic = "force-dynamic";

/** RSS that Pinterest reads daily to publish pins (Settings > Bulk create Pins > Auto-publish). */
export async function GET() {
  let pins;
  try {
    const [guides, { products }] = await Promise.all([publishedGuides(), loadCatalogue()]);
    pins = buildPins(guides, products);
  } catch (err) {
    console.error("[pinterest feed]", err);
    return new NextResponse("Feed unavailable", { status: 500 });
  }

  const items = pins.map(
    (p) => `    <item>
      <title>${escapeHtml(p.title)}</title>
      <description>${escapeHtml(p.description)}</description>
      <link>${escapeHtml(p.link)}</link>
      <guid isPermaLink="false">${escapeHtml(p.id)}</guid>
      <pubDate>${new Date(p.date).toUTCString()}</pubDate>
      <enclosure url="${escapeHtml(p.image)}" type="image/jpeg" length="0"/>
    </item>`
  );
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0">
  <channel>
    <title>Dhyom</title>
    <link>${BASE_URL}</link>
    <description>Incense, candles, idols and gifting for the Indian home</description>
${items.join("\n")}
  </channel>
</rss>
`;
  return new NextResponse(xml, {
    headers: {
      "Content-Type": "application/rss+xml; charset=utf-8",
      "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=600",
    },
  });
}
