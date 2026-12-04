import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { CheckCircle2, HelpCircle, XCircle } from 'lucide-react';
import type { ArticleQuiz } from '../../data/articleEnhancements';
import { MascotBubo } from './design/MascotBubo';
import { ConfettiBurst } from './design/ConfettiBurst';

interface QuickQuizBoxProps {
  quiz: ArticleQuiz;
  selectedIndex?: number;
  isSensitive?: boolean;
  onAnswer: (optionIndex: number) => void;
}

export function QuickQuizBox({
  quiz,
  selectedIndex,
  isSensitive = false,
  onAnswer,
}: QuickQuizBoxProps) {
  const hasAnswered = selectedIndex !== undefined;
  const isCorrect = hasAnswered && selectedIndex === quiz.correctIndex;
  const [showConfetti, setShowConfetti] = useState(false);

  const handleSelect = (idx: number) => {
    if (hasAnswered) return;
    onAnswer(idx);
    if (idx === quiz.correctIndex && !isSensitive) {
      setShowConfetti(true);
    }
  };

  useEffect(() => {
    if (!showConfetti) return;
    const t = window.setTimeout(() => setShowConfetti(false), 1400);
    return () => window.clearTimeout(t);
  }, [showConfetti]);

  return (
    <section
      aria-label="Kuis singkat 1 soal"
      className="relative overflow-hidden paham-card p-5 sm:p-6 space-y-4"
    >
      <ConfettiBurst active={showConfetti} />

      <div className="flex items-center justify-between gap-2 text-xs text-[#5D6282] dark:text-[#B1B7D6]">
        <span className="inline-flex items-center gap-1.5 font-display font-semibold text-[#2B2F4C] dark:text-[#F2F4FD]">
          <HelpCircle className="w-4 h-4 text-[#7C74CE] dark:text-[#B9B3F5]" />
          <span>Cek pemahaman (1 soal)</span>
        </span>
        <span>Santai · Tanpa skor</span>
      </div>

      <p className="font-display text-[17px] font-bold text-[#2B2F4C] dark:text-[#F2F4FD] leading-snug">
        {quiz.question}
      </p>

      <div className="space-y-2.5" role="radiogroup" aria-label={quiz.question}>
        {quiz.options.map((option, idx) => {
          const picked = selectedIndex === idx;
          const isRightOption = idx === quiz.correctIndex;

          let stateStyle =
            'border-[#2B2F4C]/10 dark:border-white/10 hover:border-[#2B2F4C]/25 dark:hover:border-white/25 text-[#2B2F4C] dark:text-[#F2F4FD] bg-[#F7F8FE] dark:bg-[#262B44]';
          if (hasAnswered) {
            if (isRightOption) {
              stateStyle =
                'border-[#4BB59D] bg-[#E5F6F1] dark:bg-[#1F3A36] text-[#174A40] dark:text-[#B2E8DA]';
            } else if (picked && !isRightOption) {
              stateStyle =
                'border-[#E08A74] bg-[#FFF0EA] dark:bg-[#412B2B] text-[#7A3523] dark:text-[#F5C0AC]';
            } else {
              stateStyle =
                'border-[#2B2F4C]/6 dark:border-white/6 bg-[#F7F8FE]/60 dark:bg-[#262B44]/50 text-[#7A7F9A] dark:text-[#8E95B8]';
            }
          }

          return (
            <motion.button
              key={idx}
              type="button"
              role="radio"
              aria-checked={picked}
              disabled={hasAnswered}
              whileTap={hasAnswered ? undefined : { scale: 0.96 }}
              onClick={() => handleSelect(idx)}
              className={`w-full text-left px-4 py-3.5 rounded-[16px] border text-sm font-semibold transition-colors flex items-center justify-between gap-3 min-h-[50px] ${stateStyle} ${
                hasAnswered ? 'cursor-default' : 'cursor-pointer'
              }`}
            >
              <span>{option}</span>
              {hasAnswered && isRightOption && (
                <CheckCircle2 className="w-5 h-5 text-[#2A8B76] dark:text-[#7ED4C0] shrink-0" />
              )}
              {hasAnswered && picked && !isRightOption && (
                <XCircle className="w-5 h-5 text-[#C95E45] dark:text-[#F09A84] shrink-0" />
              )}
            </motion.button>
          );
        })}
      </div>

      <AnimatePresence>
        {hasAnswered && (
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
            className={`rounded-[18px] p-4 flex items-center gap-3.5 ${
              isCorrect
                ? 'bg-[#E5F6F1] dark:bg-[#1F3836]'
                : 'bg-[#F7F8FE] dark:bg-[#262B44]'
            }`}
          >
            {!isSensitive && (
              <MascotBubo pose={isCorrect ? 'celebrate' : 'think'} size="sm" />
            )}
            <div className="text-sm text-[#2B2F4C] dark:text-[#E8ECFB] leading-relaxed">
              <strong className="font-display font-semibold">
                {isCorrect ? 'Tepat sekali! ' : 'Hampir tepat! '}
              </strong>
              {quiz.explanation}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}
