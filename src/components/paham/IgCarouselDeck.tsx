import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { animate, motion, useMotionValue, type PanInfo } from 'motion/react';
import { ArrowDown, ChevronLeft, ChevronRight } from 'lucide-react';
import type {
  ArticleCoverConfig,
  ArticlePoll,
  CoreCategory,
} from '../../data/curatedArticles';
import type { CarouselSlideItem } from '../../lib/carouselSlides';
import {
  getCategoryPalette,
  normalizeOfficialMediaName,
  stripHtmlAndRawUrls,
} from '../../lib/categoryIllustrations';
import { SlideBankIcon } from '../../lib/topicIcons';
import { ArticleImage } from '../ArticleImage';

interface IgCarouselDeckProps {
  articleId: string;
  slides: CarouselSlideItem[];
  cover?: ArticleCoverConfig;
  poll?: ArticlePoll;
  contentKind?: 'berita' | 'explainer' | 'edukasi';
  fallbackImageUrl: string;
  imageAlt: string;
  category: CoreCategory;
  editorialCategory?: string;
  sourceName?: string;
  sensitive?: boolean;
  dataSaverMode: boolean;
  priority?: boolean;
  variant?: 'card' | 'detail';
  articleHref?: string;
  onReadMore?: () => void;
  onSlideChange?: (index: number) => void;
}

const SWIPE_SPRING = {
  type: 'spring' as const,
  stiffness: 360,
  damping: 36,
  mass: 0.78,
};

interface SoftSlideSurface {
  cardBg: string;
  chipBg: string;
  chipText: string;
  dotColor: string;
}

const SENSITIVE_SOFT_SURFACE: SoftSlideSurface = {
  cardBg: 'bg-[#ECEEF4]',
  chipBg: 'bg-[#DDE1EC]',
  chipText: 'text-[#282D3C]',
  dotColor: 'bg-[#4B5266]',
};

/**
 * Kurioz Carousel Deck (Bagian 4 + Audit UX K-02, K-18, K-19, K-20, K-21):
 * - Slide 1 (Cover): 3 content-driven modes ('angka' / 'ilustrasi' / 'pertanyaan')
 * - Slide 2 & Slide 3: ONLY rendered when they have real content (never empty/placeholder slides).
 *   When only 1 real slide exists, dots & "Geser" are hidden completely.
 */
