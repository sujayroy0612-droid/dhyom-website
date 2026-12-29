"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Backlinks from "@/components/manager/Backlinks";
import Calendar from "@/components/manager/Calendar";
import Chat, { RequestAnswer } from "@/components/manager/Chat";
import Emblem from "@/components/manager/Emblem";
import More from "@/components/manager/More";
import Visitors from "@/components/manager/Visitors";
import { adminFetch } from "@/lib/admin/fetch";
import { AGENT_NAMES, DEPARTMENTS, SIGNATURE, writesEmails, type AgentLine, type DashboardData, type Lead, type Mode, type OwnerRequest, type Talker } from "@/lib/marketing/types";

const API = "/api/admin/marketing-agent";

const TABS = [
  { key: "chat", label: "Chat", icon: "M4 5h16v11H10l-5 4v-4H4z" },
  { key: "today", label: "Today", icon: "M9 6h11M9 12h11M9 18h11M3.5 6l1 1 2-2M3.5 12l1 1 2-2M3.5 18l1 1 2-2" },
  { key: "calendar", label: "Calendar", icon: "M4 6h16v14H4zM4 10.5h16M8.5 3.5V7M15.5 3.5V7M8 14h2M14 14h2M8 17h2" },
  { key: "team", label: "Team", icon: "M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7ZM2.5 20c0-3.6 2.9-6 6.5-6s6.5 2.4 6.5 6M16 4.5a3.5 3.5 0 0 1 0 6.3M18 14.5c2.2.8 3.5 2.8 3.5 5.5" },
  { key: "more", label: "More", icon: "M4 6h16M4 12h16M4 18h16" },
] as const;
/** These have no button of their own: they open from the team. */
const TEAM_PAGES = ["backlinks", "visitors"] as const;
type Tab = (typeof TABS)[number]["key"] | (typeof TEAM_PAGES)[number];
const teamPage = (key: string) => TEAM_PAGES.find((p) => p === key);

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
  working: { label: "Working", color: "#63E6E2" },
  waiting: { label: "Waiting", color: "#E8B84A" },
  off: { label: "Off", color: "#A3A6B5" },
  problem: { label: "Problem", color: "#F08A8A" },
};

const CARD = "manager-panel p-4 sm:p-5";
const FIELD = "mt-1 w-full rounded-md border border-[rgba(232,184,74,0.25)] bg-night px-3 py-2.5 text-base text-white focus:border-gold focus:outline-none";
const BUTTON = "min-h-[44px] rounded-md px-5 text-base font-semibold disabled:opacity-50";
const QUIET = "text-[rgba(232,234,242,0.68)]";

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
      <p className="text-sm text-gold">{KIND[lead.kind]}</p>
      <h3 className="text-xl font-semibold text-white">{lead.name}</h3>
      <p className={`mt-1 ${QUIET}`}>{lead.why}</p>
      <p className="mt-1 break-words text-sm">
        {lead.email} ·{" "}
        <a href={lead.source_url} target="_blank" rel="noreferrer" className="text-gold underline">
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
        <summary className="cursor-pointer py-2 text-sm text-gold">Follow-up and signature</summary>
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
          className={`${BUTTON} manager-primary`}
        >
          Approve
        </button>
        <button
          disabled={busy}
          onClick={() => send({ action: "skip", id: lead.id })}
          className={`${BUTTON} border border-[rgba(232,184,74,0.4)] text-gold`}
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
    <a href={here ? href.slice(href.indexOf("#")) : href} {...(here ? {} : { target: "_blank", rel: "noreferrer" })} className="inline-block py-2 text-base text-gold underline">
      Open
    </a>
  );
}

