import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import {
  Bookmark,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  MoreHorizontal,
  Share2,
  ThumbsDown,
  ThumbsUp,
  X,
} from 'lucide-react';
import {
  isHomepageOnlyUrl,
  isTeamSlideType,
  sanitizeSafeHttpUrl,
  toSentenceCaseSlideLabel,
  toSentenceCaseTeamName,
  type DebateCarouselSlide,
  type DebatePollOption,
} from '../../lib/pollDebateTypes';
import { getTeamColorPalette } from '../../lib/debateCommentTypes';
import { DebateCategoryIcon, getDebateCategoryVisual } from '../../lib/topicIcons';
import { MascotBubo } from './design/MascotBubo';
import { MOTION_EASE } from '../../lib/motionTokens';

export interface CarouselCardSource {
  nama: string;
  tahun: string;
  url: string;
}

export type CarouselHeroVariant = 'two_option' | 'multi_3' | 'multi_4';

interface DebateCarouselProps {
  title: string;
  category: string;
  coverImageUrl: string | null;
  coverImageAlt?: string | null;
  coverIsAiGenerated?: boolean;
  isPollOfTheDay?: boolean;
  suggestedByNickname?: string | null;
  isSponsored?: boolean;
  sponsorName?: string | null;
  narrativeText?: string;
  cardSources?: CarouselCardSource[];
  slides: DebateCarouselSlide[];
  options?: DebatePollOption[];
  heroVariant?: CarouselHeroVariant;
  compact?: boolean;
  /** Render the cover poll title as H1 on single-poll pages */
  titleAsH1?: boolean;
  /** Full-screen snap card mode: fill parent height cleanly without hardcoded height jumps */
  fullScreenMode?: boolean;
  /** Controlled slide jump request: increment nonce to smoothly slide to reasons */
  jumpToSlide?: { index: number; nonce: number } | null;
  /** Floating mascot tip anchored at TOP of cover photo (never overlaps question) */
  showMascotTip?: boolean;
  onDismissMascotTip?: () => void;
  /** Contextual post-first-vote tooltip on cover photo ("Geser foto untuk baca alasan tiap tim") */
  photoHintTooltip?: string | null;
  onDismissPhotoHint?: () => void;
  /** Optional first-visit peek hint (24px peek left & spring back once per session) */
  enableFirstVisitPeek?: boolean;
  /** Discreet Save & Share icon controls at top-right of cover */
  isSaved?: boolean;
  savePopNonce?: number;
  onToggleSave?: () => void;
  onShare?: () => void;
  onMoreLikeThis?: () => void;
  onLessOfThis?: () => void;
  onSlideChange?: (slideNumber: number, totalSlides: number) => void;
}

const CAROUSEL_PEEK_SESSION_KEY = 'kurioz_carousel_peek_done_v1';

const CATEGORY_DOMINANT_BG: Record<string, string> = {
  Makanan: '#3B2822',
  Kerja: '#22243B',
  Uang: '#1F2F2B',
  Belanja: '#352236',
  Keuangan: '#1F2F2B',
  Mobilitas: '#22243B',
  Hiburan: '#2E233A',
  Keluarga: '#352236',
  Teknologi: '#1E273B',
  'Gaya Hidup': '#2E233A',
  Brand: '#2E233A',
};

const SLIDE_STYLE_MAP: Record<
  DebateCarouselSlide['type'],
  {
    labelText: string;
    bulletDot: string;
  }
> = {
  cover: {
    labelText: 'text-[#C5B3FF]',
    bulletDot: 'bg-[#9579FF]',
  },
  why_debated: {
    labelText: 'text-[#FFD67B]',
    bulletDot: 'bg-[#FFC83B]',
  },
  side_a: {
    labelText: 'text-[#C5B3FF]',
    bulletDot: 'bg-[#9579FF]',
  },
  side_b: {
    labelText: 'text-[#FFB3A2]',
    bulletDot: 'bg-[#F87B62]',
  },
  side_c: {
    labelText: 'text-[#9AD0FF]',
    bulletDot: 'bg-[#52A4FA]',
  },
  side_d: {
    labelText: 'text-[#86E6CC]',
    bulletDot: 'bg-[#22B58F]',
  },
  takeaway: {
    labelText: 'text-[#86E6CC]',
    bulletDot: 'bg-[#22B58F]',
  },
  often_forgotten: {
    labelText: 'text-[#FFD67B]',
    bulletDot: 'bg-[#FFC83B]',
  },
};

