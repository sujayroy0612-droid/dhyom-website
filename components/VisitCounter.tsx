"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { count } from "@/lib/visits/client";

/** In memory only, so it is forgotten when the page is closed. */
let started = false;
let lastPage = "";

/** True when someone arrives from outside, and not for a reload, the back button or a second tab from the shop. */
function arrives(): boolean {
  const [navigation] = performance.getEntriesByType("navigation") as PerformanceNavigationTiming[];
  if (navigation && navigation.type !== "navigate") return false;
  return !document.referrer.startsWith(`${window.location.origin}/`);
}

export default function VisitCounter() {
  const pathname = usePathname();
  useEffect(() => {
    if (pathname.startsWith("/admin") || pathname === lastPage) return;
    lastPage = pathname;
    const from = !started && arrives() ? { referrer: document.referrer.slice(0, 500), search: window.location.search.slice(0, 1000) } : undefined;
    started = true;
    count({ page: pathname.slice(0, 200), from });
  }, [pathname]);
  return null;
}
