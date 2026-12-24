import { BASE_URL } from "@/lib/seo";

// Public by design: the same value is served at /<key>.txt to prove we own the site.
const KEY = "410f554e53eec1de014b1ad1e05f53d9";

/**
 * Tells Bing and the other IndexNow search engines that pages are new or changed.
 * Never throws, because a missed ping must not stop the work around it.
 */
export async function pingSearchEngines(urls: string[]): Promise<void> {
  // Previews and local runs must not report pages
  if (process.env.VERCEL_ENV !== "production" || urls.length === 0) return;
  try {
    const res = await fetch("https://api.indexnow.org/indexnow", {
      method: "POST",
      headers: { "Content-Type": "application/json; charset=utf-8" },
      body: JSON.stringify({ host: new URL(BASE_URL).host, key: KEY, urlList: urls }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) console.error("[indexnow]", res.status, await res.text());
  } catch (err) {
    console.error("[indexnow]", err);
  }
}
