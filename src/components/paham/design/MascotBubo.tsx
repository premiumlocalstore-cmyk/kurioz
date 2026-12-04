import { motion, useReducedMotion } from 'motion/react';
import { MASCOT_ASSETS, type MascotPose } from './designTokens';

interface MascotBuboProps {
  pose: MascotPose;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'hero';
  float?: boolean;
  className?: string;
  altOverride?: string;
  /** Optional equipped mascot accessory ID from Toko Poin */
  accessoryId?: string | null;
}

const SIZE_CLASSES: Record<NonNullable<MascotBuboProps['size']>, string> = {
  xs: 'w-11 h-11',
  sm: 'w-16 h-16',
  md: 'w-24 h-24',
  lg: 'w-28 h-28 sm:w-32 sm:h-32',
  hero: 'w-36 h-36 sm:w-44 sm:h-44',
};

function MascotAccessoryOverlay({ accessoryId }: { accessoryId: string }) {
  if (accessoryId === 'acc-glasses-amber') {
    return (
      <svg
        viewBox="0 0 100 100"
        aria-hidden="true"
        className="absolute inset-0 w-full h-full pointer-events-none select-none z-10"
      >
        <g stroke="#E59E00" strokeWidth="3.2" fill="rgba(255,200,59,0.18)">
          <circle cx="37" cy="43" r="10.5" />
          <circle cx="63" cy="43" r="10.5" />
        </g>
        <path
          d="M47.5 43 Q50 40.5 52.5 43"
          stroke="#E59E00"
          strokeWidth="3.2"
          fill="none"
          strokeLinecap="round"
        />
        <line x1="23" y1="41" x2="26.5" y2="42.5" stroke="#E59E00" strokeWidth="2.8" strokeLinecap="round" />
        <line x1="77" y1="41" x2="73.5" y2="42.5" stroke="#E59E00" strokeWidth="2.8" strokeLinecap="round" />
      </svg>
    );
  }

  if (accessoryId === 'acc-cap-lavender') {
    return (
      <svg
        viewBox="0 0 100 100"
        aria-hidden="true"
        className="absolute inset-0 w-full h-full pointer-events-none select-none z-10"
      >
        <path
          d="M27 27 C30 12, 70 12, 73 27 Z"
          fill="#8E6BE8"
          stroke="#231535"
          strokeWidth="2.2"
          strokeLinejoin="round"
        />
        <path
          d="M22 27 Q50 22 78 27 Q68 32 50 31 Q32 32 22 27 Z"
          fill="#FFC83B"
          stroke="#231535"
          strokeWidth="2"
          strokeLinejoin="round"
        />
        <circle cx="50" cy="14" r="3" fill="#FFC83B" stroke="#231535" strokeWidth="1.6" />
      </svg>
    );
  }

  if (accessoryId === 'acc-scarf-plum') {
    return (
      <svg
        viewBox="0 0 100 100"
        aria-hidden="true"
        className="absolute inset-0 w-full h-full pointer-events-none select-none z-10"
      >
        <path
          d="M26 63 Q50 72 74 63 Q75 71 70 73 Q50 81 30 73 Q25 71 26 63 Z"
          fill="#4A2775"
          stroke="#231535"
          strokeWidth="2"
          strokeLinejoin="round"
        />
        <path
          d="M58 68 L67 84 L57 86 L51 71 Z"
          fill="#4A2775"
          stroke="#231535"
          strokeWidth="2"
          strokeLinejoin="round"
        />
        <line x1="34" y1="70" x2="66" y2="70" stroke="#FFC83B" strokeWidth="2.4" strokeLinecap="round" />
        <line x1="56" y1="81" x2="64" y2="79.5" stroke="#FFC83B" strokeWidth="2.2" strokeLinecap="round" />
      </svg>
    );
  }

  return null;
}

/**
 * Maskot orisinal Kurioz — burung hantu kecil bergaya 3D soft clay (lavender & amber).
 * Menggunakan 6 aset PNG transparan di /assets/mascot/, mendukung aksesoris Toko Poin,
 * dan menghormati prefers-reduced-motion.
 */
export function MascotBubo({
  pose,
  size = 'md',
  float = false,
  className = '',
  altOverride,
  accessoryId = null,
}: MascotBuboProps) {
  const prefersReduced = useReducedMotion();
  const asset = MASCOT_ASSETS[pose] ?? MASCOT_ASSETS.greet;

  return (
    <motion.div
      initial={prefersReduced ? false : { opacity: 0, scale: 0.92 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ duration: prefersReduced ? 0 : 0.28, ease: [0.22, 1, 0.36, 1] }}
      className={`relative shrink-0 flex items-center justify-center ${SIZE_CLASSES[size]} ${
        float && !prefersReduced ? 'animate-float-slow' : ''
      } ${className}`}
    >
      <img
        src={asset.src}
        alt={altOverride || asset.alt}
        draggable={false}
        loading={size === 'hero' || size === 'lg' ? 'eager' : 'lazy'}
        decoding="async"
        className="w-full h-full object-contain select-none pointer-events-none drop-shadow-[0_10px_18px_rgba(35,21,53,0.2)] dark:drop-shadow-[0_10px_22px_rgba(5,7,16,0.5)]"
      />
      {accessoryId && <MascotAccessoryOverlay accessoryId={accessoryId} />}
    </motion.div>
  );
}
