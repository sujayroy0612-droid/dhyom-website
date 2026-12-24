import { supabase } from "@/lib/supabase/client";

/** fetch for /api/admin routes: sends the signed-in admin's token, which middleware.ts checks. */
export async function adminFetch(url: string, init: RequestInit = {}): Promise<Response> {
  const { data } = await supabase.auth.getSession();
  const headers = new Headers(init.headers);
  if (data.session) headers.set("Authorization", `Bearer ${data.session.access_token}`);
  return fetch(url, { ...init, headers });
}
