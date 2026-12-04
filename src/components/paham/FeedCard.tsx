import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AnimatePresence,
  motion,
} from 'motion/react';
import {
  Heart,
  Bookmark,
  Send,
  ThumbsDown,
  ExternalLink,
  Info,
  Volume2,
  MoreHorizontal,
  Flame,
  TrendingUp,
} from 'lucide-react';
import type { CoreCategory, CuratedArticle } from '../../data/curatedArticles';
import { formatRelativeTimeId, getArticleSlug, getShortSourceName } from '../../lib/articleMeta';
import { buildArticleCarouselSlides } from '../../lib/carouselSlides';
import {
  deriveMediaNameFromUrl,
  sanitizeExternalHttpUrl,
  stripHtmlAndRawUrls,
} from '../../lib/categoryIllustrations';
import { I18N } from '../../lib/i18n';
import { triggerHapticLight } from '../../lib/haptics';
import type { FeedBucket, VotedPollMeta } from '../../lib/personalization';
import type { PollPositionVariant } from '../../lib/analytics';
import { IgCarouselDeck } from './IgCarouselDeck';
import { NewsPollBox, type PollSegmentsData } from './NewsPollBox';
import { CATEGORY_THEME, isSensitiveArticle } from './design/designTokens';
import { ActionParticleBurst, CategoryChip } from './design/UiPrimitives';

interface FeedCardProps {
  article: CuratedArticle;
  bucket?: FeedBucket;
  reasonText?: string;
  isCrossTopicPopular?: boolean;
  categoryScore?: number;
  selectedTopicIds?: string[];
  userScores?: Record<CoreCategory, number>;
  pollPosition?: PollPositionVariant;
  isLiked: boolean;
  isSaved: boolean;
  isRead: boolean;
  isAudioActive?: boolean;
  dataSaverMode: boolean;
  selectedPollOptionId?: string;
  pollVoteMeta?: VotedPollMeta;
  pollLiveCounts?: Record<string, number>;
  pollSegments?: PollSegmentsData;
  isPollClosed?: boolean;
  onToggleLike: (article: CuratedArticle) => void;
  onToggleSave: (article: CuratedArticle) => void;
  onOpenShare: (article: CuratedArticle) => void;
  onLessInterested: (article: CuratedArticle) => void;
  onReadFull: (article: CuratedArticle) => void;
  onVotePoll: (
    article: CuratedArticle,
    optionId: string,
    meta?: { elapsedSinceViewMs: number; isUndoChange: boolean }
  ) => void;
  onOpenPollResults?: (article: CuratedArticle) => void;
  onSharePoll?: (article: CuratedArticle) => void;
  onListenArticle: (article: CuratedArticle) => void;
  onWhyThisOpened?: (articleId: string) => void;
  onCardViewed?: (articleId: string) => void;
}

