import { z } from "zod";
import { adminClient } from "@/lib/agent/catalogue";
import { must } from "@/lib/marketing/store";
import { POST_KINDS, POST_STATES, type CalendarPost } from "@/lib/marketing/types";

const COLUMNS = "id,post_date,post_time,kind,title,details,state,link,updated_at,code_month,code_no";
/** The letters of each month in a post's name. Months that share a letter get two. */
const MONTH_LETTERS = ["J", "F", "M", "A", "MY", "JN", "JL", "AU", "S", "O", "N", "D"];

export const PostFields = z.object({
  post_date: z.iso.date().nullable().describe("YYYY-MM-DD, or null while no day is fixed"),
  post_time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).nullable().describe("24 hour Indian time such as 20:00, or null"),
  kind: z.enum(POST_KINDS),
  title: z.string().trim().min(1).max(140),
  details: z.string().trim().max(3000).describe("The hook, script, caption or notes. Empty if there are none"),
  state: z.enum(POST_STATES),
  link: z.url({ protocol: /^https$/ }).max(500).nullable(),
});

/** Every post by date, the ones without a day last. */
export async function calendarPosts(from?: string, to?: string): Promise<CalendarPost[]> {
  let query = adminClient().from("content_calendar").select(COLUMNS).order("post_date", { nullsFirst: false }).order("post_time", { nullsFirst: false }).order("id");
  if (from && to) query = query.or(`post_date.is.null,and(post_date.gte.${from},post_date.lte.${to})`);
  const rows = must("Read the calendar", await query) as (Omit<CalendarPost, "name"> & { code_month: string | null; code_no: number | null })[];
  return rows.map(({ code_month, code_no, ...p }) => ({
    ...p,
    name: code_month && `${MONTH_LETTERS[Number(code_month.slice(5, 7)) - 1]}${code_no}`,
    post_time: p.post_time?.slice(0, 5) ?? null,
  }));
}

/** Changes one post, only if nobody changed it since `updatedAt`. */
export async function changePost(id: string, updatedAt: string, fields: Partial<z.infer<typeof PostFields>>): Promise<boolean> {
  const rows = must(
    "Save the post",
    await adminClient().from("content_calendar").update({ ...fields, updated_at: new Date().toISOString() }).eq("id", id).eq("updated_at", updatedAt).select("id")
  );
  return rows.length > 0;
}
