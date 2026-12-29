import type { OwnerRequest } from "@/lib/marketing/types";
import type { Item } from "@/components/manager/Chat";

/** Every chat is kept on this device under this name, so logging out clears them all. */
export const STORAGE_KEY = "dhyom_manager_chat_v1";
const HOUR = 3_600_000;
const KEEP_FINISHED = 20;

export interface FinishedChat {
  id: string;
  title: string;
  at: number;
  items: Item[];
}

const read = <T,>(key: string, otherwise: T): T => {
  try { return (JSON.parse(localStorage.getItem(key) ?? "null") as T | null) ?? otherwise; } catch { return otherwise; }
};
const seenKey = (storage: string) => `${storage}:seen`;
const listKey = (storage: string) => `${storage}:finished`;

/** Notes when the owner last saw this chat. False means that something came in which they have not seen yet. */
export function noteSeen(storage: string, seen: boolean): void {
  try { localStorage.setItem(seenKey(storage), JSON.stringify(seen ? Date.now() : 0)); } catch {}
}

export const finishedChats = (storage: string) => read<FinishedChat[]>(listKey(storage), []);

/** Puts a chat in the finished list. False if this device could not save it, so the chat must stay. */
export function putAway(storage: string, items: Item[]): boolean {
  const first = items.find((i) => i.kind === "user");
  const chat: FinishedChat = {
    id: crypto.randomUUID(),
    title: first?.kind === "user" ? first.text.slice(0, 80) : "Chat",
    at: Date.now(),
    items,
  };
  try {
    localStorage.setItem(listKey(storage), JSON.stringify([chat, ...finishedChats(storage)].slice(0, KEEP_FINISHED)));
    localStorage.removeItem(storage);
    localStorage.removeItem(seenKey(storage));
    return true;
  } catch {
    return false;
  }
}

export function takeBack(storage: string, id: string): void {
  try { localStorage.setItem(listKey(storage), JSON.stringify(finishedChats(storage).filter((c) => c.id !== id))); } catch {}
}

/**
 * True when nothing in the chat waits for the owner or an agent, and the owner has left it alone for a while.
 * A chat that ends on a question or a problem is kept for a day.
 */
export function isFinished(storage: string, items: Item[], requests: OwnerRequest[]): boolean {
  if (items.length === 0) return false;
  const open = items.some((i) => i.kind === "change" && (
    i.state === "waiting" || i.state === "saving" ||
    (i.state === "saved" && requests.some((r) => r.id === i.card.confirm.id && r.status !== "answered"))
  ));
  if (open) return false;
  const seen = read<number | null>(seenKey(storage), null);
  if (seen === null) return true; // from before chats were put away
  if (seen === 0) {
    noteSeen(storage, true);
    return false;
  }
  const last = items[items.length - 1];
  const settled = last.kind !== "user" && last.kind !== "problem" && !(last.kind === "assistant" && last.text.trim().endsWith("?"));
  return Date.now() - seen > (settled ? HOUR : 24 * HOUR);
}
