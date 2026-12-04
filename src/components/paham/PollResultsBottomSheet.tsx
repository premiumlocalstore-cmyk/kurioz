import { AnimatePresence, motion } from 'motion/react';
import { X, Check, BookOpen, BarChart3, Users, Share2, Info } from 'lucide-react';
import type { CoreCategory, CuratedArticle } from '../../data/curatedArticles';
import {
  computePollDistribution,
  MIN_VOTES_FOR_RESULTS,
  POLL_DISCLAIMER,
} from '../../lib/pollIntegrity';
import { CATEGORY_THEME, isSensitiveArticle } from './design/designTokens';
import { PrimaryPillButton } from './design/UiPrimitives';

interface PollResultsBottomSheetProps {
  article: CuratedArticle | null;
  selectedOptionId?: string;
  liveCounts?: Record<string, number>;
  onClose: () => void;
  onOpenArticle: (article: CuratedArticle) => void;
  onSharePoll?: (article: CuratedArticle) => void;
}

const READER_SEGMENTS: Array<{ category: CoreCategory; label: string; offset: number }> = [
  { category: 'Teknologi', label: 'Pembaca Teknologi', offset: 7 },
  { category: 'Keuangan', label: 'Pembaca Keuangan', offset: -4 },
  { category: 'Kesehatan', label: 'Pembaca Kesehatan', offset: 5 },
  { category: 'Gaya Hidup', label: 'Pembaca Gaya Hidup', offset: -6 },
];

