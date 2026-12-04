import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  BarChart2,
  Brain,
  Check,
  CheckCircle2,
  ChevronRight,
  Info,
  Lock,
  RotateCcw,
  Share2,
} from 'lucide-react';
import type { ArticlePoll } from '../../data/curatedArticles';
import type { VotedPollMeta } from '../../lib/personalization';
import { I18N } from '../../lib/i18n';
import {
  computePollDistribution,
  MIN_SEGMENT_VOTES,
  POLL_DISCLAIMER,
  POLL_UNDO_WINDOW_MS,
} from '../../lib/pollIntegrity';
import { MASCOT_ASSETS } from './design/designTokens';
import { triggerHapticLight } from '../../lib/haptics';

export interface PollSegmentSummaryItem {
  label: string;
  totalVotes: number;
  topOptionId: string;
  topOptionLabel: string;
  topPct: number;
}

export interface PollSegmentsData {
  byAge: PollSegmentSummaryItem[];
  byProfession: PollSegmentSummaryItem[];
}

interface NewsPollBoxProps {
  poll: ArticlePoll;
  selectedOptionId?: string;
  voteMeta?: VotedPollMeta;
  liveCounts?: Record<string, number>;
  pollSegments?: PollSegmentsData;
  isSensitive?: boolean;
  isClosed?: boolean;
  variant?: 'compact' | 'full';
  onVote: (optionId: string, meta?: { elapsedSinceViewMs: number; isUndoChange: boolean }) => void;
  onOpenFullResults?: () => void;
  onSharePoll?: () => void;
}

function PollLeadIcon({
  isClosed,
  isMitosFakta,
  isSensitive,
}: {
  isClosed: boolean;
  isMitosFakta: boolean;
  isSensitive: boolean;
}) {
  if (isClosed) {
    return <Lock className="w-4 h-4 shrink-0 text-[#4A4362] dark:text-[#C8B6FF]" aria-hidden="true" />;
  }
  if (isMitosFakta) {
    return <Brain className="w-4 h-4 shrink-0 text-[#4A3299] dark:text-[#C8B6FF]" aria-hidden="true" />;
  }
  if (isSensitive) {
    return <Info className="w-4 h-4 shrink-0 text-[#4B5266] dark:text-[#C5CAD8]" aria-hidden="true" />;
  }
  return <BarChart2 className="w-4 h-4 shrink-0 text-[#4A3299] dark:text-[#FFC83B]" aria-hidden="true" />;
}

