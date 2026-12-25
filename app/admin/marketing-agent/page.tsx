"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Diya from "@/components/Diya";
import Chat from "@/components/manager/Chat";
import More from "@/components/manager/More";
import { adminFetch } from "@/lib/admin/fetch";
import { SIGNATURE, writesEmails, type AgentLine, type DashboardData, type Lead, type Mode } from "@/lib/marketing/types";

const API = "/api/admin/marketing-agent";

const TABS = [
  { key: "chat", label: "Chat", icon: "M4 5h16v11H10l-5 4v-4H4z" },
  { key: "today", label: "Today", icon: "M5 6h14v14H5zM5 10h14M9 3.5V7M15 3.5V7M9 15l2 2 4-4" },
  { key: "team", label: "Team", icon: "M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7ZM2.5 20c0-3.6 2.9-6 6.5-6s6.5 2.4 6.5 6M16 4.5a3.5 3.5 0 0 1 0 6.3M18 14.5c2.2.8 3.5 2.8 3.5 5.5" },
  { key: "more", label: "More", icon: "M4 6h16M4 12h16M4 18h16" },
] as const;
type Tab = (typeof TABS)[number]["key"];

const MODES: { mode: Mode; label: string; note: string }[] = [
  { mode: "off", label: "Off", note: "The agent does nothing and costs nothing." },
  { mode: "prepare", label: "No emails", note: "Plans your week and sends your daily report. Writes no emails to shops or creators." },
  { mode: "send", label: "With emails", note: "Also finds shops and creators, writes to them, and sends only the emails you approve, up to 5 a day." },
];

const KIND = { creator: "Creator", gifting: "Gifting partner", corporate: "Company gifting" };

const STATUS: Record<Lead["status"], string> = {
  draft: "Waiting for you",
  approved: "Approved, not sent yet",
  sending: "Check your Gmail Sent folder",
  sent: "Sent",
  followed_up: "Followed up",
  replied: "Replied",
  bounced: "Address did not work",
  failed: "Could not be sent",
  skipped: "Skipped",
};

const AGENT_STATUS: Record<AgentLine["status"], { label: string; color: string }> = {
  working: { label: "Working", color: "#8FC79A" },
  waiting: { label: "Waiting", color: "#E3B75F" },
  off: { label: "Off", color: "#A89BA2" },
  problem: { label: "Problem", color: "#F08A8A" },
};

const CARD = "rounded-lg border border-[rgba(196,163,115,0.22)] bg-[rgba(196,163,115,0.05)] p-4 sm:p-5";
const FIELD = "mt-1 w-full rounded-md border border-[rgba(196,163,115,0.25)] bg-[#1a0a12] px-3 py-2.5 text-base text-ivory focus:border-brass focus:outline-none";
const BUTTON = "min-h-[44px] rounded-md px-5 text-base font-semibold disabled:opacity-50";
const QUIET = "text-[rgba(245,237,224,0.68)]";

const nice = (key: string) => key.charAt(0).toUpperCase() + key.slice(1).replace(/_/g, " ");
const day = (iso: string) => new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" });

type Send = (body: Record<string, unknown>) => Promise<void>;

function Draft({ lead, busy, send }: { lead: Lead; busy: boolean; send: Send }) {
  const [subject, setSubject] = useState(lead.subject);
  const [body, setBody] = useState(lead.body);
  const [followup, setFollowup] = useState(lead.followup);
  const ready = subject.trim() && body.trim() && followup.trim();

  return (
    <li className={CARD}>
      <p className="text-sm text-brass">{KIND[lead.kind]}</p>
      <h3 className="text-xl font-semibold text-ivory">{lead.name}</h3>
      <p className={`mt-1 ${QUIET}`}>{lead.why}</p>
      <p className="mt-1 break-words text-sm">
        {lead.email} ·{" "}
        <a href={lead.source_url} target="_blank" rel="noreferrer" className="text-brass underline">
          where it&rsquo;s published
        </a>
      </p>
      <label className="mt-4 block text-sm">
        Subject
        <input value={subject} onChange={(e) => setSubject(e.target.value)} className={FIELD} />
      </label>
      <label className="mt-3 block text-sm">
        Email
        <textarea value={body} onChange={(e) => setBody(e.target.value)} rows={9} className={FIELD} />
      </label>
      <details className="mt-3">
        <summary className="cursor-pointer py-2 text-sm text-brass">Follow-up and signature</summary>
        <label className="block text-sm">
          Sent once after 4 days, only if they don&rsquo;t answer
          <textarea value={followup} onChange={(e) => setFollowup(e.target.value)} rows={3} className={FIELD} />
        </label>
        <p className={`mt-3 whitespace-pre-line text-sm ${QUIET}`}>{SIGNATURE}</p>
      </details>
      <div className="mt-4 flex gap-3">
        <button
          disabled={busy || !ready}
          onClick={() => send({ action: "approve", id: lead.id, subject, body, followup })}
          className={`${BUTTON} bg-brass text-black-plum`}
        >
          Approve
        </button>
        <button
          disabled={busy}
          onClick={() => send({ action: "skip", id: lead.id })}
          className={`${BUTTON} border border-[rgba(196,163,115,0.4)] text-brass`}
        >
          Skip
        </button>
      </div>
    </li>
  );
}

