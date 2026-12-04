/**
 * Tactile haptic feedback strictly following Kurioz C11 rules:
 * - Vibrate ONLY on vote (10ms) and level-up ([10, 30, 10])
 * - Controlled by the same Sound toggle in Settings (`isSoundEnabled()`)
 * - Disabled under `prefers-reduced-motion: reduce`
 * - Zero vibration on regular taps, tab switches, shares, or carousel swipes
 */
import { isSoundEnabled } from './soundEffects';

function canVibrate(): boolean {
  if (!isSoundEnabled()) return false;
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return false;
  if (typeof navigator.vibrate !== 'function') return false;
  if (
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  ) {
    return false;
  }
  return true;
}

/** Regular taps/tabs/shares: intentionally silent per C11. */
export function triggerHapticLight(): void {
  // No-op: C11 specifies vibration ONLY for vote (10ms) and level-up ([10, 30, 10]).
}

/** Vote confirmation: crisp 10ms vibration on supported Android devices. */
export function triggerHapticVote(): void {
  if (!canVibrate()) return;
  try {
    navigator.vibrate(10);
  } catch {
    // ignore unsupported browsers
  }
}

/** Level-up celebration: double-tap pattern [10, 30, 10]. */
export function triggerHapticLevelUp(): void {
  if (!canVibrate()) return;
  try {
    navigator.vibrate([10, 30, 10]);
  } catch {
    // ignore unsupported browsers
  }
}

/** Backwards-compatible alias for vote confirmation vibration (10ms). */
export function triggerHapticSuccess(): void {
  triggerHapticVote();
}
