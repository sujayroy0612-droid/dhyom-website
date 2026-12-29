"use client";

import { useEffect, useState } from "react";
import { adminFetch } from "@/lib/admin/fetch";
import type { Total, Visitors as Counts } from "@/lib/visits/types";

const QUIET = "text-[rgba(232,234,242,0.68)]";
const RANGES = [
  { days: 1, label: "Today" },
  { days: 7, label: "7 days" },
  { days: 28, label: "28 days" },
];
const STEPS = [
  { key: "product_view", label: "Product pages opened" },
  { key: "add_to_cart", label: "Added to cart" },
  { key: "checkout_started", label: "Checkout started" },
  { key: "purchase_completed", label: "Orders placed" },
];

const day = (date: string) => new Date(`${date}T12:00:00+05:30`).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" });
const words = (slug: string) => slug.charAt(0).toUpperCase() + slug.slice(1).replace(/-/g, " ");
const pageName = (path: string) => (path === "/" ? "Home page" : path.startsWith("/") ? words(path.split("/").pop()!) : path);

/** A bar for each line, so the biggest is seen first. */
function Bars({ title, rows, name = (n) => n }: { title: string; rows: Total[]; name?: (name: string) => string }) {
  const most = Math.max(1, ...rows.map((r) => r.n));
  return (
    <section className="manager-panel p-4 sm:p-5">
      <h3 className="mb-3 text-lg font-semibold text-gold">{title}</h3>
      {rows.length === 0 && <p className={QUIET}>Nothing yet.</p>}
      <ul className="space-y-3">
        {rows.map((r) => (
          <li key={r.name}>
            <div className="flex items-baseline justify-between gap-4 leading-tight">
              <span className="min-w-0 break-words text-white">{name(r.name)}</span>
              <span className="tabular-nums">{r.n}</span>
            </div>
            <div aria-hidden="true" className="mt-1.5 h-1.5 rounded-full bg-[rgba(232,184,74,0.12)]">
              <div className="h-full rounded-full bg-gold" style={{ width: `${(r.n / most) * 100}%` }} />
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Every visit to the shop as totals. Nobody is followed and no personal detail is kept. */
export default function Visitors() {
  const [days, setDays] = useState(7);
  const [counts, setCounts] = useState<Counts | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let current = true;
    setError("");
    setCounts(null);
    adminFetch(`/api/admin/marketing-agent/visitors?days=${days}`)
      .then(async (res) => {
        const json = await res.json();
        if (!res.ok) throw new Error(json.error);
        if (current) setCounts(json.visitors);
      })
      .catch((e: Error) => current && setError(e.message || "Could not load your visitors."));
    return () => { current = false; };
  }, [days]);

  const c = counts;
  return (
    <>
      <a href="#team" className="inline-block py-2 text-base text-gold underline">Back to your team</a>
      <h2 className="text-2xl font-semibold text-gold">Visitors</h2>
      <p className={`mb-5 mt-1 ${QUIET}`}>
        Every visit to dhyom.in, also from people who say no to cookies. These are totals only: no names, and one person who comes twice is 2 visits. Your own visits are left out on any phone or laptop where you have opened this app.
      </p>
      <div role="group" aria-label="Period" className="mb-6 flex gap-2">
        {RANGES.map((r) => (
          <button key={r.days} aria-pressed={days === r.days} onClick={() => setDays(r.days)}
            className={`min-h-[44px] rounded-full px-5 text-base font-semibold ${days === r.days ? "manager-primary" : "border border-[rgba(232,184,74,0.4)] text-gold"}`}>
            {r.label}
          </button>
        ))}
      </div>
      {error && <p role="alert" className="mb-6 rounded-md border border-[#c86464] bg-[#3a1418] px-4 py-3 text-base">{error}</p>}
      {!c && !error && <p className={QUIET}>Loading…</p>}
      {c && !c.counting_since && <p>Counting has started. The first visit appears here as soon as someone opens the shop.</p>}
      {c?.counting_since && (
        <div className="space-y-4">
          <section className="manager-panel p-4 sm:p-5">
            <p className="text-5xl font-semibold tabular-nums text-white">{c.visits}</p>
            <p className="mt-1">{c.visits === 1 ? "visit" : "visits"}, {c.pages_opened} {c.pages_opened === 1 ? "page" : "pages"} opened</p>
            <p className={`mt-1 text-base ${QUIET}`}>
              {c.visits_before === null ? `Counting started on ${day(c.counting_since)}, so there is nothing to compare with yet.` : `${c.visits_before} in the same time before that.`}
              {c.probably_robots > 0 && ` ${c.probably_robots} more came from places full of computers, such as Facebook's, so they are probably robots and are left out.`}
            </p>
          </section>
          {c.by_day.length > 1 && <Bars title="Day by day" rows={c.by_day.filter((d) => d.day >= c.counting_since!).reverse().map((d) => ({ name: d.day, n: d.visits }))} name={day} />}
          <Bars title="Where they came from" rows={c.sources} />
          <Bars title="Steps to an order" rows={STEPS.map((s) => ({ name: s.label, n: c.steps[s.key] ?? 0 }))} />
          <Bars title="Pages they opened" rows={c.pages} name={pageName} />
          <Bars title="Place" rows={c.places} />
          <Bars title="Phone or computer" rows={c.devices} />
          <p className={`text-base ${QUIET}`}>The place is a guess from the internet connection, so it can be the wrong city.</p>
        </div>
      )}
      <a href="#chat/website" className="mt-6 inline-flex min-h-[44px] items-center rounded-full border border-[rgba(232,184,74,0.5)] px-5 text-base font-semibold text-gold hover:bg-[rgba(232,184,74,0.1)]">
        Ask about your visitors
      </a>
    </>
  );
}
