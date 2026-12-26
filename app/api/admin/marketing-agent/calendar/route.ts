import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { adminClient } from "@/lib/agent/catalogue";
import { PostFields, calendarPosts, changePost } from "@/lib/marketing/calendar";
import { must } from "@/lib/marketing/store";

export const dynamic = "force-dynamic";

// middleware.ts lets only the shop owner reach /api/admin routes.

const Action = z.discriminatedUnion("action", [
  z.object({ action: z.literal("add"), id: z.uuid(), post: PostFields }),
  z.object({ action: z.literal("change"), id: z.guid(), updated_at: z.string().min(1).max(40), post: PostFields }),
  z.object({ action: z.literal("delete"), id: z.guid() }),
]);

const fail = (err: unknown) => {
  console.error("[calendar]", err);
  return NextResponse.json({ error: "The calendar could not be reached. Please try again." }, { status: 500 });
};

export async function GET() {
  try {
    return NextResponse.json({ posts: await calendarPosts() });
  } catch (err) {
    return fail(err);
  }
}

export async function POST(req: NextRequest) {
  const parsed = Action.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Please check the title, date, time and link. A link must start with https://" }, { status: 400 });
  const input = parsed.data;
  const table = adminClient().from("content_calendar");
  try {
    if (input.action === "add") must("Add the post", await table.upsert({ id: input.id, ...input.post }, { onConflict: "id", ignoreDuplicates: true }));
    if (input.action === "delete") must("Delete the post", await table.delete().eq("id", input.id));
    if (input.action === "change" && !(await changePost(input.id, input.updated_at, input.post))) {
      return NextResponse.json({ error: "This post changed in the meantime. Close it and open it again." }, { status: 409 });
    }
    return NextResponse.json({ posts: await calendarPosts() });
  } catch (err) {
    return fail(err);
  }
}
