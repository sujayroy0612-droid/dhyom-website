import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { answerBacklink, backlinks } from "@/lib/marketing/backlinks";

export const dynamic = "force-dynamic";

const Answer = z.object({ id: z.guid(), updated_at: z.string().min(1).max(60), yes: z.boolean() });

const fail = (err: unknown) => {
  console.error("[backlinks]", err);
  return NextResponse.json({ error: "Your backlinks could not be reached. Please try again." }, { status: 500 });
};

// middleware.ts lets only the shop owner reach /api/admin routes.
export async function GET() {
  try {
    return NextResponse.json({ backlinks: await backlinks() });
  } catch (err) {
    return fail(err);
  }
}

export async function POST(req: NextRequest) {
  const parsed = Answer.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "That answer could not be read. Please try again." }, { status: 400 });
  const { id, updated_at, yes } = parsed.data;
  try {
    if (!(await answerBacklink(id, updated_at, yes))) {
      return NextResponse.json({ error: "This one changed in the meantime. Please read it again.", backlinks: await backlinks() }, { status: 409 });
    }
    return NextResponse.json({ backlinks: await backlinks() });
  } catch (err) {
    return fail(err);
  }
}
