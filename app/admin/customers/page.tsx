"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { adminFetch } from "@/lib/admin/fetch";
import { permission, toCsv } from "@/lib/customers/csv";
import type { Choice, Customer, Group } from "@/lib/customers/types";

const API = "/api/admin/customers";

const TABS: { group: Group | "hidden"; label: string; empty: string }[] = [
  { group: "buyer", label: "Buyers", empty: "No buyers yet. Each new order appears here by itself." },
  { group: "checkout", label: "Didn’t finish", empty: "Nobody has left checkout without buying." },
  { group: "enquiry", label: "Enquiries", empty: "No enquiries or sign-ups yet." },
  { group: "hidden", label: "Hidden", empty: "You haven’t hidden anyone." },
];

const CARD = "rounded-lg border border-[rgba(196,163,115,0.22)] bg-[rgba(196,163,115,0.05)] p-4 sm:p-5";
const BUTTON = "inline-flex min-h-[44px] items-center rounded-md px-4 text-base font-semibold disabled:opacity-50";
const QUIET = "text-[rgba(245,237,224,0.68)]";
const LINK = "min-h-[44px] text-base text-brass underline disabled:opacity-50";

const day = (iso: string) => new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });

function download(customers: Customer[]) {
  const url = URL.createObjectURL(new Blob([toCsv(customers)], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = `dhyom-customers-${new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" })}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

function Person({ customer: c, busy, choose }: { customer: Customer; busy: boolean; choose: (id: string, choice: Choice) => void }) {
  const place = [c.city, c.state].filter(Boolean).join(", ");
  return (
    <li className={CARD}>
      <h2 className="break-words text-xl font-semibold text-ivory">{c.name || c.email || `+${c.phone}`}</h2>
      {c.products.length > 0 && <p>{c.products.join(", ")}</p>}
      <p className={`text-base ${QUIET}`}>
        {c.orders > 0 && `${c.orders} ${c.orders === 1 ? "order" : "orders"}, ₹${c.spent.toLocaleString("en-IN")} · `}
        {day(c.lastSeen)}
        {place && ` · ${place}`}
      </p>
      <p className={`break-words text-base ${QUIET}`}>{[c.phone && `+${c.phone}`, c.email].filter(Boolean).join(" · ")}</p>
      {c.group !== "buyer" && c.message && <p className="mt-2 break-words text-base">&ldquo;{c.message}&rdquo;</p>}
      <p className="mt-2 text-base">
        WhatsApp offers: <strong className="text-ivory">{permission(c)}</strong>
        {c.choice === "yes" && c.choiceSource === "checkout" && <span className={QUIET}> (ticked at checkout)</span>}
      </p>
      <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2">
        {c.canWhatsApp && c.choice !== "no" && (
          <a href={`https://wa.me/${c.phone}`} target="_blank" rel="noreferrer" className={`${BUTTON} bg-brass text-black-plum`}>
            Open WhatsApp
          </a>
        )}
        {c.choice !== "yes" && <button disabled={busy} onClick={() => choose(c.id, "yes")} className={LINK}>They said yes</button>}
        {c.choice !== "no" && <button disabled={busy} onClick={() => choose(c.id, "no")} className={LINK}>No offers</button>}
        {c.choice !== "hidden" && <button disabled={busy} onClick={() => choose(c.id, "hidden")} className={LINK}>Hide</button>}
      </div>
    </li>
  );
}

export default function CustomersPage() {
  const [customers, setCustomers] = useState<Customer[] | null>(null);
  const [tab, setTab] = useState<Group | "hidden">("buyer");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const res = await adminFetch(API);
    const json = await res.json();
    if (!res.ok) throw new Error(json.error);
    setCustomers(json);
  }, []);

  useEffect(() => {
    load().catch((e: Error) => setError(e.message || "Could not load your customers."));
  }, [load]);

  async function choose(id: string, choice: Choice) {
    setBusy(true);
    setError("");
    try {
      const res = await adminFetch(API, { method: "POST", body: JSON.stringify({ id, choice }) });
      if (!res.ok) throw new Error((await res.json()).error);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "That did not save. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  const inTab = (group: Group | "hidden") =>
    (customers ?? []).filter((c) => (c.choice === "hidden" ? "hidden" : c.group) === group);
  const shown = inTab(tab);
  const visible = (customers ?? []).filter((c) => c.choice !== "hidden");

  return (
    <main className="min-h-screen bg-[#12060e] px-4 pb-20 pt-6 font-body text-lg leading-relaxed text-[rgba(245,237,224,0.9)]">
      <div className="mx-auto max-w-2xl">
        <Link href="/admin" className="inline-block py-2 text-base text-brass">← Admin</Link>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-3xl font-semibold text-ivory">Customers</h1>
          {visible.length > 0 && (
            <button onClick={() => download(visible)} className={`${BUTTON} border border-[rgba(196,163,115,0.4)] text-brass`}>
              Download sheet
            </button>
          )}
        </div>
        <p className={`mt-2 text-base ${QUIET}`}>
          Everyone who orders or leaves their details on dhyom.in. Send offers only to people marked Yes.
        </p>

        {error && <p role="alert" className="mt-4 rounded-md border border-[#c86464] bg-[#3a1418] px-4 py-3 text-base">{error}</p>}
        {!customers && !error && <p className={`mt-6 ${QUIET}`}>Loading…</p>}

        {customers && (
          <>
            <div className="mt-5 grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-[rgba(196,163,115,0.35)] sm:grid-cols-4" role="group" aria-label="Which customers to show">
              {TABS.map((t) => (
                <button
                  key={t.group}
                  aria-pressed={tab === t.group}
                  onClick={() => setTab(t.group)}
                  className={`min-h-[48px] px-1 text-base font-semibold ${tab === t.group ? "bg-brass text-black-plum" : "text-brass"}`}
                >
                  {t.label} ({inTab(t.group).length})
                </button>
              ))}
            </div>
            <ul className="mt-5 space-y-4">
              {shown.map((c) => <Person key={c.id} customer={c} busy={busy} choose={choose} />)}
            </ul>
            {shown.length === 0 && <p className={`mt-5 ${QUIET}`}>{TABS.find((t) => t.group === tab)!.empty}</p>}
          </>
        )}
      </div>
    </main>
  );
}
