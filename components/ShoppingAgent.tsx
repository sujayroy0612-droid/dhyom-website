"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { useCart } from "@/lib/cart/CartContext";
import { trackEvent } from "@/lib/funnel/track";
import { type AgentEvent, type AgentProduct, type ChatRequest, whatsappUrl } from "@/lib/agent/events";

type Item =
  | { kind: "user" | "assistant"; text: string }
  | { kind: "products"; products: AgentProduct[] }
  | { kind: "added"; summary: string }
  | { kind: "whatsapp"; url: string };

const STORAGE_KEY = "dhyom_chat_v1";
const GREETING =
  "I'm Dhyom's AI assistant. Tell me who you're shopping for or what you'd like to know, and I'll help.";
const STARTERS = [
  {
    text: "Suggest a gift under ₹500",
    icon: "M4 11h16v9H4zM3 7h18v4H3zM12 7v13M12 7c-1.5-4-6-4-5.5-1.5C6.7 7 9.5 7 12 7Zm0 0c1.5-4 6-4 5.5-1.5C17.3 7 14.5 7 12 7Z",
  },
  {
    text: "Which fragrance is good for evenings?",
    icon: "M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5Z",
  },
  {
    text: "Where is my order?",
    icon: "M3 6h11v10H3zM14 10h4l3 3v3h-7zM7 18.5a1.7 1.7 0 1 0 0-.1M17.5 18.5a1.7 1.7 0 1 0 0-.1",
  },
];

/** A lit diya: the assistant's face on the button, in the header and while it is replying. */
function Diya({ size }: { size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
      <g className="agent-flame">
        <path d="M16 2.5c3.3 4.2 5 7 5 9.8a5 5 0 0 1-10 0c0-2.8 1.7-5.6 5-9.8Z" fill="#E9A23B" />
        <path d="M16 8.5c1.6 2.1 2.4 3.4 2.4 4.8a2.4 2.4 0 0 1-4.8 0c0-1.4.8-2.7 2.4-4.8Z" fill="#FFF3D6" />
      </g>
      <path d="M3 18.5c3.5 1.6 8 2.3 13 2.3s9.5-.7 13-2.3c-.5 6.2-5.7 10-13 10s-12.5-3.8-13-10Z" fill="currentColor" />
    </svg>
  );
}

/** Plain text with web addresses (such as a courier tracking link) made clickable. */
function MessageText({ text }: { text: string }) {
  return text.split(/(https:\/\/[^\s]+[^\s.,;:!?)।])/).map((part, i) =>
    i % 2 === 1 ? (
      <a key={i} href={part} target="_blank" rel="noopener noreferrer" className="break-all text-brass underline underline-offset-4">
        {part}
      </a>
    ) : (
      part
    )
  );
}

function ProductTile({ product, onAdd }: { product: AgentProduct; onAdd: (p: AgentProduct) => void }) {
  const [added, setAdded] = useState(false);
  return (
    <div className="flex gap-3.5 rounded-[12px] border border-[rgba(196,163,115,0.25)] bg-damson p-2.5 transition-colors hover:border-[rgba(196,163,115,0.55)]">
      <Link href={product.href} className="relative h-[92px] w-[92px] flex-shrink-0 overflow-hidden rounded-[8px] bg-ink">
        {product.imageUrl && (
          <Image src={product.imageUrl} alt={product.name} fill sizes="92px" className="object-cover" />
        )}
      </Link>
      <div className="flex min-w-0 flex-1 flex-col justify-between py-0.5">
        <Link href={product.href} className="font-body text-[1.1rem] font-medium leading-snug text-ivory hover:text-brass">
          {product.name}
        </Link>
        <div className="flex items-center justify-between gap-2">
          <span className="font-body text-[1.2rem] font-semibold text-ivory">₹{product.price.toLocaleString("en-IN")}</span>
          <button
            type="button"
            disabled={!product.inStock || added}
            onClick={() => {
              onAdd(product);
              setAdded(true);
              setTimeout(() => setAdded(false), 1800);
            }}
            className="min-h-[40px] rounded-full bg-brass px-4 font-body text-[1rem] font-semibold text-ink transition-colors hover:bg-ivory focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ivory disabled:opacity-60"
          >
            {!product.inStock ? "Out of stock" : added ? "Added ✓" : "Add to cart"}
          </button>
        </div>
      </div>
    </div>
  );
}

