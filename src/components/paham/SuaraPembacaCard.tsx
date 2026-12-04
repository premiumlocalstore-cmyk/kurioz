import { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import {
  BarChart3,
  BookOpen,
  Share2,
  ChevronLeft,
  ChevronRight,
  CalendarDays,
  Sunrise,
} from 'lucide-react';
import type { CuratedArticle } from '../../data/curatedArticles';
import {
  computePollDistribution,
  generateDataHeadline,
  POLL_DISCLAIMER,
} from '../../lib/pollIntegrity';
import { isSensitiveArticle } from './design/designTokens';
import { CategoryChip, PastelArrowBadge } from './design/UiPrimitives';

interface SuaraPembacaCardProps {
  articles: CuratedArticle[];
  featuredPollArticleId: string | null;
  liveTallies: Record<string, Record<string, number>>;
  votedPolls: Record<string, string>;
  onOpenArticle: (article: CuratedArticle) => void;
  onSharePoll: (article: CuratedArticle) => void;
}

export function SuaraPembacaCard({
  articles,
  featuredPollArticleId,
  liveTallies,
  votedPolls,
  onOpenArticle,
  onSharePoll,
}: SuaraPembacaCardProps) {
  const isSunday = new Date().getDay() === 0;
  const [mode, setMode] = useState<'daily' | 'weekly'>(isSunday ? 'weekly' : 'daily');
  const [weeklyIdx, setWeeklyIdx] = useState(0);

  // Rank non-sensitive polls with >= 30 votes by total participation
  const rankedPolls = useMemo(() => {
    return articles
      .filter((a) => !isSensitiveArticle(a))
      .map((article) => {
        const dist = computePollDistribution({
          poll: article.poll,
          selectedOptionId: votedPolls[article.id],
          liveCounts: liveTallies[article.id],
          isSensitive: false,
        });
        return {
          article,
          dist,
          headline: generateDataHeadline(article, dist),
        };
      })
      .filter((item) => item.dist.hasEnoughVotes)
      .sort((a, b) => b.dist.totalVotes - a.dist.totalVotes);
  }, [articles, liveTallies, votedPolls]);

  const dailyItem = useMemo(() => {
    if (featuredPollArticleId) {
      const matched = rankedPolls.find((r) => r.article.id === featuredPollArticleId);
      if (matched) return matched;
    }
    return rankedPolls[0] ?? null;
  }, [featuredPollArticleId, rankedPolls]);

  const weeklyItems = useMemo(() => rankedPolls.slice(0, 5), [rankedPolls]);

  if (!dailyItem) return null;

  const activeItem =
    mode === 'daily'
      ? dailyItem
      : weeklyItems[Math.min(weeklyIdx, Math.max(0, weeklyItems.length - 1))] ?? dailyItem;

  const topOption = activeItem.dist.majorityOption;

  return (
    <motion.section
      initial={{ opacity: 0, y: 12 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.25 }}
      transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
      aria-label="Kartu Suara Pembaca"
      className="group relative overflow-hidden paham-card rounded-[24px] p-4 sm:p-5 space-y-3.5 border-2 border-[#FFBC2B]/80 dark:border-[#FFBC2B]/65"
    >
      {/* Top Header + Arrow */}
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="w-9 h-9 rounded-full bg-[#FFBC2B]/20 text-[#8C5500] dark:text-[#FFBC2B] flex items-center justify-center shrink-0">
            <BarChart3 className="w-4 h-4" />
          </span>
          <div className="min-w-0">
            <p className="font-display text-sm font-bold tracking-tight text-[#1A1226] dark:text-[#F8F7FB]">
              Suara Pembaca
            </p>
            <p className="text-[13px] font-medium text-[#4A4362] dark:text-[#C2BCD6]">
              {mode === 'daily'
                ? 'Sorotan polling pagi ini'
                : `Rekap Mingguan · #${weeklyIdx + 1} dari ${weeklyItems.length}`}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => onOpenArticle(activeItem.article)}
          aria-label="Buka artikel asal polling"
          className="cursor-pointer min-w-[44px] min-h-[44px] inline-flex items-center justify-center"
        >
          <PastelArrowBadge size="md" />
        </button>
      </div>

      {/* Mode Switcher Pills */}
      <div
        className="inline-flex p-1 rounded-full bg-[#F3F1FA] dark:bg-white/[0.06] border border-[#231535]/10 dark:border-white/10"
        role="tablist"
        aria-label="Mode Suara Pembaca"
      >
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'daily'}
          onClick={() => setMode('daily')}
          className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-[13px] font-semibold transition-colors cursor-pointer min-h-[44px] ${
            mode === 'daily'
              ? 'bg-[#231535] dark:bg-[#FFBC2B] text-white dark:text-[#1A1226]'
              : 'text-[#4A4362] dark:text-[#C2BCD6] hover:text-[#1A1226] dark:hover:text-white'
          }`}
        >
          <Sunrise className="w-4 h-4" aria-hidden="true" />
          <span>Pagi Ini</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'weekly'}
          onClick={() => setMode('weekly')}
          className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-[13px] font-semibold transition-colors cursor-pointer min-h-[44px] ${
            mode === 'weekly'
              ? 'bg-[#231535] dark:bg-[#FFBC2B] text-white dark:text-[#1A1226]'
              : 'text-[#4A4362] dark:text-[#C2BCD6] hover:text-[#1A1226] dark:hover:text-white'
          }`}
        >
          <CalendarDays className="w-4 h-4" aria-hidden="true" />
          <span>Rekap Minggu</span>
        </button>
      </div>

      {/* Big Amber Percentage Visual + Data-Driven Headline */}
      <div className="flex items-start gap-3.5">
        <div className="rounded-[18px] bg-[#FFF8E1] dark:bg-[#FFBC2B]/14 border border-[#FFBC2B]/65 px-3.5 py-2.5 text-center shrink-0">
          <p className="font-display text-[30px] font-bold leading-none tabular-nums text-[#8C5500] dark:text-[#FFBC2B]">
            {topOption?.pct ?? 0}%
          </p>
          <p className="text-[13px] font-semibold text-[#1A1226] dark:text-[#F8F7FB] mt-1 leading-tight">
            {topOption?.label}
          </p>
        </div>

        <div className="min-w-0 flex-1 space-y-1.5">
          <div className="flex items-center gap-2 flex-wrap">
            <CategoryChip category={activeItem.article.category} size="sm" />
            <span className="text-[13px] font-semibold tabular-nums text-[#4A4362] dark:text-[#C2BCD6]">
              {activeItem.dist.totalVotes.toLocaleString('id-ID')} suara
            </span>
          </div>
          <h2 className="font-display text-[17.5px] sm:text-[18.5px] font-bold text-[#1A1226] dark:text-[#F8F7FB] leading-snug">
            {activeItem.headline}
          </h2>
        </div>
      </div>

      {/* Bar Chart Panel with Amber Top Bar */}
      <div className="rounded-[18px] bg-[#F3F1FA] dark:bg-white/[0.045] border border-[#231535]/8 dark:border-white/[0.09] p-3.5 space-y-2.5">
        <p className="text-sm font-semibold text-[#1A1226] dark:text-[#F8F7FB] leading-snug">
          {activeItem.dist.effectivePoll.question}
        </p>
        <div className="space-y-2">
          {activeItem.dist.options.map((opt) => {
            const isTop = topOption?.id === opt.id;
            const isUserPick = votedPolls[activeItem.article.id] === opt.id;
            return (
              <div key={opt.id} className="space-y-1">
                <div className="flex items-center justify-between text-[13px] gap-2">
                  <span className="font-semibold text-[#1A1226] dark:text-[#F8F7FB] inline-flex items-center gap-1.5 flex-wrap">
                    <span>{opt.label}</span>
                    {isUserPick && (
                      <span className="px-2 py-0.5 rounded-full bg-[#231535] dark:bg-[#FFBC2B] text-[13px] font-semibold text-white dark:text-[#1A1226]">
                        Pilihanmu
                      </span>
                    )}
                  </span>
                  <span className="font-bold tabular-nums text-[#1A1226] dark:text-[#F8F7FB] shrink-0">
                    {opt.pct}%
                  </span>
                </div>
                <div className="h-2 w-full rounded-full bg-[#231535]/10 dark:bg-white/12 overflow-hidden">
                  <motion.div
                    initial={{ width: 0 }}
                    animate={{ width: `${opt.pct}%` }}
                    transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
                    className={`h-full rounded-full ${
                      isTop ? 'bg-[#FFBC2B]' : 'bg-[#231535]/30 dark:bg-white/30'
                    }`}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Weekly Carousel Controls */}
      {mode === 'weekly' && weeklyItems.length > 1 && (
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1">
            {weeklyItems.map((item, idx) => (
              <button
                key={item.article.id}
                type="button"
                onClick={() => setWeeklyIdx(idx)}
                aria-label={`Rekap poll ${idx + 1}`}
                className="w-6 h-6 inline-flex items-center justify-center cursor-pointer"
              >
                <span
                  className={`h-1.5 rounded-full transition-all ${
                    idx === weeklyIdx
                      ? 'w-5 bg-[#FFBC2B]'
                      : 'w-1.5 bg-[#231535]/25 dark:bg-white/25'
                  }`}
                />
              </button>
            ))}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={weeklyIdx === 0}
              onClick={() => setWeeklyIdx((i) => Math.max(0, i - 1))}
              aria-label="Poll mingguan sebelumnya"
              className="w-11 h-11 rounded-full paham-icon-circle flex items-center justify-center disabled:opacity-35 cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              disabled={weeklyIdx >= weeklyItems.length - 1}
              onClick={() => setWeeklyIdx((i) => Math.min(weeklyItems.length - 1, i + 1))}
              aria-label="Poll mingguan berikutnya"
              className="w-11 h-11 rounded-full paham-icon-circle flex items-center justify-center disabled:opacity-35 cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Actions: Source Article + Share Result + Honest Disclaimer */}
      <div className="space-y-2 pt-0.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => onOpenArticle(activeItem.article)}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full bg-[#F3F1FA] dark:bg-white/[0.08] hover:bg-[#E7E3F5] dark:hover:bg-white/[0.14] text-sm font-semibold text-[#1A1226] dark:text-[#F8F7FB] transition-colors cursor-pointer min-h-[44px]"
          >
            <BookOpen className="w-4 h-4" aria-hidden="true" />
            <span>Baca berita asal</span>
          </button>

          <button
            type="button"
            onClick={() => onSharePoll(activeItem.article)}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full bg-[#231535] dark:bg-[#FFBC2B] hover:opacity-90 text-sm font-semibold text-white dark:text-[#1A1226] transition-opacity cursor-pointer min-h-[44px]"
          >
            <Share2 className="w-4 h-4" aria-hidden="true" />
            <span>Bagikan hasil</span>
          </button>
        </div>

        <p className="text-[13px] text-[#4A4362] dark:text-[#C2BCD6] leading-snug">
          {POLL_DISCLAIMER}
        </p>
      </div>
    </motion.section>
  );
}
