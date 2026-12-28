"use client";

import { useEffect, useState } from "react";
import { adminFetch } from "@/lib/admin/fetch";
import type { Backlink } from "@/lib/marketing/types";

const API = "/api/admin/marketing-agent/backlinks";
const QUIET = "text-[rgba(232,234,242,0.68)]";
const BUTTON = "min-h-[44px] rounded-md px-5 text-base font-semibold disabled:opacity-50";

const KIND: Record<Backlink["kind"], string> = {
  directory: "Business listing",
  article: "Article or blog",
  creator: "Creator",
  own_site: "Your own page",
  other: "Other website",
};

/** In the order the owner needs them. */
const GROUPS: { status: Backlink["status"]; title: string; empty?: string }[] = [
  { status: "ready", title: "Ready for your OK", empty: "Nothing is waiting for you." },
  { status: "approved", title: "You said yes, being done" },
  { status: "sent", title: "Sent, waiting for the website" },
  { status: "live", title: "Live links to dhyom.in", empty: "No new link is live yet." },
  { status: "found", title: "Found, being prepared" },
  { status: "skipped", title: "Not doing" },
];

const day = (iso: string) => new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" });

function Place({ place: p, busy, answer }: { place: Backlink; busy: boolean; answer: (place: Backlink, yes: boolean) => void }) {
  const open = p.status === "live" && p.live_url ? { href: p.live_url, text: "See the link" } : { href: p.url, text: "Open the website" };
  return (
    <li className="manager-panel p-4 sm:p-5">
      <p className="text-sm text-gold">{KIND[p.kind]} · {day(p.updated_at)}</p>
      <h3 className="break-words text-lg font-semibold text-white">{p.name}</h3>
      {p.why && <p className={`mt-1 break-words ${QUIET}`}>{p.why}</p>}
      {p.next_step && p.status !== "skipped" && (
        <p className="mt-2 break-words"><span className="text-gold">Next: </span>{p.next_step}</p>
      )}
      {p.message && (
        <details className="mt-2" open={p.status === "ready"}>
          <summary className="cursor-pointer py-2 text-base text-gold">The text we send</summary>
          <p className="whitespace-pre-line break-words rounded-md bg-night px-3 py-2.5 text-base">{p.message}</p>
        </details>
      )}
      <a href={open.href} target="_blank" rel="noreferrer" className="inline-block py-2 text-base text-gold underline">{open.text}</a>
      {p.status === "ready" && (
        <div className="mt-2 flex flex-wrap gap-3">
          <button disabled={busy} onClick={() => answer(p, true)} className={`${BUTTON} manager-primary`}>Yes, go ahead</button>
          <button disabled={busy} onClick={() => answer(p, false)} className={`${BUTTON} border border-[rgba(232,184,74,0.4)] text-gold`}>Not this one</button>
        </div>
      )}
    </li>
  );
}

/** The SEO manager's backlinks: what was found, what needs a yes, and what is live. */
export default function Backlinks({ onChanged }: { onChanged: () => void }) {
  const [places, setPlaces] = useState<Backlink[] | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    adminFetch(API)
      .then(async (res) => {
        const json = await res.json();
        if (!res.ok) throw new Error(json.error);
        setPlaces(json.backlinks);
      })
      .catch((e: Error) => setError(e.message || "Could not load your backlinks."));
  }, []);

  const answer = async (place: Backlink, yes: boolean) => {
    setBusy(true);
    setError("");
    try {
      const res = await adminFetch(API, { method: "POST", body: JSON.stringify({ id: place.id, updated_at: place.updated_at, yes }) });
      const json = await res.json();
      if (json.backlinks) setPlaces(json.backlinks);
      if (!res.ok) throw new Error(json.error);
      onChanged();
    } catch (e) {
      setError(e instanceof Error ? e.message : "That did not save. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <a href="#team" className="inline-block py-2 text-base text-gold underline">Back to your team</a>
      <h2 className="text-2xl font-semibold text-gold">Backlinks</h2>
      <p className={`mb-6 mt-1 ${QUIET}`}>
        Links from other websites help Google trust dhyom.in. Your SEO Manager looks for new places every week. Nothing is sent before you say yes.
      </p>
      {error && <p role="alert" className="mb-6 rounded-md border border-[#c86464] bg-[#3a1418] px-4 py-3 text-base">{error}</p>}
      {!places && !error && <p className={QUIET}>Loading…</p>}
      {places?.length === 0 && <p>The first list is being made. It appears here when it is ready.</p>}
      {!!places?.length && GROUPS.map(({ status, title, empty }) => {
        const group = places.filter((p) => p.status === status);
        if (group.length === 0 && !empty) return null;
        return (
          <section key={status} className="mb-9">
            <h3 className="mb-3 text-xl font-semibold text-white">{title} ({group.length})</h3>
            {group.length === 0 && <p className={QUIET}>{empty}</p>}
            <ul className="space-y-3">
              {group.map((p) => <Place key={p.id} place={p} busy={busy} answer={answer} />)}
            </ul>
          </section>
        );
      })}
      <a href="#chat/backlinks" className="inline-flex min-h-[44px] items-center rounded-full border border-[rgba(232,184,74,0.5)] px-5 text-base font-semibold text-gold hover:bg-[rgba(232,184,74,0.1)]">
        Ask for a change
      </a>
    </>
  );
}