export function NewsPollBox({
  poll,
  selectedOptionId,
  voteMeta,
  liveCounts,
  pollSegments,
  isSensitive = false,
  isClosed = false,
  variant = 'compact',
  onVote,
  onOpenFullResults,
  onSharePoll,
}: NewsPollBoxProps) {
  const prefersReduced = useReducedMotion();
  const viewedAtRef = useRef<number>(Date.now());
  const thinkTimerRef = useRef<number | null>(null);
  const [undoMode, setUndoMode] = useState(false);
  const [undoSecondsLeft, setUndoSecondsLeft] = useState(0);
  const [showThinkMascot, setShowThinkMascot] = useState(false);

  useEffect(() => {
    viewedAtRef.current = Date.now();
  }, [poll.question]);

  useEffect(() => {
    return () => {
      if (thinkTimerRef.current) window.clearTimeout(thinkTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (!selectedOptionId || !voteMeta || voteMeta.locked || voteMeta.undoUsed || isClosed) {
      setUndoSecondsLeft(0);
      setUndoMode(false);
      return;
    }

    const computeRemaining = () => {
      const elapsed = Date.now() - voteMeta.votedAt;
      const rem = Math.max(0, Math.ceil((POLL_UNDO_WINDOW_MS - elapsed) / 1000));
      setUndoSecondsLeft(rem);
      if (rem <= 0) setUndoMode(false);
    };

    computeRemaining();
    const timer = window.setInterval(computeRemaining, 500);
    return () => window.clearInterval(timer);
  }, [selectedOptionId, voteMeta, isClosed]);

  const dist = computePollDistribution({
    poll,
    selectedOptionId,
    liveCounts,
    isSensitive,
  });

  const { effectivePoll, options: computedOptions, totalVotes, hasEnoughVotes } = dist;
  const hasVoted = Boolean(selectedOptionId);
  const isMitosFakta = effectivePoll.pollType === 'MITOS_FAKTA';
  const canUndoNow = Boolean(hasVoted && !isClosed && undoSecondsLeft > 0 && !voteMeta?.undoUsed);
  const isLocked = Boolean(isClosed || (hasVoted && !canUndoNow));

  const selectedOpt = computedOptions.find((o) => o.id === selectedOptionId);
  const selectedPct = selectedOpt?.pct ?? 0;

  const correctOption =
    isMitosFakta && effectivePoll.correctOptionId
      ? computedOptions.find((o) => o.id === effectivePoll.correctOptionId) ?? null
      : null;
  const userGotMitosRight = Boolean(
    isMitosFakta && hasVoted && correctOption && selectedOptionId === correctOption.id
  );

  // Segment breakdown only when >= 30 votes in that segment
  const validAgeSegments = (pollSegments?.byAge ?? []).filter(
    (s) => s.totalVotes >= MIN_SEGMENT_VOTES
  );
  const validProfSegments = (pollSegments?.byProfession ?? []).filter(
    (s) => s.totalVotes >= MIN_SEGMENT_VOTES
  );
  const hasValidSegments = validAgeSegments.length > 0 || validProfSegments.length > 0;

  // Audit UX K-13: Show provisional percentage results IMMEDIATELY after voting
  const showResultsNow = (hasVoted || isClosed) && !undoMode;
  const voteStatusSummary = !hasEnoughVotes
    ? `${I18N.poll.provisionalCount(Math.max(1, totalVotes))}${hasVoted ? ` · ${I18N.poll.sameAsPct(selectedPct)}` : ''}`
    : hasVoted
      ? `${I18N.poll.finalCount(totalVotes)} · ${I18N.poll.sameAsPct(selectedPct)}`
      : `${I18N.poll.finalCount(totalVotes)} tercatat`;

  const handleSelect = (optionId: string) => {
    if (isClosed) return;
    if (hasVoted && !undoMode && !canUndoNow) return;
    if (hasVoted && selectedOptionId === optionId) {
      setUndoMode(false);
      return;
    }
    triggerHapticLight();
    const elapsedSinceViewMs = Math.max(0, Date.now() - viewedAtRef.current);
    onVote(optionId, { elapsedSinceViewMs, isUndoChange: hasVoted });
    setUndoMode(false);

    if (!isSensitive) {
      setShowThinkMascot(true);
      if (thinkTimerRef.current) window.clearTimeout(thinkTimerRef.current);
      thinkTimerRef.current = window.setTimeout(() => {
        setShowThinkMascot(false);
      }, 950);
    }
  };

  // ==================== COMPACT IN-CARD POLL ====================
  if (variant === 'compact') {
    const useStackedLayout = computedOptions.length > 2;

    return (
      <div
        data-card-interactive="true"
        onClick={(e) => e.stopPropagation()}
        className={`relative rounded-[18px] p-3.5 flex flex-col gap-2.5 border transition-colors ${
          isSensitive
            ? 'bg-[#EFEEF4] dark:bg-white/[0.04] border-[#231535]/10 dark:border-white/10'
            : 'bg-[#F3F1FA] dark:bg-white/[0.055] border-[#231535]/8 dark:border-white/[0.09]'
        }`}
      >
        <AnimatePresence>
          {showThinkMascot && !isSensitive && (
            <motion.img
              key="mascot-think-compact"
              src={MASCOT_ASSETS.think.src}
              alt=""
              aria-hidden="true"
              initial={prefersReduced ? { opacity: 1 } : { opacity: 0, scale: 0.72, y: 6 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={prefersReduced ? { opacity: 0 } : { opacity: 0, scale: 0.85, y: -4 }}
              transition={{ duration: prefersReduced ? 0 : 0.22 }}
              className="pointer-events-none select-none absolute -top-5 right-2.5 z-20 w-10 h-10 object-contain drop-shadow-md"
            />
          )}
        </AnimatePresence>

        {/* Top Row: Question or Post-vote Provisional/Final Summary */}
        <div className="flex items-start justify-between gap-2 min-w-0">
          {!hasVoted || undoMode ? (
            <div className="flex items-start justify-between gap-2 min-w-0 w-full">
              <div className="flex items-start gap-2 min-w-0">
                <span className="mt-0.5 shrink-0">
                  <PollLeadIcon
                    isClosed={isClosed}
                    isMitosFakta={isMitosFakta}
                    isSensitive={isSensitive}
                  />
                </span>
                <p className="text-[14.5px] font-semibold leading-snug text-[#1A1226] dark:text-[#F8F7FB]">
                  {undoMode
                    ? `Pilih ulang (${undoSecondsLeft} dtk)`
                    : isClosed
                      ? `Ditutup · ${effectivePoll.question}`
                      : effectivePoll.question}
                </p>
              </div>
              {undoMode && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setUndoMode(false);
                  }}
                  className="min-h-[44px] px-2.5 text-[13px] font-semibold text-[#4A4362] dark:text-[#D4CEE3] shrink-0 cursor-pointer"
                >
                  Batal
                </button>
              )}
            </div>
          ) : (
            <motion.div
              initial={prefersReduced ? false : { opacity: 0, y: 3 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: prefersReduced ? 0 : 0.22, ease: [0.22, 1, 0.36, 1] }}
              className="flex flex-col gap-1.5 min-w-0 w-full"
            >
              <p className="text-[14px] font-semibold leading-snug text-[#1A1226] dark:text-[#F8F7FB]">
                {effectivePoll.question}
              </p>
              <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                <p className="text-[13px] font-medium text-[#433A59] dark:text-[#D4CEE3] leading-snug tabular-nums">
                  {voteStatusSummary}
                </p>

                <div className="flex items-center gap-2 shrink-0">
                  {canUndoNow && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setUndoMode(true);
                      }}
                      className="min-h-[44px] px-2 inline-flex items-center gap-1 text-[13px] font-semibold text-[#3E3654] dark:text-[#D4CEE3] hover:text-[#1A1226] dark:hover:text-white whitespace-nowrap cursor-pointer tabular-nums"
                    >
                      <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Ubah ({undoSecondsLeft}d)</span>
                    </button>
                  )}

                  {onSharePoll && hasVoted && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onSharePoll();
                      }}
                      aria-label="Bagikan hasil polling"
                      className="min-h-[44px] px-2 inline-flex items-center gap-1 text-[13px] font-semibold text-[#3B328A] dark:text-[#C8B6FF] hover:underline whitespace-nowrap cursor-pointer"
                    >
                      <Share2 className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Bagikan</span>
                    </button>
                  )}

                  {onOpenFullResults && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onOpenFullResults();
                      }}
                      className="min-h-[44px] px-2 inline-flex items-center gap-0.5 text-[13px] font-semibold text-[#1A1226] dark:text-[#FFC83B] hover:underline whitespace-nowrap cursor-pointer"
                    >
                      <span>Hasil</span>
                      <ChevronRight className="w-4 h-4" aria-hidden="true" />
                    </button>
                  )}
                </div>
              </div>
            </motion.div>
          )}
        </div>

        {/* Options Grid (>=44px touch target on every option — K-18) */}
        <div
          role="radiogroup"
          aria-label={effectivePoll.question}
          className={useStackedLayout ? 'flex flex-col gap-2' : 'grid grid-cols-2 gap-2'}
        >
          {computedOptions.map((opt) => {
            const isSelected = selectedOptionId === opt.id;
            const isCorrectReveal = Boolean(
              isMitosFakta && hasVoted && !undoMode && correctOption?.id === opt.id
            );
            const disabled = isClosed || (hasVoted && !canUndoNow && !undoMode);

            return (
              <motion.button
                key={opt.id}
                type="button"
                role="radio"
                aria-checked={isSelected}
                aria-label={
                  showResultsNow ? `${opt.label}, ${opt.pct} persen` : opt.label
                }
                disabled={disabled}
                whileTap={disabled ? undefined : { scale: 0.98 }}
                onClick={(e) => {
                  e.stopPropagation();
                  handleSelect(opt.id);
                }}
                className={`relative overflow-hidden min-h-[44px] rounded-[14px] px-3.5 py-2.5 flex items-center justify-between gap-2 text-left transition-colors duration-200 border ${
                  disabled ? 'cursor-default' : 'cursor-pointer'
                } ${
                  isCorrectReveal
                    ? 'bg-[#E3F7F1] dark:bg-[#0D4A3B]/45 border-[#115950] dark:border-[#BCEFE4]'
                    : isSelected
                      ? isSensitive
                        ? 'bg-white dark:bg-white/14 border-[#4A4E60] dark:border-white/45'
                        : 'bg-white dark:bg-white/12 border-[#231535] dark:border-[#FFC83B]'
                      : 'bg-white/95 dark:bg-white/[0.06] border-[#231535]/14 dark:border-white/14 hover:border-[#231535]/35 dark:hover:border-white/30'
                }`}
              >
                {showResultsNow && (
                  <motion.span
                    aria-hidden="true"
                    initial={{ width: 0 }}
                    animate={{ width: `${Math.max(4, opt.pct)}%` }}
                    transition={{ duration: prefersReduced ? 0 : 0.3, ease: [0.22, 1, 0.36, 1] }}
                    className={`absolute inset-y-0 left-0 ${
                      isSelected
                        ? isSensitive
                          ? 'bg-[#231535]/14 dark:bg-white/20'
                          : 'bg-[#FFC83B]/32 dark:bg-[#FFC83B]/28'
                        : 'bg-[#E6E1F4] dark:bg-white/12'
                    }`}
                  />
                )}

                <span className="relative z-10 inline-flex items-center gap-2 text-[14px] font-semibold leading-snug text-[#1A1226] dark:text-[#F8F7FB] min-w-0">
                  {hasVoted && isSelected && (
                    <motion.span
                      initial={prefersReduced ? false : { scale: 0.5, opacity: 0 }}
                      animate={{ scale: 1, opacity: 1 }}
                      transition={{ type: 'spring', stiffness: 460, damping: 24 }}
                      className={`w-4 h-4 rounded-full flex items-center justify-center shrink-0 ${
                        isSensitive
                          ? 'bg-[#231535] dark:bg-white text-white dark:text-[#1A1226]'
                          : 'bg-[#231535] dark:bg-[#FFC83B] text-white dark:text-[#1A1226]'
                      }`}
                    >
                      <Check className="w-3 h-3" strokeWidth={3} aria-hidden="true" />
                    </motion.span>
                  )}
                  <span className="break-words">{opt.label}</span>
                </span>

                {showResultsNow && (
                  <span className="relative z-10 text-[13px] font-bold tabular-nums shrink-0 text-[#1A1226] dark:text-[#F8F7FB]">
                    {opt.pct}%
                  </span>
                )}
              </motion.button>
            );
          })}
        </div>

        {/* MITOS_FAKTA instant reveal + explanation */}
        {isMitosFakta && hasVoted && !undoMode && (correctOption || effectivePoll.explanation) && (
          <div className="rounded-[14px] bg-[#E3F7F1] dark:bg-[#0D4A3B]/35 border border-[#115950]/18 dark:border-[#BCEFE4]/25 px-3.5 py-2.5 text-[13px] text-[#0D4A3B] dark:text-[#D4F7EE] space-y-1">
            {correctOption && (
              <p className="font-semibold flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>
                  {userGotMitosRight
                    ? `Tepat! Jawabannya: ${correctOption.label}`
                    : `Jawaban yang benar: ${correctOption.label}`}
                </span>
              </p>
            )}
            {effectivePoll.explanation && (
              <p className="leading-relaxed opacity-95">{effectivePoll.explanation}</p>
            )}
          </div>
        )}
      </div>
    );
  }

  // ==================== FULL POLL (Article Detail View) ====================
  return (
    <div
      className={`relative rounded-[22px] p-4 sm:p-5 space-y-3.5 border ${
        isSensitive
          ? 'bg-[#EFEEF4] dark:bg-white/[0.045] border-[#12101A]/10 dark:border-white/10'
          : 'bg-[#F3F1FA] dark:bg-white/[0.06] border-[#12101A]/8 dark:border-white/[0.09]'
      }`}
    >
      <AnimatePresence>
        {showThinkMascot && !isSensitive && (
          <motion.img
            key="mascot-think-full"
            src={MASCOT_ASSETS.think.src}
            alt=""
            aria-hidden="true"
            initial={prefersReduced ? { opacity: 1 } : { opacity: 0, scale: 0.72, y: 6 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={prefersReduced ? { opacity: 0 } : { opacity: 0, scale: 0.85, y: -4 }}
            transition={{ duration: prefersReduced ? 0 : 0.22 }}
            className="pointer-events-none select-none absolute -top-6 right-4 z-20 w-12 h-12 object-contain drop-shadow-md"
          />
        )}
      </AnimatePresence>

      <div className="flex flex-wrap items-center justify-between gap-2 text-[13px] text-[#433A59] dark:text-[#D4CEE3]">
        <span className="inline-flex items-center gap-2 font-semibold text-[#12101A] dark:text-[#F8F7FB]">
          <PollLeadIcon
            isClosed={isClosed}
            isMitosFakta={isMitosFakta}
            isSensitive={isSensitive}
          />
          <span>
            {isClosed
              ? 'Polling Ditutup Redaksi'
              : isMitosFakta
                ? 'Cek Mitos vs Fakta'
                : 'Polling Pembaca'}
          </span>
        </span>
        <span className="tabular-nums font-semibold">
          {!hasEnoughVotes && showResultsNow
            ? I18N.poll.provisionalCount(Math.max(1, totalVotes))
            : I18N.poll.finalCount(totalVotes)}
        </span>
      </div>

      <p className="font-display text-[17px] font-bold text-[#12101A] dark:text-[#F8F7FB] leading-snug">
        {effectivePoll.question}
      </p>

      <div className="space-y-2" role="radiogroup" aria-label={effectivePoll.question}>
        {computedOptions.map((opt) => {
          const isSelected = selectedOptionId === opt.id;
          const isCorrectReveal = Boolean(
            isMitosFakta && hasVoted && !undoMode && correctOption?.id === opt.id
          );
          const disabled = isClosed || (hasVoted && !canUndoNow && !undoMode);

          return (
            <motion.button
              key={opt.id}
              type="button"
              role="radio"
              aria-checked={isSelected}
              aria-label={showResultsNow ? `${opt.label}, ${opt.pct} persen` : opt.label}
              disabled={disabled}
              whileTap={disabled ? undefined : { scale: 0.98 }}
              onClick={() => handleSelect(opt.id)}
              className={`relative w-full text-left rounded-[16px] overflow-hidden transition-colors min-h-[48px] bg-white dark:bg-white/[0.06] border ${
                disabled ? 'cursor-default' : 'cursor-pointer'
              } ${
                isCorrectReveal
                  ? 'border-[#115950] dark:border-[#BCEFE4]'
                  : isSelected
                    ? isSensitive
                      ? 'border-[#4A4E60] dark:border-white/45'
                      : 'border-[#231535] dark:border-[#FFC83B]'
                    : 'border-[#12101A]/12 dark:border-white/14 hover:border-[#12101A]/30 dark:hover:border-white/28'
              }`}
            >
              {showResultsNow && (
                <motion.div
                  aria-hidden="true"
                  initial={{ width: 0 }}
                  animate={{ width: `${Math.max(4, opt.pct)}%` }}
                  transition={{ duration: prefersReduced ? 0 : 0.3, ease: [0.22, 1, 0.36, 1] }}
                  className={`absolute inset-y-0 left-0 ${
                    isSelected
                      ? isSensitive
                        ? 'bg-[#12101A]/12 dark:bg-white/18'
                        : 'bg-[#FFC83B]/32 dark:bg-[#FFC83B]/26'
                      : 'bg-[#ECE9F6] dark:bg-white/12'
                  }`}
                />
              )}
              <div className="relative px-4 py-3 flex items-center justify-between gap-3">
                <span className="inline-flex items-center gap-2 text-[15px] font-semibold text-[#12101A] dark:text-[#F8F7FB]">
                  {isSelected && (
                    <motion.span
                      initial={prefersReduced ? false : { scale: 0.5 }}
                      animate={{ scale: 1 }}
                      transition={{ type: 'spring', stiffness: 450, damping: 22 }}
                      className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 ${
                        isSensitive
                          ? 'bg-[#4A4E60] text-white'
                          : 'bg-[#231535] dark:bg-[#FFC83B] text-white dark:text-[#12101A]'
                      }`}
                    >
                      <Check className="w-3 h-3" strokeWidth={3} aria-hidden="true" />
                    </motion.span>
                  )}
                  <span>{opt.label}</span>
                  {isCorrectReveal && (
                    <span className="text-[13px] font-semibold px-2.5 py-0.5 rounded-full bg-[#DEF6EF] dark:bg-[#BCEFE4]/20 text-[#0D4A3B] dark:text-[#BCEFE4]">
                      Jawaban tepat
                    </span>
                  )}
                </span>
                {showResultsNow && (
                  <span className="text-[14px] font-bold tabular-nums text-[#12101A] dark:text-[#F8F7FB] shrink-0">
                    {opt.pct}%
                  </span>
                )}
              </div>
            </motion.button>
          );
        })}
      </div>

      {/* MITOS_FAKTA explanation reveal */}
      {isMitosFakta && hasVoted && !undoMode && (correctOption || effectivePoll.explanation) && (
        <div className="rounded-[16px] bg-[#E3F7F1] dark:bg-[#0D4A3B]/35 border border-[#115950]/18 dark:border-[#BCEFE4]/25 p-3.5 text-[14px] text-[#0D4A3B] dark:text-[#D4F7EE] space-y-1">
          {correctOption && (
            <p className="font-semibold flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>
                {userGotMitosRight
                  ? `Tepat! Jawabannya adalah ${correctOption.label}.`
                  : `Jawaban yang benar adalah ${correctOption.label}.`}
              </span>
            </p>
          )}
          {effectivePoll.explanation && (
            <p className="leading-relaxed opacity-95">{effectivePoll.explanation}</p>
          )}
        </div>
      )}

      {/* Post-Vote Controls */}
      {(hasVoted || isClosed) && (
        <div className="space-y-3 pt-1">
          <div className="flex flex-wrap items-center justify-between gap-2 text-[13px] text-[#433A59] dark:text-[#D4CEE3]">
            <span className="tabular-nums inline-flex items-center gap-1.5">
              {isLocked && <Lock className="w-3.5 h-3.5 shrink-0 opacity-80" aria-hidden="true" />}
              <span>{voteStatusSummary}</span>
            </span>

            {canUndoNow && (
              <button
                type="button"
                onClick={() => setUndoMode((u) => !u)}
                className="min-h-[44px] px-2.5 inline-flex items-center gap-1.5 font-semibold text-[#1A1226] dark:text-[#FFC83B] hover:underline cursor-pointer tabular-nums"
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{undoMode ? 'Batal ubah' : `Ubah (${undoSecondsLeft} dtk)`}</span>
              </button>
            )}
          </div>

          {/* Segment breakdown (>= 30 votes per segment only) */}
          {hasEnoughVotes && hasValidSegments && (
            <div className="rounded-[16px] bg-white/80 dark:bg-white/[0.04] border border-[#231535]/8 dark:border-white/10 p-3.5 space-y-2">
              <p className="text-[13px] font-semibold text-[#433A59] dark:text-[#D4CEE3]">
                Kecenderungan per Segmen (min. {MIN_SEGMENT_VOTES} suara)
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[13px]">
                {[...validAgeSegments, ...validProfSegments].slice(0, 6).map((seg) => (
                  <div
                    key={seg.label}
                    className="flex items-center justify-between gap-2 rounded-xl bg-[#F3F1FA] dark:bg-white/[0.05] px-3 py-2"
                  >
                    <span className="font-medium text-[#2B2438] dark:text-[#E2DDF0] truncate">
                      {seg.label}
                    </span>
                    <span className="font-semibold text-[#231535] dark:text-[#FFC83B] tabular-nums shrink-0">
                      {seg.topOptionLabel} ({seg.topPct}%)
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2">
            {onSharePoll && hasVoted && (
              <button
                type="button"
                onClick={onSharePoll}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full bg-[#231535] dark:bg-white text-[14px] font-semibold text-white dark:text-[#1A1226] transition-colors cursor-pointer min-h-[44px]"
              >
                <Share2 className="w-4 h-4" aria-hidden="true" />
                <span>Bagikan hasil</span>
              </button>
            )}

            {onOpenFullResults && (
              <button
                type="button"
                onClick={onOpenFullResults}
                className="min-h-[44px] px-2 inline-flex items-center gap-1 text-[14px] font-semibold text-[#231535] dark:text-[#C8B6FF] hover:underline whitespace-nowrap cursor-pointer"
              >
                <span>Lihat hasil lengkap</span>
                <ChevronRight className="w-4 h-4" aria-hidden="true" />
              </button>
            )}
          </div>

          <p className="text-[13px] text-[#433A59] dark:text-[#C5BFD6] leading-snug">
            {POLL_DISCLAIMER}
          </p>
        </div>
      )}
    </div>
  );
}
