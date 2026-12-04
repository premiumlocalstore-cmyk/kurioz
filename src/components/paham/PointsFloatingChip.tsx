import { Star } from 'lucide-react';

export interface FloatingPointsEvent {
  id: number;
  amount: number;
}

/**
 * Floating "+5" chip that drifts upward and fades out in 500ms (GPU transform + opacity).
 * Zero layout shift; pointer-events-none so it never blocks taps.
 */
export function PointsFloatingChip({ event }: { event: FloatingPointsEvent | null }) {
  if (!event || event.amount <= 0) return null;

  return (
    <div
      key={event.id}
      aria-live="polite"
      className="pointer-events-none fixed top-14 right-4 sm:right-8 z-50 kurioz-points-float"
    >
      <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-[#FFC83B] text-[#1A1226] text-xs font-bold tabular-nums shadow-md border border-[#E0A714]">
        <Star className="w-3.5 h-3.5 fill-[#1A1226]" aria-hidden="true" />
        <span>+{event.amount}</span>
      </span>
    </div>
  );
}
