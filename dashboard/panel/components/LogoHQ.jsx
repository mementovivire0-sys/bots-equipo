"use client";

// Logo oficial de HeadQuarters (HQ): "Tres Espadas al Alza".
// Simboliza a los 3 socios unidos (uno para todos, todos para uno) y tendencia alcista.
import { useId } from "react";

export default function LogoHQ({ tam = 28, className = "" }) {
  const uid = useId().replace(/:/g, "");
  const bgId = `hq-bg-${uid}`;
  const glowId = `hq-glow-${uid}`;

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 64 64"
      width={tam}
      height={tam}
      className={className}
      aria-hidden="true"
      style={{ display: "block", flexShrink: 0 }}
    >
      <defs>
        <linearGradient id={bgId} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#2ecc86" />
          <stop offset="55%" stopColor="#199660" />
          <stop offset="100%" stopColor="#0d5c3b" />
        </linearGradient>
        <radialGradient id={glowId} cx="50%" cy="22%" r="60%">
          <stop offset="0%" stopColor="#a7f3d0" stopOpacity="0.38" />
          <stop offset="100%" stopColor="#10b981" stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect width="64" height="64" rx="16" fill={`url(#${bgId})`} />
      <rect width="64" height="64" rx="16" fill={`url(#${glowId})`} />
      <rect x="1" y="1" width="62" height="62" rx="15" fill="none" stroke="rgba(255,255,255,0.22)" strokeWidth="1.2" />

      <polygon points="30.6,12.2 19.6,41.6 17.6,40.8 27.6,15.8" fill="#ffffff" />
      <polygon points="30.6,12.2 21.8,42.3 19.6,41.6 28.9,16.5" fill="#bbf7d0" />
      <path d="M14.2 38.6 Q19.5 41.2 24.4 42.6" stroke="#ffffff" strokeWidth="3" strokeLinecap="round" fill="none" />
      <path d="M18.4 42.1 L15.8 49.4" stroke="#ffffff" strokeWidth="3" strokeLinecap="round" />
      <circle cx="15.3" cy="50.6" r="2.1" fill="#d1fae5" />

      <polygon points="33.4,12.2 44.4,41.6 46.4,40.8 36.4,15.8" fill="#bbf7d0" />
      <polygon points="33.4,12.2 42.2,42.3 44.4,41.6 35.1,16.5" fill="#ffffff" />
      <path d="M49.8 38.6 Q44.5 41.2 39.6 42.6" stroke="#ffffff" strokeWidth="3" strokeLinecap="round" fill="none" />
      <path d="M45.6 42.1 L48.2 49.4" stroke="#ffffff" strokeWidth="3" strokeLinecap="round" />
      <circle cx="48.7" cy="50.6" r="2.1" fill="#d1fae5" />

      <polygon points="32,9.5 32,43.2 29.4,43.2 29.1,18.2" fill="#ffffff" />
      <polygon points="32,9.5 34.9,18.2 34.6,43.2 32,43.2" fill="#d1fae5" />
      <path d="M25.6 42.8 Q32 45.2 38.4 42.8" stroke="#ffffff" strokeWidth="3.2" strokeLinecap="round" fill="none" />
      <line x1="32" y1="44.2" x2="32" y2="52" stroke="#ffffff" strokeWidth="3.2" strokeLinecap="round" />
      <circle cx="32" cy="53.6" r="2.3" fill="#ffffff" />

      <path d="M32 5.2 L33.1 8.4 L36.3 9.5 L33.1 10.6 L32 13.8 L30.9 10.6 L27.7 9.5 L30.9 8.4 Z" fill="#ffffff" opacity="0.95" />
    </svg>
  );
}
