import { useEffect, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  AlertCircle,
  Check,
  ExternalLink,
  Lightbulb,
  Loader2,
  Plus,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { DEFAULT_DEBATE_CATEGORIES } from '../../lib/pollDebateTypes';
import {
  TOPIC_SUGGESTION_MAX_OPTION_CHARS,
  TOPIC_SUGGESTION_MAX_PER_WEEK,
  TOPIC_SUGGESTION_MAX_REASON_CHARS,
  TOPIC_SUGGESTION_MAX_TITLE_CHARS,
} from '../../lib/pointsSystem';
import { MOTION_DURATION, MOTION_EASE } from '../../lib/motionTokens';

export interface DuplicateSuggestionMatch {
  id: string;
  slug: string;
  title: string;
}

export interface SubmitSuggestionResponse {
  ok: boolean;
  error?: string;
  requireLogin?: boolean;
  rejected?: boolean;
  duplicate?: DuplicateSuggestionMatch;
  remainingThisWeek?: number;
}

interface TopicSuggestionModalProps {
  open: boolean;
  initialQuestion?: string;
  categories?: string[];
  remainingThisWeek?: number;
  isPrioritySuggester?: boolean;
  onClose: () => void;
  onSubmit: (payload: {
    title: string;
    options: string[];
    category: string;
    reason: string;
  }) => Promise<SubmitSuggestionResponse>;
  onOpenExistingPoll?: (slug: string) => void;
}

const PREVIEW_OPTION_COLORS = [
  'bg-[linear-gradient(180deg,#9579FF_0%,#6B4BF5_100%)] shadow-[0_3px_0_#4F2FD6]',
  'bg-[linear-gradient(180deg,#F87B62_0%,#E04B2C_100%)] shadow-[0_3px_0_#C03A1B]',
  'bg-[linear-gradient(180deg,#52A4FA_0%,#2B77DE_100%)] shadow-[0_3px_0_#1D5FBD]',
  'bg-[linear-gradient(180deg,#22B58F_0%,#0E8A6C_100%)] shadow-[0_3px_0_#0A6E56]',
];

export function TopicSuggestionModal({
  open,
  initialQuestion = '',
  categories,
  remainingThisWeek = TOPIC_SUGGESTION_MAX_PER_WEEK,
  isPrioritySuggester = false,
  onClose,
  onSubmit,
  onOpenExistingPoll,
}: TopicSuggestionModalProps) {
  const prefersReducedMotion = Boolean(useReducedMotion());
  const categoryList =
    categories && categories.length > 0 ? categories : [...DEFAULT_DEBATE_CATEGORIES];

  const [question, setQuestion] = useState(initialQuestion);
  const [options, setOptions] = useState<string[]>(['', '']);
  const [category, setCategory] = useState<string>(categoryList[0] || 'Makanan');
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [duplicateMatch, setDuplicateMatch] = useState<DuplicateSuggestionMatch | null>(null);
  const [successDone, setSuccessDone] = useState(false);

  useEffect(() => {
    if (open) {
      setQuestion(initialQuestion.slice(0, TOPIC_SUGGESTION_MAX_TITLE_CHARS));
      setOptions(['', '']);
      setCategory(categoryList[0] || 'Makanan');
      setReason('');
      setErrorMsg(null);
      setDuplicateMatch(null);
      setSuccessDone(false);
    }
  }, [open, initialQuestion]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose, open]);

  const cleanedOptions = options.map((o) => o.trim()).filter(Boolean);
  const canSubmit =
    !submitting &&
    remainingThisWeek > 0 &&
    question.trim().length >= 6 &&
    cleanedOptions.length >= 2;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit) {
      if (question.trim().length < 6) {
        setErrorMsg('Tulis pertanyaan polling minimal 6 karakter.');
      } else if (cleanedOptions.length < 2) {
        setErrorMsg('Isi minimal 2 opsi jawaban.');
      }
      return;
    }

    setSubmitting(true);
    setErrorMsg(null);
    setDuplicateMatch(null);

    try {
      const res = await onSubmit({
        title: question.trim(),
        options: cleanedOptions,
        category,
        reason: reason.trim(),
      });

      if (!res.ok) {
        if (res.duplicate) {
          setDuplicateMatch(res.duplicate);
          setErrorMsg(res.error || `Mirip dengan: ${res.duplicate.title}`);
        } else {
          setErrorMsg(res.error || 'Gagal mengirim usulan polling.');
        }
        return;
      }

      setSuccessDone(true);
      window.setTimeout(() => {
        onClose();
      }, 1400);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal mengirim usulan polling.');
    } finally {
      setSubmitting(false);
    }
  };

  const previewQuestion =
    question.trim() || 'Contoh: Kopi susu gula aren enaknya pakai es banyak atau sedikit?';
  const previewOptions = options.map(
    (opt, idx) => opt.trim() || `Opsi ${idx + 1}`
  );

  return (
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-[90] flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          aria-label="Usulkan polling"
          onClick={onClose}
        >
          <motion.div
            initial={prefersReducedMotion ? { opacity: 0 } : { y: 40, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={prefersReducedMotion ? { opacity: 0 } : { y: 32, opacity: 0 }}
            transition={{
              duration: prefersReducedMotion ? 0.12 : MOTION_DURATION.base / 1000,
              ease: MOTION_EASE.out,
            }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[440px] max-h-[92vh] overflow-y-auto rounded-t-[24px] sm:rounded-[24px] bg-[#FAF8FF] dark:bg-[#140F20] border border-[#231535]/10 dark:border-white/10 shadow-2xl"
          >
            {/* Header */}
            <div className="sticky top-0 z-10 flex items-center justify-between gap-2 px-4 py-3.5 bg-[#FAF8FF]/95 dark:bg-[#140F20]/95 backdrop-blur border-b border-[#231535]/[0.08] dark:border-white/10">
              <div className="flex items-center gap-2 min-w-0">
                <span className="w-8 h-8 rounded-full bg-[#EFEAFA] dark:bg-[#2A2044] text-[#6B4BF5] dark:text-[#C5B3FF] flex items-center justify-center shrink-0">
                  <Lightbulb className="w-4 h-4" />
                </span>
                <div className="min-w-0">
                  <h2 className="font-display text-[17px] font-semibold text-[#16131F] dark:text-white leading-tight">
                    Usulkan polling
                  </h2>
                  <p className="text-[11.5px] text-[#6B6679] dark:text-[#B4ADC9] tabular-nums">
                    Sisa kuota minggu ini: {remainingThisWeek}/{TOPIC_SUGGESTION_MAX_PER_WEEK}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Tutup form usulan"
                className="w-9 h-9 rounded-full flex items-center justify-center text-[#595270] dark:text-[#B8B0CE] hover:bg-[#231535]/8 dark:hover:bg-white/10 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {successDone ? (
              <div className="p-8 text-center space-y-3">
                <div className="w-12 h-12 mx-auto rounded-full bg-[#E5FAF4] dark:bg-emerald-950/60 text-[#0E8A6C] dark:text-emerald-300 flex items-center justify-center">
                  <Check className="w-6 h-6 stroke-[2.5]" />
                </div>
                <h3 className="font-display text-[18px] font-semibold text-[#16131F] dark:text-white">
                  Usulan terkirim!
                </h3>
                <p className="text-[13.5px] text-[#6B6679] dark:text-[#B8B0CE]">
                  Usulanmu sudah masuk antrean redaksi. Pantau statusnya di Profil → Usulanku.
                </p>
              </div>
            ) : (
              <form onSubmit={(e) => void handleSubmit(e)} className="p-4 space-y-4">
                {isPrioritySuggester && (
                  <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-[#EFEAFA] dark:bg-[#241B38] text-[12px] font-semibold text-[#5A3AD8] dark:text-[#CFC1FF]">
                    <Sparkles className="w-3.5 h-3.5 shrink-0" />
                    <span>Level Juru Opini+: usulanmu masuk antrean prioritas redaksi.</span>
                  </div>
                )}

                {/* 1. Pertanyaan */}
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-[13px]">
                    <label
                      htmlFor="suggest-question-input"
                      className="font-semibold text-[#16131F] dark:text-white"
                    >
                      Pertanyaan <span className="text-rose-500">*</span>
                    </label>
                    <span className="tabular-nums text-[12px] text-[#6B6679] dark:text-[#B4ADC9]">
                      {question.length}/{TOPIC_SUGGESTION_MAX_TITLE_CHARS}
                    </span>
                  </div>
                  <input
                    id="suggest-question-input"
                    type="text"
                    maxLength={TOPIC_SUGGESTION_MAX_TITLE_CHARS}
                    value={question}
                    onChange={(e) => setQuestion(e.target.value)}
                    placeholder="Contoh: Makan bubur ayam diaduk atau nggak diaduk?"
                    className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-white dark:bg-[#1B1528] border border-[#231535]/14 dark:border-white/14 text-[14.5px] text-[#16131F] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#6B4BF5]"
                  />
                </div>

                {/* 2. 2-4 Opsi */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-[13px]">
                    <span className="font-semibold text-[#16131F] dark:text-white">
                      Opsi pilihan (2–4 opsi) <span className="text-rose-500">*</span>
                    </span>
                    {options.length < 4 && (
                      <button
                        type="button"
                        onClick={() => setOptions((prev) => [...prev, ''])}
                        className="inline-flex items-center gap-1 text-[12.5px] font-semibold text-[#6B4BF5] dark:text-[#C5B3FF] cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Tambah opsi</span>
                      </button>
                    )}
                  </div>
                  <div className="space-y-2">
                    {options.map((opt, idx) => (
                      <div key={idx} className="flex items-center gap-2">
                        <div className="relative flex-1 min-w-0">
                          <input
                            type="text"
                            maxLength={TOPIC_SUGGESTION_MAX_OPTION_CHARS}
                            value={opt}
                            onChange={(e) =>
                              setOptions((prev) =>
                                prev.map((v, i) => (i === idx ? e.target.value : v))
                              )
                            }
                            placeholder={`Opsi ${idx + 1} (maks. ${TOPIC_SUGGESTION_MAX_OPTION_CHARS} huruf)`}
                            className="w-full min-h-[42px] pl-3.5 pr-12 py-2 rounded-xl bg-white dark:bg-[#1B1528] border border-[#231535]/14 dark:border-white/14 text-[14px] text-[#16131F] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#6B4BF5]"
                          />
                          <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[11px] tabular-nums text-[#8A849A]">
                            {opt.length}/{TOPIC_SUGGESTION_MAX_OPTION_CHARS}
                          </span>
                        </div>
                        {options.length > 2 && (
                          <button
                            type="button"
                            onClick={() =>
                              setOptions((prev) => prev.filter((_, i) => i !== idx))
                            }
                            aria-label={`Hapus opsi ${idx + 1}`}
                            className="w-10 h-10 rounded-xl flex items-center justify-center text-[#6B6679] hover:bg-[#231535]/8 dark:hover:bg-white/10 cursor-pointer shrink-0"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                </div>

                {/* 3. Kategori */}
                <div className="space-y-1">
                  <label
                    htmlFor="suggest-category-select"
                    className="block text-[13px] font-semibold text-[#16131F] dark:text-white"
                  >
                    Kategori
                  </label>
                  <select
                    id="suggest-category-select"
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full min-h-[42px] px-3.5 py-2 rounded-xl bg-white dark:bg-[#1B1528] border border-[#231535]/14 dark:border-white/14 text-[14px] text-[#16131F] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#6B4BF5]"
                  >
                    {categoryList.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>

                {/* 4. Alasan / konteks (opsional) */}
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-[13px]">
                    <label
                      htmlFor="suggest-reason-input"
                      className="font-semibold text-[#16131F] dark:text-white"
                    >
                      Kenapa seru dibahas?{' '}
                      <span className="font-normal text-[#6B6679] dark:text-[#B4ADC9]">(opsional)</span>
                    </label>
                    <span className="tabular-nums text-[12px] text-[#6B6679] dark:text-[#B4ADC9]">
                      {reason.length}/{TOPIC_SUGGESTION_MAX_REASON_CHARS}
                    </span>
                  </div>
                  <textarea
                    id="suggest-reason-input"
                    rows={2}
                    maxLength={TOPIC_SUGGESTION_MAX_REASON_CHARS}
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    placeholder="Ceritakan singkat kenapa polling ini relevan buat banyak orang..."
                    className="w-full px-3.5 py-2 rounded-xl bg-white dark:bg-[#1B1528] border border-[#231535]/14 dark:border-white/14 text-[13.5px] text-[#16131F] dark:text-white resize-none focus:outline-none focus:ring-2 focus:ring-[#6B4BF5]"
                  />
                </div>

                {/* Live Mini Card Preview */}
                <div className="space-y-1.5">
                  <p className="text-[12px] font-semibold text-[#6B6679] dark:text-[#B4ADC9]">
                    Pratinjau kartu
                  </p>
                  <div className="rounded-[20px] bg-white dark:bg-[#1B1528] border border-[#231535]/[0.08] dark:border-white/10 p-3 space-y-2.5">
                    <div className="rounded-[16px] bg-[linear-gradient(145deg,#332258_0%,#1C1330_100%)] p-3.5 text-white space-y-1">
                      <span className="text-[11px] font-medium text-white/75">{category}</span>
                      <p className="font-display text-[15.5px] font-bold leading-snug text-balance">
                        {previewQuestion}
                      </p>
                    </div>
                    <div
                      className={
                        previewOptions.length === 2 || previewOptions.length >= 4
                          ? 'grid grid-cols-2 gap-2'
                          : 'space-y-1.5'
                      }
                    >
                      {previewOptions.map((opt, idx) => (
                        <div
                          key={idx}
                          className={`rounded-xl px-3 py-2 text-center text-[12.5px] font-semibold text-white truncate ${
                            PREVIEW_OPTION_COLORS[idx % PREVIEW_OPTION_COLORS.length]
                          }`}
                        >
                          {opt}
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Error or Duplicate Alert */}
                {errorMsg && (
                  <div className="rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/70 p-3 space-y-2 text-[13px] text-rose-800 dark:text-rose-200">
                    <div className="flex items-start gap-2">
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                      <span className="font-medium leading-snug">{errorMsg}</span>
                    </div>
                    {duplicateMatch?.slug && onOpenExistingPoll && (
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onOpenExistingPoll(duplicateMatch.slug);
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white dark:bg-[#1B1528] border border-rose-300 dark:border-rose-700 text-[12.5px] font-semibold text-[#6B4BF5] dark:text-[#C5B3FF] cursor-pointer"
                      >
                        <span>Buka polling ini</span>
                        <ExternalLink className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                )}

                {/* Submit + Note */}
                <div className="space-y-2 pt-1">
                  <button
                    type="submit"
                    disabled={!canSubmit}
                    className="kurioz-cta w-full min-h-[48px] px-4 rounded-2xl bg-[#6B4BF5] hover:bg-[#5B3CE0] text-white text-[15px] font-semibold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                  >
                    {submitting ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Memeriksa &amp; mengirim...</span>
                      </>
                    ) : remainingThisWeek <= 0 ? (
                      <span>Kuota 3 usulan minggu ini habis</span>
                    ) : (
                      <span>Kirim usulan polling</span>
                    )}
                  </button>
                  <p className="text-center text-[12px] text-[#6B6679] dark:text-[#B4ADC9] leading-snug">
                    Usulanmu akan ditinjau dulu. Tidak semua usulan tayang. Kalau tayang, kamu dapat +50 poin &amp; badge Pengusul!
                  </p>
                </div>
              </form>
            )}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
