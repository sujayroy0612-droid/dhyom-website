import { adminClient } from "@/lib/agent/catalogue";
import { must } from "@/lib/marketing/store";
import { AGENT_NAMES, type AgentKey, type OwnerRequest } from "@/lib/marketing/types";
import { BASE_URL } from "@/lib/seo";

// The agents work outside this website. A request the owner confirms is saved here, and the agent answers on the
// request's own private link.

/** The owner's scheduled task "Dhyom app requests". The address does nothing without its key. */
const WAKE_URL = "https://api.anthropic.com/v1/claude_code/routines/trig_01GFhPmiQdQVcnRk7CbdZqfN/fire";
/** Wakes the team at once. Without it, requests stay saved until someone looks. */
const wakeKey = () => process.env.DHYOM_TEAM_TOKEN?.trim();

const NO_KEY = "It is saved, but your team was not told yet, because the key DHYOM_TEAM_TOKEN is missing in Vercel.";

/** What the card says before the owner confirms. */
export const pickupTime = () => (wakeKey() ? "Your team is told as soon as you confirm." : NO_KEY);

/** Tells the team. Returns null when that worked, or the reason in plain words. */
async function wakeTeam(agent: AgentKey, request: string, replyKey: string): Promise<string | null> {
  const key = wakeKey();
  if (!key) return NO_KEY;
  const res = await fetch(WAKE_URL, {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "anthropic-version": "2026-10-21", "Content-Type": "application/json" },
    body: JSON.stringify({
      text: `Request from the owner for the ${AGENT_NAMES[agent]} agent, confirmed in the Dhyom Manager app:\n${request}\n\nAnswer it on: ${BASE_URL}/api/agents/requests/${replyKey}`,
    }),
    signal: AbortSignal.timeout(15_000),
  }).catch(() => null);
  if (res?.ok) return null;
  console.error("[agent-requests] Waking the team failed:", res?.status ?? "no answer");
  if (res?.status === 401 || res?.status === 403 || res?.status === 404) {
    return 'It is saved, but your team was not told, because the key in Vercel was refused. It must be made on the scheduled task "Dhyom app requests".';
  }
  return "It is saved, but your team could not be told just now. Tap Send again in a few minutes.";
}

/** Saves the request once, however often Confirm is tapped. Returns why the team was not told, if so. */
export async function sendRequest(id: string, agent: AgentKey, request: string): Promise<string | null> {
  const rows = must(
    "Save the request",
    await adminClient().from("agent_requests").upsert({ id, agent, request }, { onConflict: "id", ignoreDuplicates: true }).select("reply_key")
  ) as { reply_key: string }[];
  return rows.length === 0 ? null : wakeTeam(agent, request, rows[0].reply_key);
}

/** Tells the team again about a request nobody picked up. */
export async function resendRequest(id: string): Promise<string | null> {
  const row = must(
    "Read the request",
    await adminClient().from("agent_requests").select("agent,request,reply_key").eq("id", id).eq("status", "new").maybeSingle()
  ) as { agent: AgentKey; request: string; reply_key: string } | null;
  return row && wakeTeam(row.agent, row.request, row.reply_key);
}

export async function recentRequests(): Promise<OwnerRequest[]> {
  return must(
    "Read requests",
    await adminClient().from("agent_requests").select("id,agent,request,status,reply,link,created_at,updated_at").order("created_at", { ascending: false }).limit(20)
  ) as OwnerRequest[];
}
