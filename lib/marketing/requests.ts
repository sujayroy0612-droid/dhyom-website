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

/** How long a request can wait, said the same way everywhere. */
export const pickupTime = () =>
  wakeKey() ? "It reaches your team within a few minutes." : "It is saved here. Instant pickup is not switched on yet, so tell Claude in your project to look at it.";

async function wakeTeam(agent: AgentKey, request: string, replyKey: string): Promise<void> {
  const key = wakeKey();
  if (!key) return;
  const res = await fetch(WAKE_URL, {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "anthropic-version": "2026-10-21", "Content-Type": "application/json" },
    body: JSON.stringify({
      text: `Request from the owner for the ${AGENT_NAMES[agent]} agent, confirmed in the Dhyom Manager app:\n${request}\n\nAnswer it on: ${BASE_URL}/api/agents/requests/${replyKey}`,
    }),
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) throw new Error(`Waking the team failed: ${res.status}`);
}

/** Saves the request once, however often Confirm is tapped. */
export async function sendRequest(id: string, agent: AgentKey, request: string): Promise<void> {
  const rows = must(
    "Save the request",
    await adminClient().from("agent_requests").upsert({ id, agent, request }, { onConflict: "id", ignoreDuplicates: true }).select("reply_key")
  ) as { reply_key: string }[];
  if (rows.length === 0) return;
  // It is saved either way, so it is not lost
  await wakeTeam(agent, request, rows[0].reply_key).catch((err) => console.error("[agent-requests]", err));
}

export async function recentRequests(): Promise<OwnerRequest[]> {
  return must(
    "Read requests",
    await adminClient().from("agent_requests").select("id,agent,request,status,reply,link,created_at,updated_at").order("created_at", { ascending: false }).limit(20)
  ) as OwnerRequest[];
}
