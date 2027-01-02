"use client";

import { useEffect, useState } from "react";
import { useReducedMotion } from "framer-motion";

interface Ember {
  left: number;
  size: number;
  delay: number;
  dur: number;
  drift: number;
  op: number;
}

/** Faint brass motes drifting upward behind the hero text. Reduced-motion: none. */
export default function HeroEmbers({ count = 14 }: { count?: number }) {
  const reduce = useReducedMotion();
  const [embers, setEmbers] = useState<Ember[]>([]);

  useEffect(() => {
    if (reduce) return;
    setEmbers(
      Array.from({ length: count }, () => ({
        left: Math.random() * 100,
        size: 1.5 + Math.random() * 2.5,
        delay: Math.random() * 14,
        dur: 12 + Math.random() * 10,
        drift: (Math.random() - 0.5) * 70,
        op: 0.16 + Math.random() * 0.22,
      })),
    );
  }, [count, reduce]);

  if (reduce || embers.length === 0) return null;

  return (
    <div aria-hidden="true" className="absolute inset-0 overflow-hidden pointer-events-none">
      {embers.map((e, i) => (
        <span
          key={i}
          className="hero-ember"
          style={{
            left: `${e.left}%`,
            width: e.size,
            height: e.size,
            animationDelay: `${e.delay}s`,
            animationDuration: `${e.dur}s`,
            ["--drift" as string]: `${e.drift}px`,
            ["--op" as string]: e.op,
          } as React.CSSProperties}
        />
      ))}
    </div>
  );
}
