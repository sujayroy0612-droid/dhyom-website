"use client";

import { Fragment, useEffect, useRef, useState } from "react";
import Link from "next/link";
import Emblem from "@/components/manager/Emblem";
import { STORAGE_KEY, finishedChats, isFinished, noteSeen, putAway, takeBack, type FinishedChat } from "@/components/manager/finished";
import { adminFetch } from "@/lib/admin/fetch";
import { MAX_MESSAGE, type ChangeCard, type ContactCard, type ManagerChatRequest, type ManagerEvent } from "@/lib/marketing/chat-events";
import type { OwnerRequest, Talker } from "@/lib/marketing/types";

export type Item =
  | { kind: "user" | "assistant" | "problem"; text: string }
  | { kind: "contacts"; people: ContactCard[] }
  | { kind: "change"; card: ChangeCard; state: ChangeState; problem?: string; told?: boolean };
type ChangeState = "waiting" | "saving" | "saved" | "cancelled";

const storageKey = (agent?: Talker) => (agent ? `${STORAGE_KEY}_${agent.key}` : STORAGE_KEY);
const KEEP = 60;
const STARTERS = [
  "What needs me today?",
  "How are my sales this month?",
  "Which orders do I have to send?",
  "How are my reels doing?",
  "Which products are low in stock?",
  "Who asked something and did not buy?",
];

const AGENT_STARTERS = ["What are you working on now?", "What do you need from me?", "What did I ask you, and is it done?"];
const REEL_STARTERS = ["Give me 3 new reel ideas", "Plan my posts for next month", "I want to change a reel", "I want to change a script", ...AGENT_STARTERS];

/** The chats stay on this device, so logging out clears them all. */
export const forgetChats = () => {
  try {
    Object.keys(localStorage).filter((k) => k.startsWith(STORAGE_KEY)).forEach((k) => localStorage.removeItem(k));
  } catch {}
};

const LINK = "text-gold underline underline-offset-4";

/** Bold text and links, and nothing else, so a reply can never put other code on the page. */
function Inline({ text }: { text: string }) {
  return text.split(/(\*\*[^*]+\*\*|\[[^\]]+\]\([^)\s]+\)|https:\/\/[^\s]+[^\s.,;:!?)])/).map((part, i) => {
    if (i % 2 === 0) return <Fragment key={i}>{part}</Fragment>;
    if (part.startsWith("**")) return <strong key={i} className="font-semibold text-white">{part.slice(2, -2)}</strong>;
    const [, label, target] = part.match(/^\[([^\]]+)\]\(([^)\s]+)\)$/) ?? [null, part, part];
    const href = target.replace(/^https:\/\/(www\.)?dhyom\.in(?=\/admin)/, "");
    if (/^\/admin(\/|#|$)/.test(href)) {
      // A plain anchor for tabs of this same page, so the page hears the change
      return href.startsWith("/admin/marketing-agent#")
        ? <a key={i} href={href.slice(href.indexOf("#"))} className={LINK}>{label}</a>
        : <Link key={i} href={href} className={LINK}>{label}</Link>;
    }
    if (!href.startsWith("https://")) return <Fragment key={i}>{label}</Fragment>;
    return <a key={i} href={href} target="_blank" rel="noopener noreferrer" className={`${LINK} break-words`}>{label}</a>;
  });
}

function Reply({ text }: { text: string }) {
  return text.trim().split(/\n/).map((line, i) => {
    const bullet = line.match(/^\s*[-•]\s+(.*)$/);
    if (bullet) return <p key={i} className="relative pl-5 before:absolute before:left-1 before:text-gold before:content-['•']"><Inline text={bullet[1]} /></p>;
    return line.trim() ? <p key={i}><Inline text={line} /></p> : <span key={i} className="block h-2.5" />;
  });
}

function Contact({ person }: { person: ContactCard }) {
  const button = "inline-flex min-h-[44px] items-center rounded-full px-5 font-semibold";
  return (
    <li className="manager-panel px-4 py-3">
      <p className="font-semibold text-white">{person.name}</p>
      <p className="break-words text-base">{[person.phone && `+${person.phone}`, person.email].filter(Boolean).join(" · ") || "No phone or email saved"}</p>
      {person.phone && (
        <div className="mt-2 flex gap-2.5">
          <a href={`https://wa.me/${person.phone}`} target="_blank" rel="noopener noreferrer" className={`${button} manager-primary`}>WhatsApp</a>
          <a href={`tel:+${person.phone}`} className={`${button} border border-[rgba(232,184,74,0.5)] text-gold`}>Call</a>
        </div>
      )}
    </li>
  );
}