function NeedsYou({ team, busy, send }: { team: AgentLine[]; busy: boolean; send: Send }) {
  const needs = team.filter((a) => a.needsYou);
  return (
    <Section title={`Needs you (${needs.length})`}>
      {needs.length === 0 && <p className={QUIET}>Nothing right now. Your agents are getting on with it.</p>}
      <ul className="space-y-3">
        {needs.map((a) => (
          <li key={a.key} className={CARD}>
            <p className="text-sm text-gold">{a.name}{a.updatedAt && ` · from ${day(a.updatedAt)}`}</p>
            <p className="text-white">{a.needsYou}</p>
            <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
              {a.canTick && (
                <button disabled={busy} onClick={() => send({ action: "need_done", agent: a.key, need: a.needsYou })} className={`${BUTTON} mt-2 border border-[rgba(232,184,74,0.4)] text-gold`}>
                  I have done this
                </button>
              )}
              {a.link && <AgentLink href={a.link} />}
            </div>
          </li>
        ))}
      </ul>
    </Section>
  );
}

/** Who the owner is talking to, above the chat: the manager, the heads, and one agent when its chat is open. */
function Talkers({ talker }: { talker?: Talker }) {
  const current = useRef<HTMLAnchorElement>(null);
  useEffect(() => {
    current.current?.scrollIntoView({ block: "nearest", inline: "center" });
  }, [talker?.key]);
  const people: { key: string; name: string }[] = [{ key: "", name: "Manager" }, ...DEPARTMENTS];
  if (talker && !people.some((p) => p.key === talker.key)) people.splice(1, 0, talker);
  return (
    <nav aria-label="Who to talk to" className="flex shrink-0 gap-2 overflow-x-auto px-4 py-2 [scrollbar-width:none]">
      {people.map((p) => {
        const here = p.key === (talker?.key ?? "");
        return (
          <a
            key={p.key}
            ref={here ? current : undefined}
            href={p.key ? `#chat/${p.key}` : "#chat"}
            aria-current={here ? "true" : undefined}
            className={`flex min-h-[44px] shrink-0 items-center rounded-full border px-4 text-base ${
              here ? "border-gold bg-[rgba(232,184,74,0.14)] font-semibold text-gold" : `border-[rgba(232,184,74,0.25)] ${QUIET} hover:text-white`
            }`}
          >
            {p.name}
          </a>
        );
      })}
    </nav>
  );
}

const REQUESTS_SEEN = "dhyom_manager_requests_seen";

function RequestList({ requests }: { requests: OwnerRequest[] }) {
  return (
    <ul className="space-y-3">
      {requests.map((r) => (
        <li key={r.id} className={CARD}>
          <p className="text-sm text-gold">{AGENT_NAMES[r.agent]} · {day(r.created_at)}</p>
          <p className="break-words text-white">{r.request}</p>
          <RequestAnswer request={r} />
          {r.status === "new" && <p className={`text-base ${QUIET}`}>Your team checks every 2 hours, from 10 AM to 10 PM, while your laptop is on with the Claude app open.</p>}
        </li>
      ))}
    </ul>
  );
}

/** Open requests stay in view. Answered ones move to a closed list, which says when an answer is new. */
function Requests({ requests }: { requests: OwnerRequest[] }) {
  const [seen, setSeen] = useState(Infinity);
  useEffect(() => {
    try {
      const saved = localStorage.getItem(REQUESTS_SEEN);
      if (!saved) localStorage.setItem(REQUESTS_SEEN, String(Date.now()));
      setSeen(Number(saved ?? Date.now()));
    } catch {}
  }, []);

  if (requests.length === 0) return null;
  // An answer that asks something back still waits for the owner
  const done = (r: OwnerRequest) => r.status === "answered" && !r.reply?.trim().endsWith("?");
  const open = requests.filter((r) => !done(r));
  const finished = requests.filter(done);
  const fresh = finished.filter((r) => new Date(r.updated_at).getTime() > seen).length;
  return (
    <Section title="What you asked for">
      {open.length === 0 ? <p className={QUIET}>Everything you asked for is finished.</p> : <RequestList requests={open} />}
      {finished.length > 0 && (
        <details
          className="mt-3"
          onToggle={(e) => {
            // Noted for next time, so "new" stays on screen while the owner reads
            if (e.currentTarget.open) try { localStorage.setItem(REQUESTS_SEEN, String(Date.now())); } catch {}
          }}
        >
          <summary className="cursor-pointer py-2.5 text-base text-gold">
            Finished requests ({finished.length}){fresh > 0 && <strong className="text-signal"> · {fresh === 1 ? "1 new answer" : `${fresh} new answers`}</strong>}
          </summary>
          <RequestList requests={finished} />
        </details>
      )}
    </Section>
  );
}

