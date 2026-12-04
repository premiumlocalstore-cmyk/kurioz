import { useEffect } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { VALO_PRELOAD_ASSETS } from './design/designTokens';

interface ValoSplashScreenProps {
  visible: boolean;
  isFirstOpen?: boolean;
  onSkip?: () => void;
}

const POSITIONING_COPY =
  'Kurioz adalah tempat berbagi pendapat soal hal sehari-hari dan melihat pilihan orang lain, tanpa perlu daftar.';

/**
 * Splash screen saat aplikasi memuat.
 * - Pembukaan pertama: 2,2 detik dengan urutan animasi Valo -> wordmark -> tagline -> positioning.
 * - Pembukaan berikutnya: hanya selama memuat (min. 400ms, maks. 1 detik).
 * - Ketuk layar saat splash = lewati segera.
 */
export function ValoSplashScreen({
  visible,
  isFirstOpen = false,
  onSkip,
}: ValoSplashScreenProps) {
  const prefersReducedMotion = Boolean(useReducedMotion());

  // Preload all Valo mascot poses + mini-demo photo immediately during splash
  useEffect(() => {
    for (const src of VALO_PRELOAD_ASSETS) {
      const img = new Image();
      img.decoding = 'async';
      img.src = src;
    }
  }, []);

  // Allow keyboard skip (Escape / Enter / Space)
  useEffect(() => {
    if (!visible || !onSkip) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        onSkip();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [visible, onSkip]);

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          key="kurioz-valo-splash"
          initial={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: prefersReducedMotion ? 0.08 : 0.22, ease: [0.2, 0.8, 0.2, 1] }}
          role="button"
          tabIndex={0}
          onClick={() => onSkip?.()}
          aria-label="Memuat Kurioz. Ketuk layar untuk melewati."
          className="fixed inset-0 z-[75] flex flex-col items-center justify-center px-6 text-white select-none overflow-hidden cursor-pointer"
          style={{
            background:
              'radial-gradient(120% 70% at 50% 35%, #B7A6FF 0%, #7B5CFF 55%, #5A3BE0 100%)',
          }}
        >
          {/* Valo 3D centerpiece with dual translucent soft halo rings */}
          <div className="relative w-[170px] h-[170px] flex items-center justify-center">
            <div
              aria-hidden="true"
              className="absolute -inset-[14px] rounded-full bg-white/[0.07]"
            />
            <div
              aria-hidden="true"
              className="absolute inset-[8px] rounded-full bg-white/[0.14]"
            />
            <motion.img
              src="/assets/mascot/valo-melambai.webp"
              alt="Valo, maskot Kurioz"
              width={150}
              height={150}
              decoding="async"
              fetchPriority="high"
              referrerPolicy="no-referrer"
              draggable={false}
              initial={prefersReducedMotion ? false : { scale: 0.4, y: 30, opacity: 0 }}
              animate={{ scale: 1, y: 0, opacity: 1 }}
              transition={
                prefersReducedMotion
                  ? { duration: 0 }
                  : {
                      duration: 0.7,
                      ease: [0.34, 1.56, 0.5, 1],
                    }
              }
              className="relative z-10 w-[150px] h-[150px] object-contain pointer-events-none drop-shadow-[0_14px_24px_rgba(32,16,92,0.28)]"
            />
          </div>

          {/* White wordmark "kurioz" 34px */}
          <motion.div
            initial={prefersReducedMotion ? false : { y: 10, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            transition={
              prefersReducedMotion
                ? { duration: 0 }
                : { duration: 0.48, delay: 0.32, ease: [0.2, 0.8, 0.2, 1] }
            }
            className="mt-[22px] font-display text-[34px] font-bold leading-none tracking-[-0.04em] text-white"
          >
            kurioz
          </motion.div>

          {/* Tagline */}
          <motion.p
            initial={prefersReducedMotion ? false : { y: 10, opacity: 0 }}
            animate={{ y: 0, opacity: 0.9 }}
            transition={
              prefersReducedMotion
                ? { duration: 0 }
                : { duration: 0.45, delay: 0.5, ease: [0.2, 0.8, 0.2, 1] }
            }
            className="mt-1.5 text-[14px] font-semibold text-white/90 text-center"
          >
            Opini ringan sehari-hari
          </motion.p>

          {/* Positioning sentence on FIRST open only — appears 400ms after tagline */}
          {isFirstOpen && (
            <motion.p
              initial={prefersReducedMotion ? false : { y: 8, opacity: 0 }}
              animate={{ y: 0, opacity: 0.85 }}
              transition={
                prefersReducedMotion
                  ? { duration: 0 }
                  : { duration: 0.48, delay: 0.9, ease: [0.2, 0.8, 0.2, 1] }
              }
              className="mt-3 max-w-[300px] text-center text-[14px] leading-[1.45] font-normal text-white/85"
            >
              {POSITIONING_COPY}
            </motion.p>
          )}

          {/* 3 subtle loading dots at bottom */}
          <div
            aria-hidden="true"
            className="absolute bottom-[max(44px,calc(28px+env(safe-area-inset-bottom)))] flex flex-col items-center gap-2.5"
          >
            <div className="flex items-center gap-1.5">
              {[0, 1, 2].map((idx) => (
                <motion.span
                  key={idx}
                  animate={
                    prefersReducedMotion
                      ? undefined
                      : {
                          y: [0, -4, 0],
                          opacity: [0.35, 1, 0.35],
                        }
                  }
                  transition={
                    prefersReducedMotion
                      ? undefined
                      : {
                          duration: 1,
                          repeat: Infinity,
                          delay: idx * 0.15,
                          ease: 'easeInOut',
                        }
                  }
                  className="w-1.5 h-1.5 rounded-full bg-white/50"
                />
              ))}
            </div>
            {isFirstOpen && (
              <span className="text-[11px] font-medium text-white/60">
                Ketuk layar untuk lanjut
              </span>
            )}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
