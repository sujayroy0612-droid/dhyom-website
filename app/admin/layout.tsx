"use client";

import { useEffect, useState } from "react";
import { useRouter, usePathname } from "next/navigation";
import Link from "next/link";
import { supabase } from "@/lib/supabase/client";
import { markOwner } from "@/lib/visits/client";

const NAV_MAIN = [
  { label: "Manager",      href: "/admin/marketing-agent",     icon: "✦" },
  { label: "Dashboard",    href: "/admin",                     icon: "▦" },
  { label: "Orders",       href: "/admin/orders",              icon: "≡" },
  { label: "Customers",    href: "/admin/customers",           icon: "☺" },
  { label: "Products",     href: "/admin/products",            icon: "⊞" },
  { label: "Hamper Pricing", href: "/admin/hamper-pricing",    icon: "%" },
  { label: "Shipping",      href: "/admin/shipping",            icon: "⬡" },
  { label: "Offline Sales", href: "/admin/offline-sales",      icon: "◉" },
  { label: "Inventory",    href: "/admin/inventory",           icon: "◫" },
  { label: "Brand Assets",  href: "/admin/upload-brand-images", icon: "◈" },
  { label: "Analytics",    href: "/admin/analytics",           icon: "↗" },
  { label: "Reports",      href: "/admin/reports",             icon: "◎" },
  { label: "Bulk Inquiries", href: "/admin/bulk-inquiries",   icon: "⊛" },
];


export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const router   = useRouter();
  const pathname = usePathname();
  const isLogin  = pathname === "/admin/login";

  const [checking, setChecking] = useState(!isLogin);
  const [authed,   setAuthed]   = useState(false);

  useEffect(() => {
    if (isLogin) return;
    const toLogin = () => router.replace(`/admin/login?next=${window.location.pathname}`);

    supabase.auth.getSession().then(async ({ data }) => {
      if (data.session) {
        // Customers can sign in to the shop too, so a session alone isn't enough.
        const { data: isAdmin } = await supabase.rpc("is_admin");
        if (isAdmin === true) markOwner();
        setAuthed(isAdmin === true);
      } else {
        toLogin();
      }
      setChecking(false);
    });

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!session) toLogin();
    });

    return () => subscription.unsubscribe();
  }, [isLogin, router]);

  async function logout() {
    await supabase.auth.signOut();
    router.replace("/admin/login");
  }

  // Login page — no chrome
  if (isLogin) return <>{children}</>;

  // Auth check in progress
  if (checking) {
    return (
      <div className="min-h-screen bg-[#12060e] flex items-center justify-center">
        <div className="w-5 h-5 rounded-full border-2 border-[rgba(196,163,115,0.18)] border-t-brass animate-spin" />
      </div>
    );
  }

  if (!authed) {
    return (
      <div className="min-h-screen bg-[#12060e] flex flex-col items-center justify-center gap-5 px-6 text-center">
        <p className="font-body font-light text-[rgba(245,237,224,0.70)]">
          This login can&rsquo;t open the admin area. Please sign in with the admin email.
        </p>
        <button type="button" onClick={logout} className="font-display text-[0.6rem] tracking-[0.18em] uppercase text-brass border border-[rgba(196,163,115,0.35)] rounded-[3px] px-5 py-2.5">
          Sign in again
        </button>
      </div>
    );
  }

  // These pages bring their own layout — pass through after auth
  if (pathname.startsWith("/admin/marketing") || pathname.startsWith("/admin/customers")) {
    return <>{children}</>;
  }

  return (
    <div className="min-h-screen bg-[#12060e] flex">

      {/* Sidebar */}
      <aside className="fixed top-0 left-0 h-full w-52 bg-[#1a0a12] border-r border-[rgba(196,163,115,0.10)] hidden md:flex flex-col z-40">

        {/* Brand */}
        <div className="px-5 pt-6 pb-5 border-b border-[rgba(196,163,115,0.08)]">
          <p className="font-display text-[0.44rem] tracking-[0.22em] uppercase text-[rgba(196,163,115,0.35)] mb-0.5">
            Internal
          </p>
          <p className="font-display text-brass" style={{ fontSize: "0.9rem", letterSpacing: "0.12em" }}>
            DHYOM
          </p>
        </div>

        {/* Nav */}
        <nav className="flex-1 px-3 py-4 flex flex-col gap-0.5 overflow-y-auto">
          {NAV_MAIN.map(({ label, href, icon }) => {
            const active = href === "/admin"
              ? pathname === "/admin"
              : pathname.startsWith(href);
            return (
              <Link
                key={href}
                href={href}
                className={[
                  "flex items-center gap-3 px-3 py-2.5 rounded-[4px] transition-all duration-150",
                  active
                    ? "bg-[rgba(196,163,115,0.12)] text-brass"
                    : "text-[rgba(245,237,224,0.38)] hover:bg-[rgba(196,163,115,0.06)] hover:text-[rgba(245,237,224,0.70)]",
                ].join(" ")}
              >
                <span className="text-[0.75rem] w-4 text-center opacity-70">{icon}</span>
                <span className="font-display text-[0.52rem] tracking-[0.14em] uppercase">
                  {label}
                </span>
              </Link>
            );
          })}

          {/* Marketing command centre */}
          <Link
            href="/admin/marketing"
            className={[
              "mt-2 flex items-center gap-3 px-3 py-2.5 rounded-[4px] transition-all duration-150",
              pathname.startsWith("/admin/marketing")
                ? "bg-[rgba(196,163,115,0.12)] text-brass"
                : "text-[rgba(245,237,224,0.38)] hover:bg-[rgba(196,163,115,0.06)] hover:text-[rgba(245,237,224,0.70)]",
            ].join(" ")}
          >
            <span className="text-[0.75rem] w-4 text-center opacity-70">◈</span>
            <span className="font-display text-[0.52rem] tracking-[0.14em] uppercase flex-1">
              Marketing
            </span>
            <span className="text-[0.55rem] opacity-35">→</span>
          </Link>
        </nav>

        {/* Logout */}
        <div className="px-3 pb-5 border-t border-[rgba(196,163,115,0.08)] pt-3">
          <button
            onClick={logout}
            className="w-full flex items-center gap-3 px-3 py-2.5 rounded-[4px] text-[rgba(245,237,224,0.30)] hover:text-[rgba(210,90,90,0.65)] hover:bg-[rgba(210,90,90,0.05)] transition-all duration-150"
          >
            <span className="text-[0.75rem] w-4 text-center opacity-60">↩</span>
            <span className="font-display text-[0.50rem] tracking-[0.14em] uppercase">
              Log out
            </span>
          </button>
        </div>
      </aside>

      {/* Page content. On a phone the manager app is the menu, so the sidebar makes room for a way back to it. */}
      <main className="flex-1 min-w-0 md:ml-52 min-h-screen overflow-x-auto md:overflow-x-hidden">
        <Link
          href="/admin/marketing-agent#more"
          className="md:hidden sticky left-0 flex items-center min-h-[48px] pt-[env(safe-area-inset-top)] px-4 bg-[#1a0a12] border-b border-[rgba(196,163,115,0.15)] font-body text-lg text-brass"
        >
          ← Manager app
        </Link>
        {children}
      </main>

    </div>
  );
}