function AgentLink({ href }: { href: string }) {
  const here = href.includes("/admin/marketing-agent#");
  return (
    <a href={here ? href.slice(href.indexOf("#")) : href} {...(here ? {} : { target: "_blank", rel: "noreferrer" })} className="inline-block py-2 text-base text-brass underline">
      Open
    </a>
  );
}

function NeedsYou({ team }: { team: AgentLine[] }) {
  const needs = team.filter((a) => a.needsYou);
  return (
    <Section title={`Needs you (${needs.length})`}>
      {needs.length === 0 && <p className={QUIET}>Nothing right now. Your agents are getting on with it.</p>}
      <ul className="space-y-3">
        {needs.map((a) => (
          <li key={a.key} className={CARD}>
            <p className="text-sm text-brass">{a.name}</p>
            <p className="text-ivory">{a.needsYou}</p>
            {a.link && <AgentLink href={a.link} />}
          </li>
        ))}
      </ul>
    </Section>
  );
}

function Team({ team }: { team: AgentLine[] }) {
  return (
    <Section title="Your team">
      <ul>
        {team.map((a) => (
          <li key={a.key} className="border-t border-[rgba(196,163,115,0.15)] py-4">
            <div className="flex items-baseline justify-between gap-3">
              <h3 className="font-semibold text-ivory">{a.name}</h3>
              <span className="shrink-0 text-base font-semibold" style={{ color: AGENT_STATUS[a.status].color }}>
                {AGENT_STATUS[a.status].label}
              </span>
            </div>
            <p className={`text-base ${QUIET}`}>{a.job}</p>
            <p className="mt-1 break-words text-base">{a.summary}</p>
            {a.updatedAt && (
              <p className={`mt-1 text-sm ${a.stale ? "text-[#E3B75F]" : QUIET}`}>
                {a.stale ? `No news since ${day(a.updatedAt)}, so check it` : `Reported ${day(a.updatedAt)}`}
              </p>
            )}
            {a.link && !a.needsYou && <AgentLink href={a.link} />}
          </li>
        ))}
      </ul>
    </Section>
  );
}

function WhatsAppText({ title, note, text }: { title: string; note?: string; text: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <li className={CARD}>
      <strong className="text-ivory">{title}</strong>
      {note && <p className={`text-base ${QUIET}`}>{note}</p>}
      <p className="mt-2 whitespace-pre-line">{text}</p>
      <div className="mt-3 flex flex-wrap gap-3">
        <button
          onClick={() => navigator.clipboard.writeText(text).then(() => setCopied(true))}
          className={`${BUTTON} border border-[rgba(196,163,115,0.4)] text-brass`}
        >
          {copied ? "Copied" : "Copy"}
        </button>
        <a
          href={`https://wa.me/?text=${encodeURIComponent(text)}`}
          target="_blank"
          rel="noreferrer"
          className={`${BUTTON} inline-flex items-center bg-brass text-black-plum`}
        >
          Open WhatsApp
        </a>
      </div>
    </li>
  );
}

function Section({ title, id, children }: { title: string; id?: string; children: React.ReactNode }) {
  return (
    <section id={id} className="mb-9 scroll-mt-4">
      <h2 className="mb-3 text-2xl font-semibold text-brass">{title}</h2>
      {children}
    </section>
  );
}

