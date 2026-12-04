import { useReducedMotion } from 'motion/react';

interface FloatingOrnamentsProps {
  variant?: 'onboarding' | 'streak' | 'empty';
}

/**
 * Ornamen 3D clay lembut melayang (donat, segitiga, kubus, bola) dalam warna aksen.
 * Dipakai hemat HANYA di layar fun (onboarding, streak card, empty state).
 * Otomatis diam bila prefers-reduced-motion aktif.
 */
export function FloatingOrnaments({ variant = 'onboarding' }: FloatingOrnamentsProps) {
  const prefersReduced = useReducedMotion();
  const floatA = prefersReduced ? '' : 'animate-float-slow';
  const floatB = prefersReduced ? '' : 'animate-float-slow-alt';

  if (variant === 'streak') {
    return (
      <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
        {/* Soft 3D Donut (Mint-Amber) */}
        <svg
          viewBox="0 0 64 64"
          className={`w-12 h-12 absolute -top-3 right-12 opacity-80 dark:opacity-45 ${floatA}`}
        >
          <defs>
            <radialGradient id="streak-donut" cx="35%" cy="30%" r="65%">
              <stop offset="0%" stopColor="#FFF4D1" />
              <stop offset="55%" stopColor="#FFC84A" />
              <stop offset="100%" stopColor="#E69E1F" />
            </radialGradient>
          </defs>
          <circle
            cx="32"
            cy="32"
            r="20"
            fill="none"
            stroke="url(#streak-donut)"
            strokeWidth="12"
          />
        </svg>

        {/* Soft 3D Sphere (Sky Blue) */}
        <svg
          viewBox="0 0 40 40"
          className={`w-7 h-7 absolute bottom-4 right-5 opacity-85 dark:opacity-45 ${floatB}`}
        >
          <defs>
            <radialGradient id="streak-sphere" cx="32%" cy="28%" r="70%">
              <stop offset="0%" stopColor="#EBF7FF" />
              <stop offset="55%" stopColor="#9FD3F5" />
              <stop offset="100%" stopColor="#65A8DA" />
            </radialGradient>
          </defs>
          <circle cx="20" cy="20" r="15" fill="url(#streak-sphere)" />
        </svg>
      </div>
    );
  }

  if (variant === 'empty') {
    return (
      <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
        {/* Soft 3D Sphere (Lavender) */}
        <svg
          viewBox="0 0 48 48"
          className={`w-9 h-9 absolute top-5 left-6 opacity-75 dark:opacity-40 ${floatA}`}
        >
          <defs>
            <radialGradient id="empty-sphere" cx="30%" cy="28%" r="70%">
              <stop offset="0%" stopColor="#F1EFFF" />
              <stop offset="55%" stopColor="#B9B3F5" />
              <stop offset="100%" stopColor="#857DD4" />
            </radialGradient>
          </defs>
          <circle cx="24" cy="24" r="17" fill="url(#empty-sphere)" />
        </svg>

        {/* Soft 3D Rounded Cube (Peach) */}
        <svg
          viewBox="0 0 56 56"
          className={`w-10 h-10 absolute bottom-6 right-7 opacity-75 dark:opacity-40 ${floatB}`}
        >
          <defs>
            <linearGradient id="empty-cube" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#FFF0E9" />
              <stop offset="50%" stopColor="#FFD3C2" />
              <stop offset="100%" stopColor="#E4A38B" />
            </linearGradient>
          </defs>
          <rect
            x="10"
            y="10"
            width="36"
            height="36"
            rx="11"
            transform="rotate(16 28 28)"
            fill="url(#empty-cube)"
          />
        </svg>
      </div>
    );
  }

  // Onboarding full framing ornaments (Donat, Segitiga, Kubus, Bola)
  return (
    <div className="pointer-events-none fixed inset-0 overflow-hidden z-0" aria-hidden="true">
      {/* 1. 3D Clay Donut — top left */}
      <svg
        viewBox="0 0 88 88"
        className={`w-16 h-16 sm:w-20 sm:h-20 absolute top-14 left-4 sm:left-14 opacity-90 dark:opacity-45 drop-shadow-[0_12px_18px_rgba(43,47,76,0.12)] ${floatA}`}
      >
        <defs>
          <radialGradient id="onb-donut" cx="32%" cy="28%" r="68%">
            <stop offset="0%" stopColor="#FFF3CE" />
            <stop offset="52%" stopColor="#FFC84A" />
            <stop offset="100%" stopColor="#E29A1D" />
          </radialGradient>
        </defs>
        <circle cx="44" cy="44" r="26" fill="none" stroke="url(#onb-donut)" strokeWidth="16" />
      </svg>

      {/* 2. 3D Clay Rounded Triangle — top right */}
      <svg
        viewBox="0 0 80 80"
        className={`w-14 h-14 sm:w-18 sm:h-18 absolute top-20 right-5 sm:right-16 opacity-90 dark:opacity-45 drop-shadow-[0_12px_18px_rgba(43,47,76,0.12)] ${floatB}`}
      >
        <defs>
          <linearGradient id="onb-tri" x1="15%" y1="10%" x2="85%" y2="90%">
            <stop offset="0%" stopColor="#E8FAF5" />
            <stop offset="50%" stopColor="#BFE6DC" />
            <stop offset="100%" stopColor="#84BFB0" />
          </linearGradient>
        </defs>
        <path
          d="M40 12 C44 12 47 14 49 18 L68 54 C71 60 67 66 60 66 L20 66 C13 66 9 60 12 54 L31 18 C33 14 36 12 40 12 Z"
          fill="url(#onb-tri)"
          transform="rotate(14 40 40)"
        />
      </svg>

      {/* 3. 3D Clay Rounded Cube — mid left */}
      <svg
        viewBox="0 0 72 72"
        className={`hidden sm:block w-14 h-14 absolute bottom-36 left-12 opacity-85 dark:opacity-40 drop-shadow-[0_12px_18px_rgba(43,47,76,0.12)] ${floatB}`}
      >
        <defs>
          <linearGradient id="onb-cube" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#EEF8FF" />
            <stop offset="52%" stopColor="#9FD3F5" />
            <stop offset="100%" stopColor="#65A8DA" />
          </linearGradient>
        </defs>
        <rect
          x="14"
          y="14"
          width="44"
          height="44"
          rx="14"
          transform="rotate(-14 36 36)"
          fill="url(#onb-cube)"
        />
        <rect
          x="20"
          y="19"
          width="18"
          height="7"
          rx="3.5"
          transform="rotate(-14 36 36)"
          fill="#FFFFFF"
          fillOpacity="0.45"
        />
      </svg>

      {/* 4. 3D Clay Sphere — mid right */}
      <svg
        viewBox="0 0 68 68"
        className={`hidden sm:block w-12 h-12 absolute bottom-40 right-14 opacity-90 dark:opacity-45 drop-shadow-[0_12px_18px_rgba(43,47,76,0.12)] ${floatA}`}
      >
        <defs>
          <radialGradient id="onb-ball" cx="30%" cy="28%" r="70%">
            <stop offset="0%" stopColor="#FFF2EC" />
            <stop offset="55%" stopColor="#FFD3C2" />
            <stop offset="100%" stopColor="#E19C84" />
          </radialGradient>
        </defs>
        <circle cx="34" cy="34" r="24" fill="url(#onb-ball)" />
      </svg>
    </div>
  );
}
