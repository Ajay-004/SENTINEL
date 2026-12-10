import React from "react";
import { cn } from "./ui";

let logoIdCounter = 0;

export function LogoMark({ size = 44, className, rounded = false }) {
  const [baseId] = React.useState(() => {
    logoIdCounter += 1;
    return `sentinel-mark-${logoIdCounter}`;
  });
  const borderId = `${baseId}-border`;
  const metalId = `${baseId}-metal`;
  const bevelId = `${baseId}-bevel`;
  const sId = `${baseId}-s`;
  const bookId = `${baseId}-book`;
  const ringId = `${baseId}-ring`;
  const starId = `${baseId}-star`;
  const glowId = `${baseId}-glow`;
  const bookGlowId = `${baseId}-book-glow`;
  const starGlowId = `${baseId}-star-glow`;
  const dropId = `${baseId}-drop`;

  const shieldPath =
    "M32 2.6 L57.4 11.4 V28.6 C57.4 44.1 47 55.2 32 61.4 C17 55.2 6.6 44.1 6.6 28.6 V11.4 Z";
  const shieldInner =
    "M32 6.4 L53.4 13.7 V28.4 C53.4 41.5 44.4 51.2 32 57.2 C19.6 51.2 10.6 41.5 10.6 28.4 V13.7 Z";
  const sPath =
    "M43.2 19.4 L40.4 16.9 C36.8 14.5 27.2 14.7 23.2 17.9 L21 19.8 C18.6 22.5 21 25.9 26.6 27.5 L35.2 29.8 C40.6 31.4 42.4 34.8 39.5 37.6 L37.6 39.4 C33.9 42.2 25.7 41.7 22.1 38.9 L20 37.2";

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      className={cn(rounded && "rounded-xl", className)}
      role="img"
      aria-label="Sentinel logo"
    >
      <defs>
        <linearGradient id={borderId} x1="0.1" y1="0" x2="0.9" y2="1">
          <stop offset="0%" stopColor="#22E0FF" />
          <stop offset="50%" stopColor="#3B8DFF" />
          <stop offset="100%" stopColor="#8A46FF" />
        </linearGradient>
        <linearGradient id={metalId} x1="0.15" y1="0" x2="0.85" y2="1">
          <stop offset="0%" stopColor="#2A3A78" />
          <stop offset="45%" stopColor="#18214C" />
          <stop offset="100%" stopColor="#0B1020" />
        </linearGradient>
        <linearGradient id={bevelId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.34" />
          <stop offset="40%" stopColor="#ffffff" stopOpacity="0.05" />
          <stop offset="100%" stopColor="#0b1020" stopOpacity="0.42" />
        </linearGradient>
        <linearGradient id={sId} x1="0.18" y1="0" x2="0.85" y2="1">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="35%" stopColor="#DFF9FF" />
          <stop offset="70%" stopColor="#4FD2FF" />
          <stop offset="100%" stopColor="#1E9BFF" />
        </linearGradient>
        <linearGradient id={bookId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#9FF3FF" />
          <stop offset="55%" stopColor="#38B6FF" />
          <stop offset="100%" stopColor="#2B6BFF" />
        </linearGradient>
        <linearGradient id={ringId} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#22E0FF" />
          <stop offset="50%" stopColor="#3B8DFF" />
          <stop offset="100%" stopColor="#8A46FF" />
        </linearGradient>
        <linearGradient id={starId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="50%" stopColor="#B8F6FF" />
          <stop offset="100%" stopColor="#38C6FF" />
        </linearGradient>
        <filter id={glowId} x="-60%" y="-60%" width="220%" height="220%">
          <feGaussianBlur stdDeviation="2.4" result="blur" />
          <feMerge>
            <feMergeNode in="blur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
        <filter id={bookGlowId} x="-60%" y="-60%" width="220%" height="220%">
          <feGaussianBlur stdDeviation="0.9" result="blur" />
          <feMerge>
            <feMergeNode in="blur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
        <filter id={starGlowId} x="-120%" y="-120%" width="340%" height="340%">
          <feGaussianBlur stdDeviation="1.5" result="blur" />
          <feMerge>
            <feMergeNode in="blur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
        <filter id={dropId} x="-25%" y="-25%" width="150%" height="150%">
          <feDropShadow dx="0" dy="1.6" stdDeviation="1.5" floodColor="#0b1020" floodOpacity="0.38" />
        </filter>
      </defs>

      <g transform="rotate(-28 32 32)">
        <ellipse cx="32" cy="32" rx="34" ry="13" fill="none" stroke={`url(#${ringId})`} strokeWidth="2" opacity="0.4" filter={`url(#${glowId})`} />
        <ellipse cx="32" cy="32" rx="34" ry="13" fill="none" stroke={`url(#${ringId})`} strokeWidth="0.9" opacity="0.75" />
      </g>

      <g filter={`url(#${dropId})`}>
        <path d={shieldPath} fill={`url(#${metalId})`} />
        <path d={shieldInner} fill={`url(#${bevelId})`} />
        <path d="M32 6.4 L53.4 13.7 V21.5 C44.6 16.6 37.4 14.4 32 13.6 Z" fill="#ffffff" opacity="0.16" />
        <path d={shieldPath} fill="none" stroke={`url(#${borderId})`} strokeWidth="5" opacity="0.5" strokeLinejoin="round" filter={`url(#${glowId})`} />
        <path d={shieldPath} fill="none" stroke="#0B1020" strokeWidth="3.6" strokeLinejoin="round" />
        <path d={shieldPath} fill="none" stroke={`url(#${borderId})`} strokeWidth="2.6" strokeLinejoin="round" />
        <path d={shieldInner} fill="none" stroke="#ffffff" strokeWidth="0.8" opacity="0.22" strokeLinejoin="round" />
      </g>

      <g transform="rotate(-28 32 32)">
        <path d="M-2 32 A34 13 0 0 0 66 32" fill="none" stroke={`url(#${ringId})`} strokeWidth="3.4" opacity="0.4" strokeLinecap="round" filter={`url(#${glowId})`} />
        <path d="M-2 32 A34 13 0 0 0 66 32" fill="none" stroke={`url(#${ringId})`} strokeWidth="1.6" opacity="0.9" strokeLinecap="round" />
        <path d="M-2 32 A34 13 0 0 0 66 32" fill="none" stroke="#EAFFFF" strokeWidth="0.6" opacity="0.6" strokeLinecap="round" />
      </g>

      <path d={sPath} fill="none" stroke={`url(#${sId})`} strokeWidth="7.2" strokeLinecap="butt" strokeLinejoin="miter" strokeMiterlimit="6" />

      <g filter={`url(#${bookGlowId})`}>
        <g stroke="#22E0FF" strokeWidth="2.4" strokeLinejoin="round" opacity="0.55" fill="none">
          <path d="M32 44.6 L19.4 48.4 V56.4 L32 52.8 Z" />
          <path d="M32 44.6 L44.6 48.4 V56.4 L32 52.8 Z" />
        </g>
      </g>
      <g stroke="#06122B" strokeWidth="2" strokeLinejoin="round">
        <path d="M32 44.6 L19.4 48.4 V56.4 L32 52.8 Z" fill={`url(#${bookId})`} />
        <path d="M32 44.6 L44.6 48.4 V56.4 L32 52.8 Z" fill={`url(#${bookId})`} />
      </g>
      <path d="M32 44.6 V52.8" stroke="#22E0FF" strokeWidth="1.8" strokeLinecap="round" />
      <path d="M22.4 50.2 L28.2 48.6 M22.4 52.4 L28.2 50.8" stroke="#DFFBFF" strokeWidth="1.1" strokeLinecap="round" opacity="0.9" />
      <path d="M41.6 50.2 L35.8 48.6 M41.6 52.4 L35.8 50.8" stroke="#DFFBFF" strokeWidth="1.1" strokeLinecap="round" opacity="0.9" />

      <g opacity="0.4" stroke={`url(#${starId})`} strokeWidth="0.55" strokeLinecap="round">
        <path d="M47.2 6.6 L53.8 13.2" />
        <path d="M53.8 6.6 L47.2 13.2" />
      </g>
      <g filter={`url(#${starGlowId})`}>
        <path
          d="M50.5 5 L51.6 9.4 L56 10.5 L51.6 11.6 L50.5 16 L49.4 11.6 L45 10.5 L49.4 9.4 Z"
          fill={`url(#${starId})`}
        />
      </g>
    </svg>
  );
}

export default function Logo({ size = 44, showText = true, subtitle = "AI Knowledge OS", compact = false, className }) {
  return (
    <div className={cn("flex items-center gap-3", className)}>
      <div className="relative shrink-0">
        <LogoMark size={size} />
      </div>
      {!compact && showText ? (
        <div className="leading-none">
          <p className="display text-lg font-black tracking-tight">SENTINEL AI</p>
          {subtitle ? (
            <p className="mt-1 text-[0.55rem] font-black uppercase tracking-[0.26em] nb-muted">{subtitle}</p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