export default function MarketingAgentPage() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [tab, setTab] = useState<Tab>("chat");
  const panelRef = useRef<HTMLDivElement>(null);

  // The tab lives in the address, so Telegram buttons and the phone's back button work
  useEffect(() => {
    const read = () => {
      const hash = window.location.hash.slice(1);
      const next = TABS.find((t) => t.key === hash)?.key ?? (hash === "approve" ? "today" : "chat");
      setTab(next);
      if (hash === "approve") setTimeout(() => document.getElementById("approve")?.scrollIntoView(), 50);
      else panelRef.current?.scrollTo({ top: 0 });
    };
    read();
    window.addEventListener("hashchange", read);
    return () => window.removeEventListener("hashchange", read);
  }, []);

  const load = useCallback(async () => {
    const res = await adminFetch(API);
    const json = await res.json();
    if (!res.ok) throw new Error(json.error);
    setData(json);
  }, []);

  useEffect(() => {
    load().catch((e: Error) => setError(e.message || "Could not load this page."));
  }, [load]);

  const send: Send = async (body) => {
    setBusy(true);
    setError("");
    try {
      const res = await adminFetch(API, { method: "POST", body: JSON.stringify(body) });
      if (!res.ok) throw new Error((await res.json()).error);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "That did not save. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  const emailsOn = !!data && writesEmails(data.mode);
  const drafts = emailsOn ? data.leads.filter((l) => l.status === "draft") : [];
  const replies = data?.leads.filter((l) => l.status === "replied") ?? [];
  const others = data?.leads.filter((l) => l.status !== "draft" && l.status !== "replied") ?? [];
  const needs = data?.team.filter((a) => a.needsYou).length ?? 0;
  const current = MODES.find((m) => m.mode === data?.mode);

  return (
    <div className="flex h-[100dvh] flex-col bg-[#12060e] pt-[env(safe-area-inset-top)] font-body text-lg leading-relaxed text-[rgba(245,237,224,0.9)]">
      <header className="flex items-center gap-3 border-b border-[rgba(196,163,115,0.20)] bg-black-plum px-4 py-2.5 text-brass">
        <Diya size={30} />
        <div className="leading-tight">
          <h1 className="text-xl font-semibold text-ivory">Dhyom Manager</h1>
          <p className={`text-base ${QUIET}`}>Head of all your agents</p>
        </div>
      </header>

      <div className={tab === "chat" ? "min-h-0 flex-1" : "hidden"}>
        <Chat visible={tab === "chat"} />
      </div>

      <main ref={panelRef} className={tab === "chat" ? "hidden" : "flex-1 overflow-y-auto overscroll-contain px-4 py-6"}>
        <div className="mx-auto max-w-2xl">
          {error && (
            <p role="alert" className="sticky top-0 z-10 mb-6 rounded-md border border-[#c86464] bg-[#3a1418] px-4 py-3 text-base">{error}</p>
          )}
          {tab === "more" && <More />}
          {tab !== "more" && !data && !error && <p className={QUIET}>Loading…</p>}

          {tab === "today" && data && (
            <>
              <NeedsYou team={data.team} />
              {replies.length > 0 && (
                <Section title="Answer these people">
                  <ul className="space-y-3">
                    {replies.map((l) => (
                      <li key={l.id} className={CARD}>
                        <strong className="text-ivory">{l.name}</strong> replied{l.replied_at && ` on ${day(l.replied_at)}`}.{" "}
                        <a
                          href={`https://mail.google.com/mail/?authuser=dhyomecom@gmail.com#search/${encodeURIComponent(`from:${l.email}`)}`}
                          target="_blank"
                          rel="noreferrer"
                          className="text-brass underline"
                        >
                          Open in Gmail
                        </a>
                      </li>
                    ))}
                  </ul>
                </Section>
              )}

              <Section id="approve" title={`${emailsOn ? "Emails and guides" : "Guides"} to approve (${drafts.length + (data.guide ? 1 : 0)})`}>
                <ul className="space-y-4">
                  {data.guide && (
                    <li className={CARD}>
                      <p className="text-sm text-brass">Website guide</p>
                      <h3 className="text-xl font-semibold text-ivory">{data.guide.title}</h3>
                      <a href={data.guide.url} target="_blank" rel="noreferrer" className={`${BUTTON} mt-3 inline-flex items-center bg-brass text-black-plum`}>
                        Read and approve
                      </a>
                    </li>
                  )}
                  {drafts.map((l) => <Draft key={l.id} lead={l} busy={busy} send={send} />)}
                </ul>
                {drafts.length === 0 && !data.guide && <p className={QUIET}>Nothing is waiting for you.</p>}
              </Section>

              <Section title="This week">
                {data.plan ? (
                  <div className={CARD}>
                    <p>{data.plan.result.plan.summary}</p>
                    <ul className="mt-4 space-y-4">
                      {data.plan.result.plan.tasks.map((t, index) => (
                        <li key={index}>
                          <label className="flex cursor-pointer gap-3">
                            <input
                              type="checkbox"
                              checked={t.done}
                              disabled={busy}
                              onChange={(e) => send({ action: "task", id: data.plan!.id, index, done: e.target.checked })}
                              className="mt-1.5 h-5 w-5 shrink-0 accent-[#C4A373]"
                            />
                            <span>
                              <strong className={`text-ivory ${t.done ? "line-through opacity-60" : ""}`}>{t.title}</strong>
                              <span className={QUIET}> · {t.minutes} min</span>
                              <span className={`block text-base ${QUIET}`}>{t.steps}</span>
                            </span>
                          </label>
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : (
                  <p className={QUIET}>Your 3 tasks appear here on Monday morning, once the agent is on.</p>
                )}
              </Section>

              {data.plan && (
                <Section title="WhatsApp this week">
                  <p className={`mb-3 text-base ${QUIET}`}>You send these yourself, only to people who wrote to you or bought from you.</p>
                  <ul className="space-y-3">
                    {data.plan.result.plan.whatsapp.status_posts.map((p) => (
                      <WhatsAppText key={p.text} title={`Status for ${p.day}`} note={`Show: ${p.show}`} text={p.text} />
                    ))}
                    {data.plan.result.plan.whatsapp.messages.map((m) => (
                      <WhatsAppText key={m.text} title={m.when} text={m.text} />
                    ))}
                  </ul>
                </Section>
              )}

              {data.plan && (
                <Section title="Last week in numbers">
                  <p className={`mb-2 text-base ${QUIET}`}>Counted on {day(data.plan.created_at)}. Each column is 7 days.</p>
                  <table className="w-full text-left text-base">
                    <thead className={QUIET}>
                      <tr><th className="py-2 font-normal">What</th><th className="font-normal">Before</th><th className="font-normal">Latest</th></tr>
                    </thead>
                    <tbody>
                      {Object.entries(data.plan.result.numbers).map(([key, n]) => (
                        <tr key={key} className="border-t border-[rgba(196,163,115,0.15)]">
                          <td className="py-2 pr-3">{nice(key)}</td>
                          <td className="pr-3">{n.last_week.toLocaleString("en-IN")}</td>
                          <td className="font-semibold text-ivory">{n.this_week.toLocaleString("en-IN")}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </Section>
              )}

            </>
          )}

          {tab === "team" && data && (
            <>
              <Team team={data.team} />
              <Section title="Planning and emails">
                <div className="grid grid-cols-3 overflow-hidden rounded-lg border border-[rgba(196,163,115,0.35)]" role="group" aria-label="Agent switch">
                  {MODES.map((m) => (
                    <button
                      key={m.mode}
                      disabled={busy}
                      aria-pressed={data.mode === m.mode}
                      onClick={() => send({ action: "mode", mode: m.mode })}
                      className={`min-h-[48px] px-1 text-base font-semibold ${data.mode === m.mode ? "bg-brass text-black-plum" : "text-brass"}`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
                <p className={`mt-2 text-base ${QUIET}`}>
                  {current?.note} {emailsOn && `Gmail is ${data.gmailReady ? "connected" : "not connected yet"}. `}AI cost in the last 7 days: $
                  {data.spentThisWeek.toFixed(2)} of ${data.weeklyLimit.toFixed(2)} for planning, and ${data.chatSpentThisWeek.toFixed(2)} of $
                  {data.weeklyChatLimit.toFixed(2)} for the chat.
                </p>
              </Section>

              {others.length > 0 && (
                <Section title="Everyone else">
                  <ul>
                    {others.map((l) => (
                      <li key={l.id} className="flex items-center justify-between gap-3 border-t border-[rgba(196,163,115,0.15)] py-2.5 text-base">
                        <span className="min-w-0">
                          <span className="block truncate text-ivory">{l.name}</span>
                          <span className={QUIET}>{STATUS[l.status]}{l.sent_at && l.status !== "approved" && `, ${day(l.followup_at ?? l.sent_at)}`}</span>
                        </span>
                        {l.status === "approved" && (
                          <button disabled={busy} onClick={() => send({ action: "skip", id: l.id })} className="min-h-[44px] shrink-0 px-2 text-brass underline">
                            Don&rsquo;t send
                          </button>
                        )}
                      </li>
                    ))}
                  </ul>
                </Section>
              )}
            </>
          )}
        </div>
      </main>

      <nav aria-label="App" className="border-t border-[rgba(196,163,115,0.25)] bg-black-plum pb-[env(safe-area-inset-bottom)]">
        <ul className="mx-auto grid max-w-2xl grid-cols-4">
          {TABS.map(({ key, label, icon }) => (
            <li key={key}>
              <a
                href={`#${key}`}
                aria-current={tab === key ? "page" : undefined}
                className={`relative flex min-h-[58px] flex-col items-center justify-center text-base leading-tight ${tab === key ? "font-semibold text-brass" : QUIET}`}
              >
                <svg width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d={icon} />
                </svg>
                {label}
                {key === "today" && needs > 0 && (
                  <span className="absolute left-1/2 top-1 ml-2 flex h-5 min-w-5 items-center justify-center rounded-full bg-brass px-1 text-sm font-semibold leading-none text-ink">
                    {needs}<span className="sr-only"> need you</span>
                  </span>
                )}
              </a>
            </li>
          ))}
        </ul>
      </nav>
    </div>
  );
}
