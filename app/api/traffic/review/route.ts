import { NextRequest, NextResponse } from "next/server";
import { adminClient, loadCatalogue } from "@/lib/agent/catalogue";
import { BASE_URL } from "@/lib/seo";
import { pingSearchEngines } from "@/lib/traffic/indexnow";
import { escapeHtml, paragraphs, validToken, type Guide } from "@/lib/traffic/guides";
import { guidePhotos, photoAfterSection, type GuidePhoto } from "@/lib/traffic/photos";

export const dynamic = "force-dynamic";

function page(title: string, body: string, status = 200): NextResponse {
  return new NextResponse(
    `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${escapeHtml(title)}</title></head>
<body style="margin:0;background:#faf7f2;color:#222;font:17px/1.65 Georgia,serif"><main style="max-width:640px;margin:0 auto;padding:28px 20px 120px">${body}</main></body></html>`,
    { status, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } }
  );
}

async function load(id: string, token: string): Promise<Guide | null> {
  if (!id || !validToken(id, token)) return null;
  const { data } = await adminClient().from("journal_guides").select("*").eq("id", id).maybeSingle();
  return data as Guide | null;
}

const invalid = () => page("Link not valid", "<h1>This link is not valid</h1><p>Open the newest email from your traffic agent.</p>", 404);

/** Shows the draft. Opening the link changes nothing, so email scanners cannot publish it. */
export async function GET(req: NextRequest) {
  const id = req.nextUrl.searchParams.get("id") ?? "";
  const token = req.nextUrl.searchParams.get("t") ?? "";
  const guide = await load(id, token);
  if (!guide) return invalid();

  const c = guide.content;
  const html = (s: string) => paragraphs(s).map((p) => `<p>${escapeHtml(p)}</p>`).join("");
  const photos = await loadCatalogue()
    .then(({ products }) => guidePhotos(c.product_slugs, products))
    .catch((): GuidePhoto[] => []);
  const figure = (p?: GuidePhoto) =>
    p
      ? `<figure style="margin:24px 0;text-align:center"><img src="${escapeHtml(p.src)}" alt="${escapeHtml(p.alt)}" style="max-width:100%;max-height:480px"><figcaption style="font:14px Arial;color:#666">${escapeHtml(p.caption)}</figcaption></figure>`
      : "";
  const button = (action: string, label: string, style: string) =>
    `<button name="action" value="${action}" style="font:16px Arial;padding:14px 20px;border:1px solid #3D1428;cursor:pointer;${style}">${label}</button>`;
  const actions =
    guide.status === "draft"
      ? `<form method="post" style="position:fixed;left:0;right:0;bottom:0;background:#fff;border-top:1px solid #ddd;padding:14px;display:flex;gap:10px;justify-content:center">
<input type="hidden" name="id" value="${escapeHtml(id)}"><input type="hidden" name="t" value="${escapeHtml(token)}">
${button("publish", "Publish it", "background:#3D1428;color:#fff")}${button("skip", "Skip this one", "background:#fff;color:#3D1428")}</form>`
      : "";

  return page(
    guide.title,
    `<p style="font:14px Arial;color:#666">Status: ${guide.status}. Check the facts before you publish.</p>
<h1 style="line-height:1.25">${escapeHtml(guide.title)}</h1>${html(c.intro)}${figure(photos[0])}
${c.sections.map((s, i) => `<h2>${escapeHtml(s.heading)}</h2>${html(s.body)}${figure(photoAfterSection(photos, i))}`).join("")}
<h2>Questions</h2>${c.faq.map((f) => `<h3>${escapeHtml(f.question)}</h3>${html(f.answer)}`).join("")}
<h2>Products shown</h2><p>${c.product_slugs.map(escapeHtml).join(", ")}</p>
<h2>Pinterest pins</h2>${c.pins.map((p) => `<p><strong>${escapeHtml(p.headline)}</strong><br>${escapeHtml(p.description)}</p>`).join("")}
<h2>Where the facts came from</h2><ul>${c.sources.map((s) => `<li><a href="${escapeHtml(s.url)}" rel="noreferrer">${escapeHtml(s.title)}</a></li>`).join("")}</ul>${actions}`
  );
}

export async function POST(req: NextRequest) {
  const form = await req.formData();
  const id = String(form.get("id") ?? "");
  const guide = await load(id, String(form.get("t") ?? ""));
  if (!guide) return invalid();

  const publish = form.get("action") === "publish";
  if (!publish && form.get("action") !== "skip") return invalid();

  const { data, error } = await adminClient()
    .from("journal_guides")
    .update(publish ? { status: "published", published_at: new Date().toISOString() } : { status: "skipped" })
    .eq("id", id)
    .eq("status", "draft")
    .select("id");
  if (error) return page("Not saved", "<h1>That did not save</h1><p>Please go back and try again.</p>", 500);
  if (!data?.length) return page("Already done", `<h1>Already done</h1><p>This guide is marked ${guide.status}.</p>`);

  const url = `${BASE_URL}/journal/${guide.slug}`;
  if (publish) await pingSearchEngines([url, `${BASE_URL}/journal`]);
  return publish
    ? page("Published", `<h1>It is live</h1><p><a href="${escapeHtml(url)}">${escapeHtml(url)}</a></p><p>The pins reach Pinterest within a day, once your feed is connected there.</p>`)
    : page("Skipped", "<h1>Skipped</h1><p>Your agent will choose a different question next week.</p>");
}
