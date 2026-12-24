// Shared between the chat API route (server) and the chat window (browser).

export interface AgentProduct {
  id: string;
  name: string;
  price: number;
  label: string;
  category: string;
  subcategorySlug: string;
  imageUrl: string;
  href: string;
  inStock: boolean;
}

/** One line of the newline-delimited JSON stream sent by /api/chat. */
export type AgentEvent =
  | { type: "text"; text: string }
  | { type: "status"; text: string }
  | { type: "products"; products: AgentProduct[] }
  | { type: "cart_add"; items: { product: AgentProduct; quantity: number }[] }
  | { type: "whatsapp"; url: string }
  | { type: "done" };

export interface ChatRequest {
  messages: { role: "user" | "assistant"; content: string }[];
  cart: { id: string; quantity: number }[];
  path: string;
}

export const WHATSAPP_NUMBER = "918986995277";

export function whatsappUrl(message: string): string {
  return `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(message)}`;
}
