import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowLeft,
  Heart,
  Bookmark,
  Send,
  ExternalLink,
  CheckCircle2,
  Headphones,
  Play,
  Pause,
  Clock,
  MoreHorizontal,
  Flag,
  Flame,
  Lightbulb,
  X,
  Check,
} from 'lucide-react';
import type { CoreCategory, CuratedArticle } from '../../data/curatedArticles';
import { getArticleEnhancement } from '../../data/articleEnhancements';
import { formatRelativeTimeId, getShortSourceName } from '../../lib/articleMeta';
import { buildArticleCarouselSlides } from '../../lib/carouselSlides';
import {
  deriveMediaNameFromUrl,
  sanitizeExternalHttpUrl,
  stripHtmlAndRawUrls,
} from '../../lib/categoryIllustrations';
import {
  getPersonalizedWhyImportant,
  type ArticleFontSize,
  type VotedPollMeta,
} from '../../lib/personalization';
import { ArticleImage } from '../ArticleImage';
import { IgCarouselDeck } from './IgCarouselDeck';
import { NewsPollBox, type PollSegmentsData } from './NewsPollBox';
import { CATEGORY_THEME, isSensitiveArticle } from './design/designTokens';
import { CategoryChip, PrimaryPillButton } from './design/UiPrimitives';

interface ArticleDetailViewProps {
  article: CuratedArticle;
  relatedArticles: CuratedArticle[];
  selectedTopicIds?: string[];
  userScores?: Record<CoreCategory, number>;
  isLiked: boolean;
  isSaved: boolean;
  isAudioActive: boolean;
  audioProgressPct?: number;
  audioRate?: number;
  dataSaverMode: boolean;
  fontSizeStep: ArticleFontSize;
  selectedPollOptionId?: string;
  pollVoteMeta?: VotedPollMeta;
  pollLiveCounts?: Record<string, number>;
  pollSegments?: PollSegmentsData;
  isPollClosed?: boolean;
  onBack: () => void;
  onSelectArticle: (article: CuratedArticle) => void;
  onToggleLike: (article: CuratedArticle) => void;
  onToggleSave: (article: CuratedArticle) => void;
  onOpenShare: (article: CuratedArticle) => void;
  onDwellTick: (article: CuratedArticle) => void;
  onVotePoll: (
    article: CuratedArticle,
    optionId: string,
    meta?: { elapsedSinceViewMs: number; isUndoChange: boolean }
  ) => void;
  onOpenPollResults?: (article: CuratedArticle) => void;
  onSharePoll?: (article: CuratedArticle) => void;
  onChangeFontSize: (step: ArticleFontSize) => void;
  onListenArticle: (article: CuratedArticle) => void;
  onCycleAudioSpeed?: () => void;
  onQuestionAsked: (articleId: string) => void;
  onScrollProgressChange?: (articleId: string, pct: number) => void;
  onCompleteRead?: (article: CuratedArticle) => { streakIncremented: boolean; currentStreak: number };
  onReportMistake?: (article: CuratedArticle, note: string) => void;
}

const FONT_SIZE_CLASS: Record<ArticleFontSize, string> = {
  sm: 'text-[16px] leading-[1.65]',
  md: 'text-[17px] leading-[1.65]',
  lg: 'text-[19px] leading-[1.7]',
};

