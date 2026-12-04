import { useRef, useState, type ReactNode } from 'react';
import { RefreshCw, ArrowDown } from 'lucide-react';

interface PullToRefreshProps {
  onRefresh: () => Promise<void>;
  children: ReactNode;
}

const PULL_THRESHOLD = 58;
const MAX_PULL_DISTANCE = 84;

export function PullToRefresh({ onRefresh, children }: PullToRefreshProps) {
  const [pullDistance, setPullDistance] = useState(0);
  const [refreshing, setRefreshing] = useState(false);

  const startYRef = useRef<number | null>(null);
  const startXRef = useRef<number | null>(null);
  const pullingRef = useRef(false);

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (refreshing) return;
    if (window.scrollY > 2) return;
    const touch = e.touches[0];
    if (!touch) return;
    startYRef.current = touch.clientY;
    startXRef.current = touch.clientX;
    pullingRef.current = true;
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    if (!pullingRef.current || refreshing || startYRef.current === null || startXRef.current === null) {
      return;
    }
    if (window.scrollY > 2) {
      pullingRef.current = false;
      setPullDistance(0);
      return;
    }
    const touch = e.touches[0];
    if (!touch) return;
    const dy = touch.clientY - startYRef.current;
    const dx = Math.abs(touch.clientX - startXRef.current);

    // Ignore horizontal swipes (e.g. carousels or swipe-to-save)
    if (dx > Math.abs(dy) && pullDistance === 0) {
      pullingRef.current = false;
      return;
    }

    if (dy > 6) {
      // Smooth elastic damping
      const damped = Math.min(MAX_PULL_DISTANCE, Math.round(dy * 0.45));
      setPullDistance(damped);
    } else if (dy <= 0) {
      setPullDistance(0);
    }
  };

  const handleTouchEnd = async () => {
    if (!pullingRef.current) return;
    pullingRef.current = false;
    startYRef.current = null;
    startXRef.current = null;

    if (pullDistance >= PULL_THRESHOLD && !refreshing) {
      setRefreshing(true);
      setPullDistance(52);
      try {
        await onRefresh();
      } finally {
        window.setTimeout(() => {
          setRefreshing(false);
          setPullDistance(0);
        }, 380);
      }
    } else {
      setPullDistance(0);
    }
  };

  const readyToRelease = pullDistance >= PULL_THRESHOLD;
  const indicatorVisible = pullDistance > 8 || refreshing;

  return (
    <div
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={() => void handleTouchEnd()}
      onTouchCancel={() => {
        pullingRef.current = false;
        setPullDistance(0);
      }}
      className="relative"
    >
      {/* Mobile Pull-to-Refresh Indicator */}
      <div
        aria-live="polite"
        style={{
          height: indicatorVisible ? `${Math.max(40, pullDistance)}px` : '0px',
          opacity: indicatorVisible ? 1 : 0,
        }}
        className="overflow-hidden transition-[height,opacity] duration-200 ease-out flex items-center justify-center"
      >
        <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/95 dark:bg-[#1B1525]/95 backdrop-blur-md border border-[#12101A]/10 dark:border-white/12 shadow-[0_8px_20px_rgba(0,0,0,0.2)] text-xs font-bold text-[#12101A] dark:text-[#F8F7FB]">
          {refreshing ? (
            <>
              <RefreshCw className="w-3.5 h-3.5 text-[#5C4FD6] dark:text-[#C4CEFF] animate-spin" />
              <span>Memuat berita terbaru...</span>
            </>
          ) : (
            <>
              <ArrowDown
                className={`w-3.5 h-3.5 text-[#5C4FD6] dark:text-[#C4CEFF] transition-transform duration-200 ${
                  readyToRelease ? 'rotate-180' : ''
                }`}
              />
              <span>
                {readyToRelease ? 'Lepaskan untuk segarkan' : 'Tarik ke bawah untuk segarkan'}
              </span>
            </>
          )}
        </div>
      </div>

      <div
        style={{
          transform: pullDistance > 0 && !refreshing ? `translateY(${Math.round(pullDistance * 0.25)}px)` : undefined,
        }}
        className="transition-transform duration-200 ease-out"
      >
        {children}
      </div>
    </div>
  );
}
