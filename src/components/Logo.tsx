/** CADstream mark: an isometric part with a red face and two "stream" lines running across it */
export function LogoMark({ size = 32, className = "" }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" className={className} aria-hidden="true">
      <rect width="32" height="32" rx="8" fill="#171717" />
      <path d="M16 5 L25.5 10.5 L16 16 L6.5 10.5 Z" fill="#f5f5f5" />
      <path d="M6.5 10.5 L16 16 L16 27 L6.5 21.5 Z" fill="#9ca3af" />
      <path d="M16 16 L25.5 10.5 L25.5 21.5 L16 27 Z" fill="#4aff28" />
      <path d="M17.6 19.6 L23.9 15.9 M17.6 23.4 L23.9 19.7" stroke="#0a0a0a" strokeWidth="1.3" strokeLinecap="round" opacity="0.9" />
    </svg>
  );
}
