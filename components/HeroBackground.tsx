"use client";

import { useEffect, useRef } from "react";
import { useReducedMotion } from "framer-motion";

interface Props {
  desktopSrc: string;
  mobileSrc: string;
  posterUrl?: string;
  mobilePosterUrl?: string;
}

/**
 * Full-bleed cinematic hero video. Plays on desktop and mobile with separate
 * encodes. Reduced-motion: shows the still poster only, no playback.
 */
export default function HeroBackground({ desktopSrc, mobileSrc, posterUrl, mobilePosterUrl }: Props) {
  const reduce = useReducedMotion();
  const dRef = useRef<HTMLVideoElement>(null);
  const mRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    if (reduce) return;
    [dRef.current, mRef.current].forEach((v) => {
      if (!v) return;
      v.muted = true;
      const p = v.play();
      if (p) p.catch(() => {});
    });
  }, [reduce]);

  if (reduce) {
    return posterUrl ? (
      <picture>
        {mobilePosterUrl && <source media="(max-width: 767px)" srcSet={mobilePosterUrl} />}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={posterUrl} alt="" aria-hidden="true" className="absolute inset-0 w-full h-full object-cover object-top" />
      </picture>
    ) : null;
  }

  return (
    <>
      <video
        ref={dRef}
        src={desktopSrc}
        autoPlay
        loop
        muted
        playsInline
        preload="metadata"
        poster={posterUrl}
        aria-hidden="true"
        className="hidden md:block absolute inset-0 w-full h-full object-cover hero-kenburns"
      />
      <video
        ref={mRef}
        src={mobileSrc}
        autoPlay
        loop
        muted
        playsInline
        preload="metadata"
        poster={mobilePosterUrl ?? posterUrl}
        aria-hidden="true"
        className="md:hidden absolute inset-0 w-full h-full object-cover object-top"
      />
    </>
  );
}
