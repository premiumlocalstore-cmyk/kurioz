import { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { ArrowRight, Check } from 'lucide-react';
import { ONBOARDING_TOPICS } from '../../data/curatedArticles';
import { I18N } from '../../lib/i18n';
import { TopicIcon } from '../../lib/topicIcons';
import { BrandLogo, BRAND_CONFIG } from '../BrandLogo';
import { MascotBubo } from './design/MascotBubo';

const DEFAULT_DAILY_GOAL = 3;
const MIN_TOPICS = 3;

interface OnboardingScreenProps {
  initialSelected?: string[];
  onStart?: () => void;
  onComplete: (selectedTopicIds: string[], dailyGoal: number) => void;
  onSkip?: () => void;
}

/**
 * Maskot burung hantu Kurioz pose menyapa (mascot-greet.png) di banner onboarding.
 */
function BrandHeroMascotBanner() {
  return (
    <div className="relative w-full h-[104px] sm:h-[128px] overflow-hidden rounded-[24px] bg-[#C8B6FF] dark:bg-[#231535] flex items-center justify-center shrink-0 border border-[#231535]/10 dark:border-[#C8B6FF]/20">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-10 -left-8 w-44 h-44 rounded-full bg-white/30 dark:bg-[#C8B6FF]/20 blur-2xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-12 -right-6 w-44 h-44 rounded-full bg-[#FFBC2B]/30 blur-2xl"
      />
      <div className="relative z-10 flex items-center justify-center">
        <MascotBubo
          pose="greet"
          size="md"
          float
          altOverride={`Maskot ${BRAND_CONFIG.name} menyapa pembaca`}
          className="sm:w-28 sm:h-28"
        />
      </div>
    </div>
  );
}

export function OnboardingScreen({
  initialSelected = [],
  onStart,
  onComplete,
  onSkip,
}: OnboardingScreenProps) {
  const validTopicIds = new Set(ONBOARDING_TOPICS.map((t) => t.id));
  const [selected, setSelected] = useState<string[]>(() =>
    initialSelected.filter((id) => validTopicIds.has(id))
  );

  useEffect(() => {
    onStart?.();
  }, [onStart]);

  const toggleTopic = (id: string) => {
    setSelected((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const count = selected.length;
  const canProceed = count >= MIN_TOPICS;

  const ctaLabel =
    count === 0
      ? 'Pilih 3 topik dulu'
      : count === 1
        ? 'Pilih 2 topik lagi'
        : count === 2
          ? '1 topik lagi, yuk'
          : 'Langsung Baca';

  const handleSkipClick = () => {
    if (onSkip) {
      onSkip();
    } else {
      onComplete([], DEFAULT_DAILY_GOAL);
    }
  };

  return (
    <div className="relative min-h-[100dvh] w-full bg-paham-canvas text-[#1A132B] dark:text-[#F8F7FB] flex flex-col">
      <div className="relative z-10 flex-1 max-w-lg w-full mx-auto px-5 pt-4 pb-6 flex flex-col gap-6">
        {/* Top Bar: Official Kurioz Logo + "Nanti aja" (>=44px touch target) */}
        <header className="flex items-center justify-between gap-3 shrink-0">
          <BrandLogo height={28} />

          <button
            type="button"
            onClick={handleSkipClick}
            className="min-h-[44px] min-w-[44px] px-3 inline-flex items-center justify-center text-[14px] font-semibold text-[#4E4668] dark:text-[#D4CEE3] hover:text-[#231535] dark:hover:text-white transition-colors rounded-xl cursor-pointer"
          >
            {I18N.onboarding.skip}
          </button>
        </header>

        {/* Hero Visual + Headline + Sub-headline */}
        <section className="space-y-3 shrink-0">
          <BrandHeroMascotBanner />

          <div className="space-y-1.5">
            <h1 className="font-display text-[26px] sm:text-[30px] font-normal leading-[1.15] tracking-tight text-[#231535] dark:text-[#F8F6FB]">
              Paham beritanya.{' '}
              <span className="font-bold">Ikut bersuara.</span>
            </h1>
            <p className="text-[14px] sm:text-[15px] text-[#433A59] dark:text-[#D4CEE3] leading-[1.45]">
              Kabar penting diringkas pakai bahasa santai, lengkap sama polling pembaca. Langsung baca, nggak perlu login.
            </p>
          </div>
        </section>

        {/* Natural Flow Topic Picker (zero dead gap above chips — K-09) */}
        <section aria-label="Pemilih topik minat" className="space-y-3">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div className="space-y-0.5">
              <h2 className="font-display text-[16px] sm:text-[17px] font-bold text-[#231535] dark:text-[#F8F7FB] leading-snug">
                Lagi pengen ngikutin kabar soal apa?
              </h2>
              <p className="text-[13px] text-[#4E4668] dark:text-[#C5BFD6]">
                {I18N.onboarding.minHint}
              </p>
            </div>
            <span
              aria-live="polite"
              className={`inline-flex items-center justify-center px-3 py-1 rounded-full text-[13px] font-bold tabular-nums shrink-0 transition-colors ${
                canProceed
                  ? 'bg-[#FFC83B] text-[#1A1226]'
                  : 'bg-[#231535]/10 dark:bg-white/12 text-[#3E3654] dark:text-[#E2DDF0]'
              }`}
            >
              {I18N.onboarding.selectedCount(count)}
            </span>
          </div>

          <div className="flex flex-wrap gap-2">
            {ONBOARDING_TOPICS.map((topic) => {
              const isSelected = selected.includes(topic.id);
              return (
                <motion.button
                  key={topic.id}
                  type="button"
                  whileTap={{ scale: 0.96 }}
                  onClick={() => toggleTopic(topic.id)}
                  aria-pressed={isSelected}
                  className={`min-h-[44px] inline-flex items-center gap-2 rounded-full px-3.5 py-2 text-[14px] font-semibold leading-tight border transition-all duration-150 cursor-pointer select-none ${
                    isSelected
                      ? 'bg-[#FFC83B] text-[#1A1226] border-[#FFC83B] shadow-[0_6px_16px_rgba(255,200,59,0.28)]'
                      : 'bg-white/90 dark:bg-white/[0.07] text-[#231535] dark:text-[#F2EFFA] border-[#231535]/15 dark:border-white/15 hover:border-[#231535]/35 dark:hover:border-white/30'
                  }`}
                >
                  <TopicIcon topicId={topic.id} className="w-4 h-4 shrink-0" />
                  <span>{topic.label}</span>
                  {isSelected && (
                    <Check
                      className="w-4 h-4 shrink-0 text-[#1A1226]"
                      strokeWidth={3}
                      aria-hidden="true"
                    />
                  )}
                </motion.button>
              );
            })}
          </div>
        </section>
      </div>

      {/* Sticky Bottom CTA with safe-area padding */}
      <footer className="sticky bottom-0 z-20 bg-[#E6E9FB]/95 dark:bg-[#120D1B]/95 backdrop-blur-md border-t border-[#231535]/10 dark:border-white/10">
        <div className="max-w-lg w-full mx-auto px-5 pt-3 pb-[calc(1rem+env(safe-area-inset-bottom))] space-y-2">
          <p className="text-center text-[13px] text-[#4E4668] dark:text-[#C5BFD6]">
            Nggak perlu bikin akun · Topik bisa diganti kapan aja
          </p>

          <motion.button
            type="button"
            disabled={!canProceed}
            whileTap={canProceed ? { scale: 0.985 } : undefined}
            onClick={() => {
              if (canProceed) {
                onComplete(selected, DEFAULT_DAILY_GOAL);
              }
            }}
            className={`w-full min-h-[52px] rounded-2xl font-display font-bold text-[15px] tracking-tight transition-all duration-200 flex items-center justify-center gap-2 ${
              canProceed
                ? 'bg-[#FFC83B] hover:bg-[#FFB914] text-[#1A1226] shadow-[0_10px_28px_rgba(255,200,59,0.34)] cursor-pointer'
                : 'bg-[#231535]/12 dark:bg-white/[0.08] text-[#524A6B] dark:text-[#B4AEC4] cursor-not-allowed'
            }`}
          >
            <span>{ctaLabel}</span>
            {canProceed && <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />}
          </motion.button>
        </div>
      </footer>
    </div>
  );
}
