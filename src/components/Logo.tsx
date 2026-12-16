import { useId } from "react";

/** CADstream mark: an isometric block with one corner machined out and a green face */
export function LogoMark({ size = 32, className = "" }: { size?: number; className?: string }) {
  const u = useId().replace(/:/g, "");
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" className={className} aria-hidden="true">
      <defs> <linearGradient id={`${u}bg`} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#2b2d31"/><stop offset="1" stopColor="#0a0a0c"/></linearGradient> <linearGradient id={`${u}g`} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#9bff86"/><stop offset="0.5" stopColor="#4aff28"/><stop offset="1" stopColor="#1fa80a"/></linearGradient> <linearGradient id={`${u}t`} x1="0" y1="0" x2="1" y2="0"><stop offset="0" stopColor="#ffffff"/><stop offset="1" stopColor="#d9dce0"/></linearGradient> <linearGradient id={`${u}l`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#8e949c"/><stop offset="1" stopColor="#4b4f55"/></linearGradient> </defs> <rect width="64" height="64" rx="15" fill={`url(#${u}bg)`}/> <rect x="0.75" y="0.75" width="62.5" height="62.5" rx="14.3" fill="none" stroke="#fff" strokeOpacity="0.1" strokeWidth="1.5"/> <path d="M32 10 L51 21 L41.5 26.5 L32 21 L22.5 26.5 L13 21 Z" fill={`url(#${u}t)`}/> <path d="M13 21 L22.5 26.5 L22.5 37.5 L32 43 L32 54 L13 43 Z" fill={`url(#${u}l)`}/> <path d="M32 43 L41.5 37.5 L51 43 L32 54 Z" fill="#c9ccd1"/> <path d="M22.5 26.5 L32 21 L32 32 L22.5 37.5 Z" fill="#3a3d42"/> <path d="M32 21 L41.5 26.5 L41.5 37.5 L32 32 Z" fill="#26282c"/> <path d="M22.5 37.5 L32 32 L41.5 37.5 L32 43 Z" fill="#5b6067"/> <path d="M41.5 26.5 L51 21 L51 43 L41.5 37.5 Z" fill={`url(#${u}g)`}/> <path d="M13 21 L32 10 L51 21" stroke="#fff" strokeOpacity="0.7" strokeWidth="0.8" fill="none"/>
    </svg>
  );
}
