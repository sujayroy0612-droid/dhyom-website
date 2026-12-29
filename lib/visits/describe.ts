// Turns one visit into plain labels. Nothing here is kept for a single visitor: each label only gets 1 added to its total.

export interface Item {
  kind: "visit" | "page" | "source" | "place" | "device" | "step" | "robot";
  value: string;
}

/** Pages anyone can open. The others can hold an order number, so only their first part is counted. */
const PUBLIC = /^\/(shop|journal|guide)(\/[a-z0-9-]{1,100}){0,3}$/;
const SINGLE = /^\/[a-z-]{0,40}$/;

export function pageLabel(path: string): string {
  const page = path.toLowerCase().replace(/\/+$/, "") || "/";
  if (PUBLIC.test(page) || SINGLE.test(page)) return page;
  const first = `/${page.split("/")[1]}`;
  return SINGLE.test(first) ? first : "Other";
}

const SITES: [RegExp, string][] = [
  [/chatgpt|openai|perplexity|gemini\.google|copilot|claude\.ai/, "AI assistants"],
  [/instagram|^ig$/, "Instagram"],
  [/facebook|^fb$|^meta$/, "Facebook"],
  [/whatsapp|^wa\.me$/, "WhatsApp"],
  [/pinterest|^pin\.it$/, "Pinterest"],
  [/youtube|^youtu\.be$/, "YouTube"],
  [/mail/, "Email"],
  [/google/, "Google"],
  [/bing|duckduckgo|yahoo|ecosia|brave/, "Other search engines"],
];

/** Where a visit came from: the tag in the link if it has one, otherwise the website before. */
export function sourceLabel(referrer: string, search: string): string {
  const tags = new URLSearchParams(search);
  if (tags.get("utm_medium")?.toLowerCase() === "creator") {
    const name = (tags.get("utm_campaign") ?? "").toLowerCase();
    return /^[a-z0-9_-]{1,30}$/.test(name) ? `Creator ${name}` : "Creators";
  }
  let from = tags.get("utm_source")?.toLowerCase() ?? "";
  if (!from) {
    try { from = new URL(referrer).hostname; } catch {}
  }
  if (!from) {
    if (tags.has("gclid")) return "Google";
    // Instagram and Facebook add this tag to links opened inside their apps
    return tags.has("fbclid") ? "Instagram or Facebook" : "Direct or unknown";
  }
  return SITES.find(([test]) => test.test(from))?.[1] ?? "Other websites";
}

export const isBot = (agent: string) => !agent || /bot|crawl|indexer|spider|slurp|headless|lighthouse|preview|facebookexternalhit|curl|python|monitor/i.test(agent);

/** Towns abroad with big data centres. Facebook, Google and others open the shop from there with a normal browser name. */
const DATA_CENTRES = new Set([
  "altoona", "ashburn", "boardman", "boydton", "clonee", "council bluffs", "dublin", "forest city", "fort worth", "gallatin",
  "lulea", "mountain view", "odense", "papillion", "prineville", "santa clara", "springfield", "the dalles",
]);

const cityOf = (headers: Headers) => {
  try { return decodeURIComponent(headers.get("x-vercel-ip-city") ?? ""); } catch { return ""; }
};

/** A guess from the town, so these are counted apart and not thrown away. */
export function isProbablyRobot(headers: Headers): boolean {
  const country = headers.get("x-vercel-ip-country");
  const city = cityOf(headers).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  return !!country && country !== "IN" && DATA_CENTRES.has(city);
}

export const deviceLabel = (agent: string) =>
  /ipad|tablet|android(?!.*mobile)/i.test(agent) ? "Tablet" : /mobi|iphone|android/i.test(agent) ? "Phone" : "Computer";

/** The city as Vercel guesses it from the connection. The connection's address itself is never read or saved. */
export function placeLabel(headers: Headers): string {
  const country = headers.get("x-vercel-ip-country");
  if (!country) return "Unknown";
  if (country !== "IN") {
    try { return new Intl.DisplayNames("en", { type: "region" }).of(country) ?? "Unknown"; } catch { return "Unknown"; }
  }
  return cityOf(headers).slice(0, 60) || "India, city unknown";
}
