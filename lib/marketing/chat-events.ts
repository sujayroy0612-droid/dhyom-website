// Shared between the manager's chat route (server) and the chat screen (browser).

export interface ContactCard {
  name: string;
  /** Digits with the country code, ready for a wa.me link. */
  phone: string | null;
  email: string | null;
}

/** One line of the newline-delimited JSON stream sent by /api/admin/marketing-agent/chat. */
export type ManagerEvent =
  | { type: "text"; text: string }
  | { type: "status"; text: string }
  | { type: "contacts"; people: ContactCard[] }
  | { type: "done" };

export const MAX_MESSAGE = 1000;

export interface ManagerChatRequest {
  messages: { role: "user" | "assistant"; content: string }[];
}