function StatusDot({ status }: { status: AgentLine["status"] }) {
  const { color } = AGENT_STATUS[status];
  return <span aria-hidden="true" className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: color, boxShadow: status === "off" ? "none" : `0 0 10px ${color}` }} />;
}

const agentsOf = (team: AgentLine[], agents: readonly string[]) => team.filter((a) => agents.includes(a.key));
const TALK = "inline-flex min-h-[44px] shrink-0 items-center rounded-full border border-[rgba(232,184,74,0.5)] px-5 text-base font-semibold text-gold hover:bg-[rgba(232,184,74,0.1)]";

function Chevron({ className }: { className: string }) {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={`shrink-0 text-gold transition-transform ${className}`}>
      <path d="m6 9 6 6 6-6" />
    </svg>
  );
}

function Agent({ agent: a }: { agent: AgentLine }) {
  return (
    <li className="border-t border-[rgba(232,184,74,0.15)]">
      <details className="group">
        <summary className="flex min-h-[52px] cursor-pointer list-none items-center gap-3 px-4 py-2 hover:bg-[rgba(232,184,74,0.06)] [&::-webkit-details-marker]:hidden">
          <StatusDot status={a.status} />
          <span className="min-w-0 flex-1 leading-tight text-white">{a.name}</span>
          <span className={`text-sm ${a.needsYou ? "font-semibold text-gold" : QUIET}`}>{a.needsYou ? "Needs you" : AGENT_STATUS[a.status].label}</span>
          <Chevron className="group-open:rotate-180" />
        </summary>
        <div className="px-4 pb-4 text-base leading-snug">
          {a.job && <p className={QUIET}>{a.job}</p>}
          <p className="mt-1.5 break-words">{a.summary}</p>
          {a.needsYou && <p className="mt-1.5 text-gold">{a.needsYou}</p>}
          {a.updatedAt && (
            <p className={`mt-1.5 text-sm ${a.stale ? "text-gold" : QUIET}`}>
              {a.stale ? `No news since ${day(a.updatedAt)}, so check it` : `Reported ${day(a.updatedAt)}`}
            </p>
          )}
          <div className="mt-3 flex items-center gap-5">
            <a href={`#chat/${a.key}`} className={TALK}>Talk</a>
            {a.link && <AgentLink href={a.link} />}
          </div>
        </div>
      </details>
    </li>
  );
}

/** One head. Its agents stay hidden until the owner opens it. */
function Department({ department: d, agents }: { department: Talker; agents: AgentLine[] }) {
  const needs = agents.filter((a) => a.needsYou).length;
  return (
    <li className="manager-panel overflow-hidden">
      <details className="group/head">
        <summary className="flex cursor-pointer list-none items-center gap-3 px-4 py-4 hover:bg-[rgba(232,184,74,0.06)] [&::-webkit-details-marker]:hidden">
          <div className="min-w-0 flex-1 leading-tight">
            <h3 className="text-lg font-semibold text-gold">{d.name}</h3>
            <p className={`mt-0.5 text-base ${QUIET}`}>{d.job}</p>
            {needs > 0 && <p className="mt-1 text-sm font-semibold text-signal">{needs === 1 ? "1 needs you" : `${needs} need you`}</p>}
          </div>
          <Chevron className="group-open/head:rotate-180" />
        </summary>
        <div className="px-4 pb-4">
          <a href={`#chat/${d.key}`} className={TALK}>Talk to your {d.name}</a>
        </div>
        <ul>{agents.map((a) => <Agent key={a.key} agent={a} />)}</ul>
      </details>
    </li>
  );
}