export default function ShoppingAgent() {
  const pathname = usePathname();
  const { items: cartItems, addItem } = useCart();
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<Item[]>([]);
  const [draft, setDraft] = useState("");
  const [status, setStatus] = useState<string | null>(null); // non-null while the agent is replying
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const panelRef = useRef<HTMLElement>(null);
  const launcherRef = useRef<HTMLButtonElement>(null);

  // The chat survives a page reload, and is gone when the tab is closed.
  useEffect(() => {
    try {
      const saved = sessionStorage.getItem(STORAGE_KEY);
      if (saved) setItems(JSON.parse(saved));
    } catch {}
  }, []);
  useEffect(() => {
    if (items.length === 0) return;
    try { sessionStorage.setItem(STORAGE_KEY, JSON.stringify(items)); } catch {}
  }, [items]);

  useEffect(() => {
    if (items.length > 0) listRef.current?.scrollTo({ top: listRef.current.scrollHeight });
  }, [items, status, open]);

  // On phones, focusing the box would open the keyboard over the chat.
  const wasOpen = useRef(false);
  useEffect(() => {
    if (open) (window.matchMedia("(pointer: fine)").matches ? inputRef : panelRef).current?.focus();
    if (!open && wasOpen.current) launcherRef.current?.focus();
    wasOpen.current = open;
  }, [open]);

  function addToCart(product: AgentProduct, quantity = 1) {
    addItem({
      kind: "product",
      cartItemId: crypto.randomUUID(),
      id: product.id,
      name: product.name,
      price: product.price,
      quantity,
      category: product.category,
      subcategorySlug: product.subcategorySlug,
      label: product.label,
      imageUrl: product.imageUrl,
    });
    trackEvent("add_to_cart", product.id);
    window.fbq?.("track", "AddToCart", {
      content_ids: [product.id],
      content_type: "product",
      value: product.price * quantity,
      currency: "INR",
    });
  }

  function handleEvent(event: AgentEvent) {
    switch (event.type) {
      case "text":
        setStatus("");
        setItems((prev) => {
          const last = prev[prev.length - 1];
          if (last?.kind === "assistant") {
            return [...prev.slice(0, -1), { ...last, text: last.text + event.text }];
          }
          return [...prev, { kind: "assistant", text: event.text.trimStart() }];
        });
        break;
      case "status":
        setStatus(event.text);
        break;
      case "products":
        setItems((prev) => [...prev, { kind: "products", products: event.products }]);
        break;
      case "cart_add":
        event.items.forEach(({ product, quantity }) => addToCart(product, quantity));
        setItems((prev) => [
          ...prev,
          { kind: "added", summary: event.items.map((i) => `${i.quantity} × ${i.product.name}`).join(", ") },
        ]);
        break;
      case "whatsapp":
        setItems((prev) => [...prev, { kind: "whatsapp", url: event.url }]);
        break;
    }
  }

  async function ask(question: string) {
    const text = question.trim();
    if (!text || status !== null) return;

    const history: ChatRequest["messages"] = items.flatMap((i) =>
      (i.kind === "user" || i.kind === "assistant") && i.text.trim()
        ? [{ role: i.kind, content: i.text.slice(0, 2000) }]
        : []
    );
    const body: ChatRequest = {
      messages: [...history, { role: "user" as const, content: text }].slice(-30),
      cart: cartItems.slice(0, 50).map((c) => ({ id: c.id, quantity: c.quantity })),
      path: pathname.slice(0, 300),
    };

    setItems((prev) => [...prev, { kind: "user", text }]);
    setDraft("");
    setStatus("Thinking");

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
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
          const event = JSON.parse(line) as AgentEvent;
          if (event.type === "done") finished = true;
          handleEvent(event);
        }
      }
      if (!finished) throw new Error("The connection dropped. Please try again.");
    } catch (err) {
      const message = err instanceof TypeError
        ? "You seem to be offline. Please try again."
        : (err as Error).message;
      setItems((prev) => [...prev, { kind: "assistant", text: message }]);
    } finally {
      setStatus(null);
    }
  }

  return (
    <>
      {!open && (
        <button
          ref={launcherRef}
          type="button"
          onClick={() => setOpen(true)}
          aria-label="Ask Dhyom: open the shopping assistant"
          className="agent-launcher fixed right-5 z-50 flex h-[60px] w-[60px] items-center justify-center gap-2.5 rounded-full border border-brass bg-gradient-to-br from-velvet-wine to-damson text-brass shadow-[0_6px_24px_rgba(0,0,0,0.45)] transition-transform hover:scale-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ivory sm:w-auto sm:pl-4 sm:pr-6"
        >
          <Diya size={34} />
          <span className="hidden font-body text-[1.15rem] font-semibold text-ivory sm:inline">Ask Dhyom</span>
        </button>
      )}

      <AnimatePresence>
        {open && (
          <motion.section
            ref={panelRef}
            tabIndex={-1}
            role="dialog"
            aria-label="Dhyom shopping assistant"
            onKeyDown={(e) => { if (e.key === "Escape") setOpen(false); }}
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 16 }}
            transition={{ duration: 0.2 }}
            className="fixed inset-x-0 bottom-0 z-[10000] flex h-[85dvh] focus:outline-none flex-col overflow-hidden rounded-t-[20px] border border-[rgba(196,163,115,0.30)] bg-black-plum shadow-[0_16px_60px_rgba(0,0,0,0.6)] sm:inset-x-auto sm:bottom-6 sm:right-5 sm:h-[min(660px,calc(100dvh-48px))] sm:w-[400px] sm:rounded-[20px]"
          >
            <header className="flex items-center justify-between border-b border-[rgba(196,163,115,0.25)] bg-gradient-to-r from-velvet-wine to-damson px-4 py-3">
              <div className="flex items-center gap-3">
                <span className="flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-full border border-[rgba(196,163,115,0.55)] bg-black-plum text-brass">
                  <Diya size={28} />
                </span>
                <div>
                  <h2 className="text-[1.05rem] leading-tight text-ivory">Ask Dhyom</h2>
                  <p className="font-body text-[0.95rem] leading-tight text-[rgba(245,237,224,0.80)]">AI shopping assistant</p>
                </div>
              </div>
              <div className="flex items-center gap-1">
                <a
                  href={whatsappUrl("Hi! I have a question about Dhyom products.")}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="Chat on WhatsApp"
                  title="Chat on WhatsApp"
                  className="flex h-11 w-11 items-center justify-center rounded-full text-ivory hover:bg-[rgba(245,237,224,0.12)] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-brass"
                >
                  <svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                    <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413Z" />
                  </svg>
                </a>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  aria-label="Close chat"
                  className="-mr-2 flex h-11 w-11 items-center justify-center rounded-full text-ivory hover:bg-[rgba(245,237,224,0.12)] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-brass"
                >
                  <svg width="22" height="22" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" aria-hidden="true">
                    <path d="M6 6l12 12M18 6 6 18" />
                  </svg>
                </button>
              </div>
            </header>

            <div
              ref={listRef}
              aria-live="polite"
              aria-busy={status !== null}
              className="flex flex-1 flex-col gap-3 overflow-y-auto overscroll-contain px-4 py-4 font-body text-[1.1rem] font-normal leading-snug text-ivory"
            >
              <div className={items.length === 0 ? "flex flex-col items-center px-2 pb-2 text-center sm:pt-4 text-brass" : "sr-only"}>
                <Diya size={64} />
                <p className="mt-3 font-display text-[1.6rem] leading-tight text-ivory">Namaste</p>
                <p className="mt-2 text-[1.15rem] text-[rgba(245,237,224,0.88)] [text-wrap:balance]">{GREETING}</p>
              </div>

              {items.length === 0 && (
                <div className="flex flex-col gap-2.5">
                  {STARTERS.map((s) => (
                    <button
                      key={s.text}
                      type="button"
                      onClick={() => { panelRef.current?.focus(); void ask(s.text); }}
                      className="flex min-h-[56px] items-center gap-3 rounded-[12px] border border-[rgba(196,163,115,0.30)] bg-damson px-4 text-left text-ivory transition-colors hover:border-brass hover:bg-velvet-wine focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-brass"
                    >
                      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className="flex-shrink-0 text-brass" aria-hidden="true">
                        <path d={s.icon} />
                      </svg>
                      {s.text}
                    </button>
                  ))}
                </div>
              )}

              {items.map((item, i) => {
                switch (item.kind) {
                  case "user":
                    return (
                      <p key={i} className="max-w-[85%] self-end whitespace-pre-wrap break-words rounded-[16px] rounded-br-[4px] bg-velvet-wine px-4 py-2.5">
                        {item.text}
                      </p>
                    );
                  case "assistant":
                    return <p key={i} className="max-w-[92%] self-start whitespace-pre-wrap break-words rounded-[16px] rounded-bl-[4px] bg-[rgba(245,237,224,0.08)] px-4 py-2.5"><MessageText text={item.text} /></p>;
                  case "products":
                    return (
                      <div key={i} className="flex flex-col gap-2">
                        {item.products.map((p) => <ProductTile key={p.id} product={p} onAdd={addToCart} />)}
                      </div>
                    );
                  case "added":
                    return (
                      <div key={i} className="flex items-center justify-between gap-3 rounded-[12px] border border-[rgba(196,163,115,0.45)] px-4 py-2.5">
                        <span>Added: {item.summary}</span>
                        <Link href="/cart" className="flex-shrink-0 text-brass underline underline-offset-4">View cart</Link>
                      </div>
                    );
                  case "whatsapp":
                    return (
                      <a
                        key={i}
                        href={item.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex min-h-[44px] items-center justify-center rounded-full bg-brass px-4 font-semibold text-ink hover:bg-ivory"
                      >
                        Continue on WhatsApp
                      </a>
                    );
                }
              })}

              {status && <p className="flex items-center gap-2 text-brass"><Diya size={26} />{status}…</p>}
            </div>

            <form
              onSubmit={(e) => { e.preventDefault(); void ask(draft); }}
              className="flex items-center gap-2 border-t border-[rgba(196,163,115,0.20)] bg-damson p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]"
            >
              <input
                ref={inputRef}
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                maxLength={500}
                aria-label="Your message"
                placeholder="Ask about products or your order"
                className="min-w-0 flex-1 h-12 rounded-full border border-[rgba(196,163,115,0.35)] bg-ink px-5 font-body text-[1.1rem] text-ivory placeholder:text-[rgba(245,237,224,0.55)] focus:border-brass focus:outline-none"
              />
              <button
                type="submit"
                disabled={!draft.trim() || status !== null}
                aria-label="Send"
                className="flex h-12 w-12 flex-shrink-0 items-center justify-center rounded-full bg-brass text-ink transition-colors hover:bg-ivory focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ivory disabled:opacity-50"
              >
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M12 19V5M5.5 11.5 12 5l6.5 6.5" />
                </svg>
              </button>
            </form>
          </motion.section>
        )}
      </AnimatePresence>
    </>
  );
}
