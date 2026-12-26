"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { adminFetch } from "@/lib/admin/fetch";
import { POST_KINDS, POST_STATES, STATE_NAMES, type CalendarPost } from "@/lib/marketing/types";

const API = "/api/admin/marketing-agent/calendar";
const KIND_NAMES: Record<CalendarPost["kind"], string> = { reel: "Reel", post: "Post", story: "Story" };
const COLORS: Record<CalendarPost["state"], string> = {
  idea: "#A3A6B5",
  making: "#E8B84A",
  approval: "#F2935C",
  scheduled: "#63E6E2",
  posted: "#7BD88F",
  on_hold: "#F08A8A",
};
const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const QUIET = "text-[rgba(232,234,242,0.68)]";
const FIELD = "mt-1 w-full rounded-md border border-[rgba(232,184,74,0.25)] bg-night px-3 py-2.5 text-base text-white [color-scheme:dark] focus:border-gold focus:outline-none";
const ROUND = "flex h-11 w-11 items-center justify-center rounded-full border border-[rgba(232,184,74,0.4)] text-xl text-gold hover:bg-[rgba(232,184,74,0.1)]";
const OUTLINE = "min-h-[44px] rounded-full border border-[rgba(232,184,74,0.5)] px-5 text-base font-semibold text-gold disabled:opacity-50";

// Days are plain YYYY-MM-DD text and are only ever read as UTC, so no time zone can move them.
const show = (day: string, options: Intl.DateTimeFormatOptions) => new Date(day).toLocaleDateString("en-IN", { ...options, timeZone: "UTC" });
const today = () => new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
const addMonths = (month: string, n: number) => {
  const [y, m] = month.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1 + n, 1)).toISOString().slice(0, 7);
};
/** The days of a month, with empty places before the 1st so that weeks start on Monday. */
const daysOf = (month: string): (string | null)[] => {
  const [y, m] = month.split("-").map(Number);
  const before = (new Date(Date.UTC(y, m - 1, 1)).getUTCDay() + 6) % 7;
  const count = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return [...Array<null>(before).fill(null), ...Array.from({ length: count }, (_, i) => `${month}-${String(i + 1).padStart(2, "0")}`)];
};

type Fields = Omit<CalendarPost, "id" | "updated_at">;
type Open = { id: string; updated_at: string | null; post: Fields };
type Act = (body: Record<string, unknown>) => Promise<string | null>;

function PostForm({ open, act, close }: { open: Open; act: Act; close: () => void }) {
  const [post, setPost] = useState(open.post);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const [sure, setSure] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => { dialog.current?.showModal(); }, []);
  const set = (change: Partial<Fields>) => setPost((p) => ({ ...p, ...change }));

  async function run(body: Record<string, unknown>) {
    setBusy(true);
    const error = await act(body);
    if (!error) return close();
    setProblem(error);
    setBusy(false);
  }

  return (
    <dialog
      ref={dialog}
      onClose={close}
      aria-labelledby="post-form-title"
      className="m-auto max-h-[92dvh] w-[min(34rem,calc(100vw-1.5rem))] overflow-y-auto rounded-2xl border border-[rgba(232,184,74,0.35)] bg-[#0d0d16] p-5 text-[rgba(232,234,242,0.92)] backdrop:bg-black/70"
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void run(open.updated_at ? { action: "change", id: open.id, updated_at: open.updated_at, post } : { action: "add", id: open.id, post });
        }}
      >
        <h2 id="post-form-title" className="text-xl font-semibold text-gold">{open.updated_at ? "Edit this post" : "Add to your calendar"}</h2>
        <label className="mt-3 block text-sm">
          Title
          <input required maxLength={140} value={post.title} onChange={(e) => set({ title: e.target.value })} className={FIELD} />
        </label>
        <div className="mt-3 grid grid-cols-2 gap-3">
          <label className="block text-sm">
            Day
            <input type="date" value={post.post_date ?? ""} onChange={(e) => set({ post_date: e.target.value || null })} className={FIELD} />
          </label>
          <label className="block text-sm">
            Time
            <input type="time" value={post.post_time ?? ""} onChange={(e) => set({ post_time: e.target.value || null })} className={FIELD} />
          </label>
          <label className="block text-sm">
            Type
            <select value={post.kind} onChange={(e) => set({ kind: e.target.value as Fields["kind"] })} className={FIELD}>
              {POST_KINDS.map((k) => <option key={k} value={k}>{KIND_NAMES[k]}</option>)}
            </select>
          </label>
          <label className="block text-sm">
            State
            <select value={post.state} onChange={(e) => set({ state: e.target.value as Fields["state"] })} className={FIELD}>
              {POST_STATES.map((s) => <option key={s} value={s}>{STATE_NAMES[s]}</option>)}
            </select>
          </label>
        </div>
        <label className="mt-3 block text-sm">
          Script, caption or notes
          <textarea rows={5} maxLength={3000} value={post.details} onChange={(e) => set({ details: e.target.value })} className={FIELD} />
        </label>
        <label className="mt-3 block text-sm">
          Link to the video or post
          <input type="url" placeholder="https://" value={post.link ?? ""} onChange={(e) => set({ link: e.target.value.trim() || null })} className={FIELD} />
        </label>
        {open.post.link && <a href={open.post.link} target="_blank" rel="noopener noreferrer" className="inline-block py-2 text-base text-gold underline">Open the link</a>}
        {problem && <p role="alert" className="mt-3 text-[#F08A8A]">{problem}</p>}
        <div className="mt-4 flex flex-wrap gap-2.5">
          <button disabled={busy} className="manager-primary min-h-[44px] rounded-full px-6 text-base font-semibold disabled:opacity-50">{busy ? "Saving…" : "Save"}</button>
          <button type="button" disabled={busy} onClick={close} className={OUTLINE}>Cancel</button>
          {open.updated_at && (
            <button
              type="button"
              disabled={busy}
              onClick={() => (sure ? void run({ action: "delete", id: open.id }) : setSure(true))}
              className="ml-auto min-h-[44px] px-2 text-base text-[#F08A8A] underline disabled:opacity-50"
            >
              {sure ? "Yes, delete it" : "Delete"}
            </button>
          )}
        </div>
      </form>
    </dialog>
  );
}

