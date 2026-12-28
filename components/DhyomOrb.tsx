import Image from "next/image";

/** The Dhyom emblem on a dark disc inside turning gold and cyan rings: the face of the shop's assistant. */
export default function DhyomOrb({ size }: { size: number }) {
  const small = size < 60;
  return (
    <span aria-hidden="true" className="agent-orb" style={{ width: size, height: size }}>
      <svg viewBox="0 0 100 100" fill="none" strokeLinecap="round" strokeWidth={small ? 4 : 2.6} className="absolute inset-0">
        <path className="agent-ring" stroke="#E8B84A" d="M50 6a44 44 0 0 1 38.1 22M94 50a44 44 0 0 1-66 38.1M6 50A44 44 0 0 1 28 11.9" />
        {!small && <path className="agent-ring agent-ring-back" stroke="#63E6E2" strokeWidth="2" d="M50 13a37 37 0 0 1 32 18.5M50 87a37 37 0 0 1-32-18.5" />}
      </svg>
      <Image src="/app-icons/emblem-small.webp" alt="" width={141} height={192} unoptimized priority className="relative w-auto" style={{ height: size * 0.54 }} />
    </span>
  );
}
