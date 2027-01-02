"use client";

import { useEffect, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";

// Thin brass line at the top while the next page loads, so a tap always shows a response.
// Shop pages have no loading.tsx on purpose: it would hide their text from simple page readers.
export default function NavProgress() {
  const pathname = usePathname();
  const search = useSearchParams();
  const [loading, setLoading] = useState(false);

  useEffect(() => setLoading(false), [pathname, search]);

  useEffect(() => {
    let giveUp: ReturnType<typeof setTimeout>;
    const onClick = (e: MouseEvent) => {
      if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const link = (e.target as Element | null)?.closest?.("a");
      if (!link || link.target === "_blank" || link.hasAttribute("download")) return;
      const url = new URL(link.href, location.href);
      if (url.origin !== location.origin) return;
      if (url.pathname === location.pathname && url.search === location.search) return;
      setLoading(true);
      clearTimeout(giveUp);
      giveUp = setTimeout(() => setLoading(false), 10000);
    };
    document.addEventListener("click", onClick, true);
    return () => {
      document.removeEventListener("click", onClick, true);
      clearTimeout(giveUp);
    };
  }, []);

  return loading ? <div className="nav-progress" role="progressbar" aria-label="Loading page" /> : null;
}