const REQUEST_STATUS: Record<OwnerRequest["status"], string> = { new: "Saved, waiting for the next check", working: "Being worked on", answered: "Answered" };

/** Where a request to an agent stands, and the agent's answer. */
export function RequestAnswer({ request }: { request: OwnerRequest }) {
  return (
    <>
      <p className="mt-2 font-semibold text-signal">{REQUEST_STATUS[request.status]}</p>
      {request.reply && <div className="mt-1 break-words"><Reply text={request.reply} /></div>}
      {request.link && <a href={request.link} target="_blank" rel="noopener noreferrer" className={`${LINK} inline-block py-2`}>Open what it made</a>}
    </>
  );
}

function Change({ item, act, request }: { item: Extract<Item, { kind: "change" }>; act: (confirm: boolean) => void; request?: OwnerRequest }) {
  const { card, state, problem } = item;
  const sends = card.confirm.change.type === "agent_request";
  return (
    <section aria-label={`Change: ${card.title}`} className="manager-panel px-4 py-4">
      <p className="text-sm text-gold">{state === "saved" ? (sends ? "Sent" : "Saved") : state === "cancelled" ? (sends ? "Not sent" : "Not changed") : sends ? "Check this request" : "Check this change"}</p>
      <h3 className="text-lg font-semibold text-white">{card.title}</h3>
      <dl className="mt-2 space-y-1">
        {card.lines.map((l, i) => (
          <div key={i} className="flex flex-wrap justify-between gap-x-4">
            <dt className="text-[rgba(232,234,242,0.7)]">{l.label}</dt>
            <dd className="font-semibold text-white">
              {l.from && <><span className="font-normal text-[rgba(232,234,242,0.7)]">{l.from}</span> <span aria-label="to">→</span> </>}{l.to}
            </dd>
          </div>
        ))}
      </dl>
      {request && <RequestAnswer request={request} />}
      {problem && <p role="alert" className="mt-2 text-[#F08A8A]">{problem}</p>}
      {(state === "waiting" || state === "saving") && (
        <div className="mt-3 flex gap-2.5">
          <button type="button" disabled={state === "saving"} onClick={() => act(true)} className="manager-primary min-h-[46px] rounded-full px-6 font-semibold disabled:opacity-60">
            {state === "saving" ? (sends ? "Sending…" : "Saving…") : "Confirm"}
          </button>
          <button type="button" disabled={state === "saving"} onClick={() => act(false)} className="min-h-[46px] rounded-full border border-[rgba(232,184,74,0.5)] px-6 font-semibold text-gold disabled:opacity-60">
            Cancel
          </button>
        </div>
      )}
    </section>
  );
}

interface ChatProps {
  /** Left out for the manager. */
  agent?: Talker;
  /** Null until they are loaded. */
  requests: OwnerRequest[] | null;
  visible: boolean;
  onChanged: () => void;
}

