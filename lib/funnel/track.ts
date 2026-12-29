import { supabaseAnonKey, supabaseUrl } from "@/lib/supabase/client";
import { count } from "@/lib/visits/client";

const SESSION_KEY = "dhyom_sid";
const CONSENT_KEY = "cookie-consent";

type FunnelEvent = "product_view" | "add_to_cart" | "checkout_started" | "purchase_completed";
type EventRow = { event_type: FunnelEvent; product_id: string | null; page_path: string };

// Events seen before the visitor answers the cookie banner. Kept in memory only.
let waiting: EventRow[] = [];

function getSessionId(): string {
  let sid = localStorage.getItem(SESSION_KEY);
  if (!sid) {
    sid = Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
    localStorage.setItem(SESSION_KEY, sid);
  }
  return sid;
}

// Sent as the anonymous role even when a customer is signed in, because only that role may insert.
// `keepalive` lets the request finish when the visitor moves to another page.
function send(rows: EventRow[]): void {
  const sessionId = getSessionId();
  fetch(`${supabaseUrl}/rest/v1/funnel_events`, {
    method: "POST",
    keepalive: true,
    headers: {
      "Content-Type": "application/json",
      apikey: supabaseAnonKey,
      Authorization: `Bearer ${supabaseAnonKey}`,
      Prefer: "return=minimal",
    },
    body: JSON.stringify(rows.map((row) => ({ session_id: sessionId, ...row }))),
  }).catch(() => {});
}

export function trackEvent(eventType: FunnelEvent, productId?: string): void {
  if (typeof window === "undefined") return;
  // The anonymous total does not depend on the cookie choice. The row below, with an id, does.
  count({ step: eventType });
  // Counting must never break the shop, and storage can be blocked.
  try {
    const consent = localStorage.getItem(CONSENT_KEY);
    if (consent === "denied") return;
    const row = { event_type: eventType, product_id: productId ?? null, page_path: window.location.pathname };
    if (consent === "granted") send([row]);
    else waiting.push(row);
  } catch {}
}

/** Call when the visitor answers the cookie banner: sends or drops the events that were waiting. */
export function settleWaitingEvents(accepted: boolean): void {
  const rows = waiting;
  waiting = [];
  if (!accepted || rows.length === 0) return;
  try {
    send(rows);
  } catch {}
}
