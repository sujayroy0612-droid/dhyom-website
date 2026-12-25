"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { forgetChat } from "@/components/manager/Chat";
import { supabase } from "@/lib/supabase/client";

const GROUPS = [
  {
    title: "Your shop",
    links: [
      { label: "Orders", note: "See new orders and send them out", href: "/admin/orders" },
      { label: "Customers", note: "Buyers, enquiries and WhatsApp choices", href: "/admin/customers" },
      { label: "Bulk enquiries", note: "People who asked for many pieces", href: "/admin/bulk-inquiries" },
      { label: "Products", note: "Prices, photos and stock", href: "/admin/products" },
      { label: "Inventory", note: "Raw materials, and Amazon, Flipkart and Meesho units", href: "/admin/inventory" },
    ],
  },
  {
    title: "Your money",
    links: [
      { label: "Reports", note: "Sales, profit and ad spend", href: "/admin/reports" },
      { label: "Offline sales", note: "Exhibitions, wholesale and direct orders", href: "/admin/offline-sales" },
    ],
  },
  {
    title: "Your marketing",
    links: [
      { label: "Website visits", note: "What visitors look at and buy", href: "/admin/analytics" },
      { label: "Marketing tools", note: "Contacts, campaigns and email series", href: "/admin/marketing" },
      { label: "Your website", note: "See dhyom.in as a customer does", href: "https://www.dhyom.in" },
    ],
  },
];

/** Chrome and Edge offer this when the page can be installed. Other browsers never send it. */
interface InstallPrompt extends Event {
  prompt: () => Promise<void>;
}

function Install() {
  const [offer, setOffer] = useState<InstallPrompt | null>(null);
  const [installed, setInstalled] = useState(true);

  useEffect(() => {
    setInstalled(window.matchMedia("(display-mode: standalone)").matches);
    const keep = (e: Event) => {
      e.preventDefault();
      setOffer(e as InstallPrompt);
    };
    const done = () => setInstalled(true);
    window.addEventListener("beforeinstallprompt", keep);
    window.addEventListener("appinstalled", done);
    return () => {
      window.removeEventListener("beforeinstallprompt", keep);
      window.removeEventListener("appinstalled", done);
    };
  }, []);

  if (installed) return null;
  return (
    <section className="rounded-lg border border-[rgba(196,163,115,0.45)] bg-damson p-4 sm:p-5">
      <h2 className="text-xl font-semibold text-ivory">Keep this app on your phone or laptop</h2>
      {offer ? (
        <button
          type="button"
          onClick={() => void offer.prompt().then(() => setOffer(null))}
          className="mt-3 min-h-[48px] rounded-full bg-brass px-6 font-semibold text-ink"
        >
          Install the app
        </button>
      ) : (
        <ul className="mt-2 space-y-1.5 text-base">
          <li><strong className="text-ivory">Android:</strong> open this page in Chrome, tap ⋮, then Add to Home screen.</li>
          <li><strong className="text-ivory">iPhone:</strong> open this page in Safari, tap Share, then Add to Home Screen.</li>
          <li><strong className="text-ivory">Laptop:</strong> open this page in Chrome or Edge, and click the install icon in the address bar.</li>
        </ul>
      )}
    </section>
  );
}

export default function More() {
  const router = useRouter();

  async function logout() {
    forgetChat();
    await supabase.auth.signOut();
    router.replace("/admin/login?next=/admin/marketing-agent");
  }

  return (
    <div className="space-y-8">
      <Install />
      {GROUPS.map((group) => (
        <section key={group.title}>
          <h2 className="mb-2 text-2xl font-semibold text-brass">{group.title}</h2>
          <ul>
            {group.links.map(({ label, note, href }) => {
              const outside = href.startsWith("https");
              return (
                <li key={href} className="border-t border-[rgba(196,163,115,0.15)]">
                  <Link href={href} {...(outside ? { target: "_blank", rel: "noreferrer" } : {})} className="flex min-h-[60px] items-center justify-between gap-3 py-2.5">
                    <span>
                      <span className="block font-semibold text-ivory">{label}</span>
                      <span className="block text-base text-[rgba(245,237,224,0.68)]">{note}</span>
                    </span>
                    <span aria-hidden="true" className="text-xl text-brass">{outside ? "↗" : "›"}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
      <button type="button" onClick={logout} className="min-h-[48px] rounded-md border border-[rgba(196,163,115,0.4)] px-6 text-base font-semibold text-brass">
        Log out
      </button>
    </div>
  );
}