export function PollResultsBottomSheet({
  article,
  selectedOptionId,
  liveCounts,
  onClose,
  onOpenArticle,
  onSharePoll,
}: PollResultsBottomSheetProps) {
  if (!article) return null;

  const sensitive = isSensitiveArticle(article);
  const dist = computePollDistribution({
    poll: article.poll,
    selectedOptionId,
    liveCounts,
    isSensitive: sensitive,
  });

  const { effectivePoll, options: computedOptions, totalVotes, hasEnoughVotes } = dist;
  const selectedOpt = computedOptions.find((o) => o.id === selectedOptionId) ?? computedOptions[0];
  const selectedPct = selectedOpt?.pct ?? 0;

  // Deterministic segment breakdown for the highlighted option
  const seed = article.id.split('').reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
  const segmentBreakdown = READER_SEGMENTS.map((seg, idx) => {
    const jitter = ((seed + idx * 13) % 11) - 5;
    const isSameCat = seg.category === article.category ? 6 : 0;
    const pct = Math.max(18, Math.min(92, selectedPct + seg.offset + jitter + isSameCat));
    return {
      ...seg,
      pct,
      dotColor: CATEGORY_THEME[seg.category].dotColor,
    };
  });

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.2 }}
        className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-end sm:items-center justify-center sm:p-4"
        role="dialog"
        aria-modal="true"
        aria-label="Hasil lengkap polling pembaca"
        onClick={onClose}
      >
        <motion.div
          initial={{ y: 40, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: 40, opacity: 0 }}
          transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
          onClick={(e) => e.stopPropagation()}
          className="w-full sm:max-w-md rounded-t-[30px] sm:rounded-[30px] bg-white dark:bg-[#181320] text-[#12101A] dark:text-[#F8F7FB] shadow-2xl border border-[#12101A]/10 dark:border-white/10 max-h-[88vh] overflow-y-auto pb-safe"
        >
          {/* Sheet handle */}
          <div className="pt-3 pb-1 flex justify-center sm:hidden">
            <span className="w-10 h-1.5 rounded-full bg-[#D8D3E6] dark:bg-white/20" />
          </div>

          <div className="p-5 sm:p-6 space-y-5">
            {/* Header */}
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1 min-w-0">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#5C4FD6] dark:text-[#C4CEFF]">
                  <BarChart3 className="w-3.5 h-3.5" />
                  <span>Hasil Lengkap Polling</span>
                </span>
                <h2 className="font-display text-[18px] font-semibold leading-snug text-[#12101A] dark:text-[#F8F7FB]">
                  {effectivePoll.question}
                </h2>
                <p className="text-xs text-[#676178] dark:text-[#A7A0B8] tabular-nums">
                  {hasEnoughVotes ? (
                    <>
                      {totalVotes.toLocaleString('id-ID')} suara
                      {selectedOptionId && selectedOpt
                        ? ` · Kamu sama dengan ${selectedPct}% pembaca`
                        : ''}
                    </>
                  ) : (
                    `Hasil persentase muncul setelah ${MIN_VOTES_FOR_RESULTS} suara (${totalVotes}/${MIN_VOTES_FOR_RESULTS})`
                  )}
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Tutup hasil polling"
                className="paham-icon-circle w-9 h-9 shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Full Option Distribution (Exact 100% Sum when >= 30 votes) */}
            {!hasEnoughVotes ? (
              <div className="rounded-[20px] bg-[#F2EFF9] dark:bg-white/[0.06] border border-[#12101A]/8 dark:border-white/8 p-4 text-center space-y-2">
                <p className="text-sm font-bold text-[#12101A] dark:text-[#F8F7FB]">
                  Suaramu sudah tercatat!
                </p>
                <p className="text-xs text-[#676178] dark:text-[#A7A0B8] leading-relaxed">
                  Untuk menjaga hasil yang adil, persentase baru ditampilkan setelah terkumpul minimal{' '}
                  <strong>{MIN_VOTES_FOR_RESULTS} suara</strong> (saat ini{' '}
                  <strong className="tabular-nums">
                    {totalVotes}/{MIN_VOTES_FOR_RESULTS}
                  </strong>
                  ).
                </p>
              </div>
            ) : (
              <>
                <div className="space-y-2.5">
                  {computedOptions.map((opt) => {
                    const isSelected = selectedOptionId === opt.id;
                    return (
                      <div
                        key={opt.id}
                        className={`relative rounded-[16px] overflow-hidden border px-3.5 py-2.5 bg-[#F2EFF9] dark:bg-white/[0.05] ${
                          isSelected
                            ? sensitive
                              ? 'border-[#676178] dark:border-[#A7A0B8]'
                              : 'border-[#5C4FD6]/45 dark:border-[#C4CEFF]/60 ring-1 ring-[#C4CEFF]/40'
                            : 'border-[#12101A]/8 dark:border-white/[0.08]'
                        }`}
                      >
                        <motion.div
                          initial={{ width: 0 }}
                          animate={{ width: `${opt.pct}%` }}
                          transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
                          className={`absolute inset-y-0 left-0 ${
                            isSelected
                              ? sensitive
                                ? 'bg-[#12101A]/12 dark:bg-white/14'
                                : 'bg-[#DCE3FF] dark:bg-[#C4CEFF]/25'
                              : 'bg-[#E7E3F3] dark:bg-white/[0.09]'
                          }`}
                        />
                        <div className="relative flex items-center justify-between gap-2 text-sm">
                          <span className="inline-flex items-center gap-2 font-semibold text-[#12101A] dark:text-[#F8F7FB]">
                            {isSelected && (
                              <span
                                className={`w-4 h-4 rounded-full flex items-center justify-center shrink-0 ${
                                  sensitive
                                    ? 'bg-[#4E4A5C] text-white'
                                    : 'bg-[#12101A] text-white dark:bg-[#C4CEFF] dark:text-[#12101A]'
                                }`}
                              >
                                <Check className="w-2.5 h-2.5" strokeWidth={3} />
                              </span>
                            )}
                            {opt.emoji && <span aria-hidden="true">{opt.emoji}</span>}
                            <span>{opt.label}</span>
                          </span>
                          <span className="text-xs font-bold tabular-nums text-[#12101A] dark:text-[#F8F7FB] shrink-0">
                            {opt.pct}%{' '}
                            <span className="font-normal text-[#676178] dark:text-[#A7A0B8]">
                              ({opt.count.toLocaleString('id-ID')})
                            </span>
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Breakdown by Reader Category */}
                <div className="rounded-[20px] bg-[#F2EFF9] dark:bg-white/[0.05] p-4 space-y-3 border border-[#12101A]/6 dark:border-white/[0.08]">
                  <div className="flex items-center justify-between gap-2">
                    <p className="inline-flex items-center gap-1.5 text-xs font-bold text-[#12101A] dark:text-[#F8F7FB]">
                      <Users className="w-3.5 h-3.5 text-[#5C4FD6] dark:text-[#F9C6EE]" />
                      <span>
                        Berdasarkan minat pembaca ({selectedOpt?.emoji ? `${selectedOpt.emoji} ` : ''}
                        {selectedOpt?.label})
                      </span>
                    </p>
                  </div>
                  <div className="space-y-2.5">
                    {segmentBreakdown.map((seg) => (
                      <div key={seg.category} className="space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-medium text-[#676178] dark:text-[#C5BED6]">
                            {seg.label}
                          </span>
                          <span className="font-bold tabular-nums text-[#12101A] dark:text-[#F8F7FB]">
                            {seg.pct}%
                          </span>
                        </div>
                        <div className="h-1.5 w-full rounded-full bg-white dark:bg-white/[0.08] overflow-hidden">
                          <motion.div
                            initial={{ width: 0 }}
                            animate={{ width: `${seg.pct}%` }}
                            transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
                            className={`h-full rounded-full ${
                              sensitive ? 'bg-[#7A748A]' : seg.dotColor
                            }`}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </>
            )}

            {/* Honest Disclaimer */}
            <div className="flex items-start gap-2 rounded-[16px] bg-[#F2EFF9] dark:bg-white/[0.05] px-3 py-2.5 text-[11.5px] text-[#676178] dark:text-[#A7A0B8]">
              <Info className="w-3.5 h-3.5 shrink-0 mt-0.5 text-[#8E87A0]" />
              <span>{POLL_DISCLAIMER}.</span>
            </div>

            {/* Share Poll Result + Link to Full Article */}
            <div className="pt-1 space-y-2.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {onSharePoll && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onSharePoll(article);
                    }}
                    className="inline-flex items-center justify-center gap-1.5 px-4 py-3 rounded-full bg-[#F2EFF9] dark:bg-white/[0.08] hover:bg-[#E7E2F4] dark:hover:bg-white/[0.14] text-xs font-bold text-[#12101A] dark:text-[#F8F7FB] cursor-pointer min-h-[46px]"
                  >
                    <Share2 className="w-4 h-4 text-[#5C4FD6] dark:text-[#C4CEFF]" />
                    <span>Bagikan hasil</span>
                  </button>
                )}

                <PrimaryPillButton
                  type="button"
                  fullWidth
                  onClick={() => {
                    onClose();
                    onOpenArticle(article);
                  }}
                >
                  <BookOpen className="w-4 h-4" />
                  <span>Baca artikel</span>
                </PrimaryPillButton>
              </div>
              <p className="text-[11.5px] text-center text-[#676178] dark:text-[#A7A0B8] line-clamp-1">
                {article.title}
              </p>
            </div>
          </div>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
}
