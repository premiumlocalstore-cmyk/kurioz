/**
 * Kurioz Motion System Tokens & Device Capability Detection (Bagian C1 & C12)
 * - GPU-only transforms/opacity (no layout thrashing, CLS < 0.1)
 * - Soft & bouncy spring presets for Framer Motion
 * - Low-end device detection (<=4 cores or <=2GB RAM) to disable shimmer/confetti/glow
 */

export const MOTION_DURATION = {
  instant: 100,
  fast: 160,
  base: 240,
  slow: 320,
  reveal: 650,
  tugOfWar: 700,
  reducedFade: 120,
} as const;

export const MOTION_DURATIONS = {
  instant: 0.1,
  fast: 0.16,
  base: 0.24,
  slow: 0.32,
  reveal: 0.65,
  tugOfWar: 0.7,
  reducedFade: 0.12,
} as const;

export const EASE_ENTER = [0.2, 0.8, 0.2, 1] as const;
export const EASE_EXIT = [0.4, 0, 1, 1] as const;

export const MOTION_EASE = {
  out: EASE_ENTER,
  in: EASE_EXIT,
  enter: EASE_ENTER,
  exit: EASE_EXIT,
} as const;

export const SPRING_SOFT = {
  type: 'spring' as const,
  stiffness: 400,
  damping: 30,
};

export const SPRING_BOUNCE = {
  type: 'spring' as const,
  stiffness: 500,
  damping: 18,
};

let lowEndCached: boolean | null = null;

/**
 * C12: Detects low-end devices (<= 4 CPU cores or <= 2 GB RAM).
 * On low-end devices, shimmer skeletons, confetti bursts, and swipe track glow are disabled.
 */
export function isLowEndDevice(): boolean {
  if (lowEndCached !== null) return lowEndCached;
  if (typeof navigator === 'undefined') return false;
  try {
    const cores =
      typeof navigator.hardwareConcurrency === 'number' ? navigator.hardwareConcurrency : 8;
    const navWithMem = navigator as Navigator & { deviceMemory?: number };
    const mem = typeof navWithMem.deviceMemory === 'number' ? navWithMem.deviceMemory : 8;
    lowEndCached = cores <= 4 || mem <= 2;
  } catch {
    lowEndCached = false;
  }
  return lowEndCached;
}

export function applyLowEndDeviceClass(): boolean {
  const lowEnd = isLowEndDevice();
  if (typeof document !== 'undefined') {
    document.documentElement.classList.toggle('kurioz-low-end', lowEnd);
  }
  return lowEnd;
}