export default function Chat({ agent, requests, visible, onChanged }: ChatProps) {
  const storage = storageKey(agent);
  const starters = !agent ? STARTERS : agent.key === "reels" || agent.key === "instagram_head" ? REEL_STARTERS : AGENT_STARTERS;
  const [items, setItems] = useState<Item[]>([]);
  const [draft, setDraft] = useState("");
  const [status, setStatus] = useState<string | null>(null); // non-null while the manager is replying
  const [restored, setRestored] = useState(false); // the saved chat has been read from this device
  const [finished, setFinished] = useState<FinishedChat[]>([]);
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(storage);
      // A card that was being saved when the app closed can be tried again: the server refuses to save it twice
      if (saved) setItems((JSON.parse(saved) as Item[]).map((i) => (i.kind === "change" && i.state === "saving" ? { ...i, state: "waiting" } : i)));
    } catch {}
    setRestored(true);
  }, [storage]);
  useEffect(() => {
    // Saved between replies, not on every word of one
    if (items.length === 0 || status !== null) return;
    try { localStorage.setItem(storage, JSON.stringify(items.slice(-KEEP))); } catch {}
  }, [items, status, storage]);

  // What the check below looks at, without running it on every word of a reply
  const now = useRef({ items, requests, visible, busy: false });
  now.current = { items, requests, visible, busy: status !== null || draft.trim() !== "" };

  // When the owner opens the chat or comes back to the app, a chat whose work is done moves to the finished ones
  const ready = restored && requests !== null;
  useEffect(() => {
    if (!visible || !ready) return;
    const tidy = () => {
      const chat = now.current;
      if (document.hidden || chat.busy) return;
      if (isFinished(storage, chat.items, chat.requests ?? []) && putAway(storage, chat.items)) setItems([]);
      setFinished(finishedChats(storage));
    };
    tidy();
    document.addEventListener("visibilitychange", tidy);
    return () => document.removeEventListener("visibilitychange", tidy);
  }, [visible, ready, storage]);

  const note = () => noteSeen(storage, now.current.visible && !document.hidden);

  useEffect(() => {
    if (visible && items.length > 0) listRef.current?.scrollTo({ top: listRef.current.scrollHeight });
  }, [items, status, visible]);

  useEffect(() => {
    const box = inputRef.current;
    if (!box) return;
    box.style.height = "auto";
    box.style.height = `${Math.min(box.scrollHeight, 140)}px`;
  }, [draft, visible]);

  function handleEvent(event: ManagerEvent) {
    if (event.type === "status") setStatus(event.text);
    if (event.type === "contacts") setItems((prev) => [...prev, { kind: "contacts", people: event.people }]);
    if (event.type === "change") setItems((prev) => [...prev, { kind: "change", card: event.card, state: "waiting" }]);
    if (event.type === "text") {
      setStatus("");
      setItems((prev) => {
        const last = prev[prev.length - 1];
        if (last?.kind === "assistant") return [...prev.slice(0, -1), { ...last, text: last.text + event.text }];
        return [...prev, { kind: "assistant", text: event.text.trimStart() }];
      });
    }
  }

  async function act(card: ChangeCard, confirm: boolean) {
    const update = (state: ChangeState, problem?: string) =>
      setItems((prev) => prev.map((i) => (i.kind === "change" && i.card.confirm.id === card.confirm.id ? { ...i, state, problem } : i)));
    note();
    if (!confirm) return update("cancelled");
    update("saving");
    try {
      const res = await adminFetch("/api/admin/marketing-agent/change", { method: "POST", body: JSON.stringify(card.confirm) });
      if (!res.ok) {
        const { error } = await res.json().catch(() => ({ error: null }));
        return update("cancelled", error ?? "It could not be saved. Please ask again.");
      }
      update("saved");
      onChanged();
    } catch {
      update("waiting", "You seem to be offline. Please try again.");
    }
  }

  async function ask(question: string) {
    const text = question.trim();
    if (!text || status !== null) return;
    const messages: ManagerChatRequest["messages"] = items.flatMap((i) =>
      (i.kind === "user" || i.kind === "assistant") && i.text.trim() ? [{ role: i.kind, content: i.text.slice(0, 6000) }] : []
    );
    // Tells the manager, once, what happened to its cards since the last question
    const notes = items.flatMap((i) =>
      i.kind === "change" && !i.told && (i.state === "saved" || i.state === "cancelled") ? [`(${i.card.title}: ${i.state === "saved" ? "confirmed and saved" : "not saved"})`] : []
    ).slice(-8);
    const content = [...notes.map((n) => n.slice(0, 200)), text].join("\n");
    setItems((prev) => [...prev.map((i) => (i.kind === "change" && (i.state === "saved" || i.state === "cancelled") ? { ...i, told: true } : i)), { kind: "user", text }]);
    setDraft("");
    setStatus("Thinking");

    try {
      const res = await adminFetch("/api/admin/marketing-agent/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ agent: agent?.key, messages: [...messages, { role: "user", content }] } satisfies ManagerChatRequest),
      });
      if (!res.ok || !res.body) {
        const { error } = await res.json().catch(() => ({ error: null }));
        throw new Error(error ?? "Something went wrong. Please try again.");
      }
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let finished = false;
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";
        for (const line of lines) {
          if (!line) continue;
          const event = JSON.parse(line) as ManagerEvent;
          if (event.type === "done") finished = true;
          handleEvent(event);
        }
      }
      if (!finished) throw new Error("The connection dropped. Please ask again.");
    } catch (err) {
      const message = err instanceof TypeError ? "You seem to be offline. Please try again." : (err as Error).message;
      setItems((prev) => [...prev, { kind: "problem", text: message }]);
    } finally {
      note();
      setStatus(null);
    }
  }

  function clear() {
    if (!putAway(storage, items)) {
      try { localStorage.removeItem(storage); } catch {}
    }
    setItems([]);
    setFinished(finishedChats(storage));
  }

  function reopen(chat: FinishedChat) {
    if (items.length > 0 && !putAway(storage, items)) return;
    takeBack(storage, chat.id);
    noteSeen(storage, true);
    setItems(chat.items);
    setFinished(finishedChats(storage));
  }

  return (
    <div className="flex h-full flex-col">
      <div ref={listRef} aria-live="polite" aria-busy={status !== null} className="flex-1 overflow-y-auto overscroll-contain px-4 py-3 sm:py-5">
        <div className="mx-auto flex max-w-2xl flex-col gap-3 leading-snug">
          {items.length === 0 ? (
            <div className="flex flex-col items-center text-center sm:pt-4">
              <div className="hidden sm:block"><Emblem size={200} /></div>
              <div className="sm:hidden"><Emblem size={148} /></div>
              <h2 className="mt-3 text-[1.45rem] sm:text-[1.7rem] font-semibold leading-tight text-white">{agent ? agent.name : "Namaste. What should I check?"}</h2>
              <p className="mt-2 max-w-md text-[rgba(232,234,242,0.78)] [text-wrap:balance]">
                {agent
                  ? `${agent.job}. Ask about this work, or say what you want changed.`
                  : "I read your live orders, stock, customers and agents before I answer. I can also change stock, prices and orders, or pass a request to an agent, after you confirm."}
              </p>
              <div className="mt-5 grid w-full gap-2 text-left sm:grid-cols-2">
                {starters.map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => void ask(s)}
                    className="manager-panel min-h-[48px] px-4 text-left sm:min-h-[54px] text-white"
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <button type="button" onClick={clear} disabled={status !== null} className="min-h-[44px] self-center px-4 text-base text-gold underline underline-offset-4 disabled:opacity-50">
              Start a new chat
            </button>
          )}

          {finished.length > 0 && (
            <details className="self-stretch">
              <summary className="mx-auto w-fit cursor-pointer px-4 py-2.5 text-base text-gold">Finished chats ({finished.length})</summary>
              <ul className="space-y-2">
                {finished.map((c) => (
                  <li key={c.id}>
                    <button type="button" disabled={status !== null} onClick={() => reopen(c)} className="manager-panel flex min-h-[48px] w-full items-center justify-between gap-4 px-4 py-2 text-left disabled:opacity-50">
                      <span className="min-w-0 break-words text-white">{c.title}</span>
                      <span className="shrink-0 text-sm text-[rgba(232,234,242,0.68)]">{new Date(c.at).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" })}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </details>
          )}

          {items.map((item, i) => {
            if (item.kind === "contacts") return <ul key={i} className="space-y-2.5">{item.people.map((p, n) => <Contact key={n} person={p} />)}</ul>;
            if (item.kind === "change") return <Change key={i} item={item} request={requests?.find((r) => r.id === item.card.confirm.id)} act={(confirm) => void act(item.card, confirm)} />;
            if (item.kind === "user") {
              return <p key={i} className="max-w-[85%] self-end whitespace-pre-wrap break-words rounded-[16px] rounded-br-[4px] border border-[rgba(232,184,74,0.45)] bg-[rgba(232,184,74,0.14)] px-4 py-2.5 text-white">{item.text}</p>;
            }
            return (
              <div
                key={i}
                className={`max-w-[94%] self-start break-words rounded-[16px] rounded-bl-[4px] px-4 py-2.5 ${item.kind === "problem" ? "border border-[#c86464] bg-[#3a1418]" : "border border-[rgba(99,230,226,0.22)] bg-[rgba(99,230,226,0.05)]"}`}
              >
                <Reply text={item.text} />
              </div>
            );
          })}

          {status !== null && <p className="flex items-center gap-2 text-gold"><Emblem size={34} busy />{status || "Writing"}…</p>}
        </div>
      </div>

      <form
        onSubmit={(e) => { e.preventDefault(); void ask(draft); }}
        className="px-3 pb-3 pt-2"
      >
        <div className="mx-auto flex max-w-2xl items-end gap-2">
          <textarea
            ref={inputRef}
            rows={1}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              // On a phone, Enter starts a new line and the button sends
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing && window.matchMedia("(pointer: fine)").matches) {
                e.preventDefault();
                void ask(draft);
              }
            }}
            maxLength={MAX_MESSAGE}
            aria-label="Your question"
            placeholder={agent ? `Message ${agent.name}` : "Ask your manager"}
            className="min-h-[48px] min-w-0 flex-1 resize-none rounded-[24px] border border-[rgba(232,184,74,0.45)] bg-night shadow-[0_0_24px_rgba(232,184,74,0.10)] px-5 py-2.5 text-[1.05rem] leading-snug text-white placeholder:text-[rgba(232,234,242,0.6)] focus:border-gold focus:outline-none"
          />
          <button
            type="submit"
            disabled={!draft.trim() || status !== null}
            aria-label="Send"
            className="flex h-12 w-12 flex-shrink-0 items-center justify-center rounded-full manager-primary disabled:opacity-50"
          >
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M12 19V5M5.5 11.5 12 5l6.5 6.5" />
            </svg>
          </button>
        </div>
      </form>
    </div>
  );
}
