"use client";

import { useRef } from "react";
import {
  motion,
  useMotionValue,
  useSpring,
  useTransform,
  useReducedMotion,
  type Variants,
} from "framer-motion";

interface Props {
  headline: string;
  accent?: string;
  as?: "h1" | "h2";
  className?: string;
  style?: React.CSSProperties;
  /** Keep the accent word on the same line as the headline */
  singleLine?: boolean;
}

const EASE = [0.22, 1, 0.36, 1] as const;

const container: Variants = {
  hidden: {},
  show: { transition: { staggerChildren: 0.13, delayChildren: 0.12 } },
};

const wordV: Variants = {
  hidden: { opacity: 0, y: "0.5em", filter: "blur(14px)" },
  show: {
    opacity: 1,
    y: 0,
    filter: "blur(0px)",
    transition: { duration: 1.0, ease: EASE },
  },
};

/**
 * Elegant kinetic heading: each word rises into focus from a soft blur, the
 * whole line tilts gently toward the cursor (desktop), and an optional accent
 * word carries a slow brass -> ivory shimmer. Honours reduced-motion.
 */
export default function CinematicHeading({
  headline,
  accent,
  as = "h2",
  className = "",
  style,
  singleLine = false,
}: Props) {
  const reduce = useReducedMotion();
  const ref = useRef<HTMLDivElement>(null);

  const mx = useMotionValue(0);
  const my = useMotionValue(0);
  const rotateX = useSpring(useTransform(my, [-0.5, 0.5], [5, -5]), {
    stiffness: 70,
    damping: 18,
  });
  const rotateY = useSpring(useTransform(mx, [-0.5, 0.5], [-6, 6]), {
    stiffness: 70,
    damping: 18,
  });

  function onMove(e: React.MouseEvent) {
    const r = ref.current?.getBoundingClientRect();
    if (!r) return;
    mx.set((e.clientX - r.left) / r.width - 0.5);
    my.set((e.clientY - r.top) / r.height - 0.5);
  }
  function onLeave() {
    mx.set(0);
    my.set(0);
  }

  if (reduce) {
    const H = as;
    return (
      <H className={className} style={style}>
        {headline}
        {accent && (
          <>
            {singleLine ? " " : <br />}
            <span className="text-brass">{accent}</span>
          </>
        )}
      </H>
    );
  }

  const MotionTag = as === "h1" ? motion.h1 : motion.h2;
  const words = headline.split(" ");

  return (
    <div
      ref={ref}
      onMouseMove={onMove}
      onMouseLeave={onLeave}
      className="inline-block"
      style={{ perspective: 900 }}
    >
      <MotionTag
        className={className}
        style={{
          ...style,
          rotateX,
          rotateY,
          transformStyle: "preserve-3d",
          willChange: "transform",
        }}
        variants={container}
        initial="hidden"
        animate="show"
      >
        {words.map((w, i) => (
          <motion.span
            key={i}
            variants={wordV}
            style={{ display: "inline-block", marginRight: "0.28em", willChange: "transform, filter, opacity" }}
          >
            {w}
          </motion.span>
        ))}
        {accent && (
          <>
            {!singleLine && <br />}
            <motion.span
              variants={wordV}
              className="hero-shimmer-accent"
              style={{ display: "inline-block", willChange: "transform, filter, opacity" }}
            >
              {accent}
            </motion.span>
          </>
        )}
      </MotionTag>
    </div>
  );
}
