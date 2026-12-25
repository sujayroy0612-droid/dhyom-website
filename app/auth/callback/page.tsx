"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase/client";
import { pageAfterSignIn } from "@/lib/supabase/google-sign-in";

export default function AuthCallbackPage() {
  const router = useRouter();

  useEffect(() => {
    const open = () => router.replace(pageAfterSignIn());
    const code = new URLSearchParams(window.location.search).get("code");
    // Without a code the session is already in the address, and getSession reads it
    (code ? supabase.auth.exchangeCodeForSession(code) : supabase.auth.getSession()).then(open);
  }, [router]);

  return (
    <div className="min-h-screen bg-black-plum flex items-center justify-center">
      <p className="font-display text-[0.62rem] tracking-[0.24em] uppercase text-[rgba(196,163,115,0.55)]">
        Signing you in…
      </p>
    </div>
  );
}
