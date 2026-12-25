import { createHash, timingSafeEqual } from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { adminClient } from "@/lib/agent/catalogue";
import { must } from "@/lib/marketing/store";
import { REPORTING, type ReportingAgent } from "@/lib/marketing/team";

export const dynamic = "force-dynamic";

const Report = z.object({
  agent: z.enum(Object.keys(REPORTING) as [ReportingAgent, ...ReportingAgent[]]),
  status: z.enum(["working", "waiting", "off", "problem"]),
  summary: z.string().trim().min(1).max(400),
  needs_you: z.string().trim().min(1).max(300).nullish(),
  link: z.url({ protocol: /^https$/ }).max(500).nullish(),
  posts: z
    .array(z.object({ date: z.iso.date().nullable(), title: z.string().trim().min(1).max(120), state: z.string().trim().min(1).max(40) }))
    .max(30)
    .optional(),
  numbers: z.record(z.string().max(60), z.number()).default({}),
});

const hash = (value: string) => createHash("sha256").update(value).digest();

/** n8n workflows post their latest status here, for the marketing manager's page and daily report. */
export async function POST(req: NextRequest) {
  const key = process.env.DHYOM_N8N_KEY;
  if (!key) return NextResponse.json({ error: "DHYOM_N8N_KEY not set" }, { status: 503 });
  if (!timingSafeEqual(hash(req.headers.get("authorization") ?? ""), hash(`Bearer ${key}`))) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const parsed = Report.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: z.prettifyError(parsed.error) }, { status: 400 });
  const { needs_you = null, link = null, ...rest } = parsed.data;
  try {
    must(
      "Save the report",
      await adminClient().from("agent_reports").upsert({ ...rest, needs_you, link, updated_at: new Date().toISOString() })
    );
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("[agents/report]", err);
    return NextResponse.json({ error: "Could not save the report" }, { status: 500 });
  }
}
