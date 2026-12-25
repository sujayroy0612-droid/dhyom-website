/** A lit diya: the face of Dhyom's assistants, in the shop and in the manager app. */
export default function Diya({ size }: { size: number }) {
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
