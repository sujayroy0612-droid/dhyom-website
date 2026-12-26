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
/** 20:00 as 8 PM */
const clock = (time: string) => {
  const [h, m] = time.split(":");
  return `${Number(h) % 12 || 12}${m === "00" ? "" : `:${m}`} ${Number(h) < 12 ? "AM" : "PM"}`;
};
const addMonths = (month: string, n: number) => {
  const [y, m] = month.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1 + n, 1)).toISOString().slice(0, 7);
};
/** The days of a month in full weeks from Monday, with null for the places outside the month. */
const daysOf = (month: string): (string | null)[] => {
  const [y, m] = month.split("-").map(Number);
  const before = (new Date(Date.UTC(y, m - 1, 1)).getUTCDay() + 6) % 7;
  const count = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return Array.from({ length: Math.ceil((before + count) / 7) * 7 }, (_, i) => {
    const day = i - before + 1;
    return day < 1 || day > count ? null : `${month}-${String(day).padStart(2, "0")}`;
  });
};

/** What a tap on the post's own link opens. The link holds the finished video or pictures only, never the script. */
const linkName = ({ kind, link }: Pick<CalendarPost, "kind" | "link">) =>
  link?.includes("instagram.com/") ? "See it on Instagram" : kind === "post" ? "See the pictures" : "Watch the video";
/** The script page named in the notes, if there is one. */
const scriptLink = (details: string) => details.match(/https:\/\/claude\.ai\/artifact\/\w+/)?.[0];

/** The finished slides named in the notes, in order. */
const slideLinks = (details: string) => details.match(/https:\/\/drive\.google\.com\/file\/d\/[\w-]+\/view/g) ?? [];

type Fields = Omit<CalendarPost, "id" | "name" | "updated_at">;
type Open = { id: string; name: string | null; updated_at: string | null; post: Fields };
type Act = (body: Record<string, unknown>) => Promise<string | null>;

function PostForm({ open, act, close }: { open: Open; act: Act; close: () => void }) {
  const [post, setPost] = useState(open.post);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const [sure, setSure] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => { dialog.current?.showModal(); }, []);
  const script = scriptLink(post.details);
  const slides = slideLinks(post.details);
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
        <h2 id="post-form-title" className="text-xl font-semibold text-gold">{open.updated_at ? `Edit ${open.name ?? "this post"}` : "Add to your calendar"}</h2>
        {open.post.link ? (
          <a href={open.post.link} target="_blank" rel="noopener noreferrer" className="manager-primary mt-3 flex min-h-[48px] items-center justify-center gap-2 rounded-full px-6 text-base font-semibold">
            <KindIcon kind={open.post.kind} className="h-5 w-5" />{linkName(open.post)}
          </a>
        ) : open.updated_at && <p className={`mt-2 text-base ${QUIET}`}>{open.post.kind === "post" ? "The pictures are not ready yet." : "The video is not ready yet."}</p>}
        {slides.length > 1 && (
          <div role="group" aria-label="Open one slide" className="mt-3 flex flex-wrap items-center gap-2">
            <span className={`text-base ${QUIET}`}>Slides</span>
            {slides.map((href, i) => <a key={href} href={href} target="_blank" rel="noopener noreferrer" aria-label={`Slide ${i + 1}`} className={ROUND}>{i + 1}</a>)}
          </div>
        )}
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
          <textarea rows={9} maxLength={3000} value={post.details} onChange={(e) => set({ details: e.target.value })} className={FIELD} />
        </label>
        {script && <a href={script} target="_blank" rel="noopener noreferrer" className="inline-block py-2 text-base text-gold underline">Open the full script</a>}
        <label className="mt-3 block text-sm">
          Link to the finished video or pictures
          <input type="url" placeholder="https://" value={post.link ?? ""} onChange={(e) => set({ link: e.target.value.trim() || null })} className={FIELD} />
        </label>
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

/** The mark of a reel, a post or a story. */
function KindIcon({ kind, className = "h-4 w-4" }: { kind: CalendarPost["kind"]; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" className={`shrink-0 ${className}`}>
      {kind === "reel" && <><rect x="3.5" y="3.5" width="17" height="17" rx="4.5" /><path d="M10 8.7v6.6l5.4-3.3z" fill="currentColor" /></>}
      {kind === "post" && <><rect x="3.5" y="3.5" width="17" height="17" rx="2.5" /><path d="M4 16.5l4.6-4.6 4 4 2.6-2.6 4.8 4.8" /></>}
      {kind === "story" && <><circle cx="12" cy="12" r="8.5" strokeDasharray="4.6 2.6" /><circle cx="12" cy="12" r="3.4" fill="currentColor" stroke="none" /></>}
    </svg>
  );
}