/** The company, from the marketing manager down. */
function Team({ team }: { team: AgentLine[] }) {
  return (
    <Section title="Your team">
      <div className={`${CARD} mx-auto flex max-w-md items-center gap-4`}>
        <Emblem size={52} />
        <div className="min-w-0 flex-1 leading-tight">
          <h3 className="text-lg font-semibold text-white">Marketing Manager</h3>
          <p className={`text-base ${QUIET}`}>Leads every team, reports to you</p>
        </div>
        <a href="#chat" className={TALK}>Talk</a>
      </div>
      <div aria-hidden="true" className="mx-auto h-6 w-px bg-[rgba(232,184,74,0.5)]" />
      <ul className="grid items-start gap-4 border-t border-[rgba(232,184,74,0.5)] pt-4 md:grid-cols-2">
        {DEPARTMENTS.map((d) => (
          <Department key={d.key} department={d} agents={agentsOf(team, d.agents)} />
        ))}
      </ul>
    </Section>
  );
}

/** Beside the chat on a laptop: every agent's state at a glance. */
function LiveTeam({ team }: { team: AgentLine[] }) {
  return (
    <aside aria-label="Your team now" className="relative hidden overflow-y-auto border-l border-[rgba(232,184,74,0.18)] p-5 xl:col-start-3 xl:row-span-2 xl:row-start-1 xl:block">
      {DEPARTMENTS.map((d) => (
        <section key={d.key} className="mb-5">
          <h2 className="px-2 text-base font-semibold text-gold">{d.name}</h2>
          <ul className="mt-1">
            {agentsOf(team, d.agents).map((a) => (
              <li key={a.key}>
                <a href={a.needsYou ? "#today" : `#chat/${a.key}`} className="flex min-h-[40px] items-center gap-3 rounded-lg px-2 py-1 leading-tight hover:bg-[rgba(232,184,74,0.08)]">
                  <StatusDot status={a.status} />
                  <span className="min-w-0 flex-1 text-base text-white">{a.name}</span>
                  <span className={`text-sm ${a.needsYou ? "font-semibold text-gold" : QUIET}`}>{a.needsYou ? "Needs you" : AGENT_STATUS[a.status].label}</span>
                </a>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </aside>
  );
}

function WhatsAppText({ title, note, text }: { title: string; note?: string; text: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <li className={CARD}>
      <strong className="text-white">{title}</strong>
      {note && <p className={`text-base ${QUIET}`}>{note}</p>}
      <p className="mt-2 whitespace-pre-line">{text}</p>
      <div className="mt-3 flex flex-wrap gap-3">
        <button
          onClick={() => navigator.clipboard.writeText(text).then(() => setCopied(true))}
          className={`${BUTTON} border border-[rgba(232,184,74,0.4)] text-gold`}
        >
          {copied ? "Copied" : "Copy"}
        </button>
        <a
          href={`https://wa.me/?text=${encodeURIComponent(text)}`}
          target="_blank"
          rel="noreferrer"
          className={`${BUTTON} inline-flex items-center manager-primary`}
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
      <h2 className="mb-3 text-2xl font-semibold text-gold">{title}</h2>
      {children}
    </section>
  );
}

export default function MarketingAgentPage() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [tab, setTab] = useState<Tab>("chat");
  const [talkingTo, setTalkingTo] = useState(""); // an agent's key, or empty for the manager
  const [opened, setOpened] = useState<string[]>([]); // chats stay open behind the others, so an answer is never cut off
  const panelRef = useRef<HTMLDivElement>(null);

  // The tab lives in the address, so Telegram buttons and the phone's back button work
  useEffect(() => {
    const read = () => {
      const hash = window.location.hash.slice(1);
      const agent = hash.match(/^chat\/(\w+)$/)?.[1] ?? "";
      if (agent || hash === "chat" || hash === "") {
        setTalkingTo(agent);
        if (agent) setOpened((prev) => (prev.includes(agent) ? prev : [...prev, agent]));
      }
      const next = TABS.find((t) => t.key === hash)?.key ?? teamPage(hash) ?? (hash === "approve" ? "today" : "chat");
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

  // Look for an agent's answer while one is awaited, and whenever the owner comes back to the app
  const awaiting = !!data?.requests.some((r) => r.status !== "answered");
  useEffect(() => {
    const refresh = () => { if (document.visibilityState === "visible") void load().catch(() => {}); };
    document.addEventListener("visibilitychange", refresh);
    const timer = awaiting ? setInterval(refresh, 60_000) : undefined;
    return () => {
      document.removeEventListener("visibilitychange", refresh);
      clearInterval(timer);
    };
  }, [awaiting, load]);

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
  const talkers: Talker[] = [...DEPARTMENTS, ...(data?.team ?? [])];
  const talker = talkers.find((t) => t.key === talkingTo);
  const current = MODES.find((m) => m.mode === data?.mode);

  return (
    <div className={`manager flex h-[100dvh] flex-col pt-[env(safe-area-inset-top)] text-[1.05rem] leading-relaxed text-[rgba(232,234,242,0.92)] lg:grid lg:grid-cols-[270px_minmax(0,1fr)] lg:grid-rows-[auto_minmax(0,1fr)] ${tab === "team" || tab === "calendar" ? "" : "xl:grid-cols-[270px_minmax(0,1fr)_320px]"}`}>
      <div aria-hidden="true" className="manager-grid pointer-events-none fixed inset-0" />

      <header className="relative flex items-center gap-3 border-b border-[rgba(232,184,74,0.18)] px-4 py-2.5 lg:border-b-0 lg:border-r lg:py-5">
        <Emblem size={46} />
        <div className="leading-tight">
          <h1 className="text-xl font-semibold text-white">Dhyom Manager</h1>
          <p className={`text-sm ${QUIET}`}>Head of all your agents</p>
        </div>
      </header>

      <div className={tab === "chat" ? "relative flex min-h-0 flex-1 flex-col lg:col-start-2 lg:row-span-2 lg:row-start-1" : "hidden"}>
        <Talkers talker={talker} />
        {[undefined, ...talkers.filter((t) => opened.includes(t.key))].map((agent) => {
          const visible = tab === "chat" && agent?.key === talker?.key;
          return (
            <div key={agent?.key ?? "manager"} className={visible ? "min-h-0 flex-1" : "hidden"}>
              <Chat agent={agent} requests={data?.requests ?? null} visible={visible} onChanged={() => void load().catch(() => {})} />
            </div>
          );
        })}
      </div>

      <main ref={panelRef} className={tab === "chat" ? "hidden" : "relative flex-1 overflow-y-auto overscroll-contain px-4 py-6 lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:py-10"}>
        <div className={`mx-auto ${tab === "calendar" ? "max-w-6xl" : tab === "team" ? "max-w-4xl" : "max-w-2xl"}`}>
          {error && (
            <p role="alert" className="sticky top-0 z-10 mb-6 rounded-md border border-[#c86464] bg-[#3a1418] px-4 py-3 text-base">{error}</p>
          )}
          {tab === "more" && <More />}
          {tab === "calendar" && <Calendar onChanged={() => void load().catch(() => {})} />}
          {tab === "backlinks" && <Backlinks onChanged={() => void load().catch(() => {})} />}
          {tab === "visitors" && <Visitors />}
          {tab !== "more" && tab !== "calendar" && !teamPage(tab) && !data && !error && <p className={QUIET}>Loading…</p>}

          {tab === "today" && data && (
            <>
              <NeedsYou team={data.team} busy={busy} send={send} />
              {replies.length > 0 && (
                <Section title="Answer these people">
                  <ul className="space-y-3">
                    {replies.map((l) => (
                      <li key={l.id} className={CARD}>
                        <strong className="text-white">{l.name}</strong> replied{l.replied_at && ` on ${day(l.replied_at)}`}.{" "}
                        <a
                          href={`https://mail.google.com/mail/?authuser=dhyomecom@gmail.com#search/${encodeURIComponent(`from:${l.email}`)}`}
                          target="_blank"
                          rel="noreferrer"
                          className="text-gold underline"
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
                      <p className="text-sm text-gold">Website guide</p>
                      <h3 className="text-xl font-semibold text-white">{data.guide.title}</h3>
                      <a href={data.guide.url} target="_blank" rel="noreferrer" className={`${BUTTON} mt-3 inline-flex items-center manager-primary`}>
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
                              <strong className={`text-white ${t.done ? "line-through opacity-60" : ""}`}>{t.title}</strong>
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
                        <tr key={key} className="border-t border-[rgba(232,184,74,0.15)]">
                          <td className="py-2 pr-3">{nice(key)}</td>
                          <td className="pr-3">{n.last_week.toLocaleString("en-IN")}</td>
                          <td className="font-semibold text-white">{n.this_week.toLocaleString("en-IN")}</td>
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
              <Requests requests={data.requests} />
              <Section title="Planning and emails">
                <div className="grid grid-cols-3 overflow-hidden rounded-lg border border-[rgba(232,184,74,0.35)]" role="group" aria-label="Agent switch">
                  {MODES.map((m) => (
                    <button
                      key={m.mode}
                      disabled={busy}
                      aria-pressed={data.mode === m.mode}
                      onClick={() => send({ action: "mode", mode: m.mode })}
                      className={`min-h-[48px] px-1 text-base font-semibold ${data.mode === m.mode ? "manager-primary" : "text-gold"}`}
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
                      <li key={l.id} className="flex items-center justify-between gap-3 border-t border-[rgba(232,184,74,0.15)] py-2.5 text-base">
                        <span className="min-w-0">
                          <span className="block truncate text-white">{l.name}</span>
                          <span className={QUIET}>{STATUS[l.status]}{l.sent_at && l.status !== "approved" && `, ${day(l.followup_at ?? l.sent_at)}`}</span>
                        </span>
                        {l.status === "approved" && (
                          <button disabled={busy} onClick={() => send({ action: "skip", id: l.id })} className="min-h-[44px] shrink-0 px-2 text-gold underline">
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

      <nav aria-label="App" className="relative border-t border-[rgba(232,184,74,0.18)] bg-night pb-[env(safe-area-inset-bottom)] lg:col-start-1 lg:row-start-2 lg:border-r lg:border-t-0 lg:bg-transparent lg:px-3">
        <ul className="grid grid-cols-5 lg:grid-cols-1 lg:gap-1.5">
          {TABS.map(({ key, label, icon }) => {
            const here = tab === key || (key === "team" && !!teamPage(tab));
            return (
              <li key={key}>
                <a
                  href={`#${key}`}
                  aria-current={here ? "page" : undefined}
                  className={`relative flex min-h-[60px] flex-col items-center justify-center gap-0.5 text-sm leading-tight lg:min-h-[50px] lg:flex-row lg:justify-start lg:gap-3 lg:rounded-xl lg:px-4 lg:text-lg ${
                    here
                      ? "font-semibold text-gold before:absolute before:inset-x-6 before:top-0 before:h-0.5 before:bg-gold before:shadow-[0_0_12px_#E8B84A] lg:bg-[rgba(232,184,74,0.10)] lg:before:inset-x-auto lg:before:inset-y-3 lg:before:left-0 lg:before:h-auto lg:before:w-0.5"
                      : `${QUIET} hover:text-white`
                  }`}
                >
                  <svg width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d={icon} />
                  </svg>
                  {label}
                  {key === "today" && needs > 0 && (
                    <span className="absolute left-1/2 top-1.5 ml-2 flex h-5 min-w-5 items-center justify-center rounded-full bg-signal px-1 text-xs font-bold leading-none text-night lg:static lg:ml-auto">
                      {needs}<span className="sr-only"> need you</span>
                    </span>
                  )}
                </a>
              </li>
            );
          })}
        </ul>
      </nav>

      {data && tab !== "team" && tab !== "calendar" && <LiveTeam team={data.team} />}
    </div>
  );
}
