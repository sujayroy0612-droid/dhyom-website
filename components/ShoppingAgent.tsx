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
  "Namaste. I'm Dhyom's AI assistant. Tell me who you're shopping for or what you'd like to know, and I'll help.";
const STARTERS = [
  "Suggest a gift under ₹500",
  "Which fragrance is good for evenings?",
  "Where is my order?",
];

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
    <div className="flex gap-3 rounded-[6px] border border-[rgba(196,163,115,0.22)] bg-damson p-2.5">
      <Link href={product.href} className="relative h-[72px] w-[72px] flex-shrink-0 overflow-hidden rounded-[4px] bg-ink">
        {product.imageUrl && (
          <Image src={product.imageUrl} alt={product.name} fill sizes="72px" className="object-cover" />
        )}
      </Link>
      <div className="flex min-w-0 flex-1 flex-col justify-between">
        <Link href={product.href} className="font-body text-[1rem] leading-snug text-ivory hover:text-brass">
          {product.name}
        </Link>
        <div className="flex items-center justify-between gap-2">
          <span className="font-body text-[1rem] text-brass">₹{product.price.toLocaleString("en-IN")}</span>
          <button
            type="button"
            disabled={!product.inStock || added}
            onClick={() => {
              onAdd(product);
              setAdded(true);
              setTimeout(() => setAdded(false), 1800);
            }}
            className="min-h-[36px] rounded-[3px] border border-[rgba(196,163,115,0.45)] px-3 font-body text-[0.95rem] text-brass transition-colors hover:bg-[rgba(196,163,115,0.10)] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-brass disabled:opacity-60"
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
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight });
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
          aria-label="Open the Dhyom shopping assistant"
          className="agent-launcher fixed right-5 z-50 flex h-14 w-14 items-center justify-center rounded-full border border-brass bg-damson text-brass shadow-[0_4px_20px_rgba(0,0,0,0.40)] transition-transform hover:scale-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ivory"
        >
          <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M21 11.5a8.4 8.4 0 0 1-12.2 7.5L3 21l2-5.8A8.4 8.4 0 1 1 21 11.5Z" />
            <path d="M12.5 7.5c.3 2.2 1.3 3.2 3.5 3.5-2.2.3-3.2 1.3-3.5 3.5-.3-2.2-1.3-3.2-3.5-3.5 2.2-.3 3.2-1.3 3.5-3.5Z" />
          </svg>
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
            className="fixed inset-x-0 bottom-0 z-[10000] flex h-[85dvh] focus:outline-none flex-col overflow-hidden rounded-t-[14px] border border-[rgba(196,163,115,0.30)] bg-black-plum shadow-[0_16px_60px_rgba(0,0,0,0.6)] sm:inset-x-auto sm:bottom-6 sm:right-5 sm:h-[min(620px,calc(100dvh-48px))] sm:w-[390px] sm:rounded-[14px]"
          >
            <header className="flex items-center justify-between border-b border-[rgba(196,163,115,0.20)] bg-damson px-4 py-3">
              <h2 className="text-[1rem] text-ivory">Dhyom Assistant</h2>
              <div className="flex items-center gap-1">
                <a
                  href={whatsappUrl("Hi! I have a question about Dhyom products.")}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex h-11 items-center px-2 font-body text-[1rem] text-brass underline underline-offset-4 hover:text-ivory focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-brass"
                >
                  Chat on WhatsApp
                </a>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  aria-label="Close chat"
                  className="-mr-2 flex h-11 w-11 items-center justify-center text-2xl text-ivory hover:text-brass focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-brass"
                >
                  ×
                </button>
              </div>
            </header>

            <div
              ref={listRef}
              aria-live="polite"
              aria-busy={status !== null}
              className="flex flex-1 flex-col gap-3 overflow-y-auto overscroll-contain px-4 py-4 font-body text-[1.1rem] font-normal leading-snug text-ivory"
            >
              <p className="max-w-[88%]">{GREETING}</p>

              {items.length === 0 && (
                <div className="flex flex-col items-start gap-2 pt-1">
                  {STARTERS.map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => ask(s)}
                      className="min-h-[44px] rounded-[6px] border border-[rgba(196,163,115,0.40)] px-3.5 text-left text-brass hover:bg-[rgba(196,163,115,0.10)] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-brass"
                    >
                      {s}
                    </button>
                  ))}
                </div>
              )}

              {items.map((item, i) => {
                switch (item.kind) {
                  case "user":
                    return (
                      <p key={i} className="max-w-[85%] self-end whitespace-pre-wrap break-words rounded-[10px] bg-velvet-wine px-3.5 py-2">
                        {item.text}
                      </p>
                    );
                  case "assistant":
                    return <p key={i} className="max-w-[92%] whitespace-pre-wrap break-words"><MessageText text={item.text} /></p>;
                  case "products":
                    return (
                      <div key={i} className="flex flex-col gap-2">
                        {item.products.map((p) => <ProductTile key={p.id} product={p} onAdd={addToCart} />)}
                      </div>
                    );
                  case "added":
                    return (
                      <div key={i} className="flex items-center justify-between gap-3 rounded-[6px] border border-[rgba(196,163,115,0.30)] px-3.5 py-2">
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
                        className="flex min-h-[44px] items-center justify-center rounded-[6px] bg-brass px-4 font-medium text-ink hover:bg-ivory"
                      >
                        Continue on WhatsApp
                      </a>
                    );
                }
              })}

              {status && <p className="text-brass">{status}…</p>}
            </div>

            <form
              onSubmit={(e) => { e.preventDefault(); void ask(draft); }}
              className="flex gap-2 border-t border-[rgba(196,163,115,0.20)] p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]"
            >
              <input
                ref={inputRef}
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                maxLength={500}
                aria-label="Your message"
                placeholder="Ask about products or your order"
                className="min-w-0 flex-1 rounded-[6px] border border-[rgba(196,163,115,0.35)] bg-ink px-3 py-2.5 font-body text-[1.1rem] text-ivory placeholder:text-[rgba(245,237,224,0.55)] focus:border-brass focus:outline-none"
              />
              <button
                type="submit"
                disabled={!draft.trim() || status !== null}
                className="rounded-[6px] bg-brass px-4 font-body text-[1.05rem] font-medium text-ink hover:bg-ivory disabled:opacity-50"
              >
                Send
              </button>
            </form>
          </motion.section>
        )}
      </AnimatePresence>
    </>
  );
}
