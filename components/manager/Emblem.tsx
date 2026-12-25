import Image from "next/image";

/** The Dhyom logo inside turning rings. The rings speed up while the manager is working. */
export default function Emblem({ size, busy = false }: { size: number; busy?: boolean }) {
  const small = size < 60;
  return (
    <span aria-hidden="true" className={`relative inline-flex shrink-0 items-center justify-center ${busy ? "manager-busy" : ""}`} style={{ width: size, height: size }}>
      <svg viewBox="0 0 100 100" fill="none" strokeWidth={small ? 4 : 1.4} className="absolute inset-0">
        <g className="manager-ring" stroke="#E8B84A">
          <path d="M50 3a47 47 0 0 1 40.7 23.5M97 50a47 47 0 0 1-70.5 40.7M3 50A47 47 0 0 1 26.5 9.3" />
        </g>
        {!small && (
          <>
            <g className="manager-ring manager-ring-back" stroke="#63E6E2">
              <path d="M50 9a41 41 0 0 1 35.5 20.5M50 91a41 41 0 0 1-35.5-20.5" />
            </g>
            <circle cx="50" cy="50" r="36" stroke="#E8B84A" strokeOpacity="0.3" strokeWidth="1" strokeDasharray="0.6 3.17" />
          </>
        )}
      </svg>
      {small ? (
        <Image src="/app-icons/emblem.png" alt="" width={190} height={259} unoptimized className="w-auto" style={{ height: size * 0.68 }} />
      ) : (
        <Image src="/app-icons/logo.png" alt="" width={383} height={351} unoptimized priority className="h-auto" style={{ width: size * 0.54 }} />
      )}
    </span>
  );
}