export function DebateCarousel({
  title,
  category,
  coverImageUrl,
  coverImageAlt = null,
  coverIsAiGenerated = true,
  isPollOfTheDay = false,
  suggestedByNickname = null,
  isSponsored = false,
  sponsorName = null,
  narrativeText = '',
  cardSources = [],
  slides,
  options = [],
  heroVariant = 'two_option',
  compact = false,
  titleAsH1 = false,
  fullScreenMode = false,
  jumpToSlide = null,
  showMascotTip = false,
  onDismissMascotTip,
  photoHintTooltip = null,
  onDismissPhotoHint,
  enableFirstVisitPeek = false,
  isSaved = false,
  savePopNonce = 0,
  onToggleSave,
  onShare,
  onMoreLikeThis,
  onLessOfThis,
  onSlideChange,
}: DebateCarouselProps) {
  const prefersReducedMotion = Boolean(useReducedMotion());
  const [activeIndex, setActiveIndex] = useState(0);
  const [imgError, setImgError] = useState(false);
  const [imgLoaded, setImgLoaded] = useState(false);
  const [dragOffsetPx, setDragOffsetPx] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const [peekOffsetPx, setPeekOffsetPx] = useState(0);
  const [prefMenuOpen, setPrefMenuOpen] = useState(false);

  const viewportRef = useRef<HTMLDivElement | null>(null);
  const [viewportWidth, setViewportWidth] = useState(336);
  const lastJumpNonceRef = useRef<number>(0);
  const touchStateRef = useRef<{
    startX: number;
    startY: number;
    startTime: number;
    lockedAxis: 'none' | 'x' | 'y';
    lastDx: number;
  } | null>(null);

  // Measure container width for silky pixel-accurate drag-follow & spring snap
  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;
    const updateWidth = () => {
      const w = el.clientWidth;
      if (w > 0) setViewportWidth(w);
    };
    updateWidth();
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(updateWidth);
      ro.observe(el);
      return () => ro.disconnect();
    }
    window.addEventListener('resize', updateWidth);
    return () => window.removeEventListener('resize', updateWidth);
  }, []);

  // Reset image loaded state when cover URL changes
  useEffect(() => {
    setImgError(false);
    setImgLoaded(false);
  }, [coverImageUrl]);

  // Build slides ensuring narrative & sources live cleanly inside slides 2+
  const safeSlides: DebateCarouselSlide[] = useMemo(() => {
    const base: DebateCarouselSlide[] =
      slides && slides.length > 0
        ? slides
        : [
            {
              id: 'slide-1',
              type: 'cover',
              label: 'Cover',
              heading: title,
            },
          ];

    const cleanNarrative = narrativeText.trim();
    const hasContextSlide = base.some((s) => s.type === 'why_debated');

    if (cleanNarrative && !hasContextSlide) {
      const contextSlide: DebateCarouselSlide = {
        id: 'slide-context-auto',
        type: 'why_debated',
        label: 'Konteks',
        body: cleanNarrative,
        sources: cardSources.length > 0 ? cardSources : undefined,
      };
      return [base[0], contextSlide, ...base.slice(1)];
    }

    if (cardSources.length > 0) {
      let attached = false;
      return base.map((s) => {
        if (!attached && s.type === 'why_debated') {
          attached = true;
          const existing = Array.isArray(s.sources) ? s.sources : [];
          if (existing.length === 0) {
            return { ...s, sources: cardSources };
          }
        }
        return s;
      });
    }

    return base;
  }, [cardSources, narrativeText, slides, title]);

  const clampedIndex = Math.min(activeIndex, safeSlides.length - 1);
  const isCoverSlide = safeSlides[clampedIndex]?.type === 'cover';
  const hasPhoto = Boolean(coverImageUrl && !imgError);
  const visual = getDebateCategoryVisual(category);
  const dominantBg = CATEGORY_DOMINANT_BG[category] || '#241B36';

  const activeIndexRef = useRef(0);
  activeIndexRef.current = clampedIndex;

  const goToIndex = useCallback(
    (nextIdx: number) => {
      const bounded = Math.max(0, Math.min(safeSlides.length - 1, nextIdx));
      setIsDragging(false);
      setDragOffsetPx(0);
      setPeekOffsetPx(0);
      if (viewportRef.current && viewportRef.current.scrollLeft !== 0) {
        viewportRef.current.scrollLeft = 0;
      }
      if (bounded === activeIndexRef.current) return;
      activeIndexRef.current = bounded;
      setActiveIndex(bounded);
      onSlideChange?.(bounded + 1, safeSlides.length);
    },
    [onSlideChange, safeSlides.length]
  );

  // Smooth jump when user taps "Alasan tiap tim"
  useEffect(() => {
    if (!jumpToSlide || jumpToSlide.nonce === lastJumpNonceRef.current) return;
    lastJumpNonceRef.current = jumpToSlide.nonce;
    if (safeSlides.length <= 1) return;
    const target =
      clampedIndex === 0
        ? Math.min(jumpToSlide.index, safeSlides.length - 1)
        : clampedIndex < safeSlides.length - 1
          ? clampedIndex + 1
          : 0;
    goToIndex(target);
  }, [clampedIndex, goToIndex, jumpToSlide, safeSlides.length]);

  // C5: First-visit gentle 24px peek to slide 2 and spring back once per session
  useEffect(() => {
    if (!enableFirstVisitPeek || prefersReducedMotion || safeSlides.length <= 1) return;
    if (typeof window === 'undefined') return;
    try {
      if (window.sessionStorage.getItem(CAROUSEL_PEEK_SESSION_KEY) === '1') return;
    } catch {
      return;
    }

    let backTimer: number | null = null;
    const startTimer = window.setTimeout(() => {
      try {
        window.sessionStorage.setItem(CAROUSEL_PEEK_SESSION_KEY, '1');
      } catch {
        // ignore storage errors
      }
      setPeekOffsetPx(-24);
      backTimer = window.setTimeout(() => {
        setPeekOffsetPx(0);
      }, 420);
    }, 850);

    return () => {
      window.clearTimeout(startTimer);
      if (backTimer) window.clearTimeout(backTimer);
    };
  }, [enableFirstVisitPeek, prefersReducedMotion, safeSlides.length]);

  const goPrev = (e?: React.MouseEvent) => {
    e?.stopPropagation();
    goToIndex(clampedIndex - 1);
  };

  const goNext = (e?: React.MouseEvent) => {
    e?.stopPropagation();
    goToIndex(clampedIndex + 1);
  };

  // Real-time finger-follow touch drag with max 40px rubber-band overscroll
  const handleTouchStart = (e: React.TouchEvent) => {
    if (safeSlides.length <= 1) return;
    const t = e.touches[0];
    if (!t) return;
    touchStateRef.current = {
      startX: t.clientX,
      startY: t.clientY,
      startTime: Date.now(),
      lockedAxis: 'none',
      lastDx: 0,
    };
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    const state = touchStateRef.current;
    if (!state || safeSlides.length <= 1) return;
    const t = e.touches[0];
    if (!t) return;
    const dx = t.clientX - state.startX;
    const dy = t.clientY - state.startY;

    if (state.lockedAxis === 'none') {
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
      if (Math.abs(dx) > Math.abs(dy) * 1.1) {
        state.lockedAxis = 'x';
        setIsDragging(true);
      } else {
        state.lockedAxis = 'y';
        return;
      }
    }

    if (state.lockedAxis !== 'x') return;

    state.lastDx = dx;
    const isAtStartOverscroll = clampedIndex === 0 && dx > 0;
    const isAtEndOverscroll = clampedIndex === safeSlides.length - 1 && dx < 0;

    if (isAtStartOverscroll || isAtEndOverscroll) {
      // C5: Elastic rubber-band overscroll capped strictly at 40px
      const damped = Math.sign(dx) * Math.min(40, Math.abs(dx) * 0.28);
      setDragOffsetPx(damped);
    } else {
      setDragOffsetPx(Math.max(-viewportWidth * 0.92, Math.min(viewportWidth * 0.92, dx)));
    }
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    const state = touchStateRef.current;
    touchStateRef.current = null;
    if (!state) return;

    if (state.lockedAxis === 'x') {
      e.stopPropagation();
      const elapsed = Math.max(1, Date.now() - state.startTime);
      const velocity = Math.abs(state.lastDx) / elapsed; // px/ms
      const threshold = Math.min(64, viewportWidth * 0.18);
      const shouldAdvance = Math.abs(state.lastDx) > threshold || (Math.abs(state.lastDx) > 22 && velocity > 0.35);

      if (shouldAdvance) {
        if (state.lastDx < 0 && clampedIndex < safeSlides.length - 1) {
          goToIndex(clampedIndex + 1);
        } else if (state.lastDx > 0 && clampedIndex > 0) {
          goToIndex(clampedIndex - 1);
        }
      }
    }

    setIsDragging(false);
    setDragOffsetPx(0);
  };

  // Exact Bagian A1 heights for non-fullscreen feeds; full-screen snap feed fills its flex wrapper
  const containerHeightClass = fullScreenMode
    ? 'h-full min-h-[160px]'
    : !isCoverSlide
      ? 'h-[268px] sm:h-[300px]'
      : heroVariant === 'multi_4'
        ? compact
          ? 'h-[172px]'
          : 'h-[190px] sm:h-[228px]'
        : heroVariant === 'multi_3'
          ? compact
            ? 'h-[188px]'
            : 'h-[210px] sm:h-[248px]'
          : compact
            ? 'h-[250px]'
            : 'h-[300px] sm:h-[340px]';

  const offsetPx = dragOffsetPx + peekOffsetPx;
  const trackTransform =
    offsetPx !== 0
      ? `translate3d(calc(${-clampedIndex * 100}% + ${offsetPx}px), 0, 0)`
      : `translate3d(${-clampedIndex * 100}%, 0, 0)`;

  return (
    <div
      className={fullScreenMode ? 'w-full h-full min-h-0 select-none' : 'w-full select-none'}
      onClick={(e) => e.stopPropagation()}
      role="region"
      aria-roledescription="carousel"
      aria-label={`Carousel pertanyaan: ${title}`}
    >
      <div
        ref={viewportRef}
        data-active-slide={clampedIndex}
        tabIndex={safeSlides.length > 1 ? 0 : undefined}
        onScroll={(e) => {
          if (e.currentTarget.scrollLeft !== 0) {
            e.currentTarget.scrollLeft = 0;
          }
        }}
        onKeyDown={(e) => {
          if (safeSlides.length <= 1) return;
          if (e.key === 'ArrowLeft') {
            e.preventDefault();
            goToIndex(clampedIndex - 1);
          } else if (e.key === 'ArrowRight') {
            e.preventDefault();
            goToIndex(clampedIndex + 1);
          }
        }}
        data-auto-advance-action="carousel_swipe"
        style={{ backgroundColor: dominantBg }}
        className={`relative w-full ${containerHeightClass} rounded-[26px] overflow-x-clip overflow-y-hidden touch-pan-y focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#6B4BF5] ${
          fullScreenMode ? '' : 'transition-[height] duration-[240ms] ease-[cubic-bezier(0.22,1,0.36,1)]'
        }`}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        onTouchCancel={handleTouchEnd}
      >
        {/* Persistent AI Photo Backdrop (dominant color placeholder -> 240ms fade-in) */}
        {hasPhoto ? (
          <img
            src={coverImageUrl!}
            alt={coverImageAlt?.trim() || title}
            loading="lazy"
            referrerPolicy="no-referrer"
            onLoad={() => setImgLoaded(true)}
            onError={() => setImgError(true)}
            className={`absolute inset-0 w-full h-full object-cover transition-opacity duration-[240ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${
              imgLoaded ? 'opacity-100' : 'opacity-0'
            } ${!isCoverSlide ? 'scale-105 brightness-[0.32]' : 'brightness-[0.94]'}`}
          />
        ) : (
          <div
            style={{ backgroundColor: dominantBg }}
            className="absolute inset-0 flex items-center justify-center"
          >
            <DebateCategoryIcon
              category={category}
              className={`${
                isCoverSlide ? 'w-20 h-20 opacity-22' : 'w-14 h-14 opacity-10'
              } text-white`}
            />
          </div>
        )}

        {/* Measured Contrast Scrim */}
        <div
          className={`absolute inset-0 pointer-events-none transition-opacity duration-[240ms] ${
            isCoverSlide
              ? 'bg-gradient-to-t from-[#110C1D]/92 via-[#110C1D]/35 to-[#110C1D]/18'
              : 'bg-[#130E22]/88'
          }`}
        />

        {/* Real-time Finger-Following Horizontal Slide Track (pure CSS GPU transform — never drifts mid-slide) */}
        <div
          data-testid="carousel-slide-track"
          style={{ transform: trackTransform }}
          className={`relative z-10 flex h-full w-full will-change-transform ${
            isDragging
              ? ''
              : prefersReducedMotion
                ? 'transition-transform duration-[120ms] ease-linear'
                : 'transition-transform duration-[260ms] ease-[cubic-bezier(0.22,1,0.36,1)]'
          }`}
        >
          {safeSlides.map((slide, slideIdx) => {
            const slideIsCover = slide.type === 'cover';
            const isActiveSlide = slideIdx === clampedIndex;
            const fallbackStyle = SLIDE_STYLE_MAP[slide.type] || SLIDE_STYLE_MAP.why_debated;
            const linkedTeamOptId = isTeamSlideType(slide.type)
              ? slide.linkedOptionIds?.[0] ||
                (slide.type === 'side_a'
                  ? 'A'
                  : slide.type === 'side_b'
                    ? 'B'
                    : slide.type === 'side_c'
                      ? 'C'
                      : 'D')
              : null;
            const teamPalette = linkedTeamOptId ? getTeamColorPalette(linkedTeamOptId) : null;
            const styleMeta = teamPalette
              ? {
                  labelText: teamPalette.carouselLabelText,
                  bulletDot: teamPalette.carouselBulletDot,
                }
              : fallbackStyle;

            const isTeamSlide = isTeamSlideType(slide.type);
            const linkedOption =
              isTeamSlide && linkedTeamOptId
                ? options.find((opt) => opt.id === linkedTeamOptId)
                : undefined;

            const sentenceLabel = isTeamSlide
              ? toSentenceCaseTeamName(
                  slide.campName || slide.label || linkedOption?.label || 'Tim ini'
                )
              : toSentenceCaseSlideLabel(slide.label, slide.type);
            const teamOptionLabel = isTeamSlide ? (linkedOption?.label || '').trim() : '';

            const namedSources = (slide.sources || [])
              .filter((ref) => Boolean(ref.nama?.trim()))
              .map((ref) => {
                const safeUrl = sanitizeSafeHttpUrl(ref.url);
                const articleUrl = safeUrl && !isHomepageOnlyUrl(safeUrl) ? safeUrl : '';
                return {
                  nama: ref.nama.trim(),
                  tahun: String(ref.tahun || '').trim(),
                  url: articleUrl,
                };
              });

            if (slideIsCover) {
              return (
                <div
                  key={slide.id || `slide-${slideIdx}`}
                  data-slide-index={slideIdx}
                  aria-hidden={!isActiveSlide}
                  className="w-full min-w-full max-w-full basis-full h-full shrink-0 grow-0 box-border flex flex-col justify-between p-4"
                >
                  {/* Top Zone: Subtle AI label + discreet Save/Share icons + First-visit Mascot Tip */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      {hasPhoto && coverIsAiGenerated ? (
                        <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-black/45 text-[10.5px] font-medium text-white/88">
                          Foto ilustrasi AI
                        </span>
                      ) : (
                        <span />
                      )}

                      {(onShare || onToggleSave || onMoreLikeThis || onLessOfThis) && (
                        <div className="relative flex items-center -mr-1.5 -mt-1.5 shrink-0">
                          {onShare && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setPrefMenuOpen(false);
                                onShare();
                              }}
                              aria-label="Bagikan polling"
                              className="kurioz-icon-btn min-w-[44px] min-h-[44px] flex items-center justify-center cursor-pointer group"
                            >
                              <span className="w-8 h-8 rounded-full bg-black/42 group-hover:bg-black/60 text-white/95 flex items-center justify-center transition-colors">
                                <Share2 className="w-3.5 h-3.5" />
                              </span>
                            </button>
                          )}
                          {(onMoreLikeThis || onLessOfThis) && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setPrefMenuOpen((prev) => !prev);
                              }}
                              aria-label="Atur preferensi topik"
                              aria-expanded={prefMenuOpen}
                              className="kurioz-icon-btn min-w-[44px] min-h-[44px] flex items-center justify-center cursor-pointer group"
                            >
                              <span className="w-8 h-8 rounded-full bg-black/42 group-hover:bg-black/60 text-white/95 flex items-center justify-center transition-colors">
                                <MoreHorizontal className="w-4 h-4" />
                              </span>
                            </button>
                          )}
                          {prefMenuOpen && (onMoreLikeThis || onLessOfThis) && (
                            <div
                              onClick={(e) => e.stopPropagation()}
                              className="absolute right-1.5 top-11 z-30 w-52 rounded-2xl bg-white dark:bg-[#1A1428] border border-[#231535]/12 dark:border-white/14 shadow-xl py-1.5 text-left"
                            >
                              {onMoreLikeThis && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setPrefMenuOpen(false);
                                    onMoreLikeThis();
                                  }}
                                  className="w-full px-3.5 py-2.5 flex items-center gap-2 text-[13px] font-semibold text-[#16131F] dark:text-white hover:bg-[#F3EFFE] dark:hover:bg-white/10 cursor-pointer"
                                >
                                  <ThumbsUp className="w-3.5 h-3.5 text-[#6B4BF5] shrink-0" />
                                  <span>Lebih banyak seperti ini</span>
                                </button>
                              )}
                              {onLessOfThis && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setPrefMenuOpen(false);
                                    onLessOfThis();
                                  }}
                                  className="w-full px-3.5 py-2.5 flex items-center gap-2 text-[13px] font-semibold text-[#595270] dark:text-[#D5CEE8] hover:bg-[#F3EFFE] dark:hover:bg-white/10 cursor-pointer"
                                >
                                  <ThumbsDown className="w-3.5 h-3.5 text-[#E04B2C] shrink-0" />
                                  <span>Kurangi topik ini</span>
                                </button>
                              )}
                            </div>
                          )}
                          {onToggleSave && (
                            <motion.button
                              key={`save-pop-${savePopNonce}`}
                              type="button"
                              data-auto-advance-action="save"
                              onClick={(e) => {
                                e.stopPropagation();
                                setPrefMenuOpen(false);
                                onToggleSave();
                              }}
                              animate={
                                !prefersReducedMotion && savePopNonce > 0 && isSaved
                                  ? { scale: [1, 1.24, 1] }
                                  : { scale: 1 }
                              }
                              transition={{ type: 'tween', duration: 0.26, times: [0, 0.5, 1], ease: MOTION_EASE.out }}
                              aria-pressed={isSaved}
                              aria-label={isSaved ? 'Hapus dari tersimpan' : 'Simpan polling'}
                              className="kurioz-icon-btn min-w-[44px] min-h-[44px] flex items-center justify-center cursor-pointer group"
                            >
                              <span
                                className={`w-8 h-8 rounded-full flex items-center justify-center transition-colors ${
                                  isSaved
                                    ? 'bg-[#6B4BF5] text-white'
                                    : 'bg-black/42 group-hover:bg-black/60 text-white/95'
                                }`}
                              >
                                <Bookmark className={`w-3.5 h-3.5 ${isSaved ? 'fill-current' : ''}`} />
                              </span>
                            </motion.button>
                          )}
                        </div>
                      )}
                    </div>

                    {/* Contextual Post-First-Vote Photo Tooltip (never overlaps question) */}
                    {photoHintTooltip && (
                      <motion.div
                        role="status"
                        initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -4 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0 }}
                        transition={{ duration: 0.2, ease: MOTION_EASE.out }}
                        onClick={(e) => {
                          e.stopPropagation();
                          onDismissPhotoHint?.();
                        }}
                        className="inline-flex items-center gap-2 max-w-full rounded-full bg-[#16131F]/92 text-white px-3 py-1.5 shadow-md border border-white/15 cursor-pointer"
                      >
                        <ChevronRight className="w-3.5 h-3.5 text-[#C5B3FF] shrink-0" />
                        <span className="text-[12px] font-semibold leading-tight truncate">
                          {photoHintTooltip}
                        </span>
                        {onDismissPhotoHint && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onDismissPhotoHint();
                            }}
                            aria-label="Tutup petunjuk"
                            className="w-5 h-5 rounded-full flex items-center justify-center text-white/75 hover:bg-white/15 shrink-0 cursor-pointer"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        )}
                      </motion.div>
                    )}

                    {/* First-visit Mascot Tip anchored at TOP of cover (never covers question) */}
                    {showMascotTip && !photoHintTooltip && (
                      <motion.div
                        role="note"
                        initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -6 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0 }}
                        transition={{ duration: 0.24, ease: MOTION_EASE.out }}
                        className="rounded-[15px] bg-white/95 dark:bg-[#221A32]/95 text-[#16131F] dark:text-[#F8F7FB] px-3 py-2 shadow-sm border border-black/5 flex items-center gap-2.5"
                      >
                        <div
                          aria-hidden="true"
                          className="w-7 h-7 rounded-full bg-[#ECE8F7] dark:bg-[#322750] flex items-center justify-center shrink-0 overflow-hidden"
                        >
                          <MascotBubo pose="greet" size="sm" className="w-6 h-6" />
                        </div>
                        <p className="flex-1 min-w-0 text-[12px] leading-[1.3] font-semibold text-[#16131F] dark:text-[#F8F7FB]">
                          Pilih jawabanmu, lalu lihat siapa yang sepakat.
                        </p>
                        {onDismissMascotTip && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onDismissMascotTip();
                            }}
                            aria-label="Tutup tips"
                            className="kurioz-icon-btn w-6 h-6 rounded-full flex items-center justify-center text-[#6B6679] dark:text-[#B8B0CE] hover:bg-black/6 dark:hover:bg-white/10 shrink-0 cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </motion.div>
                    )}
                  </div>

                  {/* Bottom Zone: 12px category + 19-21px bold white question (sentence case, text-wrap: balance) */}
                  <div className="space-y-1 pb-3">
                    <div className="flex items-center justify-between gap-2 text-[12px] leading-snug text-white/85">
                      <p className="min-w-0 truncate font-medium">
                        {isPollOfTheDay ? (
                          <>
                            <span className="text-[#FFE082] font-semibold">Poll hari ini</span>
                            <span className="mx-1.5 opacity-60">·</span>
                            <span>{category}</span>
                          </>
                        ) : (
                          <span>{category}</span>
                        )}
                        {suggestedByNickname && (
                          <>
                            <span className="mx-1.5 opacity-60">·</span>
                            <span>Usulan {suggestedByNickname}</span>
                          </>
                        )}
                      </p>
                      {isSponsored && sponsorName && (
                        <span className="shrink-0 text-[11px] text-white/75">
                          Sponsor: {sponsorName}
                        </span>
                      )}
                    </div>

                    {titleAsH1 ? (
                      <h1
                        className={`font-bold text-white text-[19.5px] sm:text-[21px] leading-[1.18] tracking-[-0.02em] text-balance drop-shadow-xs line-clamp-3 ${
                          fullScreenMode ? 'kurioz-fs-title' : ''
                        }`}
                      >
                        {slide.heading || title}
                      </h1>
                    ) : (
                      <h2
                        className={`font-bold text-white text-[19.5px] sm:text-[21px] leading-[1.18] tracking-[-0.02em] text-balance drop-shadow-xs line-clamp-3 ${
                          fullScreenMode ? 'kurioz-fs-title' : ''
                        }`}
                      >
                        {slide.heading || title}
                      </h2>
                    )}
                  </div>
                </div>
              );
            }

            // Slides 2+: Narrative, team reasons, facts & sources (Prev/Next buttons live outside the track)
            return (
              <div
                key={slide.id || `slide-${slideIdx}`}
                data-slide-index={slideIdx}
                aria-hidden={!isActiveSlide}
                className="w-full min-w-full max-w-full basis-full h-full shrink-0 grow-0 box-border flex flex-col justify-between p-4 pb-8"
              >
                <div className="space-y-2 min-h-0 flex-1 overflow-y-auto pr-0.5 no-scrollbar">
                  <div className="flex items-start justify-between gap-2 pr-[84px]">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <p className={`text-[13.5px] font-semibold leading-tight ${styleMeta.labelText}`}>
                          {sentenceLabel}
                        </p>
                        {slide.type === 'why_debated' && (namedSources.length > 0 || slide.source) && (
                          <span className="text-[10.5px] font-medium px-2 py-0.5 rounded-full bg-white/12 text-white/80">
                            Fakta editorial
                          </span>
                        )}
                      </div>
                      {teamOptionLabel && (
                        <p className="mt-0.5 text-[12px] font-normal leading-snug text-white/78 break-words">
                          {teamOptionLabel}
                        </p>
                      )}
                    </div>
                  </div>

                  {slide.body && (
                    <p className="text-[13.5px] leading-[1.44] sm:text-[14.5px] font-normal text-white/95">
                      {slide.body}
                    </p>
                  )}

                  {Array.isArray(slide.points) && slide.points.length > 0 && (
                    <ul className="space-y-1.5">
                      {slide.points.slice(0, 3).map((pt, ptIdx) => (
                        <li
                          key={ptIdx}
                          className="flex items-start gap-2 text-[13px] leading-[1.4] sm:text-[14px] font-normal text-white/95"
                        >
                          <span
                            className={`w-1.5 h-1.5 rounded-full mt-[6px] shrink-0 ${styleMeta.bulletDot}`}
                            aria-hidden="true"
                          />
                          <span>{pt}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                {/* Sources: clickable ONLY for real article URLs; plain text when homepage-only or URL-less */}
                {(namedSources.length > 0 || slide.source) && (
                  <div className="pt-1.5 border-t border-white/15 shrink-0">
                    {namedSources.length > 0 ? (
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11.5px] leading-[16px] text-white/85">
                        <span className="text-white/65">Sumber:</span>
                        {namedSources.map((ref, rIdx) => {
                          const text = ref.tahun ? `${ref.nama}, ${ref.tahun}` : ref.nama;
                          return ref.url ? (
                            <a
                              key={`${ref.nama}-${rIdx}`}
                              href={ref.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              tabIndex={isActiveSlide ? undefined : -1}
                              className="inline-flex items-center gap-1 font-medium text-[#FFE082] hover:underline break-words"
                            >
                              <span>{text}</span>
                              <ExternalLink className="w-3 h-3 shrink-0" aria-hidden="true" />
                            </a>
                          ) : (
                            <span
                              key={`${ref.nama}-${rIdx}`}
                              className="font-medium text-white/85 break-words"
                            >
                              {text}
                            </span>
                          );
                        })}
                      </div>
                    ) : (
                      <p className="text-[11.5px] leading-[16px] text-white/80">
                        Sumber: {slide.source}
                      </p>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Fixed Prev/Next arrow controls for Slides 2+ (outside sliding track so focus never scrolls track!) */}
        {safeSlides.length > 1 && !isCoverSlide && (
          <div className="absolute top-2.5 right-2.5 z-20 flex items-center">
            <button
              type="button"
              disabled={clampedIndex === 0}
              onClick={goPrev}
              aria-label="Slide sebelumnya"
              className="kurioz-icon-btn min-w-[44px] min-h-[44px] flex items-center justify-center disabled:opacity-30 cursor-pointer group"
            >
              <span className="w-7 h-7 rounded-full bg-white/14 group-hover:bg-white/24 text-white flex items-center justify-center transition-colors">
                <ChevronLeft className="w-4 h-4" />
              </span>
            </button>
            <button
              type="button"
              disabled={clampedIndex === safeSlides.length - 1}
              onClick={goNext}
              aria-label="Slide berikutnya"
              className="kurioz-icon-btn min-w-[44px] min-h-[44px] flex items-center justify-center disabled:opacity-30 cursor-pointer group"
            >
              <span className="w-7 h-7 rounded-full bg-white/14 group-hover:bg-white/24 text-white flex items-center justify-center transition-colors">
                <ChevronRight className="w-4 h-4" />
              </span>
            </button>
          </div>
        )}

        {/* Cover-slide next button (44x44 hitbox) for keyboard/mouse discovery of slides 2+ */}
        {safeSlides.length > 1 && isCoverSlide && (
          <button
            type="button"
            onClick={goNext}
            aria-label="Slide berikutnya"
            className="kurioz-icon-btn absolute right-1 top-1/2 -translate-y-1/2 z-20 min-w-[44px] min-h-[44px] flex items-center justify-center cursor-pointer group"
          >
            <span className="w-7 h-7 rounded-full bg-black/38 group-hover:bg-black/60 text-white/95 flex items-center justify-center transition-colors">
              <ChevronRight className="w-4 h-4" />
            </span>
          </button>
        )}

        {/* C5: Widening Active Slide Indicator Bars (240ms) */}
        {safeSlides.length > 1 && (
          <div
            className="absolute bottom-2.5 inset-x-4 z-20 flex items-center justify-center gap-1.5 pointer-events-auto"
            role="tablist"
            aria-label="Pilih slide carousel"
          >
            {safeSlides.map((s, idx) => {
              const isActive = idx === clampedIndex;
              return (
                <button
                  key={s.id || idx}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  aria-label={`Lihat ${s.label || `slide ${idx + 1}`}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    goToIndex(idx);
                  }}
                  className="py-2 -my-2 px-0.5 flex items-center justify-center cursor-pointer"
                >
                  <span
                    className={`block h-[4px] rounded-full transition-[width,background-color] duration-[240ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${
                      isActive ? 'w-6 bg-white' : 'w-1.5 bg-white/40 hover:bg-white/65'
                    }`}
                  />
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
