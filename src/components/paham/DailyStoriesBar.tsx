import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { X, Pause, Play, ChevronLeft, ChevronRight, BookOpen, Check, Zap } from 'lucide-react';
import { ONBOARDING_TOPICS, type CuratedArticle } from '../../data/curatedArticles';
import type { DailyStorySlide } from '../../data/articleEnhancements';
import { I18N } from '../../lib/i18n';
import { getCategoryVisual } from '../../lib/topicIcons';
import { ArticleImage } from '../ArticleImage';
import { CATEGORY_THEME } from './design/designTokens';

interface DailyStoriesBarProps {
  extraStories?: DailyStorySlide[];
  selectedTopicIds?: string[];
  unfinishedArticle?: CuratedArticle | null;
  unfinishedScrollPct?: number;
  onResumeUnfinished?: (article: CuratedArticle) => void;
  completedToday: boolean;
  dataSaverMode: boolean;
  externalOpen?: boolean;
  onExternalOpenChange?: (open: boolean) => void;
  onStoryStart: () => void;
  onSlideView: (slideIndex: number, storyId: string) => void;
  onStoryComplete: () => void;
  onOpenArticleById: (articleId: string) => void;
}

export function DailyStoriesBar({
  extraStories = [],
  selectedTopicIds = [],
  unfinishedArticle = null,
  unfinishedScrollPct = 0,
  onResumeUnfinished,
  completedToday,
  dataSaverMode,
  externalOpen = false,
  onExternalOpenChange,
  onStoryStart,
  onSlideView,
  onStoryComplete,
  onOpenArticleById,
}: DailyStoriesBarProps) {
  const prefersReducedMotion = useReducedMotion();

  // Deduplicate categories & prioritize user's selected onboarding topics (K-04 & K-10)
  const stories = useMemo(() => {
    const preferredCoreSet = new Set(
      selectedTopicIds
        .map((id) => ONBOARDING_TOPICS.find((t) => t.id === id)?.mappedCategory)
        .filter((c): c is NonNullable<typeof c> => Boolean(c))
    );
    const seenCategories = new Set<string>();
    const unique: DailyStorySlide[] = [];
    for (const item of extraStories) {
      const key = item.kicker || item.category;
      if (seenCategories.has(key)) continue;
      seenCategories.add(key);
      unique.push(item);
    }
    if (preferredCoreSet.size === 0) return unique;
    return [...unique].sort((a, b) => {
      const aMatch = preferredCoreSet.has(a.category) ? 1 : 0;
      const bMatch = preferredCoreSet.has(b.category) ? 1 : 0;
      return bMatch - aMatch;
    });
  }, [extraStories, selectedTopicIds]);

  const [viewerIndex, setViewerIndex] = useState<number | null>(null);
  const [paused, setPaused] = useState(false);
  const [holding, setHolding] = useState(false);
  const [progress, setProgress] = useState(0);
  const [viewedIds, setViewedIds] = useState<string[]>([]);
  const completedRef = useRef(false);

  const activeSlide: DailyStorySlide | null =
    viewerIndex !== null ? stories[viewerIndex] ?? null : null;

  const openAt = useCallback(
    (index: number) => {
      if (stories.length === 0) return;
      const safeIdx = Math.max(0, Math.min(stories.length - 1, index));
      setViewerIndex(safeIdx);
      setProgress(0);
      setPaused(false);
      setHolding(false);
      completedRef.current = false;
      onStoryStart();
      onExternalOpenChange?.(true);
      const slide = stories[safeIdx];
      if (slide) {
        setViewedIds((prev) => (prev.includes(slide.id) ? prev : [...prev, slide.id]));
        onSlideView(safeIdx, slide.id);
      }
    },
    [stories, onStoryStart, onExternalOpenChange, onSlideView]
  );

  // Sync /60-detik deep-link route (K-11)
  useEffect(() => {
    if (externalOpen && viewerIndex === null && stories.length > 0) {
      setViewerIndex(0);
      setProgress(0);
      setPaused(false);
      setHolding(false);
      completedRef.current = false;
      const first = stories[0];
      if (first) {
        setViewedIds((prev) => (prev.includes(first.id) ? prev : [...prev, first.id]));
      }
    } else if (!externalOpen && viewerIndex !== null) {
      setViewerIndex(null);
      setProgress(0);
      setPaused(false);
      setHolding(false);
    }
  }, [externalOpen, stories, viewerIndex]);

  const closeViewer = useCallback(() => {
    setViewerIndex(null);
    setProgress(0);
    setPaused(false);
    setHolding(false);
    onExternalOpenChange?.(false);
  }, [onExternalOpenChange]);

  const goNext = useCallback(() => {
    if (viewerIndex === null) return;
    if (viewerIndex < stories.length - 1) {
      const nextIdx = viewerIndex + 1;
      setViewerIndex(nextIdx);
      setProgress(0);
      const slide = stories[nextIdx];
      if (slide) {
        setViewedIds((prev) => (prev.includes(slide.id) ? prev : [...prev, slide.id]));
        onSlideView(nextIdx, slide.id);
      }
    } else {
      if (!completedRef.current) {
        completedRef.current = true;
        onStoryComplete();
      }
      closeViewer();
    }
  }, [viewerIndex, stories, onSlideView, onStoryComplete, closeViewer]);

  const goPrev = useCallback(() => {
    if (viewerIndex === null) return;
    if (viewerIndex > 0) {
      const prevIdx = viewerIndex - 1;
      setViewerIndex(prevIdx);
      setProgress(0);
      const slide = stories[prevIdx];
      if (slide) {
        onSlideView(prevIdx, slide.id);
      }
    } else {
      setProgress(0);
    }
  }, [viewerIndex, stories, onSlideView]);

  // Respect prefers-reduced-motion & hold-to-pause (K-14)
  useEffect(() => {
    if (viewerIndex === null || paused || holding || prefersReducedMotion || !activeSlide) return;
    const durationMs = activeSlide.durationSec * 1000;
    const tickMs = 80;
    const step = (tickMs / durationMs) * 100;

    const timer = window.setInterval(() => {
      setProgress((prev) => {
        const next = prev + step;
        return next >= 100 ? 100 : next;
      });
    }, tickMs);

    return () => window.clearInterval(timer);
  }, [viewerIndex, paused, holding, prefersReducedMotion, activeSlide]);

  useEffect(() => {
    if (viewerIndex !== null && progress >= 100 && !prefersReducedMotion) {
      goNext();
    }
  }, [viewerIndex, progress, prefersReducedMotion, goNext]);

  useEffect(() => {
    if (viewerIndex === null) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeViewer();
      else if (e.key === 'ArrowRight') goNext();
      else if (e.key === 'ArrowLeft') goPrev();
      else if (e.key === ' ') {
        e.preventDefault();
        setPaused((p) => !p);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [viewerIndex, closeViewer, goNext, goPrev]);

  if (stories.length === 0 && !unfinishedArticle) {
    return null;
  }

  return (
    <>
      {/* Horizontal Circular Story Strip — Crisp Lucide Category Icons, Zero Clipped Text (K-10) */}
      <section aria-label="Kabar Hari Ini" className="mb-3">
        <div className="flex items-start gap-3 overflow-x-auto no-scrollbar px-4 sm:px-0 pb-1 scroll-pl-4 scroll-pr-4">
          {/* 1. Resume Reading circle */}
          {unfinishedArticle && onResumeUnfinished && (() => {
            const pct = Math.max(8, Math.min(99, Math.round(unfinishedScrollPct)));
            const radius = 25;
            const circumference = 2 * Math.PI * radius;
            const dashOffset = circumference * (1 - pct / 100);
            const unfinishedVisual = getCategoryVisual(
              unfinishedArticle.editorialCategory,
              unfinishedArticle.category
            );
            const UnfinishedIcon = unfinishedVisual.Icon;
            return (
              <motion.button
                type="button"
                whileTap={{ scale: 0.94 }}
                onClick={() => onResumeUnfinished(unfinishedArticle)}
                aria-label={`Lanjut baca: ${unfinishedArticle.title} (${pct}%)`}
                className="flex flex-col items-center gap-1.5 min-w-[68px] shrink-0 cursor-pointer"
              >
                <div className="relative w-[56px] h-[56px] flex items-center justify-center">
                  <svg
                    width={56}
                    height={56}
                    viewBox="0 0 56 56"
                    className="-rotate-90 absolute inset-0"
                    aria-hidden="true"
                  >
                    <circle
                      cx={28}
                      cy={28}
                      r={radius}
                      fill="none"
                      stroke="currentColor"
                      strokeWidth={2.5}
                      className="text-[#231535]/15 dark:text-white/15"
                    />
                    <circle
                      cx={28}
                      cy={28}
                      r={radius}
                      fill="none"
                      stroke="#FFBC2B"
                      strokeWidth={2.75}
                      strokeLinecap="round"
                      strokeDasharray={circumference}
                      strokeDashoffset={dashOffset}
                    />
                  </svg>
                  <div
                    className={`w-[46px] h-[46px] rounded-full border-2 border-[#E6E9FB] dark:border-[#120D1B] flex items-center justify-center ${unfinishedVisual.accentBg} ${unfinishedVisual.accentText}`}
                  >
                    <UnfinishedIcon className="w-5 h-5" aria-hidden="true" />
                  </div>
                  <span className="absolute -bottom-0.5 -right-0.5 px-1.5 py-px rounded-full bg-[#231535] text-[#FFBC2B] text-[10px] font-bold tabular-nums leading-tight ring-2 ring-[#E6E9FB] dark:ring-[#120D1B]">
                    {pct}%
                  </span>
                </div>
                <span className="text-[13px] font-semibold text-[#1A1226] dark:text-[#F8F7FB] text-center leading-tight whitespace-nowrap">
                  Lanjut
                </span>
              </motion.button>
            );
          })()}

          {/* 2. "60 Detik" Trigger Button */}
          {stories.length > 0 && (
            <motion.button
              type="button"
              whileTap={{ scale: 0.94 }}
              onClick={() => openAt(0)}
              aria-label={completedToday ? 'Putar lagi Kabar 60 Detik' : 'Mulai Kabar 60 Detik'}
              className="flex flex-col items-center gap-1.5 min-w-[68px] shrink-0 cursor-pointer"
            >
              <span className="w-[56px] h-[56px] rounded-full bg-[#231535] dark:bg-[#FFC83B] text-[#FFC83B] dark:text-[#1A1226] flex items-center justify-center shadow-[0_6px_14px_rgba(35,21,53,0.2)]">
                {completedToday ? (
                  <Play className="w-5 h-5 fill-current ml-0.5" aria-hidden="true" />
                ) : (
                  <Zap className="w-5 h-5 fill-current" strokeWidth={2} aria-hidden="true" />
                )}
              </span>
              <span className="text-[13px] font-semibold text-[#3E3654] dark:text-[#D4CEE3] text-center leading-tight whitespace-nowrap">
                {completedToday ? 'Ulang 60d' : I18N.stories.heading}
              </span>
            </motion.button>
          )}

          {/* 3. Category Story Circles — Icon-first, 1-line <=10 char label below */}
          {stories.map((story, idx) => {
            const seen = completedToday || viewedIds.includes(story.id);
            const catTheme = CATEGORY_THEME[story.category];
            const visual = getCategoryVisual(story.kicker, story.category);
            const CategoryIcon = visual.Icon;
            return (
              <motion.button
                key={story.id}
                type="button"
                whileTap={{ scale: 0.94 }}
                onClick={() => openAt(idx)}
                className="flex flex-col items-center gap-1.5 min-w-[68px] shrink-0 group cursor-pointer"
                aria-label={I18N.stories.openAria(`${visual.shortLabel}: ${story.headline}`)}
              >
                <div
                  className={`p-[2.5px] rounded-full transition-all ${
                    seen
                      ? 'bg-[#C9C3DE] dark:bg-white/20'
                      : `bg-gradient-to-tr ${catTheme?.storyRing ?? 'from-[#C8B6FF] via-[#F9C6EE] to-[#FFBC2B]'}`
                  }`}
                >
                  <div
                    className={`w-[51px] h-[51px] rounded-full border-2 border-[#E6E9FB] dark:border-[#120D1B] flex items-center justify-center relative ${visual.accentBg} ${visual.accentText}`}
                  >
                    <CategoryIcon className="w-5 h-5" aria-hidden="true" />
                    {seen && (
                      <span className="absolute -bottom-0.5 -right-0.5 w-4 h-4 rounded-full bg-[#9CECE0] text-[#1A1226] flex items-center justify-center ring-2 ring-[#E6E9FB] dark:ring-[#120D1B]">
                        <Check className="w-2.5 h-2.5" strokeWidth={3} aria-hidden="true" />
                      </span>
                    )}
                  </div>
                </div>
                <span className="text-[13px] font-semibold text-[#1A1226] dark:text-[#E5E0F5] text-center leading-tight whitespace-nowrap max-w-[74px] truncate">
                  {visual.shortLabel}
                </span>
              </motion.button>
            );
          })}
          <span aria-hidden="true" className="w-1 shrink-0 sm:hidden" />
        </div>
      </section>

      {/* Fullscreen 60 Detik Viewer Modal (K-14) */}
      <AnimatePresence>
        {activeSlide && viewerIndex !== null && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: prefersReducedMotion ? 0 : 0.2 }}
            role="dialog"
            aria-modal="true"
            aria-label="Kabar 60 Detik Hari Ini"
            className="fixed inset-0 z-50 bg-[#0B090F]/92 backdrop-blur-md flex items-center justify-center sm:p-6"
          >
            <motion.div
              initial={prefersReducedMotion ? false : { scale: 0.96, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={prefersReducedMotion ? { opacity: 0 } : { scale: 0.96, opacity: 0 }}
              transition={{ duration: prefersReducedMotion ? 0 : 0.22, ease: [0.22, 1, 0.36, 1] }}
              onPointerDown={(e) => {
                const target = e.target as HTMLElement | null;
                if (target?.closest('button, a')) return;
                setHolding(true);
              }}
              onPointerUp={() => setHolding(false)}
              onPointerCancel={() => setHolding(false)}
              onPointerLeave={() => setHolding(false)}
              className="relative w-full h-full sm:h-[min(86vh,760px)] sm:max-w-[420px] sm:rounded-[30px] overflow-hidden bg-gradient-to-br from-[#231535] via-[#2F1E4E] to-[#120D1B] text-white flex flex-col justify-between shadow-2xl border border-white/10"
            >
              {/* Full-bleed Visual + High-Contrast Scrim */}
              <div className="absolute inset-0">
                {activeSlide.imageUrl &&
                !activeSlide.imageUrl.includes('/assets/category-illustrations/') ? (
                  <ArticleImage
                    src={activeSlide.imageUrl}
                    alt={activeSlide.imageAlt}
                    category={activeSlide.category}
                    dataSaverMode={dataSaverMode}
                    priority
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div
                    aria-hidden="true"
                    className="w-full h-full bg-[radial-gradient(ellipse_at_top_right,rgba(200,182,255,0.34),transparent_55%),radial-gradient(ellipse_at_bottom_left,rgba(255,200,59,0.22),transparent_58%),linear-gradient(155deg,#281842_0%,#1A102C_52%,#0F0A19_100%)]"
                  />
                )}
                <div className="absolute inset-0 bg-gradient-to-b from-[#0B090F]/82 via-[#0B090F]/38 to-[#0B090F]/96" />
              </div>

              {/* Top Progress Bars + Header Controls (>=44px touch targets) */}
              <div className="relative z-20 px-4 pt-4 space-y-3">
                <div
                  className="grid gap-1.5"
                  style={{ gridTemplateColumns: `repeat(${stories.length}, minmax(0, 1fr))` }}
                  role="progressbar"
                  aria-valuenow={viewerIndex + 1}
                  aria-valuemin={1}
                  aria-valuemax={stories.length}
                >
                  {stories.map((s, idx) => {
                    const fillPct =
                      idx < viewerIndex
                        ? 100
                        : idx === viewerIndex
                          ? prefersReducedMotion
                            ? 100
                            : progress
                          : 0;
                    return (
                      <div
                        key={s.id}
                        className="h-1 rounded-full bg-white/25 overflow-hidden"
                      >
                        <div
                          className="h-full bg-[#FFC83B] transition-[width] duration-75 ease-linear"
                          style={{ width: `${fillPct}%` }}
                        />
                      </div>
                    );
                  })}
                </div>

                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-display text-[14px] font-bold text-white flex items-center gap-2">
                      <span>Kabar 60 Detik</span>
                      {(paused || holding) && (
                        <span className="text-[12px] font-semibold px-2 py-0.5 rounded-full bg-white/15 text-[#FFC83B]">
                          {I18N.stories.pausedHint}
                        </span>
                      )}
                    </p>
                    <p className="text-[13px] text-white/80 tabular-nums truncate">
                      {activeSlide.kicker} · {activeSlide.sourceName}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {!prefersReducedMotion && (
                      <button
                        type="button"
                        onClick={() => setPaused((p) => !p)}
                        aria-label={paused ? I18N.stories.resumeAria : I18N.stories.pauseAria}
                        className="w-11 h-11 rounded-full bg-white/15 hover:bg-white/25 backdrop-blur-sm flex items-center justify-center cursor-pointer transition-transform active:scale-95"
                      >
                        {paused ? (
                          <Play className="w-5 h-5" aria-hidden="true" />
                        ) : (
                          <Pause className="w-5 h-5" aria-hidden="true" />
                        )}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={closeViewer}
                      aria-label={I18N.stories.closeAria}
                      className="w-11 h-11 rounded-full bg-white/15 hover:bg-white/25 backdrop-blur-sm flex items-center justify-center cursor-pointer transition-transform active:scale-95"
                    >
                      <X className="w-5 h-5" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              </div>

              {/* Tap Zones + Hold to Pause */}
              <div className="absolute inset-x-0 top-24 bottom-40 z-10 grid grid-cols-2">
                <button
                  type="button"
                  onClick={goPrev}
                  onPointerDown={() => setHolding(true)}
                  onPointerUp={() => setHolding(false)}
                  onPointerCancel={() => setHolding(false)}
                  aria-label="Slide sebelumnya"
                  className="w-full h-full cursor-pointer"
                />
                <button
                  type="button"
                  onClick={goNext}
                  onPointerDown={() => setHolding(true)}
                  onPointerUp={() => setHolding(false)}
                  onPointerCancel={() => setHolding(false)}
                  aria-label="Slide berikutnya"
                  className="w-full h-full cursor-pointer"
                />
              </div>

              {/* Bottom Story Content + Primary Yellow CTA (#FFC83B with #1A1226 ink) */}
              <div className="relative z-20 px-5 pb-[calc(1.5rem+env(safe-area-inset-bottom))] space-y-4">
                <div className="space-y-2.5">
                  <span className="inline-flex items-center px-3 py-1 rounded-full bg-white/15 text-[#FFC83B] text-[13px] font-semibold">
                    {viewerIndex + 1} / {stories.length} · {activeSlide.kicker}
                  </span>
                  <h2 className="font-display text-[24px] sm:text-[26px] font-bold leading-tight text-white">
                    {activeSlide.headline}
                  </h2>
                  <p className="text-[15px] leading-relaxed text-white/90">
                    {activeSlide.summary}
                  </p>
                  {prefersReducedMotion && (
                    <p className="text-[13px] text-white/70">
                      {I18N.stories.reducedMotionHint}
                    </p>
                  )}
                </div>

                <div className="flex items-center justify-between gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      const targetId = activeSlide.articleId;
                      closeViewer();
                      onOpenArticleById(targetId);
                    }}
                    className="flex-1 min-h-[48px] px-4 rounded-full bg-[#FFC83B] hover:bg-[#FFB914] text-[#1A1226] font-display text-[15px] font-bold inline-flex items-center justify-center gap-2 shadow-[0_8px_22px_rgba(255,200,59,0.3)] cursor-pointer transition-transform active:scale-[0.98]"
                  >
                    <BookOpen className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>{I18N.stories.readFullCta}</span>
                  </button>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={goPrev}
                      disabled={viewerIndex === 0}
                      aria-label="Sebelumnya"
                      className="w-11 h-11 rounded-full bg-white/15 hover:bg-white/25 disabled:opacity-35 flex items-center justify-center cursor-pointer transition-transform active:scale-95"
                    >
                      <ChevronLeft className="w-5 h-5" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={goNext}
                      aria-label={viewerIndex === stories.length - 1 ? 'Selesai' : 'Berikutnya'}
                      className="w-11 h-11 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center cursor-pointer transition-transform active:scale-95"
                    >
                      <ChevronRight className="w-5 h-5" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
