import sitemap from "@/app/sitemap";
import { NextRequest, NextResponse } from "next/server";
import { Resend } from "resend";
import { adminClient, loadCatalogue } from "@/lib/agent/catalogue";
import { escapeHtml, reviewUrl, type Guide } from "@/lib/traffic/guides";
import { pingSearchEngines } from "@/lib/traffic/indexnow";
import { writeGuide } from "@/lib/traffic/writer";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

const OWNER_EMAIL = "dhyomecom@gmail.com";

function block(title: string, body: string): string {
  return `<h2 style="font-size:16px;margin:28px 0 8px">${escapeHtml(title)}</h2>
<p style="margin:0;white-space:pre-line">${escapeHtml(body)}</p>`;
}

async function emailOwner(guide: Guide, reminder: boolean): Promise<void> {
  const { community, reel_idea } = guide.content;
  const html = `<div style="font-family:Arial,sans-serif;font-size:15px;line-height:1.6;color:#222;max-width:560px">
<p>${reminder ? "This guide is still waiting for you, so no new one was written this week." : "Your new guide is ready to check."}</p>
<p style="font-size:18px"><strong>${escapeHtml(guide.title)}</strong></p>
<p><a href="${reviewUrl(guide.id)}" style="background:#3D1428;color:#fff;padding:12px 20px;text-decoration:none;display:inline-block">Read and approve</a></p>
<p>When you approve it, the guide goes live on dhyom.in and its 3 pins go to Pinterest within a day.</p>
${block("Answer one question this week", `Find this or a similar question on ${community.where}:\n"${community.question}"\n\nReply in your own words, starting from this:\n${community.answer}`)}
${block("Make one reel from it", reel_idea)}
</div>`;

  const { error } = await new Resend(process.env.RESEND_API_KEY).emails.send({
    from: `Dhyom <${process.env.RESEND_FROM_EMAIL ?? "hello@dhyom.in"}>`,
    to: OWNER_EMAIL,
    subject: `${reminder ? "Still waiting" : "Approve this week's guide"}: ${guide.title}`,
    html,
  });
  if (error) throw new Error(`Email failed: ${error.message}`);
}

/** Runs weekly. Writes one draft guide and emails it for approval. Never publishes by itself. */
export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!process.env.ANTHROPIC_API_KEY || !process.env.RESEND_API_KEY) {
    return NextResponse.json({ error: "ANTHROPIC_API_KEY or RESEND_API_KEY not set" }, { status: 503 });
  }

  try {
    // Weekly, so price, stock and text changes reach Bing without anyone submitting pages
    await pingSearchEngines((await sitemap()).map((page) => page.url));

    const sb = adminClient();
    const { data, error } = await sb
      .from("journal_guides")
      .select("*")
      .order("created_at", { ascending: false });
    if (error) throw new Error(`Could not read guides: ${error.message}`);
    const guides = (data ?? []) as Guide[];

    // A waiting draft means a reminder, not another paid run
    const waiting = guides.find((g) => g.status === "draft");
    if (waiting) {
      await emailOwner(waiting, true);
      return NextResponse.json({ reminded: waiting.slug });
    }

    const { products } = await loadCatalogue();
    const written = await writeGuide({
      products,
      existingTitles: guides.map((g) => g.title),
      today: new Date().toLocaleDateString("en-IN", { dateStyle: "full", timeZone: "Asia/Kolkata" }),
    });
    if (guides.some((g) => g.slug === written.slug)) written.slug += `-${Date.now().toString(36)}`;

    const saved = await sb.from("journal_guides").insert(written).select("*").single();
    if (saved.error) throw new Error(`Could not save the guide: ${saved.error.message}`);
    await emailOwner(saved.data as Guide, false);
    return NextResponse.json({ drafted: written.slug });
  } catch (err) {
    console.error("[traffic-agent]", err);
    return NextResponse.json({ error: err instanceof Error ? err.message : "Failed" }, { status: 500 });
  }
}
