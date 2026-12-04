import { useCallback, useEffect, useRef, useState } from 'react';

interface UseSheetSwipeDismissOptions {
  onClose: () => void;
  /** Optional ref to scrollable content container; swipe-down only triggers when scrollTop <= 0 */
  scrollRef?: React.RefObject<HTMLElement | null>;
  thresholdPx?: number;
}

/**
 * Lightweight GPU-only swipe-down-to-dismiss hook for bottom sheets and modals.
 * - Enter: 280ms cubic-bezier(0.2, 0.8, 0.2, 1)
 * - Exit: 182ms (~65% of enter) cubic-bezier(0.4, 0, 1, 1)
 * - Never blocks vertical scrolling inside the sheet body.
 */
export function useSheetSwipeDismiss({
  onClose,
  scrollRef,
  thresholdPx = 84,
}: UseSheetSwipeDismissOptions) {
  const [dragY, setDragY] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [closing, setClosing] = useState(false);

  const startYRef = useRef<number | null>(null);
  const startTimeRef = useRef<number>(0);
  const activeDragRef = useRef(false);
  const closeTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (closeTimerRef.current) window.clearTimeout(closeTimerRef.current);
    };
  }, []);

  const requestClose = useCallback(() => {
    if (closing) return;
    setClosing(true);
    setDragging(false);
    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    closeTimerRef.current = window.setTimeout(() => {
      onClose();
    }, reduced ? 140 : 185);
  }, [closing, onClose]);

  const onTouchStart = useCallback(
    (e: React.TouchEvent) => {
      if (closing) return;
      const t = e.touches[0];
      if (!t) return;
      const scrollTop = scrollRef?.current ? scrollRef.current.scrollTop : 0;
      if (scrollTop > 4) {
        startYRef.current = null;
        return;
      }
      startYRef.current = t.clientY;
      startTimeRef.current = Date.now();
      activeDragRef.current = false;
    },
    [closing, scrollRef]
  );

  const onTouchMove = useCallback(
    (e: React.TouchEvent) => {
      if (startYRef.current === null || closing) return;
      const t = e.touches[0];
      if (!t) return;
      const dy = t.clientY - startYRef.current;
      if (dy <= 6) {
        if (activeDragRef.current) {
          setDragY(0);
        }
        return;
      }
      const scrollTop = scrollRef?.current ? scrollRef.current.scrollTop : 0;
      if (scrollTop > 4 && !activeDragRef.current) {
        startYRef.current = null;
        return;
      }
      activeDragRef.current = true;
      setDragging(true);
      // Rubber-band slightly less aggressively so sheet tracks finger naturally
      setDragY(Math.min(360, dy));
    },
    [closing, scrollRef]
  );

  const onTouchEnd = useCallback(() => {
    if (startYRef.current === null) return;
    const elapsed = Math.max(1, Date.now() - startTimeRef.current);
    const velocity = dragY / elapsed; // px/ms
    startYRef.current = null;
    activeDragRef.current = false;
    setDragging(false);

    if (dragY >= thresholdPx || (dragY > 36 && velocity > 0.45)) {
      requestClose();
    } else {
      setDragY(0);
    }
  }, [dragY, requestClose, thresholdPx]);

  const sheetStyle: React.CSSProperties =
    dragging && dragY > 0
      ? {
          transform: `translate3d(0, ${dragY}px, 0)`,
          transition: 'none',
        }
      : !closing && dragY === 0
        ? {}
        : {};

  return {
    closing,
    dragging,
    dragY,
    requestClose,
    sheetStyle,
    swipeHandlers: {
      onTouchStart,
      onTouchMove,
      onTouchEnd,
      onTouchCancel: onTouchEnd,
    },
  };
}