function isSubheadingLine(text: string): { isSubheading: boolean; clean: string } {
  const trimmed = text.trim();
  if (/^#{1,3}\s+/.test(trimmed)) {
    return { isSubheading: true, clean: trimmed.replace(/^#{1,3}\s+/, '').trim() };
  }
  if (trimmed.length >= 6 && trimmed.length <= 68 && !/[.!?]$/.test(trimmed) && trimmed.split(/\s+/).length <= 10) {
    return { isSubheading: true, clean: trimmed };
  }
  return { isSubheading: false, clean: trimmed };
}

function formatAudioDuration(readMinutes: number): string {
  const totalSec = Math.max(60, Math.round(readMinutes * 45));
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

/**
 * Safely highlight important figures/numbers (Rp, %, angka tahun/satuan) using React JSX nodes.
 */
function renderParagraphWithHighlightedFigures(text: string): ReactNode {
  const figureRegex =
    /(Rp\s?\d[\d.,]*(?:\s?(?:ribu|juta|miliar|triliun))?|\b\d+(?:[.,]\d+)?\s?(?:%|persen|tahun|bulan|hari|jam|menit|detik|juta|ribu|miliar|triliun|km|meter|liter|kg|gram|derajat|GW|MW)\b)/gi;

  const parts = text.split(figureRegex);
  if (parts.length <= 1) return text;

  return parts.map((part, i) => {
    if (i % 2 === 1) {
      return (
        <mark
          key={i}
          className="px-1.5 py-0.5 rounded-[7px] bg-[#E3E9FF] dark:bg-[#C4CEFF]/20 text-[#12101A] dark:text-[#E2E7FF] font-semibold"
        >
          {part}
        </mark>
      );
    }
    return <span key={i}>{part}</span>;
  });
}

export function ArticleDetailView({
  article,
  relatedArticles,
  selectedTopicIds,
  userScores,
  isLiked,
  isSaved,
  isAudioActive,
  audioProgressPct = 0,
  audioRate = 1,
  dataSaverMode,
  fontSizeStep,
  selectedPollOptionId,
  pollVoteMeta,
  pollLiveCounts,
  pollSegments,
  isPollClosed = false,
  onBack,
  onSelectArticle,
  onToggleLike,
  onToggleSave,
  onOpenShare,
  onDwellTick,
  onVotePoll,
  onOpenPollResults,
  onSharePoll,
  onChangeFontSize,
  onListenArticle,
  onCycleAudioSpeed,
  onScrollProgressChange,
  onCompleteRead,
  onReportMistake,
}: ArticleDetailViewProps) {
  const enhancement = getArticleEnhancement(article.id);
  const sensitive = isSensitiveArticle(article);
  const catTheme = CATEGORY_THEME[article.category];
  const isEdukasi =
    article.contentType === 'edukasi' ||
    article.contentKind === 'edukasi' ||
    article.contentKind === 'explainer';
  const shortSourceName = isEdukasi
    ? 'Edukasi Kurioz'
    : getShortSourceName(article.sourceName, article.shortName, article.sourceUrl);
  const safePostUrl = sanitizeExternalHttpUrl(article.sourceUrl);
  const safeFactCheckUrl = sanitizeExternalHttpUrl(article.factCheckUrl);
  const factCheckLabel =
    article.factCheckMediaName?.trim() || deriveMediaNameFromUrl(safeFactCheckUrl) || 'Media resmi';
  const relativePublished = formatRelativeTimeId(article.publishedAt, article.publishedLabel);
  const carouselSlides = useMemo(() => buildArticleCarouselSlides(article), [article]);

  const effectiveWhyImportant = getPersonalizedWhyImportant({
    article,
    baseWhyImportant: article.whyImportant ?? enhancement.whyImportant,
    selectedTopicIds,
    scores: userScores,
  });

  const [scrollPct, setScrollPct] = useState(0);
  const [menuOpen, setMenuOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [reportNote, setReportNote] = useState('');
  const [reportSubmitted, setReportSubmitted] = useState(false);

  const [streakBadge, setStreakBadge] = useState<{ label: string } | null>(null);
  const [pollReacted, setPollReacted] = useState(false);
  const completedReportedRef = useRef(false);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
    setMenuOpen(false);
    setReportOpen(false);
    setReportNote('');
    setReportSubmitted(false);
    setStreakBadge(null);
    setPollReacted(false);
    completedReportedRef.current = false;
  }, [article.id]);

  // Close overflow menu on outside click
  useEffect(() => {
    if (!menuOpen) return;
    const onDocClick = () => setMenuOpen(false);
    window.addEventListener('click', onDocClick);
    return () => window.removeEventListener('click', onDocClick);
  }, [menuOpen]);

  // Scroll progress + end-of-article streak completion detection
  useEffect(() => {
    const onScroll = () => {
      const total = document.documentElement.scrollHeight - window.innerHeight;
      const pct = total <= 0 ? 100 : Math.min(100, Math.round((window.scrollY / total) * 100));
      setScrollPct(pct);
      onScrollProgressChange?.(article.id, pct);

      if (pct >= 90 && !completedReportedRef.current) {
        completedReportedRef.current = true;
        const result = onCompleteRead?.(article);
        if (result) {
          setStreakBadge({
            label: result.streakIncremented
              ? `+1 hari streak · ${result.currentStreak} hari berturut-turut`
              : `Artikel selesai · Streak ${result.currentStreak} hari terjaga`,
          });
        }
      }
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
    return () => window.removeEventListener('scroll', onScroll);
  }, [article, onScrollProgressChange, onCompleteRead]);

  // Dwell timer
  useEffect(() => {
    let elapsed = 0;
    const interval = setInterval(() => {
      elapsed += 1;
      if (elapsed % 10 === 0) {
        onDwellTick(article);
      }
    }, 1000);
    return () => clearInterval(interval);
  }, [article, onDwellTick]);

  const handleDecreaseFont = () => {
    if (fontSizeStep === 'lg') onChangeFontSize('md');
    else if (fontSizeStep === 'md') onChangeFontSize('sm');
  };

  const handleIncreaseFont = () => {
    if (fontSizeStep === 'sm') onChangeFontSize('md');
    else if (fontSizeStep === 'md') onChangeFontSize('lg');
  };

  const handleReportSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = reportNote.trim();
    if (trimmed.length < 5) return;
    onReportMistake?.(article, trimmed);
    setReportSubmitted(true);
    window.setTimeout(() => {
      setReportOpen(false);
      setReportNote('');
      setReportSubmitted(false);
    }, 1500);
  };

  const displayLikes = article.initialLikes + (isLiked ? 1 : 0);
  const top3Related = useMemo(() => relatedArticles.slice(0, 3), [relatedArticles]);
  const audioLabelDuration = formatAudioDuration(article.readMinutes);

  return (
    <div
      className={`min-h-screen pb-28 ${
        sensitive ? 'bg-[#F2F3F7] dark:bg-[#101118]' : 'bg-paham-canvas'
      } text-[#12101A] dark:text-[#F8F7FB]`}
    >
      {/* 1. Sticky Header: Thin Progress Bar on Top + Solid/Strong-Blur Background (no 0% label) */}
      <header className="sticky top-0 z-30 bg-[#E6E9FB]/95 dark:bg-[#120D1B]/95 backdrop-blur-xl border-b border-[#231535]/10 dark:border-white/[0.08]">
        <div
          className="h-[3px] w-full bg-[#231535]/10 dark:bg-white/10"
          role="progressbar"
          aria-valuenow={scrollPct}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label="Progres membaca artikel"
        >
          <div
            className={`h-full transition-[width] duration-150 ${
              sensitive
                ? 'bg-[#686C80] dark:bg-[#A6AAB8]'
                : 'bg-gradient-to-r from-[#231535] via-[#8F65E8] to-[#FFBC2B] dark:from-[#C8B6FF] dark:via-[#F9C6EE] dark:to-[#FFBC2B]'
            }`}
            style={{ width: `${scrollPct}%` }}
          />
        </div>

        <div className="max-w-[740px] mx-auto px-4 h-[52px] flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-2 text-sm font-display font-semibold text-[#1A1226] dark:text-[#F8F7FB] hover:opacity-80 cursor-pointer min-h-[44px] pr-2"
          >
            <span className="w-8 h-8 rounded-full paham-icon-circle flex items-center justify-center">
              <ArrowLeft className="w-4 h-4" />
            </span>
            <span>Kembali</span>
          </button>

          <span className="text-[13px] font-semibold text-[#433A59] dark:text-[#D4CEE3] truncate">
            {article.editorialCategory || article.category}
          </span>

          {/* Menu ⋯ (Font Size A-/A+ & Laporkan kesalahan) */}
          <div className="relative" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              onClick={() => setMenuOpen((o) => !o)}
              aria-label="Pengaturan baca dan menu artikel"
              aria-expanded={menuOpen}
              className="w-11 h-11 rounded-full paham-icon-circle flex items-center justify-center cursor-pointer"
            >
              <MoreHorizontal className="w-5 h-5" aria-hidden="true" />
            </button>

            <AnimatePresence>
              {menuOpen && (
                <motion.div
                  initial={{ opacity: 0, scale: 0.94, y: -4 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.94, y: -4 }}
                  transition={{ duration: 0.16 }}
                  className="absolute right-0 top-12 z-40 w-64 rounded-[20px] bg-white dark:bg-[#1D1727] border border-[#12101A]/10 dark:border-white/12 shadow-[0_16px_36px_rgba(0,0,0,0.3)] p-2.5 space-y-2 text-[13px]"
                >
                  <div className="px-2 py-1 space-y-2">
                    <p className="font-semibold text-[#433A59] dark:text-[#D4CEE3]">
                      Ukuran Huruf
                    </p>
                    <div
                      className="grid grid-cols-2 gap-2"
                      role="group"
                      aria-label="Pengaturan ukuran huruf"
                    >
                      <button
                        type="button"
                        onClick={handleDecreaseFont}
                        disabled={fontSizeStep === 'sm'}
                        className="min-h-[44px] rounded-full bg-[#EFEDF7] dark:bg-white/10 font-semibold text-[#12101A] dark:text-[#F8F7FB] disabled:opacity-35 cursor-pointer"
                      >
                        A- Kecilkan
                      </button>
                      <button
                        type="button"
                        onClick={handleIncreaseFont}
                        disabled={fontSizeStep === 'lg'}
                        className="min-h-[44px] rounded-full bg-[#EFEDF7] dark:bg-white/10 font-semibold text-[#12101A] dark:text-[#F8F7FB] disabled:opacity-35 cursor-pointer"
                      >
                        A+ Besarkan
                      </button>
                    </div>
                  </div>

                  <div className="border-t border-[#12101A]/8 dark:border-white/10 pt-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setMenuOpen(false);
                        setReportOpen(true);
                      }}
                      className="w-full min-h-[44px] px-3 py-2.5 rounded-[12px] flex items-center gap-2 text-left font-semibold text-[#12101A] dark:text-[#F8F7FB] hover:bg-[#EFEDF7] dark:hover:bg-white/10 cursor-pointer"
                    >
                      <Flag className="w-4 h-4 text-rose-500" aria-hidden="true" />
                      <span>Laporkan kesalahan</span>
                    </button>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      </header>

      {/* Main Article Surface: clean card without thick yellow frame so 16:9 hero + title + first paragraph appear above the fold */}
      <article className="max-w-[740px] mx-auto px-3 sm:px-5 pt-3 sm:pt-5 space-y-4">
        <div className="paham-card p-3.5 sm:p-6 space-y-3.5">
          {/* 2. Interactive 3-Slide Carousel Hero */}
          <figure className="rounded-[18px] overflow-hidden">
            <IgCarouselDeck
              articleId={article.id}
              slides={carouselSlides}
              cover={article.cover}
              poll={article.poll}
              contentKind={isEdukasi ? 'edukasi' : 'berita'}
              fallbackImageUrl={article.imageUrl}
              imageAlt={article.imageAlt}
              category={article.category}
              editorialCategory={article.editorialCategory}
              sourceName={shortSourceName}
              sensitive={sensitive}
              dataSaverMode={dataSaverMode}
              priority
              variant="detail"
              onReadMore={() => {
                document
                  .getElementById('article-body-start')
                  ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
              }}
            />
          </figure>

          {/* 3. Compact Metadata Line (>=13px) */}
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5 text-[13px] text-[#433A59] dark:text-[#D4CEE3]">
            {article.isPollOfTheDay && (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#FFC83B] text-[#1A1226] text-[13px] font-bold">
                <Flame className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Poll Hari Ini</span>
              </span>
            )}
            <CategoryChip
              category={article.category}
              label={article.editorialCategory}
              neutral={sensitive}
              size="sm"
            />
            <span aria-hidden="true">·</span>
            <span className="font-medium tabular-nums">{article.readMinutes} mnt baca</span>
            <span aria-hidden="true">·</span>
            <span className="font-semibold text-[#1A1226] dark:text-[#F8F7FB]">
              {shortSourceName}
            </span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">{relativePublished}</span>
          </div>

          {/* 4. Title (24–28px bold) */}
          <h1 className="font-display text-[24px] sm:text-[28px] font-bold leading-[1.22] tracking-tight text-[#1A1226] dark:text-[#F8F7FB]">
            {stripHtmlAndRawUrls(article.title)}
          </h1>

          {/* 5. Honest AI Transparency & Conditional "Dicek redaksi" */}
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[13px] font-medium text-[#433A59] dark:text-[#D4CEE3]">
            {isEdukasi ? (
              <span>Edukasi Kurioz · Disusun AI</span>
            ) : safePostUrl ? (
              <a
                href={safePostUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 underline underline-offset-2 decoration-[#231535]/25 dark:decoration-white/25 hover:text-[#1A1226] dark:hover:text-white"
              >
                <span>Diringkas AI dari {shortSourceName}</span>
                <ExternalLink className="w-3 h-3 shrink-0 opacity-70" />
              </a>
            ) : (
              <span>Diringkas AI dari {shortSourceName}</span>
            )}
            {safeFactCheckUrl && (
              <>
                <span aria-hidden="true">·</span>
                <a
                  href={safeFactCheckUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-semibold text-[#115950] dark:text-[#BCEFE4] hover:underline underline-offset-2"
                >
                  <span>Referensi: {factCheckLabel}</span>
                  <ExternalLink className="w-3 h-3 shrink-0 opacity-75" />
                </a>
              </>
            )}
            {article.adminReviewed === true && (
              <>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1 text-[#115950] dark:text-[#BCEFE4] font-semibold">
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  <span>Dicek redaksi</span>
                </span>
              </>
            )}
          </div>

          {/* 6. First Paragraph right above the fold */}
          {article.paragraphs.length > 0 && (
            <div
              id="article-body-start"
              className={`scroll-mt-20 text-[#1E1A2B] dark:text-[#ECE8F7] max-w-[65ch] ${FONT_SIZE_CLASS[fontSizeStep]}`}
            >
              <p>{renderParagraphWithHighlightedFigures(article.paragraphs[0])}</p>
            </div>
          )}

          {/* 7. Mini Player "🎧 Dengarkan" — sticky cleanly BELOW the z-30 header while playing */}
          <div
            className={
              isAudioActive
                ? 'sticky top-[60px] z-10 py-1 bg-white/95 dark:bg-[#191422]/95 backdrop-blur-md rounded-[20px] shadow-[0_8px_20px_rgba(35,21,53,0.16)]'
                : ''
            }
          >
            <div className="paham-glass-row px-3.5 py-2.5 space-y-2">
              <div className="flex items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => onListenArticle(article)}
                  className="flex items-center gap-3 text-left min-w-0 flex-1 cursor-pointer"
                >
                  <span className="w-9 h-9 rounded-full bg-[#231535] dark:bg-white text-white dark:text-[#1A1226] flex items-center justify-center shrink-0">
                    {isAudioActive ? (
                      <Pause className="w-4 h-4 fill-current" />
                    ) : (
                      <Play className="w-4 h-4 fill-current ml-0.5" />
                    )}
                  </span>
                  <div className="min-w-0">
                    <p className="text-[14px] font-semibold text-[#1A1226] dark:text-[#F8F7FB] flex items-center gap-1.5 truncate">
                      <Headphones className="w-4 h-4 text-[#4A3299] dark:text-[#C8B6FF] shrink-0" aria-hidden="true" />
                      <span>
                        {isAudioActive
                          ? 'Sedang mendengarkan artikel...'
                          : `Dengarkan (${audioLabelDuration})`}
                      </span>
                    </p>
                    <p className="text-[13px] text-[#433A59] dark:text-[#C5BFD6]">
                      {isAudioActive
                        ? 'Pemutar aktif di bawah header saat menggulir'
                        : 'Versi audio ringkas 1–2 menit'}
                    </p>
                  </div>
                </button>

                {isAudioActive && onCycleAudioSpeed && (
                  <button
                    type="button"
                    onClick={onCycleAudioSpeed}
                    className="min-h-[44px] min-w-[44px] px-3 rounded-full paham-icon-circle text-[13px] font-semibold tabular-nums shrink-0 cursor-pointer"
                  >
                    {audioRate}x
                  </button>
                )}
              </div>

              {isAudioActive && (
                <div className="h-1.5 w-full rounded-full bg-[#231535]/10 dark:bg-white/10 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-[#FFC83B] transition-[width] duration-300"
                    style={{ width: `${Math.max(6, audioProgressPct)}%` }}
                  />
                </div>
              )}
            </div>
          </div>

          {/* 8. Box: "Kenapa ini penting buat kamu?" with Lucide Lightbulb */}
          <section
            aria-label="Kenapa ini penting buat kamu"
            className={`rounded-[18px] p-4 border space-y-1.5 ${
              sensitive
                ? 'bg-[#EFEEF4] dark:bg-white/[0.045] border-[#231535]/10 dark:border-white/10'
                : 'bg-[#F3F1FA] dark:bg-white/[0.06] border-[#231535]/8 dark:border-white/[0.09]'
            }`}
          >
            <p className="text-[14px] font-semibold text-[#1A1226] dark:text-[#F8F7FB] flex items-center gap-2">
              <Lightbulb className="w-4 h-4 text-[#946000] dark:text-[#FFC83B] shrink-0" aria-hidden="true" />
              <span>Kenapa ini penting buat kamu?</span>
            </p>
            <p className="text-[15px] text-[#231B33] dark:text-[#E2DDF0] leading-relaxed">
              {stripHtmlAndRawUrls(effectiveWhyImportant)}
            </p>
          </section>

          {/* 9. Remaining Simplified Article Body (17px default, line-height 1.65, max 65ch) */}
          {article.paragraphs.length > 1 && (
            <div
              className={`space-y-4 text-[#1E1A2B] dark:text-[#ECE8F7] max-w-[65ch] ${FONT_SIZE_CLASS[fontSizeStep]}`}
            >
              {article.paragraphs.slice(1).map((para, offsetIdx) => {
                const idx = offsetIdx + 1;
                const parsed = isSubheadingLine(para);
                if (parsed.isSubheading) {
                  return (
                    <h2
                      key={idx}
                      className="pt-2 font-display text-[19px] font-semibold text-[#1A1226] dark:text-[#F8F7FB] leading-snug"
                    >
                      {parsed.clean}
                    </h2>
                  );
                }
                return (
                  <p key={idx}>{renderParagraphWithHighlightedFigures(parsed.clean)}</p>
                );
              })}
            </div>
          )}

          {/* End-of-Article "+1 hari streak" Micro-Animation */}
          <AnimatePresence>
            {streakBadge && (
              <motion.div
                initial={{ opacity: 0, y: 10, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
                className="rounded-[18px] bg-[#BCEFE4] text-[#1A1226] px-4 py-3 flex items-center gap-2.5 text-xs font-semibold"
              >
                <Flame className="w-4 h-4 shrink-0" />
                <span>{streakBadge.label}</span>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* 9. Synced Poll */}
        <section className="paham-card p-5 space-y-2.5">
          <NewsPollBox
            poll={article.poll}
            selectedOptionId={selectedPollOptionId}
            voteMeta={pollVoteMeta}
            liveCounts={pollLiveCounts}
            pollSegments={pollSegments}
            isSensitive={sensitive}
            isClosed={isPollClosed}
            variant="full"
            onVote={(optionId, meta) => {
              setPollReacted(true);
              onVotePoll(article, optionId, meta);
            }}
            onOpenFullResults={onOpenPollResults ? () => onOpenPollResults(article) : undefined}
            onSharePoll={onSharePoll ? () => onSharePoll(article) : undefined}
          />
          {pollReacted && selectedPollOptionId && (
            <motion.p
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              className="text-xs font-semibold text-[#115950] dark:text-[#BCEFE4] flex items-center gap-1.5 px-1"
            >
              <Check className="w-3.5 h-3.5" />
              <span>Terima kasih sudah ikut bersuara!</span>
            </motion.p>
          )}
        </section>

        {/* Reader-facing AI features ("Tanya AI" & "Sederhanakan") temporarily disabled to conserve AI quota */}

        {/* 12. Timeline "Sebelumnya terjadi apa" */}
        {enhancement.timelineSteps && enhancement.timelineSteps.length > 0 && (
          <section className="paham-card p-5 space-y-4">
            <h2 className="font-display text-base font-semibold text-[#12101A] dark:text-[#F8F7FB] inline-flex items-center gap-2">
              <Clock className="w-4 h-4 text-[#C4CEFF]" />
              <span>Sebelumnya terjadi apa</span>
            </h2>
            <ol className="space-y-4">
              {enhancement.timelineSteps.map((step, idx) => (
                <li key={idx} className="flex items-start gap-3.5">
                  <div className="flex flex-col items-center pt-1.5 shrink-0">
                    <span
                      className={`w-2.5 h-2.5 rounded-full ${
                        sensitive ? 'bg-[#7A7E8F]' : catTheme.dotColor
                      }`}
                    />
                    {idx < enhancement.timelineSteps!.length - 1 && (
                      <span className="w-px h-9 bg-[#12101A]/15 dark:bg-white/15 mt-1" />
                    )}
                  </div>
                  <div className="space-y-1">
                    <p className="text-xs font-semibold text-[#7B7591] dark:text-[#A49EB5]">
                      {step.dateLabel}
                    </p>
                    <p className="text-sm font-semibold text-[#12101A] dark:text-[#F8F7FB]">
                      {step.title}
                    </p>
                    <p className="text-sm text-[#56516B] dark:text-[#B4AEC4] leading-relaxed">
                      {step.detail}
                    </p>
                  </div>
                </li>
              ))}
            </ol>
          </section>
        )}

        {/* 13. Original Source & Transparency Card */}
        <section className="paham-card p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <p className="font-display text-xs font-semibold text-[#4A4362] dark:text-[#C2BCD6]">
              Sumber &amp; Transparansi
            </p>
            <p className="text-sm font-semibold text-[#1A1226] dark:text-[#F8F7FB] mt-0.5">
              {isEdukasi ? 'Edukasi Kurioz · Disusun AI' : `Diringkas AI dari ${shortSourceName}`}
            </p>
            <p className="text-xs text-[#4A4362] dark:text-[#C2BCD6] mt-0.5">
              Terbit {relativePublished}
              {article.adminReviewed === true ? ' · Dicek redaksi Kurioz' : ''}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {safePostUrl && !isEdukasi && (
              <a
                href={safePostUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-full bg-[#231535] dark:bg-[#FFBC2B] text-white dark:text-[#1A1226] text-xs font-semibold hover:opacity-90 transition-opacity whitespace-nowrap min-h-[44px]"
              >
                <span>Baca di {shortSourceName}</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            )}
            {safeFactCheckUrl && (
              <a
                href={safeFactCheckUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-full bg-[#DEF6EF] dark:bg-[#BCEFE4]/15 text-[#0D4A3B] dark:text-[#BCEFE4] border border-[#0D4A3B]/15 dark:border-[#BCEFE4]/25 text-xs font-semibold hover:opacity-90 transition-opacity whitespace-nowrap min-h-[44px]"
              >
                <span>Referensi: {factCheckLabel}</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            )}
          </div>
        </section>

        {/* 14. "Baca juga": 3 Related Articles */}
        {top3Related.length > 0 && (
          <section className="space-y-3 pt-1">
            <h2 className="font-display text-[19px] font-semibold text-[#1A1226] dark:text-[#F8F7FB] px-1">
              Baca juga
            </h2>
            <div className="flex gap-3 overflow-x-auto pb-2 snap-x snap-mandatory -mx-1 px-1 no-scrollbar">
              {top3Related.map((rel) => {
                const relShort = getShortSourceName(rel.sourceName, rel.shortName, rel.sourceUrl);
                return (
                  <motion.button
                    key={rel.id}
                    type="button"
                    whileTap={{ scale: 0.97 }}
                    onClick={() => onSelectArticle(rel)}
                    className="snap-start shrink-0 w-[240px] sm:w-[224px] paham-card p-3 text-left flex flex-col gap-2.5 group cursor-pointer"
                  >
                    <div className="w-full aspect-video rounded-[14px] overflow-hidden bg-[#EFEDF7] dark:bg-white/[0.06]">
                      <ArticleImage
                        src={rel.imageUrl}
                        alt={rel.imageAlt}
                        category={rel.category}
                        dataSaverMode={dataSaverMode}
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="space-y-1 min-w-0">
                      <CategoryChip category={rel.category} neutral={isSensitiveArticle(rel)} size="sm" />
                      <p className="font-display text-sm font-semibold text-[#1A1226] dark:text-[#F8F7FB] leading-snug">
                        {rel.title}
                      </p>
                  <p className="text-[13px] tabular-nums text-[#433A59] dark:text-[#C5BFD6]">
                        {rel.readMinutes} mnt baca · {relShort}
                      </p>
                    </div>
                  </motion.button>
                );
              })}
            </div>
          </section>
        )}
      </article>

      {/* Modern Rounded Docked Bottom Action Bar (flush to bottom) */}
      <div className="fixed bottom-0 left-0 right-0 z-30 rounded-t-[26px] bg-white/95 dark:bg-[#120D1B]/95 backdrop-blur-xl border-t border-[#231535]/10 dark:border-white/[0.09] shadow-[0_-10px_30px_rgba(35,21,53,0.08)] dark:shadow-[0_-12px_34px_rgba(0,0,0,0.5)] pb-safe">
        <div className="max-w-[680px] mx-auto px-3 pt-2 pb-1.5 flex items-center justify-between gap-2">
          <motion.button
            type="button"
            whileTap={{ scale: 0.94 }}
            onClick={() => onToggleLike(article)}
            className={`flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-2xl text-[13px] font-semibold transition-colors cursor-pointer min-h-[44px] ${
              isLiked
                ? 'bg-[#231535] dark:bg-[#FFC83B]/15 text-[#F9C6EE] dark:text-[#FFC83B]'
                : 'text-[#231535] dark:text-[#DDD8EB] hover:bg-[#231535]/6 dark:hover:bg-white/8'
            }`}
          >
            <Heart className={`w-4 h-4 ${isLiked ? 'fill-current' : ''}`} aria-hidden="true" />
            <span className="tabular-nums">Suka ({displayLikes})</span>
          </motion.button>

          <motion.button
            type="button"
            whileTap={{ scale: 0.94 }}
            onClick={() => onOpenShare(article)}
            className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-2xl text-[13px] font-semibold text-[#231535] dark:text-[#DDD8EB] hover:bg-[#231535]/6 dark:hover:bg-white/8 cursor-pointer min-h-[44px]"
          >
            <Send className="w-4 h-4" aria-hidden="true" />
            <span>Bagikan</span>
          </motion.button>

          <motion.button
            type="button"
            whileTap={{ scale: 0.94 }}
            onClick={() => onToggleSave(article)}
            className={`flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-2xl text-[13px] font-semibold transition-colors cursor-pointer min-h-[44px] ${
              isSaved
                ? 'bg-[#231535] dark:bg-[#FFC83B]/15 text-[#FFC83B]'
                : 'text-[#231535] dark:text-[#DDD8EB] hover:bg-[#231535]/6 dark:hover:bg-white/8'
            }`}
          >
            <Bookmark className={`w-4 h-4 ${isSaved ? 'fill-current' : ''}`} aria-hidden="true" />
            <span>{isSaved ? 'Tersimpan' : 'Simpan'}</span>
          </motion.button>
        </div>
      </div>

      {/* Inline "Laporkan kesalahan" Modal */}
      <AnimatePresence>
        {reportOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-[#0B090F]/70 backdrop-blur-xs flex items-end sm:items-center justify-center sm:p-4"
            role="dialog"
            aria-modal="true"
            aria-label="Laporkan kesalahan artikel"
            onClick={() => setReportOpen(false)}
          >
            <motion.div
              initial={{ y: 24, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 24, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full sm:max-w-md rounded-t-[28px] sm:rounded-[28px] bg-white dark:bg-[#191422] p-5 space-y-4 border border-[#12101A]/10 dark:border-white/10 shadow-2xl pb-safe"
            >
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-display text-[17px] font-bold text-[#12101A] dark:text-[#F8F7FB]">
                  Laporkan Kesalahan
                </h3>
                <button
                  type="button"
                  onClick={() => setReportOpen(false)}
                  aria-label="Tutup form laporan"
                  className="w-11 h-11 rounded-full paham-icon-circle flex items-center justify-center cursor-pointer"
                >
                  <X className="w-5 h-5" aria-hidden="true" />
                </button>
              </div>

              {reportSubmitted ? (
                <div className="rounded-[18px] bg-[#BCEFE4] p-4 text-xs font-semibold text-[#1A1226] flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>Terima kasih! Laporanmu sudah diteruskan ke tim redaksi Kurioz.</span>
                </div>
              ) : (
                <form onSubmit={handleReportSubmit} className="space-y-3">
                  <p className="text-xs text-[#56516B] dark:text-[#B4AEC4] leading-relaxed">
                    Temukan angka keliru, salah kutip, atau kalimat yang kurang akurat? Ceritakan singkat di bawah.
                  </p>
                  <textarea
                    rows={3}
                    required
                    minLength={5}
                    maxLength={400}
                    value={reportNote}
                    onChange={(e) => setReportNote(e.target.value)}
                    placeholder="Contoh: Angka inflasi di paragraf 2 seharusnya 2,8%, bukan 3,8%..."
                    className="w-full rounded-[16px] border border-[#12101A]/12 dark:border-white/12 bg-[#F3F1FA] dark:bg-white/[0.06] p-3 text-sm text-[#12101A] dark:text-[#F8F7FB] focus:outline-none focus:ring-2 focus:ring-[#C4CEFF]"
                  />
                  <PrimaryPillButton
                    type="submit"
                    fullWidth
                    disabled={reportNote.trim().length < 5}
                  >
                    <span>Kirim Laporan ke Redaksi</span>
                  </PrimaryPillButton>
                </form>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
