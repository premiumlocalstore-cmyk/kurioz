import { useEffect, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Check, X } from 'lucide-react';
import type { PublicDebateFeedCard } from './DebatePollCard';
import { MOTION_EASE } from '../../lib/motionTokens';

interface BehaviorFollowUpBottomSheetProps {
  card: PublicDebateFeedCard | null;
  onClose: () => void;
  onAnswer: (cardId: string, optionId: string) => Promise<void>;
}

/**
 * Bottom sheet untuk pertanyaan lanjutan ("Satu pertanyaan singkat lagi")
 * agar kartu polling di feed layar penuh tidak pernah bertambah tinggi setelah vote.
 */
export function BehaviorFollowUpBottomSheet({
  card,
  onClose,
  onAnswer,
}: BehaviorFollowUpBottomSheetProps) {
  const prefersReducedMotion = Boolean(useReducedMotion());
  const [submittingId, setSubmittingId] = useState<string | null>(null);
  const [savedChoice, setSavedChoice] = useState<string | null>(null);

  const followUp = card?.voteSummary?.behaviorFollowUp ?? null;
  const open = Boolean(card && followUp);

  useEffect(() => {
    setSubmittingId(null);
    setSavedChoice(card?.voteSummary?.userBehaviorChoice ?? null);
  }, [card?.id, card?.voteSummary?.userBehaviorChoice]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const handleChoose = async (optId: string) => {
    if (!card || submittingId || savedChoice) return;
    setSubmittingId(optId);
    try {
      await onAnswer(card.id, optId);
      setSavedChoice(optId);
      window.setTimeout(() => {
        onClose();
      }, 650);
    } finally {
      setSubmittingId(null);
    }
  };

  return (
    <AnimatePresence>
      {open && card && followUp && (
        <motion.div
          key="kurioz-followup-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: prefersReducedMotion ? 0.1 : 0.2 }}
          onClick={onClose}
          className="fixed inset-0 z-[68] bg-black/45 backdrop-blur-[2px] flex items-end justify-center"
        >
          <motion.div
            key="kurioz-followup-sheet"
            role="dialog"
            aria-modal="true"
            aria-labelledby="kurioz-followup-heading"
            initial={prefersReducedMotion ? { opacity: 0 } : { y: '100%' }}
            animate={prefersReducedMotion ? { opacity: 1 } : { y: 0 }}
            exit={prefersReducedMotion ? { opacity: 0 } : { y: '100%' }}
            transition={{
              duration: prefersReducedMotion ? 0.12 : 0.28,
              ease: MOTION_EASE.out,
            }}
            drag={prefersReducedMotion ? false : 'y'}
            dragConstraints={{ top: 0, bottom: 260 }}
            dragElastic={0.18}
            onDragEnd={(_, info) => {
              if (info.offset.y > 80 || info.velocity.y > 420) {
                onClose();
              }
            }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[460px] rounded-t-[28px] bg-white dark:bg-[#1B1528] border-t border-[#16131F]/[0.08] dark:border-white/[0.12] px-5 pt-3 pb-[max(24px,env(safe-area-inset-bottom))] shadow-[0_-16px_44px_rgba(18,13,27,0.28)]"
          >
            {/* Drag handle */}
            <div className="w-10 h-1 rounded-full bg-[#16131F]/15 dark:bg-white/20 mx-auto mb-3.5" />

            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[12px] font-semibold text-[#6B4BF5] dark:text-[#C5B3FF]">
                  Satu pertanyaan singkat lagi
                </p>
                <h3
                  id="kurioz-followup-heading"
                  className="mt-1 font-display text-[17px] font-bold leading-snug text-[#16131F] dark:text-[#F8F7FB]"
                >
                  {followUp.question}
                </h3>
              </div>

              <button
                type="button"
                onClick={onClose}
                aria-label="Tutup pertanyaan lanjutan"
                className="kurioz-icon-btn w-9 h-9 rounded-full bg-[#F2EFFA] dark:bg-white/[0.08] text-[#595270] dark:text-[#D5CEE8] flex items-center justify-center shrink-0 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {savedChoice ? (
              <div className="mt-4 rounded-[18px] bg-[#E5FAF5] dark:bg-[#14A07F]/20 border border-[#14A07F]/25 px-4 py-3.5 flex items-center gap-2.5 text-[#0E6E56] dark:text-[#86E6CC] text-[13.5px] font-semibold">
                <span className="w-6 h-6 rounded-full bg-[#14A07F] text-white flex items-center justify-center shrink-0">
                  <Check className="w-3.5 h-3.5" strokeWidth={2.8} />
                </span>
                <span>Makasih! Jawaban singkatmu sudah tersimpan.</span>
              </div>
            ) : (
              <div className="mt-4 space-y-2.5">
                {followUp.options.map((bOpt) => {
                  const isBusy = submittingId === bOpt.id;
                  return (
                    <button
                      key={bOpt.id}
                      type="button"
                      disabled={Boolean(submittingId)}
                      onClick={() => void handleChoose(bOpt.id)}
                      className="w-full min-h-[48px] px-4 py-3 rounded-[16px] bg-[#F5F2FC] dark:bg-white/[0.07] hover:bg-[#EAE4FA] dark:hover:bg-white/[0.12] border border-[#6B4BF5]/15 dark:border-white/[0.1] text-left text-[14px] font-semibold text-[#16131F] dark:text-[#F8F7FB] flex items-center justify-between gap-2 transition-colors cursor-pointer disabled:opacity-50"
                    >
                      <span>{bOpt.label}</span>
                      {isBusy && (
                        <span className="text-[12px] font-semibold text-[#6B4BF5] dark:text-[#C5B3FF]">
                          Menyimpan...
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            )}

            <button
              type="button"
              onClick={onClose}
              className="mt-3 w-full py-2.5 text-center text-[13px] font-semibold text-[#6B6679] dark:text-[#B4ADC8] hover:text-[#16131F] dark:hover:text-white cursor-pointer"
            >
              Lewati
            </button>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
