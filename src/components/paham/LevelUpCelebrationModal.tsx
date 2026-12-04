import { useEffect, useMemo } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Check, Sparkles, X } from 'lucide-react';
import {
  getMembershipLevelById,
  type MembershipLevelId,
} from '../../lib/pointsSystem';
import { MascotBubo } from './design/MascotBubo';
import { triggerHapticLevelUp } from '../../lib/haptics';
import { MOTION_DURATION, MOTION_EASE, isLowEndDevice } from '../../lib/motionTokens';

interface LevelUpCelebrationModalProps {
  levelId: MembershipLevelId | null;
  lifetimePoints: number;
  accessoryId?: string | null;
  onClose: () => void;
  onOpenProfile?: () => void;
}

const LEVEL_CONFETTI = [
  { id: 0, left: '14%', dx: -34, dy: -74, rot: -180, color: '#6B4BF5', w: 8, h: 5 },
  { id: 1, left: '24%', dx: -20, dy: -92, rot: 140, color: '#F05A3C', w: 6, h: 6 },
  { id: 2, left: '34%', dx: -12, dy: -82, rot: -150, color: '#2F7FE8', w: 7, h: 4 },
  { id: 3, left: '46%', dx: -4, dy: -96, rot: 210, color: '#FFC83B', w: 6, h: 6 },
  { id: 4, left: '54%', dx: 8, dy: -88, rot: -200, color: '#14A07F', w: 8, h: 4 },
  { id: 5, left: '66%', dx: 18, dy: -90, rot: 170, color: '#9579FF', w: 6, h: 6 },
  { id: 6, left: '76%', dx: 26, dy: -76, rot: -160, color: '#FF8F78', w: 7, h: 5 },
  { id: 7, left: '86%', dx: 34, dy: -68, rot: 190, color: '#5AAEFF', w: 6, h: 5 },
];

export function LevelUpCelebrationModal({
  levelId,
  lifetimePoints,
  accessoryId = null,
  onClose,
  onOpenProfile,
}: LevelUpCelebrationModalProps) {
  const prefersReducedMotion = Boolean(useReducedMotion());
  const lowEnd = useMemo(() => isLowEndDevice(), []);
  const level = levelId ? getMembershipLevelById(levelId) : null;

  // C8 & C10 & C11: [10, 30, 10] vibrate on open, auto-close after 2.5s, Escape key close
  useEffect(() => {
    if (!levelId) return;
    triggerHapticLevelUp();

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);

    const autoCloseTimer = window.setTimeout(() => {
      onClose();
    }, 2500);

    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.clearTimeout(autoCloseTimer);
    };
  }, [levelId, onClose]);

  const showConfetti = Boolean(level && !prefersReducedMotion && !lowEnd);

  return (
    <AnimatePresence>
      {level && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: prefersReducedMotion ? 0.12 : MOTION_DURATION.base / 1000 }}
          onClick={onClose}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#16131F]/65 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="levelup-modal-title"
        >
          <motion.div
            initial={
              prefersReducedMotion
                ? { opacity: 0 }
                : { opacity: 0, scale: 0.96, y: 10 }
            }
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={
              prefersReducedMotion
                ? { opacity: 0 }
                : { opacity: 0, scale: 0.96, y: 8 }
            }
            transition={{
              duration: prefersReducedMotion ? 0.12 : MOTION_DURATION.base / 1000,
              ease: MOTION_EASE.out,
            }}
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-sm rounded-[28px] bg-white dark:bg-[#1C152B] border border-[#16131F]/12 dark:border-white/12 shadow-2xl p-6 text-center space-y-4 overflow-hidden"
          >
            {/* 1s Confetti Burst (disabled on low-end & prefers-reduced-motion) */}
            {showConfetti && (
              <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-20 h-28 z-10">
                {LEVEL_CONFETTI.map((p, idx) => (
                  <motion.span
                    key={p.id}
                    initial={{ x: 0, y: 0, scale: 0.3, rotate: 0, opacity: 1 }}
                    animate={{
                      x: [0, p.dx * 0.65, p.dx],
                      y: [0, p.dy, 24],
                      scale: [0.4, 1.1, 0.7],
                      rotate: [0, p.rot * 0.6, p.rot],
                      opacity: [1, 1, 0],
                    }}
                    transition={{
                      duration: 0.98,
                      delay: idx * 0.02,
                      times: [0, 0.42, 1],
                      ease: MOTION_EASE.out,
                    }}
                    style={{
                      left: p.left,
                      width: `${p.w}px`,
                      height: `${p.h}px`,
                      backgroundColor: p.color,
                      borderRadius: '2px',
                    }}
                    className="absolute top-0 block"
                  />
                ))}
              </div>
            )}

            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup"
              className="kurioz-icon-btn absolute top-3.5 right-3.5 w-9 h-9 rounded-full flex items-center justify-center text-[#6B6679] dark:text-[#A8A0C0] hover:bg-[#16131F]/6 dark:hover:bg-white/10 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="flex flex-col items-center gap-2 pt-1">
              <div className="relative">
                <MascotBubo
                  pose="celebrate"
                  size="md"
                  accessoryId={accessoryId}
                />
              </div>
              <span
                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold border ${level.badgeClasses}`}
              >
                <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Level baru terbuka</span>
              </span>
            </div>

            <div className="space-y-1">
              <h2
                id="levelup-modal-title"
                className="font-display text-[23px] font-bold text-[#16131F] dark:text-[#F8F7FB] leading-tight"
              >
                Selamat, kamu kini {level.name}
              </h2>
              <p className="text-[13px] text-[#6B6679] dark:text-[#B4ADC9]">
                Total {lifetimePoints.toLocaleString('id-ID')} poin sepanjang masa ·{' '}
                {level.shortTagline}
              </p>
            </div>

            <div className="rounded-2xl bg-[#FAF8FF] dark:bg-white/[0.06] border border-[#16131F]/8 dark:border-white/10 p-3.5 text-left space-y-2">
              <p className="text-[12px] font-semibold text-[#6B6679] dark:text-[#B4ADC9]">
                Keuntungan aktif
              </p>
              <ul className="space-y-1.5">
                {level.perks.map((perk) => (
                  <li
                    key={perk}
                    className="flex items-start gap-2 text-[13px] text-[#261E38] dark:text-[#E8E4F5]"
                  >
                    <Check
                      className="w-4 h-4 text-[#14A07F] dark:text-[#86E6CC] shrink-0 mt-0.5"
                      aria-hidden="true"
                    />
                    <span>{perk}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="flex items-center gap-2 pt-1">
              {onOpenProfile && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenProfile();
                  }}
                  className="kurioz-cta flex-1 py-2.5 px-4 rounded-full border border-[#16131F]/15 dark:border-white/15 text-xs font-semibold text-[#16131F] dark:text-[#F8F7FB] hover:bg-[#FAF8FF] dark:hover:bg-white/10 cursor-pointer min-h-[42px]"
                >
                  Lihat di Profil
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                className="kurioz-cta flex-1 py-2.5 px-4 rounded-full bg-[#6B4BF5] text-white text-xs font-semibold hover:brightness-105 cursor-pointer min-h-[42px]"
              >
                Lanjut
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
