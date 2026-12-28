// Shared between the manager's chat route (server) and the chat screen (browser).

import type { ConfirmedChange } from "@/lib/marketing/changes";
import type { TalkerKey } from "@/lib/marketing/types";

export interface ContactCard {
  name: string;
  /** Digits with the country code, ready for a wa.me link. */
  phone: string | null;
  email: string | null;
}

/** A change the manager prepared. Nothing is saved until the owner taps Confirm, which sends `confirm` back. */
export interface ChangeCard {
  title: string;
  lines: { label: string; from?: string; to: string }[];
  confirm: ConfirmedChange;
}

/** One line of the newline-delimited JSON stream sent by /api/admin/marketing-agent/chat. */
export type ManagerEvent =
  | { type: "text"; text: string }
  | { type: "status"; text: string }
  | { type: "contacts"; people: ContactCard[] }
  | { type: "change"; card: ChangeCard }
  | { type: "done" };

export const MAX_MESSAGE = 1000;
/** Room for the question and a note on which cards were confirmed. */
export const MAX_WITH_NOTES = 3000;

export interface ManagerChatRequest {
  /** Who the owner is talking to. Left out for the manager. */
  agent?: TalkerKey;
  messages: { role: "user" | "assistant"; content: string }[];
}
