/** Set by the admin area, so the owner's own visits are not counted. Visitors of the shop never get it. */
const OWNER_KEY = "dhyom-owner";
export const STEPS = ["product_view", "add_to_cart", "checkout_started", "purchase_completed"] as const;
export type Step = (typeof STEPS)[number];

export function markOwner(): void {
  try { localStorage.setItem(OWNER_KEY, "1"); } catch {}
}

const isOwner = () => {
  try { return localStorage.getItem(OWNER_KEY) === "1"; } catch { return false; }
};

/**
 * Adds 1 to the shop's anonymous totals. It sets no cookie, stores nothing on the visitor's device and sends no id,
 * so it does not depend on the cookie choice.
 */
export function count(what: { page: string; from?: { referrer: string; search: string } } | { step: Step }): void {
  if (navigator.webdriver || isOwner()) return;
  void fetch("/api/visit", { method: "POST", keepalive: true, headers: { "Content-Type": "application/json" }, body: JSON.stringify(what) }).catch(() => {});
}
