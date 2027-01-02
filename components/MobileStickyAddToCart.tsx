"use client";

import { useState, useEffect, useRef } from "react";
import { useCart } from "@/lib/cart/CartContext";
import { trackEvent } from "@/lib/funnel/track";

interface Props {
  productId: string;
  productName: string;
  price: number;
  inStock: boolean;
  label: string;
  imageUrl: string;
  category: string;
  subcategorySlug: string;
}

export default function MobileStickyAddToCart({
  productId,
  productName,
  price,
  inStock,
  label,
  imageUrl,
  category,
  subcategorySlug,
}: Props) {
  const { addItem } = useCart();
  const [visible, setVisible] = useState(false);
  const [addedState, setAddedState] = useState<"idle" | "added">("idle");
  const sentinelRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const sentinel = document.getElementById("product-actions-sentinel");
    if (!sentinel) return;
    sentinelRef.current = sentinel;
    const observer = new IntersectionObserver(
      ([entry]) => setVisible(!entry.isIntersecting),
      { threshold: 0 },
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, []);

  function handleAdd() {
    if (!inStock || addedState === "added") return;
    addItem({
      kind: "product",
      cartItemId: crypto.randomUUID(),
      id: productId,
      name: productName,
      price,
      quantity: 1,
      category,
      subcategorySlug,
      label,
      imageUrl,
    });
    trackEvent("add_to_cart", productId);
    if (typeof window !== "undefined" && window.fbq) {
      window.fbq("track", "AddToCart", {
        content_ids: [productId],
        content_type: "product",
        value: price,
        currency: "INR",
      });
    }
    setAddedState("added");
    setTimeout(() => setAddedState("idle"), 1800);
  }

  if (!visible) return null;

  return (
    <div className="fixed bottom-0 inset-x-0 z-40 lg:hidden bg-[rgba(26,10,20,0.96)] backdrop-blur-md border-t border-[rgba(196,163,115,0.18)] pb-[env(safe-area-inset-bottom,0px)]">
      <div className="flex items-center justify-between gap-3 px-4 py-3 max-w-lg mx-auto">
        <div className="flex flex-col min-w-0">
          <span className="font-display text-brass text-base" style={{ letterSpacing: "0.04em" }}>
            ₹{price.toLocaleString("en-IN")}
          </span>
          {label && (
            <span className="font-display text-xs tracking-wide uppercase text-[rgba(196,163,115,0.55)] truncate">
              {label}
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={handleAdd}
          disabled={!inStock || addedState === "added"}
          className="flex-shrink-0 font-display text-xs tracking-[0.18em] uppercase px-6 py-3 rounded-[3px] border transition-colors duration-200 disabled:opacity-40 disabled:cursor-not-allowed border-brass text-brass bg-[rgba(196,163,115,0.06)] hover:bg-[rgba(196,163,115,0.14)]"
        >
          {!inStock
            ? "Unavailable"
            : addedState === "added"
            ? "Added ✓"
            : "Add to Cart"}
        </button>
      </div>
    </div>
  );
}
