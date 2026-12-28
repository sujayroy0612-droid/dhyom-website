import { supabase } from "@/lib/supabase/client";

const NEXT_KEY = "dhyom_after_login";

/** Leaves for Google, then comes back to /auth/callback, which opens `next`. */
export async function googleSignIn(next: string): Promise<{ error?: string }> {
  try { sessionStorage.setItem(NEXT_KEY, next); } catch {}
  // Supabase allows the address without www, and our server forwards it to www with the login intact
  const redirectTo = `${window.location.origin.replace("://www.", "://")}/auth/callback`;
  const { error } = await supabase.auth.signInWithOAuth({ provider: "google", options: { redirectTo } });
  return error ? { error: error.message } : {};
}

/** The page to open after Google, read once. Only our own pages are allowed. */
export function pageAfterSignIn(): string {
  try {
    const next = sessionStorage.getItem(NEXT_KEY) ?? "/";
    sessionStorage.removeItem(NEXT_KEY);
    return /^\/(?![/\\])/.test(next) ? next : "/";
  } catch {
    return "/";
  }
}