export function IgCarouselDeck({
  articleId,
  slides,
  cover,
  poll,
  contentKind = 'berita',
  fallbackImageUrl,
  imageAlt,
  category,
  editorialCategory,
  sourceName,
  sensitive = false,
  dataSaverMode,
  priority = false,
  variant = 'card',
  onSlideChange,
}: IgCarouselDeckProps) {
  // K-02: Keep only cover + real non-empty content slides
  const effectiveSlides = useMemo(() => {
    const coverSlide = slides[0];
    const realContentSlides = slides.slice(1, 3).filter((slide) => {
      if (!slide || slide.needsAdminInput) return false;
      const caption = stripHtmlAndRawUrls(slide.caption || '');
      const bullets = Array.isArray(slide.bullets)
        ? slide.bullets.map((b) => stripHtmlAndRawUrls(b)).filter(Boolean)
        : [];
      return Boolean(caption || bullets.length > 0);
    });
    return coverSlide ? [coverSlide, ...realContentSlides] : [];
  }, [slides]);

  const totalSlides = Math.max(1, effectiveSlides.length);
  const [slideIdx, setSlideIdx] = useState(0);
  const [viewportWidth, setViewportWidth] = useState(0);
  const [illustrationFailed, setIllustrationFailed] = useState(false);

  const viewportRef = useRef<HTMLDivElement | null>(null);
  const trackX = useMotionValue(0);
  const isDraggingRef = useRef(false);

  const palette = getCategoryPalette(editorialCategory, category);
  const surface: SoftSlideSurface = sensitive
    ? SENSITIVE_SOFT_SURFACE
    : {
        cardBg: palette.slideBg,
        chipBg: palette.chipBg,
        chipText: palette.chipText,
        dotColor: palette.dotColor,
      };

  useEffect(() => {
    setSlideIdx(0);
    setIllustrationFailed(false);
    trackX.set(0);
  }, [articleId, totalSlides, trackX]);

  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;

    const updateWidth = () => {
      const nextWidth = el.getBoundingClientRect().width;
      if (nextWidth > 0) setViewportWidth(nextWidth);
    };

    updateWidth();
    const ro = new ResizeObserver(updateWidth);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    if (viewportWidth <= 0) return;
    const controls = animate(trackX, -slideIdx * viewportWidth, SWIPE_SPRING);
    return () => controls.stop();
  }, [slideIdx, viewportWidth, trackX]);

  const goToSlide = useCallback(
    (nextIndex: number) => {
      const clamped = Math.max(0, Math.min(totalSlides - 1, nextIndex));
      setSlideIdx(clamped);
      onSlideChange?.(clamped);
    },
    [totalSlides, onSlideChange]
  );

  const handleDragStart = () => {
    isDraggingRef.current = true;
  };

  const handleDragEnd = (_event: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) => {
    if (totalSlides <= 1) return;
    const width = viewportWidth || viewportRef.current?.getBoundingClientRect().width || 350;
    const distanceThreshold = Math.min(64, width * 0.16);
    const velocityThreshold = 260;

    let targetIdx = slideIdx;
    if (info.offset.x < -distanceThreshold || info.velocity.x < -velocityThreshold) {
      targetIdx = Math.min(totalSlides - 1, slideIdx + 1);
    } else if (info.offset.x > distanceThreshold || info.velocity.x > velocityThreshold) {
      targetIdx = Math.max(0, slideIdx - 1);
    }

    if (targetIdx !== slideIdx) {
      goToSlide(targetIdx);
    } else {
      animate(trackX, -slideIdx * width, SWIPE_SPRING);
    }

    window.setTimeout(() => {
      isDraggingRef.current = false;
    }, 80);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (totalSlides <= 1) return;
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      e.stopPropagation();
      goToSlide(slideIdx + 1);
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      e.stopPropagation();
      goToSlide(slideIdx - 1);
    }
  };

  // Resolve effective cover mode with unified ArticleCoverConfig fields
  const statValueRaw = cover?.statValue || cover?.bigNumber || '';
  const statContextRaw = cover?.statContext || cover?.contextLine || '';
  const coverImageRaw = cover?.illustrationUrl || cover?.imageUrl || '';
  const coverHookRaw = cover?.hookTitle || cover?.hook || '';
  const coverQuestionRaw = cover?.questionText || cover?.pollQuestion || '';
  const coverOptionsRaw = cover?.optionChips || cover?.pollOptions || [];

  const candidateImageUrl = (
    coverImageRaw ||
    effectiveSlides[0]?.imageUrl ||
    fallbackImageUrl ||
    ''
  ).trim();
  const hasRealImage = Boolean(
    candidateImageUrl &&
      !candidateImageUrl.includes('/assets/category-illustrations/') &&
      !illustrationFailed
  );

  const resolvedCoverType: 'angka' | 'ilustrasi' | 'pertanyaan' = (() => {
    if (cover?.type === 'angka' && statValueRaw.trim()) return 'angka';
    if (cover?.type === 'ilustrasi' && hasRealImage) return 'ilustrasi';
    if (cover?.type === 'pertanyaan') return 'pertanyaan';
    if (!cover && hasRealImage) return 'ilustrasi';
    return 'pertanyaan';
  })();

  const isCoverActive = slideIdx === 0;
  const isDarkCover = isCoverActive && resolvedCoverType !== 'angka';
  const officialMedia = sourceName ? normalizeOfficialMediaName(sourceName) : '';
  const isEdukasi = contentKind === 'edukasi' || contentKind === 'explainer';
  const sourceFooterText = cover?.sourceLabel
    ? cover.sourceLabel
    : isEdukasi
      ? 'Sumber: Edukasi Kurioz'
      : officialMedia
        ? `Sumber: ${officialMedia}`
        : '';

  const aspectClass =
    variant === 'detail'
      ? 'aspect-[16/10] sm:aspect-[16/9] rounded-[18px]'
      : 'aspect-[16/10] sm:aspect-[16/9] rounded-[18px]';

  return (
    <div
      ref={viewportRef}
      data-card-interactive="true"
      tabIndex={totalSlides > 1 ? 0 : undefined}
      onKeyDown={handleKeyDown}
      onClick={(e) => {
        e.stopPropagation();
      }}
      role={totalSlides > 1 ? 'region' : undefined}
      aria-roledescription={totalSlides > 1 ? 'carousel' : undefined}
      aria-label={totalSlides > 1 ? `Ringkasan visual ${totalSlides} slide` : undefined}
      className={`relative w-full ${aspectClass} ${surface.cardBg} overflow-hidden select-none touch-pan-y cursor-default focus:outline-none focus-visible:ring-2 focus-visible:ring-[#4A3299]`}
    >
      <motion.div
        drag={totalSlides > 1 ? 'x' : false}
        dragDirectionLock
        dragConstraints={{
          left: -(totalSlides - 1) * (viewportWidth || 350),
          right: 0,
        }}
        dragElastic={0.14}
        onDragStart={handleDragStart}
        onDragEnd={handleDragEnd}
        style={{ x: trackX }}
        className={`flex h-full w-full will-change-transform ${
          totalSlides > 1 ? 'cursor-grab active:cursor-grabbing' : ''
        }`}
      >
        {effectiveSlides.map((slide, idx) => {
          const isCover = slide.role === 'cover' || idx === 0;

          if (isCover) {
            const badgeText = slide.badge || editorialCategory || category;

            // A) KARTU ANGKA — huge stat + short context
            if (resolvedCoverType === 'angka') {
              const statValue = stripHtmlAndRawUrls(statValueRaw);
              const statContext = stripHtmlAndRawUrls(
                statContextRaw || coverHookRaw || slide.heading || ''
              );

              return (
                <div
                  key={`${articleId}-slide-${idx}`}
                  aria-hidden={idx !== slideIdx}
                  className={`relative w-full h-full shrink-0 ${surface.cardBg} text-[#1A1226] px-5 sm:px-8 pt-4 pb-11 flex flex-col justify-between pointer-events-none`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`inline-flex items-center px-2.5 py-1 rounded-full text-[13px] font-semibold tracking-tight ${surface.chipBg} ${surface.chipText}`}
                    >
                      {badgeText}
                    </span>
                    {sourceFooterText && (
                      <span className="text-[13px] font-medium text-[#3E3654] truncate max-w-[55%]">
                        {sourceFooterText}
                      </span>
                    )}
                  </div>

                  <div className="my-auto py-1 flex flex-col items-start justify-center gap-1.5">
                    <p
                      className="font-display font-bold text-[34px] sm:text-[44px] leading-[1.04] tracking-tight break-words max-w-full"
                      style={{ color: sensitive ? '#282D3C' : '#231535' }}
                    >
                      {statValue}
                    </p>
                    {statContext && (
                      <p className="font-display font-semibold text-[15px] sm:text-[17px] leading-[1.3] text-[#2B2438] line-clamp-2 [text-wrap:balance]">
                        {statContext}
                      </p>
                    )}
                  </div>

                  <div className="h-2" aria-hidden="true" />
                </div>
              );
            }

            // B) ILUSTRASI KUSTOM — custom AI illustration (16:9) + hook <= 8 words
            if (resolvedCoverType === 'ilustrasi' && hasRealImage) {
              const hookText = stripHtmlAndRawUrls(coverHookRaw || slide.heading || '');
              return (
                <div
                  key={`${articleId}-slide-${idx}`}
                  aria-hidden={idx !== slideIdx}
                  className="relative w-full h-full shrink-0 bg-[#1B1726]"
                >
                  {dataSaverMode ? (
                    <ArticleImage
                      src={candidateImageUrl}
                      alt={imageAlt}
                      category={editorialCategory || category}
                      dataSaverMode={dataSaverMode}
                      priority={priority}
                      className="w-full h-full object-cover pointer-events-none"
                    />
                  ) : (
                    <img
                      src={candidateImageUrl}
                      alt={imageAlt}
                      loading={priority ? 'eager' : 'lazy'}
                      decoding="async"
                      referrerPolicy="no-referrer"
                      onError={() => setIllustrationFailed(true)}
                      className="w-full h-full object-cover pointer-events-none"
                    />
                  )}

                  {/* Top-left editorial category badge */}
                  <span
                    className={`pointer-events-none absolute top-3 left-3 px-3 py-1 rounded-full text-[13px] font-semibold tracking-tight shadow-sm backdrop-blur-md ${
                      sensitive
                        ? 'bg-[#1D202A]/88 text-[#F1F3F9]'
                        : 'bg-[#1A1226]/82 text-white'
                    }`}
                  >
                    {badgeText}
                  </span>

                  {/* Bottom scrim + short hook + official source */}
                  <div className="pointer-events-none absolute inset-x-0 bottom-0 pt-14 pb-11 px-4 sm:px-5 bg-gradient-to-t from-[#120B1F]/95 via-[#120B1F]/74 to-transparent flex flex-col justify-end gap-1">
                    {hookText && (
                      <p className="font-display font-bold text-[17px] sm:text-[19px] leading-[1.22] text-white drop-shadow-xs line-clamp-2 [text-wrap:balance]">
                        {hookText}
                      </p>
                    )}
                    {sourceFooterText && (
                      <p className="text-[13px] font-medium text-white/88 truncate">
                        {sourceFooterText}
                      </p>
                    )}
                  </div>
                </div>
              );
            }

            // C) KARTU PERTANYAAN POLL — poll question + 2-3 contrasting chips + "Vote di bawah"
            const questionText = stripHtmlAndRawUrls(
              coverQuestionRaw || poll?.question || coverHookRaw || slide.heading || ''
            );
            const rawChipOptions =
              coverOptionsRaw.length >= 2
                ? coverOptionsRaw
                : poll?.options?.map((o) => o.label) || [];
            const chipOptions = rawChipOptions
              .map((o) => stripHtmlAndRawUrls(o))
              .filter(Boolean)
              .slice(0, 3);

            return (
              <div
                key={`${articleId}-slide-${idx}`}
                aria-hidden={idx !== slideIdx}
                className={`relative w-full h-full shrink-0 px-4 sm:px-7 pt-4 pb-11 flex flex-col justify-between pointer-events-none ${
                  sensitive
                    ? 'bg-gradient-to-br from-[#232634] via-[#2B2F40] to-[#1D202B] text-white'
                    : 'bg-gradient-to-br from-[#231535] via-[#342156] to-[#1D1230] text-white'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center px-3 py-1 rounded-full text-[13px] font-semibold tracking-tight bg-white/15 text-white backdrop-blur-xs">
                    {badgeText}
                  </span>
                  {sourceFooterText && (
                    <span className="text-[13px] font-medium text-white/85 truncate max-w-[55%]">
                      {sourceFooterText}
                    </span>
                  )}
                </div>

                <div className="my-auto py-1 space-y-2.5">
                  {questionText && (
                    <p className="font-display font-bold text-[17px] sm:text-[20px] leading-[1.24] text-white line-clamp-3 [text-wrap:balance]">
                      {questionText}
                    </p>
                  )}

                  {chipOptions.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      {chipOptions.map((opt, optIdx) => (
                        <span
                          key={optIdx}
                          className={`inline-flex items-center px-3 py-1 rounded-full text-[13px] font-semibold leading-tight ${
                            optIdx === 0
                              ? 'bg-[#FFC83B] text-[#1A1226]'
                              : optIdx === 1
                                ? 'bg-[#C8B6FF] text-[#1A1226]'
                                : 'bg-white/18 text-white border border-white/25'
                          }`}
                        >
                          {opt}
                        </span>
                      ))}
                      <span className="inline-flex items-center gap-1 text-[13px] font-semibold text-[#FFC83B] ml-1">
                        <span>Vote di bawah</span>
                        <ArrowDown className="w-3.5 h-3.5" aria-hidden="true" />
                      </span>
                    </div>
                  )}
                </div>

                <div className="h-1" aria-hidden="true" />
              </div>
            );
          }

          // Slide 2 & Slide 3: Real content slides on soft pastel category card
          const cleanHeading = stripHtmlAndRawUrls(slide.heading || '');
          const cleanCaption = stripHtmlAndRawUrls(slide.caption || '');
          const cleanBullets = Array.isArray(slide.bullets)
            ? slide.bullets.map((b) => stripHtmlAndRawUrls(b)).filter(Boolean)
            : [];
          const hasBullets = cleanBullets.length > 0;

          return (
            <div
              key={`${articleId}-slide-${idx}`}
              aria-hidden={idx !== slideIdx}
              className={`relative w-full h-full shrink-0 ${surface.cardBg} text-[#1A1226] px-4 sm:px-10 pt-4 pb-11 flex flex-col justify-center gap-2 pointer-events-none`}
            >
              <div className="flex items-center">
                <span
                  className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[13px] font-semibold tracking-tight ${surface.chipBg} ${surface.chipText}`}
                >
                  {!sensitive && (
                    <SlideBankIcon code={slide.slideType} className="w-3.5 h-3.5 shrink-0" />
                  )}
                  <span>{slide.badge}</span>
                </span>
              </div>

              {cleanHeading && (
                <h3
                  className={`font-display font-bold leading-[1.22] text-[#1A1226] [text-wrap:balance] ${
                    variant === 'detail'
                      ? 'text-[18px] sm:text-[21px] line-clamp-2'
                      : 'text-[17px] sm:text-[19px] line-clamp-2'
                  }`}
                >
                  {cleanHeading}
                </h3>
              )}

              {hasBullets ? (
                <ul className="space-y-1.5 text-[14px] sm:text-[15px] leading-[1.38] text-[#231B33]">
                  {cleanBullets.slice(0, 3).map((point, bIdx) => (
                    <li key={bIdx} className="flex items-start gap-2">
                      <span
                        className={`w-1.5 h-1.5 rounded-full mt-[7px] shrink-0 ${surface.dotColor}`}
                      />
                      <span className="line-clamp-2">{point}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p
                  className={`text-[#231B33] leading-[1.44] ${
                    variant === 'detail'
                      ? 'text-[14.5px] sm:text-[16px] line-clamp-4'
                      : 'text-[14px] sm:text-[15px] line-clamp-4'
                  }`}
                >
                  {cleanCaption}
                </p>
              )}
            </div>
          );
        })}
      </motion.div>

      {/* Desktop Left / Right arrows (44px touch targets) */}
      {totalSlides > 1 && slideIdx > 0 && (
        <button
          type="button"
          data-card-interactive="true"
          onClick={(e) => {
            e.stopPropagation();
            goToSlide(slideIdx - 1);
          }}
          aria-label="Slide sebelumnya"
          className={`hidden lg:flex absolute left-2.5 top-1/2 -translate-y-1/2 w-11 h-11 rounded-full items-center justify-center transition-colors cursor-pointer ${
            isDarkCover
              ? 'bg-[#0B090F]/70 hover:bg-[#0B090F]/90 text-white'
              : 'bg-white/90 hover:bg-white text-[#1A1226] shadow-sm border border-[#1A1226]/10'
          }`}
        >
          <ChevronLeft className="w-5 h-5" aria-hidden="true" />
        </button>
      )}
      {totalSlides > 1 && slideIdx < totalSlides - 1 && (
        <button
          type="button"
          data-card-interactive="true"
          onClick={(e) => {
            e.stopPropagation();
            goToSlide(slideIdx + 1);
          }}
          aria-label="Slide berikutnya"
          className={`hidden lg:flex absolute right-2.5 top-1/2 -translate-y-1/2 w-11 h-11 rounded-full items-center justify-center transition-colors cursor-pointer ${
            isDarkCover
              ? 'bg-[#0B090F]/70 hover:bg-[#0B090F]/90 text-white'
              : 'bg-white/90 hover:bg-white text-[#1A1226] shadow-sm border border-[#1A1226]/10'
          }`}
        >
          <ChevronRight className="w-5 h-5" aria-hidden="true" />
        </button>
      )}

      {/* Bottom bar: pagination dots (>=24px) + "Geser" (>=44px) — hidden when totalSlides <= 1 (K-02) */}
      {totalSlides > 1 && (
        <div
          data-card-interactive="true"
          className="absolute bottom-0.5 inset-x-2.5 flex items-center justify-between pointer-events-none"
        >
          <span className="w-16" aria-hidden="true" />
          <div className="flex items-center justify-center gap-1 pointer-events-auto">
            {effectiveSlides.map((_, idx) => (
              <button
                key={idx}
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  goToSlide(idx);
                }}
                aria-label={`Slide ${idx + 1} dari ${totalSlides}`}
                aria-current={idx === slideIdx ? 'true' : undefined}
                className="min-w-[24px] min-h-[24px] flex items-center justify-center cursor-pointer"
              >
                <span
                  className={`block h-1.5 rounded-full transition-all duration-200 ${
                    idx === slideIdx
                      ? isDarkCover
                        ? 'w-4 bg-white'
                        : 'w-4 bg-[#1A1226]'
                      : isDarkCover
                        ? 'w-1.5 bg-white/50'
                        : 'w-1.5 bg-[#1A1226]/32'
                  }`}
                />
              </button>
            ))}
          </div>
          {slideIdx < totalSlides - 1 ? (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                goToSlide(slideIdx + 1);
              }}
              aria-label="Geser ke slide berikutnya"
              className={`pointer-events-auto min-h-[44px] px-2.5 inline-flex items-center gap-0.5 text-[13px] font-semibold tracking-tight rounded-full transition-opacity cursor-pointer ${
                isDarkCover
                  ? 'text-white/95 hover:text-white'
                  : 'text-[#3E3654] hover:text-[#1A1226]'
              }`}
            >
              <span>Geser</span>
              <ChevronRight className="w-4 h-4 shrink-0" aria-hidden="true" />
            </button>
          ) : (
            <span className="w-16" aria-hidden="true" />
          )}
        </div>
      )}
    </div>
  );
}