function PostRow({ post, onOpen }: { post: CalendarPost; onOpen: () => void }) {
  return (
    <li>
      <button type="button" onClick={onOpen} className="flex min-h-[56px] w-full items-center gap-3 border-t border-[rgba(232,184,74,0.15)] px-1 py-2 text-left leading-tight hover:bg-[rgba(232,184,74,0.06)]">
        <span className="w-14 shrink-0 text-base text-gold">{post.post_date ? show(post.post_date, { day: "numeric", month: "short" }) : "No day"}</span>
        <span className="min-w-0 flex-1">
          <span className="block break-words text-white">{post.title}</span>
          <span className="text-sm" style={{ color: COLORS[post.state] }}>{STATE_NAMES[post.state]}</span>
          <span className={`text-sm ${QUIET}`}> · {KIND_NAMES[post.kind]}{post.post_time && ` · ${post.post_time}`}</span>
        </span>
      </button>
    </li>
  );
}

export default function Calendar({ onChanged }: { onChanged: () => void }) {
  const [posts, setPosts] = useState<CalendarPost[] | null>(null);
  const [error, setError] = useState("");
  const [month, setMonth] = useState(() => today().slice(0, 7));
  const [open, setOpen] = useState<Open | null>(null);
  const now = today();

  const load = useCallback(async () => {
    const res = await adminFetch(API);
    const json = await res.json();
    if (!res.ok) throw new Error(json.error);
    setPosts(json.posts);
  }, []);
  useEffect(() => {
    load().catch((e: Error) => setError(e.message || "The calendar could not be loaded."));
  }, [load]);

  const act: Act = async (body) => {
    try {
      const res = await adminFetch(API, { method: "POST", body: JSON.stringify(body) });
      const json = await res.json();
      if (!res.ok) return json.error ?? "That did not save. Please try again.";
      setPosts(json.posts);
      onChanged();
      return null;
    } catch {
      return "You seem to be offline. Please try again.";
    }
  };

  const add = (post_date: string | null) =>
    setOpen({ id: crypto.randomUUID(), updated_at: null, post: { post_date, post_time: null, kind: "reel", title: "", details: "", state: "idea", link: null } });
  const edit = ({ id, updated_at, ...post }: CalendarPost) => setOpen({ id, updated_at, post });

  const inMonth = posts?.filter((p) => p.post_date?.startsWith(month)) ?? [];
  const undated = posts?.filter((p) => !p.post_date) ?? [];

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center gap-2.5">
        <h2 className="mr-auto w-full text-2xl font-semibold text-gold sm:w-auto">Instagram calendar</h2>
        <button type="button" aria-label="Month before" onClick={() => setMonth(addMonths(month, -1))} className={ROUND}>‹</button>
        <p aria-live="polite" className="min-w-[8.5rem] text-center text-lg font-semibold text-white">{show(`${month}-01`, { month: "long", year: "numeric" })}</p>
        <button type="button" aria-label="Month after" onClick={() => setMonth(addMonths(month, 1))} className={ROUND}>›</button>
        <button type="button" onClick={() => add(null)} className="manager-primary ml-auto min-h-[44px] rounded-full px-5 text-base font-semibold sm:ml-2">Add</button>
      </div>
      {error && <p role="alert" className="mb-4 rounded-md border border-[#c86464] bg-[#3a1418] px-4 py-3">{error}</p>}
      {!posts && !error && <p className={QUIET}>Loading…</p>}

      {posts && (
        <>
          <div className="manager-panel overflow-hidden">
            <div aria-hidden="true" className={`grid grid-cols-7 border-b border-[rgba(232,184,74,0.2)] text-center text-sm ${QUIET}`}>
              {WEEKDAYS.map((d) => <span key={d} className="py-2">{d}</span>)}
            </div>
            <ul className="grid grid-cols-7 gap-px bg-[rgba(232,184,74,0.12)]">
              {daysOf(month).map((d, i) => {
                if (!d) return <li key={i} className="bg-night" />;
                const here = inMonth.filter((p) => p.post_date === d);
                return (
                  <li key={d} className={`relative min-h-[58px] p-1 lg:min-h-[108px] ${d === now ? "bg-[#1f1a10]" : "bg-[#0b0b13]"}`}>
                    <button
                      type="button"
                      aria-label={`Add on ${show(d, { day: "numeric", month: "long" })}${here.length ? `, ${here.length} already there` : ""}`}
                      onClick={() => add(d)}
                      className="absolute inset-0 hover:bg-[rgba(232,184,74,0.07)]"
                    />
                    <span className={`pointer-events-none relative block px-1 text-sm ${d === now ? "font-bold text-gold" : QUIET}`}>{Number(d.slice(8))}</span>
                    <span className="pointer-events-none relative mt-1 flex flex-wrap gap-1 px-1 lg:hidden">
                      {here.map((p) => <span key={p.id} className="h-2.5 w-2.5 rounded-full" style={{ background: COLORS[p.state] }} />)}
                    </span>
                    <div className="pointer-events-none relative mt-1 hidden space-y-1 lg:block">
                      {here.map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => edit(p)}
                          title={`${p.title}, ${STATE_NAMES[p.state]}`}
                          className="pointer-events-auto line-clamp-2 w-full rounded border-l-[3px] bg-[rgba(255,255,255,0.07)] px-1.5 py-1 text-left text-sm leading-tight text-white hover:bg-[rgba(255,255,255,0.14)]"
                          style={{ borderColor: COLORS[p.state] }}
                        >
                          {p.title}
                        </button>
                      ))}
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>
          <ul aria-label="What the colours mean" className={`mt-3 flex flex-wrap gap-x-4 gap-y-1 text-sm ${QUIET}`}>
            {POST_STATES.map((s) => (
              <li key={s} className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full" style={{ background: COLORS[s] }} />{STATE_NAMES[s]}</li>
            ))}
          </ul>

          <div className="mt-7 grid gap-8 lg:grid-cols-2">
            <section>
              <h3 className="mb-2 text-xl font-semibold text-gold">{show(`${month}-01`, { month: "long" })} ({inMonth.length})</h3>
              {inMonth.length === 0 && <p className={QUIET}>Nothing planned yet. Tap a day to add a post, or ask your <a href="#chat/instagram_head" className="text-gold underline">Instagram Head</a> to plan the month with you.</p>}
              <ul>{inMonth.map((p) => <PostRow key={p.id} post={p} onOpen={() => edit(p)} />)}</ul>
            </section>
            <section>
              <h3 className="mb-2 text-xl font-semibold text-gold">No day yet ({undated.length})</h3>
              {undated.length === 0 && <p className={QUIET}>Ideas without a day wait here.</p>}
              <ul>{undated.map((p) => <PostRow key={p.id} post={p} onOpen={() => edit(p)} />)}</ul>
            </section>
          </div>
          <p className={`mt-6 text-base ${QUIET}`}>This is your plan. Nothing posts by itself from here, and you still approve every reel.</p>
        </>
      )}
      {open && <PostForm key={open.id} open={open} act={act} close={() => setOpen(null)} />}
    </>
  );
}