function Name({ of: { name } }: { of: CalendarPost }) {
  return name && <strong className="mr-1.5 text-gold">{name}</strong>;
}

function PostCard({ post, day = true, onOpen, onMove }: { post: CalendarPost; day?: boolean; onOpen: () => void; onMove?: () => void }) {
  const color = COLORS[post.state];
  const when = [day && post.post_date && show(post.post_date, { weekday: "short", day: "numeric", month: "short" }), post.post_time && clock(post.post_time)].filter(Boolean).join(", ");
  return (
    <li
      draggable={!!onMove}
      onDragStart={(e) => { e.dataTransfer.setData("text/plain", post.id); e.dataTransfer.effectAllowed = "move"; }}
      className={`manager-post flex items-stretch ${onMove ? "lg:cursor-grab" : ""}`}
      style={{ "--state": color } as React.CSSProperties}
    >
      <button type="button" onClick={onOpen} className="flex min-h-[60px] min-w-0 flex-1 items-start gap-2.5 px-3 py-2.5 text-left leading-snug">
        <span className="mt-0.5" style={{ color }}><KindIcon kind={post.kind} className="h-5 w-5" /></span>
        <span className="min-w-0">
          <span className="block break-words text-base text-white"><Name of={post} />{post.title}</span>
          <span className={`text-sm ${QUIET}`}><span style={{ color }}>{STATE_NAMES[post.state]}</span>{when && ` · ${when}`}</span>
        </span>
      </button>
      {post.link && (
        <a href={post.link} target="_blank" rel="noopener noreferrer" aria-label={`${linkName(post)}: ${post.title}`} className="flex min-w-[64px] shrink-0 items-center justify-center px-3 text-sm font-semibold text-gold hover:bg-[rgba(232,184,74,0.1)]">
          {post.kind === "post" ? "See" : "Watch"}
        </a>
      )}
      {onMove && (
        <button type="button" onClick={onMove} aria-label={`${post.post_date ? "Move" : "Pick a day for"} ${post.title}`} className="min-w-[64px] shrink-0 px-3 text-sm font-semibold text-cyan-200 hover:bg-[rgba(99,230,226,0.1)]">
          {post.post_date ? "Move" : "Pick day"}
        </button>
      )}
    </li>
  );
}