export function FeedCard({
  article,
  bucket,
  reasonText,
  isCrossTopicPopular = false,
  categoryScore,
  pollPosition = 'A',
  isLiked,
  isSaved,
  isAudioActive = false,
  dataSaverMode,
  selectedPollOptionId,
  pollVoteMeta,
  pollLiveCounts,
  pollSegments,
  isPollClosed = false,
  onToggleLike,
  onToggleSave,
  onOpenShare,
  onLessInterested,
  onReadFull,
  onVotePoll,
  onOpenPollResults,
  onSharePoll,
  onListenArticle,
  onWhyThisOpened,
  onCardViewed,
}: FeedCardProps) {
  const carouselSlides = useMemo(
    () => buildArticleCarouselSlides(article),
    [article]
  );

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

  const [showHeartBurst, setShowHeartBurst] = useState(false);
  const [likePop, setLikePop] = useState(false);
  const [savePop, setSavePop] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [showWhyThis, setShowWhyThis] = useState(false);

  const viewedReportedRef = useRef(false);
  const cardTouchStart = useRef<{ x: number; y: number } | null>(null);
  const longPressTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Close overflow menu on outside click
  useEffect(() => {
    if (!menuOpen) return;
    const onDocClick = () => setMenuOpen(false);
    window.addEventListener('click', onDocClick);
    return () => window.removeEventListener('click', onDocClick);
  }, [menuOpen]);

  const handleLikeClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    triggerHapticLight();
    if (!isLiked) {
      setLikePop(true);
      setShowHeartBurst(true);
      window.setTimeout(() => setLikePop(false), 420);
      window.setTimeout(() => setShowHeartBurst(false), 580);
    }
    onToggleLike(article);
  };

  const handleSaveClick = (e?: React.MouseEvent) => {
    e?.stopPropagation();
    triggerHapticLight();
    if (!isSaved) {
      setSavePop(true);
      window.setTimeout(() => setSavePop(false), 420);
    }
    onToggleSave(article);
  };

  const clearLongPress = () => {
    if (longPressTimer.current) {
      clearTimeout(longPressTimer.current);
      longPressTimer.current = null;
    }
  };

  const handleCardTouchStart = (e: React.TouchEvent) => {
    const target = e.target as HTMLElement | null;
    if (target?.closest('[data-card-interactive="true"], button, a, input')) return;
    const touch = e.touches[0];
    cardTouchStart.current = { x: touch.clientX, y: touch.clientY };

    clearLongPress();
    longPressTimer.current = setTimeout(() => {
      onLessInterested(article);
      longPressTimer.current = null;
    }, 680);
  };

  const handleCardTouchMove = (e: React.TouchEvent) => {
    if (!cardTouchStart.current) return;
    const touch = e.touches[0];
    const dx = touch.clientX - cardTouchStart.current.x;
    const dy = touch.clientY - cardTouchStart.current.y;
    if (Math.abs(dx) > 12 || Math.abs(dy) > 12) {
      clearLongPress();
    }
  };

  const handleCardTouchEnd = () => {
    clearLongPress();
    cardTouchStart.current = null;
  };

  useEffect(() => {
    return () => clearLongPress();
  }, []);

  const handleCardClick = (e: React.MouseEvent) => {
    const target = e.target as HTMLElement | null;
    if (target?.closest('[data-card-interactive="true"]')) return;
    onReadFull(article);
  };

  // Max 2 concise sanitized bullets on card (K-01)
  const compactBullets = article.intinya
    .map((b) => stripHtmlAndRawUrls(b || ''))
    .filter(Boolean)
    .slice(0, 2);

  const cleanTitle = stripHtmlAndRawUrls(article.title);

  const intinyaBlock = (
    <ul className="space-y-1.5 text-[15px] sm:text-[16px] text-[#231B33] dark:text-[#E5E0F3] leading-[1.48]">
      {compactBullets.map((point, idx) => (
        <li key={idx} className="flex items-start gap-2.5">
          <span
            className={`w-1.5 h-1.5 rounded-full mt-[9px] shrink-0 ${
              sensitive ? 'bg-[#7A7E8F]' : catTheme.dotColor
            }`}
          />
          <span>{point}</span>
        </li>
      ))}
    </ul>
  );

  const pollBlock = (
    <NewsPollBox
      poll={article.poll}
      selectedOptionId={selectedPollOptionId}
      voteMeta={pollVoteMeta}
      liveCounts={pollLiveCounts}
      pollSegments={pollSegments}
      isSensitive={sensitive}
      isClosed={isPollClosed}
      variant="compact"
      onVote={(optionId, meta) => onVotePoll(article, optionId, meta)}
      onOpenFullResults={onOpenPollResults ? () => onOpenPollResults(article) : undefined}
      onSharePoll={onSharePoll ? () => onSharePoll(article) : undefined}
    />
  );

  return (
    <motion.article
      id={`feed-card-${article.id}`}
      initial={{ opacity: 0, y: 14 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.2 }}
      onViewportEnter={() => {
        if (!viewedReportedRef.current) {
          viewedReportedRef.current = true;
          onCardViewed?.(article.id);
        }
      }}
      transition={{ duration: 0.26, ease: [0.22, 1, 0.36, 1] }}
      onClick={handleCardClick}
      onTouchStart={handleCardTouchStart}
      onTouchMove={handleCardTouchMove}
      onTouchEnd={handleCardTouchEnd}
      onTouchCancel={clearLongPress}
      className={`group relative paham-card overflow-hidden transition-all hover:border-[#12101A]/15 dark:hover:border-white/20 cursor-pointer ${
        sensitive ? 'dark:bg-[#1B1C24]/95' : ''
      } ${
        article.isPollOfTheDay
          ? 'ring-2 ring-[#FFC83B]/75 dark:ring-[#FFC83B]/65'
          : ''
      }`}
    >
      {/* Card Inner Stack */}
      <div className="p-3.5 sm:p-4 space-y-3">
        {(article.isPollOfTheDay || isCrossTopicPopular) && (
          <div className="flex items-center justify-between gap-2">
            {article.isPollOfTheDay ? (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#FFC83B] text-[#1A1226] text-[13px] font-bold tracking-tight shadow-xs">
                <Flame className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>{I18N.feed.pollOfTheDayBadge}</span>
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#EEF0FC] dark:bg-white/10 text-[#3E3654] dark:text-[#E2DDF0] text-[13px] font-semibold">
                <TrendingUp className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>{I18N.feed.popularBadge}</span>
              </span>
            )}
            {article.isPollOfTheDay && (
              <span className="text-[13px] font-medium text-[#4E4668] dark:text-[#C5BFD6]">
                Dilema pilihan hari ini
              </span>
            )}
          </div>
        )}

        {/* 1. Carousel Deck */}
        <div className="relative" data-card-interactive="true">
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
            variant="card"
            articleHref={`/berita/${getArticleSlug(article)}`}
            onReadMore={() => onReadFull(article)}
          />

          {/* Heart feedback burst */}
          <AnimatePresence>
            {showHeartBurst && (
              <motion.div
                initial={{ opacity: 0, scale: 0.45 }}
                animate={{ opacity: 1, scale: 1.05 }}
                exit={{ opacity: 0, scale: 1.3 }}
                transition={{ type: 'spring', stiffness: 420, damping: 24 }}
                className="pointer-events-none absolute inset-0 flex items-center justify-center z-20"
              >
                <Heart className="w-16 h-16 text-white fill-[#F472B6] drop-shadow-xl" />
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* 2. Single-line Metadata (>=13px) + 44px Overflow Menu */}
        <div className="relative flex items-center justify-between gap-2 min-w-0">
          <div className="flex flex-nowrap items-center gap-1.5 text-[13px] text-[#433A59] dark:text-[#C8C2DA] min-w-0 overflow-hidden whitespace-nowrap">
            <CategoryChip
              category={article.category}
              label={article.editorialCategory}
              neutral={sensitive}
              size="sm"
            />
            <span aria-hidden="true" className="shrink-0">·</span>
            <span className="tabular-nums font-medium shrink-0">{article.readMinutes} mnt</span>
            <span aria-hidden="true" className="shrink-0">·</span>
            <span className="font-semibold text-[#231535] dark:text-[#ECE8F8] truncate">
              {shortSourceName}
            </span>
            <span aria-hidden="true" className="shrink-0">·</span>
            <span className="tabular-nums shrink-0">{relativePublished}</span>
          </div>

          <div className="relative shrink-0" data-card-interactive="true">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setMenuOpen((o) => !o);
              }}
              aria-label="Menu berita lainnya"
              aria-expanded={menuOpen}
              className="w-11 h-11 -mr-1.5 rounded-full flex items-center justify-center text-[#433A59] dark:text-[#D4CEE3] hover:bg-[#231535]/6 dark:hover:bg-white/10 hover:text-[#1A1226] dark:hover:text-white transition-colors cursor-pointer"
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
                  onClick={(e) => e.stopPropagation()}
                  className="absolute right-0 top-12 z-30 w-56 rounded-[18px] bg-white dark:bg-[#1D1727] border border-[#12101A]/10 dark:border-white/12 shadow-[0_14px_32px_rgba(0,0,0,0.28)] p-1.5 space-y-1 text-[14px]"
                >
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      const next = !showWhyThis;
                      setShowWhyThis(next);
                      if (next) onWhyThisOpened?.(article.id);
                    }}
                    className="w-full min-h-[44px] px-3 py-2 rounded-[12px] flex items-center gap-2.5 text-left font-medium text-[#12101A] dark:text-[#F8F7FB] hover:bg-[#EFEDF7] dark:hover:bg-white/10 cursor-pointer"
                  >
                    <Info className="w-4 h-4 text-[#4A3299] dark:text-[#C4CEFF] shrink-0" aria-hidden="true" />
                    <span>Kenapa saya melihat ini?</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      onLessInterested(article);
                    }}
                    className="w-full min-h-[44px] px-3 py-2 rounded-[12px] flex items-center gap-2.5 text-left font-medium text-[#12101A] dark:text-[#F8F7FB] hover:bg-[#EFEDF7] dark:hover:bg-white/10 cursor-pointer"
                  >
                    <ThumbsDown className="w-4 h-4 text-[#5E5775] dark:text-[#C5BFD6] shrink-0" aria-hidden="true" />
                    <span>Kurang tertarik</span>
                  </button>
                  {safePostUrl && !isEdukasi && (
                    <a
                      href={safePostUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => setMenuOpen(false)}
                      className="w-full min-h-[44px] px-3 py-2 rounded-[12px] flex items-center gap-2.5 text-left font-medium text-[#12101A] dark:text-[#F8F7FB] hover:bg-[#EFEDF7] dark:hover:bg-white/10"
                    >
                      <ExternalLink className="w-4 h-4 text-[#433A59] dark:text-[#C5BFD6] shrink-0" aria-hidden="true" />
                      <span>Baca di {shortSourceName}</span>
                    </a>
                  )}
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>

        {/* Inline Transparency Disclosure */}
        <AnimatePresence>
          {showWhyThis && (
            <motion.div
              data-card-interactive="true"
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="overflow-hidden"
            >
              <div className="rounded-[16px] bg-[#EFEDF7] dark:bg-white/[0.06] border border-[#231535]/8 dark:border-white/[0.08] p-3.5 text-[13px] text-[#3E3654] dark:text-[#D4CEE3] leading-relaxed">
                <p>
                  <strong className="text-[#1A1226] dark:text-[#F8F7FB]">
                    Kenapa muncul:{' '}
                  </strong>
                  {reasonText ? `${reasonText}. ` : 'Sedang ramai dibahas hari ini. '}
                  {typeof categoryScore === 'number' && (
                    <>
                      Skor topik {article.category}:{' '}
                      <span className="font-semibold tabular-nums">
                        {categoryScore > 0 ? `+${categoryScore}` : categoryScore}
                      </span>
                      .{' '}
                    </>
                  )}
                  {bucket === 'discovery'
                    ? 'Slot topik baru agar bacaanmu tetap beragam.'
                    : 'Diringkas otomatis dari media resmi.'}
                </p>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* 3. Full Untruncated Title (H2 — K-21) */}
        <h2 className="font-display text-[20px] sm:text-[22px] font-bold text-[#1A1226] dark:text-[#F8F7FB] leading-[1.26] tracking-tight">
          {cleanTitle}
        </h2>

        {/* Honest AI transparency + conditional "Dicek redaksi" (>=13px) */}
        <div
          data-card-interactive="true"
          onClick={(e) => e.stopPropagation()}
          className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-[#4E4668] dark:text-[#C5BFD6]"
        >
          {isEdukasi ? (
            <span>Edukasi Kurioz · Disusun AI</span>
          ) : safePostUrl ? (
            <a
              href={safePostUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 hover:text-[#231535] dark:hover:text-white underline underline-offset-2 decoration-[#231535]/25 dark:decoration-white/25"
            >
              <span>Diringkas AI dari {shortSourceName}</span>
              <ExternalLink className="w-3.5 h-3.5 shrink-0 opacity-75" aria-hidden="true" />
            </a>
          ) : (
            <span>Diringkas AI dari {shortSourceName}</span>
          )}
          {article.adminReviewed === true && (
            <>
              <span aria-hidden="true">·</span>
              <span className="font-semibold text-[#0E564C] dark:text-[#BCEFE4]">
                Dicek redaksi
              </span>
            </>
          )}
          {safeFactCheckUrl && (
            <>
              <span aria-hidden="true">·</span>
              <a
                href={safeFactCheckUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-medium text-[#0E564C] dark:text-[#BCEFE4] hover:underline underline-offset-2"
              >
                <span>Referensi: {factCheckLabel}</span>
                <ExternalLink className="w-3.5 h-3.5 shrink-0 opacity-75" aria-hidden="true" />
              </a>
            </>
          )}
        </div>

        {/* 4 & 5. A/B Test Position */}
        {pollPosition === 'B' ? (
          <>
            {pollBlock}
            {intinyaBlock}
          </>
        ) : (
          <>
            {intinyaBlock}
            {pollBlock}
          </>
        )}

        {/* 6. Icon-Only Action Bar: 44x44px touch targets with 8px gap (K-18) */}
        <div
          data-card-interactive="true"
          onClick={(e) => e.stopPropagation()}
          className="pt-2 flex items-center justify-between border-t border-[#12101A]/8 dark:border-white/[0.08]"
        >
          <div className="flex items-center gap-2">
            <motion.button
              type="button"
              whileTap={{ scale: 0.9 }}
              onClick={handleLikeClick}
              aria-label={isLiked ? 'Batalkan suka' : 'Sukai berita'}
              title={isLiked ? 'Batal suka' : 'Suka'}
              className={`relative w-11 h-11 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
                isLiked
                  ? 'text-[#B8206F] dark:text-[#F9C6EE] bg-[#FCE0F5] dark:bg-[#F9C6EE]/18'
                  : 'text-[#433A59] dark:text-[#D4CEE3] hover:bg-[#231535]/6 dark:hover:bg-white/10'
              }`}
            >
              <ActionParticleBurst active={likePop} color="#F9C6EE" />
              <motion.span
                animate={likePop ? { scale: [1, 1.32, 1] } : { scale: 1 }}
                transition={{ duration: 0.28 }}
              >
                <Heart className={`w-5 h-5 ${isLiked ? 'fill-current' : ''}`} aria-hidden="true" />
              </motion.span>
            </motion.button>

            <motion.button
              type="button"
              whileTap={{ scale: 0.9 }}
              onClick={(e) => {
                e.stopPropagation();
                onListenArticle(article);
              }}
              aria-label={isAudioActive ? 'Jeda mode dengar' : 'Dengarkan berita'}
              title={isAudioActive ? 'Sedang diputar' : 'Dengar'}
              className={`w-11 h-11 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
                isAudioActive
                  ? 'bg-[#E3E9FF] dark:bg-[#C8B6FF]/20 text-[#231535] dark:text-[#C8B6FF]'
                  : 'text-[#433A59] dark:text-[#D4CEE3] hover:bg-[#231535]/6 dark:hover:bg-white/10'
              }`}
            >
              <Volume2 className="w-5 h-5" aria-hidden="true" />
            </motion.button>

            <motion.button
              type="button"
              whileTap={{ scale: 0.9 }}
              onClick={(e) => {
                e.stopPropagation();
                onOpenShare(article);
              }}
              aria-label="Bagikan berita"
              title="Bagikan"
              className="w-11 h-11 rounded-full flex items-center justify-center text-[#433A59] dark:text-[#D4CEE3] hover:bg-[#231535]/6 dark:hover:bg-white/10 transition-colors cursor-pointer"
            >
              <Send className="w-5 h-5" aria-hidden="true" />
            </motion.button>
          </div>

          <motion.button
            type="button"
            whileTap={{ scale: 0.9 }}
            onClick={handleSaveClick}
            aria-label={isSaved ? 'Hapus dari tersimpan' : 'Simpan berita'}
            title={isSaved ? 'Tersimpan' : 'Simpan'}
            className={`relative w-11 h-11 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
              isSaved
                ? 'bg-[#FFF1BA] dark:bg-[#FFC83B]/20 text-[#6A4200] dark:text-[#FFC83B]'
                : 'text-[#433A59] dark:text-[#D4CEE3] hover:bg-[#231535]/6 dark:hover:bg-white/10'
            }`}
          >
            <ActionParticleBurst active={savePop} color="#FFBC2B" />
            <motion.span
              animate={savePop ? { scale: [1, 1.32, 1] } : { scale: 1 }}
              transition={{ duration: 0.28 }}
            >
              <Bookmark className={`w-5 h-5 ${isSaved ? 'fill-current' : ''}`} aria-hidden="true" />
            </motion.span>
          </motion.button>
        </div>
      </div>
    </motion.article>
  );
}
