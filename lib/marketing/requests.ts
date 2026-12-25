import { adminClient } from "@/lib/agent/catalogue";
import { must } from "@/lib/marketing/store";
import { AGENT_NAMES, type AgentKey, type OwnerRequest } from "@/lib/marketing/types";
import { BASE_URL } from "@/lib/seo";

// The agents work outside this website. A request the owner confirms is saved here, and the agent answers on the
// request's own private link.

const CLAUDE_API = "https://api.anthropic.com/";

/** The scheduled task that wakes the team at once. Without it, the team looks for new requests by itself. */
function wakeUp(): { url: string; token: string } | null {
  const url = process.env.DHYOM_TEAM_URL?.trim();
  const token = process.env.DHYOM_TEAM_TOKEN?.trim();
  return url?.startsWith(CLAUDE_API) && token ? { url, token } : null;
}

/** How long a request can wait, said the same way everywhere. */
export const pickupTime = () =>
  wakeUp() ? "It reaches your team within a few minutes." : "Your team checks for new requests every 2 hours, from 10 AM to 10 PM, while your laptop is on.";

async function wakeTeam(agent: AgentKey, request: string, replyKey: string): Promise<void> {
  const team = wakeUp();
  if (!team) return;
  const res = await fetch(team.url, {
    method: "POST",
    headers: { Authorization: `Bearer ${team.token}`, "anthropic-version": "2026-10-21", "Content-Type": "application/json" },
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
  // It is saved either way, so the team still finds it at its next check
  await wakeTeam(agent, request, rows[0].reply_key).catch((err) => console.error("[agent-requests]", err));
}

export async function recentRequests(): Promise<OwnerRequest[]> {
  return must(
    "Read requests",
    await adminClient().from("agent_requests").select("id,agent,request,status,reply,link,created_at,updated_at").order("created_at", { ascending: false }).limit(20)
  ) as OwnerRequest[];
}