export default function Calendar({ onChanged }: { onChanged: () => void }) {
  const now = today();
  const [posts, setPosts] = useState<CalendarPost[] | null>(null);
  const [error, setError] = useState("");
  const [day, setDay] = useState(now);
  const [view, setView] = useState<"month" | "list">("month");
  const [only, setOnly] = useState<CalendarPost["state"] | null>(null);
  const [open, setOpen] = useState<Open | null>(null);
  /** The post that is waiting for the owner to tap its new day. */
  const [moving, setMoving] = useState<CalendarPost | null>(null);
  const [over, setOver] = useState<string | null>(null);
  const grid = useRef<HTMLDivElement>(null);
  const month = day.slice(0, 7);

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

  const goTo = (m: string) => setDay(now.startsWith(m) ? now : `${m}-01`);
  const add = (post_date: string | null) =>
    setOpen({ id: crypto.randomUUID(), name: null, updated_at: null, post: { post_date, post_time: null, kind: "reel", title: "", details: "", state: "idea", link: null } });
  const edit = ({ id, name, updated_at, ...post }: CalendarPost) => setOpen({ id, name, updated_at, post });

  async function place(target: CalendarPost | undefined, post_date: string) {
    setMoving(null);
    setOver(null);
    setDay(post_date);
    if (!target || target.post_date === post_date) return;
    const { id, updated_at } = target;
    setError((await act({ action: "change", id, updated_at, post: { ...target, post_date } })) ?? "");
  }

  // What is already on Instagram stays on its day
  const mover = (post: CalendarPost) =>
    post.state === "posted" ? undefined : () => { setMoving(post); setView("month"); setTimeout(() => grid.current?.scrollIntoView({ block: "start", behavior: "smooth" })); };
  const card = (post: CalendarPost, withDay?: boolean) =>
    <PostCard key={post.id} post={post} day={withDay} onOpen={() => edit(post)} onMove={mover(post)} />;

  const inMonth = posts?.filter((p) => p.post_date?.startsWith(month)) ?? [];
  const shown = only ? inMonth.filter((p) => p.state === only) : inMonth;
  const undated = (posts?.filter((p) => !p.post_date) ?? []).sort((a, b) => POST_STATES.indexOf(a.state) - POST_STATES.indexOf(b.state));
  const onDay = inMonth.filter((p) => p.post_date === day);
  const next = posts?.find((p) => p.post_date && p.post_date >= now && p.state !== "posted" && p.state !== "on_hold");
  const daysLeft = next?.post_date ? Math.round((Date.parse(next.post_date) - Date.parse(now)) / 86_400_000) : 0;

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center gap-x-3 gap-y-3">
        <h2 className="mr-auto w-full text-2xl font-semibold text-gold sm:w-auto">Instagram calendar</h2>
        <div role="group" aria-label="View" className="flex rounded-full border border-[rgba(232,184,74,0.35)] p-1">
          {(["month", "list"] as const).map((v) => (
            <button key={v} type="button" aria-pressed={view === v} onClick={() => setView(v)} className={`min-h-[36px] rounded-full px-4 text-base ${view === v ? "bg-[rgba(232,184,74,0.18)] font-semibold text-gold" : QUIET}`}>
              {v === "month" ? "Month" : "List"}
            </button>
          ))}
        </div>
        <button type="button" onClick={() => add(view === "month" ? day : null)} className="manager-primary ml-auto min-h-[44px] rounded-full px-6 text-base font-semibold sm:ml-0">Add</button>
      </div>
      {error && <p role="alert" className="mb-4 rounded-md border border-[#c86464] bg-[#3a1418] px-4 py-3">{error}</p>}
      {!posts && !error && <p className={QUIET}>Loading…</p>}

      {posts && (
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
          <div className="min-w-0">
            <div ref={grid} className="manager-panel overflow-hidden">
              <div className="flex items-center gap-2 px-3 py-3 sm:px-4">
                <button type="button" aria-label="Month before" onClick={() => goTo(addMonths(month, -1))} className={ROUND}>‹</button>
                <p aria-live="polite" className="flex-1 text-center text-2xl font-semibold text-white">
                  {show(`${month}-01`, { month: "long" })} <span className="font-normal text-gold">{month.slice(0, 4)}</span>
                </p>
                <button type="button" aria-label="Month after" onClick={() => goTo(addMonths(month, 1))} className={ROUND}>›</button>
              </div>

              {moving && (
                <p role="status" className="flex items-center gap-3 border-t border-[rgba(99,230,226,0.4)] bg-[rgba(99,230,226,0.1)] px-4 py-2 text-base text-white">
                  <span className="min-w-0 flex-1">Tap a day for <strong>{moving.title}</strong></span>
                  <button type="button" onClick={() => setMoving(null)} className="min-h-[44px] shrink-0 px-2 text-cyan-200 underline">Cancel</button>
                </p>
              )}

              {view === "month" && (
                <>
                  <div aria-hidden="true" className={`grid grid-cols-7 border-y border-[rgba(232,184,74,0.2)] text-center text-sm ${QUIET}`}>
                    {WEEKDAYS.map((d) => <span key={d} className="py-2">{d}</span>)}
                  </div>
                  <ul className="grid grid-cols-7 gap-px bg-[rgba(232,184,74,0.12)]">
                    {daysOf(month).map((d, i) => {
                      if (!d) return <li key={i} className="bg-[#08080f]" />;
                      const here = shown.filter((p) => p.post_date === d);
                      const name = show(d, { day: "numeric", month: "long" });
                      return (
                        <li
                          key={d}
                          onDragOver={(e) => { e.preventDefault(); setOver(d); }}
                          onDragLeave={() => setOver((o) => (o === d ? null : o))}
                          onDrop={(e) => { e.preventDefault(); void place(posts.find((p) => p.id === e.dataTransfer.getData("text/plain")), d); }}
                          className={`manager-day relative min-h-[62px] p-1 lg:min-h-[104px] ${moving || over === d ? "is-target" : ""} ${over === d ? "is-over" : ""} ${d === day ? "is-open" : ""}`}
                        >
                          <button
                            type="button"
                            aria-label={moving ? `Move to ${name}` : `${name}, ${here.length} planned`}
                            aria-current={d === now ? "date" : undefined}
                            aria-pressed={moving ? undefined : d === day}
                            onClick={() => (moving ? void place(moving, d) : setDay(d))}
                            className="absolute inset-0"
                          />
                          <span className={`pointer-events-none relative flex h-7 w-7 items-center justify-center rounded-full text-sm ${d === now ? "bg-gold font-bold text-[#14100a]" : d < now ? "text-[rgba(232,234,242,0.45)]" : "text-[rgba(232,234,242,0.85)]"}`}>{Number(d.slice(8))}</span>
                          <span className="pointer-events-none relative mt-1 flex flex-wrap gap-1 px-0.5 lg:hidden">
                            {here.map((p) => <span key={p.id} style={{ color: COLORS[p.state] }}><KindIcon kind={p.kind} /></span>)}
                          </span>
                          <div className="pointer-events-none relative mt-1 hidden space-y-1 lg:block">
                            {here.map((p) => (
                              <button
                                key={p.id}
                                type="button"
                                draggable={p.state !== "posted"}
                                onDragStart={(e) => { e.dataTransfer.setData("text/plain", p.id); e.dataTransfer.effectAllowed = "move"; }}
                                onClick={() => edit(p)}
                                title={`${p.title}, ${STATE_NAMES[p.state]}`}
                                className={`manager-post block w-full px-1.5 py-1 text-left text-sm leading-tight text-white ${moving ? "" : "pointer-events-auto"}`}
                                style={{ "--state": COLORS[p.state] } as React.CSSProperties}
                              >
                                <span className="flex items-center gap-1" style={{ color: COLORS[p.state] }}><KindIcon kind={p.kind} className="h-3.5 w-3.5" />{p.post_time && clock(p.post_time)}</span>
                                <span className="line-clamp-2"><Name of={p} />{p.title}</span>
                              </button>
                            ))}
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                </>
              )}
              {view === "list" && (
                <ul className="space-y-2 border-t border-[rgba(232,184,74,0.2)] p-3">
                  {shown.map((p) => card(p))}
                  {shown.length === 0 && <li className={`px-1 py-4 ${QUIET}`}>Nothing here yet.</li>}
                </ul>
              )}
            </div>

            <div role="group" aria-label="Show only" className="mt-3 flex flex-wrap gap-2">
              {POST_STATES.map((s) => {
                const count = inMonth.filter((p) => p.state === s).length;
                if (!count && only !== s) return null;
                return (
                  <button
                    key={s}
                    type="button"
                    aria-pressed={only === s}
                    onClick={() => setOnly(only === s ? null : s)}
                    className={`flex min-h-[40px] items-center gap-2 rounded-full border px-3 text-sm ${only === s ? "border-current bg-[rgba(255,255,255,0.08)]" : "border-[rgba(255,255,255,0.14)]"}`}
                    style={{ color: only === s ? COLORS[s] : undefined }}
                  >
                    <span className="h-2.5 w-2.5 rounded-full" style={{ background: COLORS[s], boxShadow: `0 0 8px ${COLORS[s]}` }} />
                    {STATE_NAMES[s]} <strong>{count}</strong>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="min-w-0 space-y-6">
            {view === "month" && (
              <section aria-label="The day you picked">
                <h3 className="mb-2 text-xl font-semibold text-gold">{show(day, { weekday: "long", day: "numeric", month: "long" })}</h3>
                <ul className="space-y-2">{onDay.map((p) => card(p, false))}</ul>
                <button type="button" onClick={() => add(day)} className="mt-2 min-h-[48px] w-full rounded-xl border border-dashed border-[rgba(232,184,74,0.45)] text-base text-gold hover:bg-[rgba(232,184,74,0.07)]">
                  Add to this day
                </button>
              </section>
            )}
            {next && (
              <section>
                <h3 className="mb-2 text-xl font-semibold text-gold">Next up{daysLeft === 0 ? ", today" : daysLeft === 1 ? ", tomorrow" : `, in ${daysLeft} days`}</h3>
                <ul>{card(next)}</ul>
              </section>
            )}
            <section>
              <h3 className="mb-2 text-xl font-semibold text-gold">No day yet ({undated.length})</h3>
              <ul className="space-y-2">{undated.map((p) => card(p))}</ul>
              {undated.length === 0 && <p className={QUIET}>Ideas without a day wait here.</p>}
            </section>
            <p className={`text-base ${QUIET}`}>
              Want help? Ask your <a href="#chat/instagram_head" className="text-gold underline">Instagram Head</a> to plan the month with you. Nothing posts by itself from here, and you still approve every reel.
            </p>
          </div>
        </div>
      )}
      {open && <PostForm key={open.id} open={open} act={act} close={() => setOpen(null)} />}
    </>
  );
}
