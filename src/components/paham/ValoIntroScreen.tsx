import { useEffect, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';

interface ValoIntroScreenProps {
  open: boolean;
  onStart: () => void;
  onSkip: () => void;
}

type DemoStage = 'idle' | 'tapping' | 'pressing' | 'result' | 'complete';

/**
 * Layar perkenalan penuh bersama Valo (pengunjung pertama, sekali saja, atau dibuka ulang dari
 * "Apa ini?" di banner share / Profil -> Bantuan & kebijakan -> "Cara kerja Kurioz").
 * Demo mini di tengah murni ilustrasi (aria-hidden, tanpa persen, tidak pernah dicatat sebagai vote).
 */
export function ValoIntroScreen({ open, onStart, onSkip }: ValoIntroScreenProps) {
  const prefersReducedMotion = Boolean(useReducedMotion());
  const [stage, setStage] = useState<DemoStage>(() =>
    prefersReducedMotion ? 'complete' : 'idle'
  );
  const [buburImgFailed, setBuburImgFailed] = useState(false);

  // Allow Escape key to skip for keyboard accessibility
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onSkip();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onSkip]);

  // Orchestrate the illustrative mini-demo sequence matching mockup timing (instant static result if reduced motion)
  useEffect(() => {
    if (!open) return;
    if (prefersReducedMotion) {
      setStage('complete');
      return;
    }

    setStage('idle');
    const t1 = window.setTimeout(() => setStage('tapping'), 1100);
    const t2 = window.setTimeout(() => setStage('pressing'), 1500);
    const t3 = window.setTimeout(() => setStage('result'), 1650);
    const t4 = window.setTimeout(() => setStage('complete'), 2700);

    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.clearTimeout(t3);
      window.clearTimeout(t4);
    };
  }, [open, prefersReducedMotion]);

  const step1Lit = prefersReducedMotion || stage !== 'idle';
  const step2Lit = prefersReducedMotion || stage === 'result' || stage === 'complete';
  const step3Lit = prefersReducedMotion || stage === 'complete';
  const isResultState = step2Lit;
  const isPressing = !prefersReducedMotion && stage === 'pressing';
  const showFinger = !prefersReducedMotion && (stage === 'tapping' || stage === 'pressing');

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="kurioz-valo-intro-screen"
          initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          exit={prefersReducedMotion ? { opacity: 0 } : { y: '-100%', opacity: 0.45 }}
          transition={{
            duration: prefersReducedMotion ? 0.12 : 0.34,
            ease: [0.2, 0.8, 0.2, 1],
          }}
          role="dialog"
          aria-modal="true"
          aria-labelledby="kurioz-valo-intro-heading"
          className="fixed inset-0 z-[70] overflow-y-auto text-[#16131F]"
          style={{
            background: 'linear-gradient(180deg, #F1EDFF 0%, #FAF8FF 46%, #FFFFFF 100%)',
          }}
        >
          <div className="min-h-[100dvh] w-full max-w-[430px] mx-auto px-5 pt-[max(12px,env(safe-area-inset-top))] pb-[max(22px,env(safe-area-inset-bottom))] flex flex-col">
            {/* Top-right Skip button (>= 44px touch target) */}
            <div className="flex justify-end">
              <button
                type="button"
                onClick={onSkip}
                className="min-h-[44px] min-w-[44px] px-2 inline-flex items-center justify-end text-[13.5px] font-semibold text-[#6B6679] hover:text-[#16131F] focus-visible:outline-2 focus-visible:outline-[#6B4BF5] rounded-lg cursor-pointer transition-colors"
              >
                Lewati
              </button>
            </div>

            {/* Valo 3D waving (96px) + Speech Bubble */}
            <div className="flex items-end gap-2 mt-0.5">
              <motion.div
                animate={
                  prefersReducedMotion
                    ? undefined
                    : {
                        y: [0, -6, 0],
                      }
                }
                transition={
                  prefersReducedMotion
                    ? undefined
                    : {
                        duration: 3,
                        repeat: Infinity,
                        ease: 'easeInOut',
                      }
                }
                className="relative w-[96px] h-[96px] shrink-0"
              >
                <motion.img
                  src="/assets/mascot/valo-melambai.webp"
                  alt="Valo melambai menyapa kamu"
                  width={96}
                  height={96}
                  decoding="async"
                  referrerPolicy="no-referrer"
                  draggable={false}
                  animate={
                    prefersReducedMotion
                      ? undefined
                      : {
                          rotate: [0, -7, 4, -6, 0],
                        }
                  }
                  transition={
                    prefersReducedMotion
                      ? undefined
                      : {
                          duration: 0.9,
                          delay: 0.45,
                          repeat: 1,
                          ease: [0.2, 0.8, 0.2, 1],
                        }
                  }
                  className="w-[96px] h-[96px] object-contain pointer-events-none select-none drop-shadow-[0_8px_16px_rgba(79,47,214,0.18)]"
                />
              </motion.div>

              <motion.div
                id="kurioz-valo-intro-heading"
                initial={prefersReducedMotion ? false : { scale: 0.6, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={
                  prefersReducedMotion
                    ? { duration: 0 }
                    : { duration: 0.45, delay: 0.25, ease: [0.34, 1.56, 0.5, 1] }
                }
                style={{ transformOrigin: 'left bottom' }}
                className="mb-4 bg-white rounded-[18px] rounded-bl-[6px] px-3.5 py-2.5 text-[14px] leading-[1.42] font-medium text-[#16131F] shadow-[0_6px_18px_rgba(79,47,214,0.12)]"
              >
                Hai, aku <strong className="font-semibold text-[#4F2FD6]">Valo</strong>! Kurioz
                adalah tempat berbagi pendapat soal hal sehari-hari dan melihat pilihan orang lain.
              </motion.div>
            </div>

            {/* Mini Interactive-Style Illustration Demo (aria-hidden; NEVER records a vote; NO percent numbers) */}
            <motion.div
              aria-hidden="true"
              initial={prefersReducedMotion ? false : { y: 10, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              transition={
                prefersReducedMotion
                  ? { duration: 0 }
                  : { duration: 0.45, delay: 0.45, ease: [0.2, 0.8, 0.2, 1] }
              }
              className="mt-2.5 bg-white rounded-[22px] p-3 shadow-[0_10px_26px_rgba(22,19,31,0.08)] relative select-none pointer-events-none"
            >
              {/* Small food photo + question overlay */}
              <div
                className="h-[96px] rounded-[14px] relative overflow-hidden"
                style={{
                  background:
                    'radial-gradient(70px 40px at 35% 60%, #F4E3C1, transparent 70%), radial-gradient(90px 50px at 65% 55%, #E8C9A0, transparent 70%), linear-gradient(160deg, #5B4636, #2C211A)',
                }}
              >
                {!buburImgFailed && (
                  <img
                    src="/assets/intro/demo-bubur-ayam.webp"
                    alt=""
                    decoding="async"
                    referrerPolicy="no-referrer"
                    onError={() => setBuburImgFailed(true)}
                    className="absolute inset-0 w-full h-full object-cover"
                  />
                )}
                <div
                  className="absolute inset-0"
                  style={{
                    background:
                      'linear-gradient(180deg, rgba(0,0,0,0.04) 28%, rgba(0,0,0,0.68) 100%)',
                  }}
                />
                <span className="absolute left-3 right-3 bottom-2.5 z-10 text-white font-bold text-[15px] leading-snug tracking-[-0.01em] drop-shadow-sm">
                  Bubur: diaduk atau nggak?
                </span>
              </div>

              {/* Two 3D illustrative team buttons */}
              <div className="flex gap-2 mt-2.5 relative">
                {/* Tim diaduk (Purple 3D) */}
                <div
                  className="flex-1 h-[44px] rounded-[14px] text-white font-semibold text-[13.5px] flex items-center justify-center relative overflow-hidden transition-transform duration-100"
                  style={{
                    background: 'linear-gradient(160deg, #9579FF, #6B4BF5)',
                    boxShadow: isPressing ? '0 1px 0 #4F2FD6' : '0 4px 0 #4F2FD6',
                    transform: isPressing ? 'translateY(3px)' : 'translateY(0)',
                    outline: isResultState ? '2.5px solid #FFFFFF' : 'none',
                    outlineOffset: isResultState ? '-2.5px' : '0px',
                  }}
                >
                  <span>Tim diaduk</span>
                  <span
                    className="absolute left-0 bottom-0 h-[4px] bg-white/90"
                    style={{
                      width: isResultState ? '64%' : '0%',
                      transition: prefersReducedMotion
                        ? 'none'
                        : 'width 600ms cubic-bezier(0.2, 0.8, 0.2, 1)',
                    }}
                  />
                </div>

                {/* Tim nggak (Coral 3D) */}
                <div
                  className="flex-1 h-[44px] rounded-[14px] text-white font-semibold text-[13.5px] flex items-center justify-center relative overflow-hidden"
                  style={{
                    background: 'linear-gradient(160deg, #FF8F78, #F05A3C)',
                    boxShadow: '0 4px 0 #C9401F',
                    filter: isResultState ? 'saturate(0.3)' : 'none',
                    opacity: isResultState ? 0.6 : 1,
                    transition: prefersReducedMotion
                      ? 'none'
                      : 'filter 300ms ease, opacity 300ms ease',
                  }}
                >
                  <span>Tim nggak</span>
                  <span
                    className="absolute left-0 bottom-0 h-[4px] bg-white/90"
                    style={{
                      width: isResultState ? '36%' : '0%',
                      transition: prefersReducedMotion
                        ? 'none'
                        : 'width 600ms cubic-bezier(0.2, 0.8, 0.2, 1)',
                    }}
                  />
                </div>

                {/* Shadow tap finger indicator (hidden under reduced motion) */}
                {showFinger && (
                  <motion.div
                    initial={{ opacity: 0, x: 26, y: 26, scale: 1 }}
                    animate={
                      isPressing
                        ? { opacity: 1, x: 0, y: 0, scale: 0.8 }
                        : { opacity: 1, x: 0, y: 0, scale: 1 }
                    }
                    transition={{ duration: 0.35, ease: [0.2, 0.8, 0.2, 1] }}
                    className="absolute left-[22%] top-[14px] w-[30px] h-[30px] rounded-full bg-[#16131F]/20 border-2 border-white shadow-[0_2px_8px_rgba(0,0,0,0.22)]"
                  />
                )}
              </div>

              {/* Caption beneath demo */}
              <p className="text-[12px] text-[#6B6679] mt-2.5 min-h-[16px] text-center font-medium">
                {isResultState
                  ? 'Pilihanmu ditandai, porsi tiap tim terlihat'
                  : 'Contoh polling'}
              </p>
            </motion.div>

            {/* 3 Accessible Steps lighting up in sync with the demo */}
            <ol className="mt-5 flex flex-col gap-2.5 list-none">
              <li
                className={`flex items-center gap-3 text-[14px] font-semibold text-[#16131F] transition-all duration-300 ${
                  step1Lit ? 'opacity-100 translate-x-0' : 'opacity-35 -translate-x-1'
                }`}
              >
                <span
                  aria-hidden="true"
                  className="w-8 h-8 rounded-[11px] bg-[#EEEAFE] flex items-center justify-center shrink-0"
                >
                  <svg
                    viewBox="0 0 24 24"
                    className="w-[17px] h-[17px] stroke-[#4F2FD6] fill-none"
                    strokeWidth={2}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="M9 11V5a2 2 0 0 1 4 0v6M13 10a2 2 0 0 1 4 0v3M17 12a2 2 0 0 1 3 1.7V15a6 6 0 0 1-6 6h-1a6 6 0 0 1-5-2.7L5 14a2 2 0 0 1 3-2.5l1 1.2" />
                  </svg>
                </span>
                <span>Pilih jawabanmu</span>
              </li>

              <li
                className={`flex items-center gap-3 text-[14px] font-semibold text-[#16131F] transition-all duration-300 ${
                  step2Lit ? 'opacity-100 translate-x-0' : 'opacity-35 -translate-x-1'
                }`}
              >
                <span
                  aria-hidden="true"
                  className="w-8 h-8 rounded-[11px] bg-[#EEEAFE] flex items-center justify-center shrink-0"
                >
                  <svg
                    viewBox="0 0 24 24"
                    className="w-[17px] h-[17px] stroke-[#4F2FD6] fill-none"
                    strokeWidth={2}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="M4 20V10M10 20V4M16 20v-7M22 20H2" />
                  </svg>
                </span>
                <span>Lihat pilihan orang lain</span>
              </li>

              <li
                className={`flex items-center gap-3 text-[14px] font-semibold text-[#16131F] transition-all duration-300 ${
                  step3Lit ? 'opacity-100 translate-x-0' : 'opacity-35 -translate-x-1'
                }`}
              >
                <span
                  aria-hidden="true"
                  className="w-8 h-8 rounded-[11px] bg-[#EEEAFE] flex items-center justify-center shrink-0"
                >
                  <svg
                    viewBox="0 0 24 24"
                    className="w-[17px] h-[17px] stroke-[#4F2FD6] fill-none"
                    strokeWidth={2}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="M15 6l-6 6 6 6" />
                  </svg>
                </span>
                <span>Geser foto untuk baca alasan tiap tim</span>
              </li>
            </ol>

            {/* Primary 3D Purple CTA (>= 56px) + Anonymous note */}
            <div className="mt-auto pt-5">
              <button
                type="button"
                onClick={onStart}
                className="w-full min-h-[56px] rounded-[18px] text-white font-semibold text-[16px] cursor-pointer transition-transform active:translate-y-[4px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4F2FD6]"
                style={{
                  background: 'linear-gradient(160deg, #9579FF, #6B4BF5)',
                  boxShadow:
                    '0 5px 0 #4F2FD6, 0 14px 24px -10px rgba(79, 47, 214, 0.6)',
                }}
              >
                Mulai beri pendapat
              </button>

              <p className="text-center text-[12px] text-[#6B6679] mt-2.5 font-medium">
                Tanpa daftar. Pilihanmu dihitung anonim.
              </p>
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
