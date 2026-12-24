import { createHmac, timingSafeEqual } from "crypto";
import { z } from "zod";
import { createServerClient } from "@/lib/supabase/server";
import { BASE_URL } from "@/lib/seo";

const text = z.string().trim().min(1);

/** Everything the agent writes in one weekly run. */
export const GuideContent = z.object({
  meta_description: text.describe("Search result summary, under 155 characters"),
  intro: text.describe("Answers the title's question directly in 2 to 3 sentences"),
  sections: z.array(z.object({ heading: text, body: text.describe("Plain text. Blank line between paragraphs") })),
  faq: z.array(z.object({ question: text, answer: text })),
  product_slugs: z.array(z.string()).describe("1 to 3 slugs from the product list that truly fit"),
  sources: z.array(z.object({ title: text, url: z.string() })).describe("Pages you read and relied on"),
  pins: z.array(
    z.object({
      headline: text.describe("Text printed on the pin image, at most 8 words, no commas or slashes"),
      title: text.describe("Pinterest title, under 100 characters"),
      description: text.describe("Pinterest description, under 400 characters, with natural search words"),
    })
  ).describe("Exactly 3 pins, each with a different angle"),
  community: z.object({
    where: text.describe("Where this question is asked, such as a subreddit or Quora topic"),
    question: text,
    answer: text.describe("A helpful answer under 120 words that is useful with no link. Discloses 'I run a small incense brand'"),
  }),
  reel_idea: text.describe("One reel idea from this guide: the first line, then what is shown"),
});
export type GuideContent = z.infer<typeof GuideContent>;

export const NewGuide = z.object({
  title: text.describe("The question or phrase a buyer would search, under 65 characters"),
  slug: z.string().describe("Lowercase words joined by hyphens"),
  content: GuideContent,
});
export type NewGuide = z.infer<typeof NewGuide>;

export interface Guide {
  id: string;
  slug: string;
  title: string;
  content: GuideContent;
  status: "draft" | "published" | "skipped";
  created_at: string;
  published_at: string | null;
}

export function slugify(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 80).replace(/-+$/, "");
}

export function paragraphs(body: string): string[] {
  return body.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
}

/** Published guides, newest first. Empty if the table has not been created yet. */
export async function publishedGuides(): Promise<Guide[]> {
  const { data, error } = await createServerClient()
    .from("journal_guides")
    .select("*")
    .eq("status", "published")
    .order("published_at", { ascending: false });
  if (error) console.error("[journal]", error.message);
  return (data ?? []) as Guide[];
}

export async function publishedGuide(slug: string): Promise<Guide | null> {
  const { data } = await createServerClient()
    .from("journal_guides")
    .select("*")
    .eq("status", "published")
    .eq("slug", slug)
    .maybeSingle();
  return data as Guide | null;
}

/* ─── Approval links ──────────────────────────────────── */
function sign(id: string): string {
  return createHmac("sha256", process.env.CRON_SECRET!).update(`journal-review:${id}`).digest("hex");
}

export function reviewUrl(id: string): string {
  return `${BASE_URL}/api/traffic/review?id=${id}&t=${sign(id)}`;
}

export function validToken(id: string, token: string): boolean {
  if (!process.env.CRON_SECRET) return false;
  const expected = Buffer.from(sign(id));
  const given = Buffer.from(token);
  return expected.length === given.length && timingSafeEqual(expected, given);
}

export function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}
