import { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { OptionLineIcon } from '../../lib/optionIcons';
import type { OptionIconName } from '../../lib/optionIconNames';

const SWEEP_EASE = [0.16, 1, 0.3, 1] as const;

export function LuminousCountUpPct({
  target,
  animateFromZero,
  delayMs = 0,
  durationMs = 820,
  reducedMotion = false,
}: {
  target: number;
  animateFromZero: boolean;
  delayMs?: number;
  durationMs?: number;
  reducedMotion?: boolean;
}) {
  const [val, setVal] = useState(animateFromZero && !reducedMotion ? 0 : target);

  useEffect(() => {
    if (!animateFromZero || reducedMotion) {
      setVal(target);
      return;
    }
    let rafId = 0;
    let startTs = 0;
    const timeoutId = window.setTimeout(() => {
      const step = (ts: number) => {
        if (!startTs) startTs = ts;
        const t = Math.min(1, (ts - startTs) / durationMs);
        // Smooth ease-out quint matching the left-to-right sweep curve
        const eased = 1 - Math.pow(1 - t, 3);
        setVal(Math.round(eased * target));
        if (t < 1) {
          rafId = window.requestAnimationFrame(step);
        } else {
          setVal(target);
        }
      };
      rafId = window.requestAnimationFrame(step);
    }, delayMs);

    return () => {
      window.clearTimeout(timeoutId);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [animateFromZero, delayMs, durationMs, reducedMotion, target]);

  return <>{val}%</>;
}

interface LuminousSurveyTrackProps {
  percentage: number;
  animateFromLeft?: boolean;
  delaySec?: number;
  durationSec?: number;
  heightPx?: number;
  dimmed?: boolean;
  reducedMotion?: boolean;
  lowEnd?: boolean;
}

/**
 * Dark-track luminous lime-to-white progress beam with incandescent leading tip
 * and soft directional ambient glow, animating smoothly from left to right via GPU transform only.
 */
export function LuminousSurveyTrack({
  percentage,
  animateFromLeft = true,
  delaySec = 0,
  durationSec = 0.85,
  heightPx = 10,
  dimmed = false,
  reducedMotion = false,
  lowEnd = false,
}: LuminousSurveyTrackProps) {
  const clampedPct = Math.max(0, Math.min(100, percentage));
  const visualPct = clampedPct > 0 ? Math.max(4, clampedPct) : 0;
  const targetX = `${visualPct - 100}%`;
  const shouldSweep = animateFromLeft && !reducedMotion;

  const transition = reducedMotion
    ? { duration: 0.14 }
    : {
        duration: durationSec,
        delay: delaySec,
        ease: SWEEP_EASE,
      };

  const glowHeight = heightPx >= 10 ? 38 : 26;

  return (
    <div
      className="relative flex-1 flex items-center"
      style={{ minHeight: `${glowHeight}px` }}
    >
      {/* Ambient directional lime-white light halo gliding in lockstep with the leading edge */}
      {!lowEnd && visualPct > 0 && (
        <div
          aria-hidden="true"
          style={{
            WebkitMaskImage:
              'linear-gradient(90deg, transparent 0%, black 4%, black 98%, transparent 100%)',
            maskImage:
              'linear-gradient(90deg, transparent 0%, black 4%, black 98%, transparent 100%)',
          }}
          className="absolute inset-0 pointer-events-none overflow-x-clip"
        >
          <motion.div
            initial={shouldSweep ? { x: '-100%', opacity: 0.15 } : { x: targetX, opacity: 1 }}
            animate={{ x: targetX, opacity: 1 }}
            transition={transition}
            className="absolute inset-0"
          >
            <span
              style={{
                height: `${glowHeight}px`,
                background: dimmed
                  ? 'radial-gradient(ellipse at 86% 50%, rgba(255,255,255,0.28) 0%, rgba(188,232,92,0.22) 32%, transparent 72%)'
                  : 'radial-gradient(ellipse at 86% 50%, rgba(255,255,255,0.78) 0%, rgba(210,248,108,0.56) 24%, rgba(164,218,64,0.24) 54%, transparent 78%)',
                filter: 'blur(5px)',
              }}
              className="absolute -right-[10px] top-1/2 -translate-y-1/2 w-[116px] rounded-full"
            />
          </motion.div>
        </div>
      )}

      {/* Clipped dark charcoal pill track + luminous lime-to-white filled beam */}
      <div
        style={{ height: `${heightPx}px` }}
        className="relative z-10 w-full rounded-full bg-[#32322F] overflow-hidden"
      >
        <motion.div
          initial={shouldSweep ? { x: '-100%' } : { x: targetX }}
          animate={{ x: targetX }}
          transition={transition}
          style={{
            background: dimmed
              ? 'linear-gradient(90deg, rgba(159,214,68,0.45) 0%, rgba(186,232,92,0.64) 72%, rgba(238,252,196,0.9) 100%)'
              : 'linear-gradient(90deg, #A3D946 0%, #BEE85C 56%, #E7FCA8 88%, #FFFFFF 100%)',
          }}
          className="relative w-full h-full rounded-full"
        >
          {!dimmed && visualPct > 0 && (
            <span
              aria-hidden="true"
              className="absolute right-0 inset-y-0 w-[18px] rounded-full bg-gradient-to-r from-transparent via-white/80 to-white"
            />
          )}
        </motion.div>
      </div>
    </div>
  );
}

interface TwoOptionLuminousResultProps {
  leftLabel: string;
  rightLabel: string;
  leftPct: number;
  rightPct: number;
  leftSelected: boolean;
  rightSelected: boolean;
  totalVotes?: number;
  isTie?: boolean;
  animateFromLeft: boolean;
  reducedMotion?: boolean;
  lowEnd?: boolean;
  compact?: boolean;
}

/**
 * Sleek dark-obsidian 2-option survey result bar:
 * [ left % ]  [ ══════════✦───── ]  [ right % ]
 * with left-to-right luminous lime-to-white beam animation.
 */
export function TwoOptionLuminousResult({
  leftLabel,
  rightLabel,
  leftPct,
  rightPct,
  leftSelected,
  rightSelected,
  totalVotes,
  isTie = false,
  animateFromLeft,
  reducedMotion = false,
  lowEnd = false,
  compact = false,
}: TwoOptionLuminousResultProps) {
  const leadPct = Math.max(leftPct, rightPct);
  const metaText =
    typeof totalVotes === 'number' && totalVotes > 0
      ? isTie
        ? `Seri · ${totalVotes.toLocaleString('id-ID')} peserta`
        : `${leadPct}% unggul · ${totalVotes.toLocaleString('id-ID')} peserta`
      : null;

  return (
    <div className="space-y-1">
      <div
        role="img"
        aria-label={`Hasil survei: ${leftLabel} ${leftPct}%, ${rightLabel} ${rightPct}%${
          typeof totalVotes === 'number' && totalVotes > 0 ? `, dari ${totalVotes} peserta` : ''
        }`}
        className={`relative ${
          compact ? 'h-[44px] rounded-[16px] px-3 gap-2.5' : 'h-[56px] rounded-[20px] px-4 gap-3.5'
        } w-full bg-[#161614] border border-white/[0.08] flex items-center overflow-hidden shadow-[inset_0_1px_0_rgba(255,255,255,0.05)]`}
      >
        <span
          className={`relative z-10 ${
            compact ? 'min-w-[38px] text-[15px]' : 'min-w-[44px] text-[17px]'
          } text-left font-bold tabular-nums tracking-[-0.02em] ${
            leftSelected ? 'text-[#E3FA98]' : 'text-[#9B9B96]'
          }`}
        >
          <LuminousCountUpPct
            target={leftPct}
            animateFromZero={animateFromLeft}
            durationMs={820}
            reducedMotion={reducedMotion}
          />
        </span>

        <LuminousSurveyTrack
          percentage={leftPct}
          animateFromLeft={animateFromLeft}
          durationSec={0.85}
          heightPx={compact ? 8 : 10}
          reducedMotion={reducedMotion}
          lowEnd={lowEnd}
        />

        <span
          className={`relative z-10 ${
            compact ? 'min-w-[38px] text-[15px]' : 'min-w-[44px] text-[17px]'
          } text-right font-bold tabular-nums tracking-[-0.02em] ${
            rightSelected ? 'text-[#E3FA98]' : 'text-[#9B9B96]'
          }`}
        >
          <LuminousCountUpPct
            target={rightPct}
            animateFromZero={animateFromLeft}
            durationMs={820}
            reducedMotion={reducedMotion}
          />
        </span>
      </div>
      {metaText && (
        <p className="px-1 text-[11.5px] font-medium tabular-nums text-[#595270] dark:text-[#B4ADC9]">
          {metaText}
        </p>
      )}
    </div>
  );
}

export interface MultiOptionLuminousItem {
  id: string;
  label: string;
  pct: number;
  iconName: OptionIconName;
  isSelected: boolean;
  isLeader?: boolean;
}

interface MultiOptionLuminousResultsProps {
  items: MultiOptionLuminousItem[];
  totalVotes?: number;
  isTie?: boolean;
  animateFromLeft: boolean;
  reducedMotion?: boolean;
  lowEnd?: boolean;
  compact?: boolean;
}

/**
 * Sleek dark-obsidian 3–4 option survey result panel with staggered left-to-right
 * luminous lime-to-white glowing bars.
 */
export function MultiOptionLuminousResults({
  items,
  totalVotes,
  isTie = false,
  animateFromLeft,
  reducedMotion = false,
  lowEnd = false,
  compact = false,
}: MultiOptionLuminousResultsProps) {
  const isDense = compact && items.length >= 4;
  return (
    <div
      role="list"
      aria-label="Hasil survei semua opsi"
      className={`${
        compact
          ? isDense
            ? 'rounded-[18px] px-3 py-2 space-y-1'
            : 'rounded-[18px] px-3.5 py-2.5 space-y-1.5'
          : 'rounded-[22px] px-4 py-3.5 space-y-2.5'
      } bg-[#161614] border border-white/[0.08] overflow-hidden shadow-[inset_0_1px_0_rgba(255,255,255,0.05)]`}
    >
      {typeof totalVotes === 'number' && totalVotes > 0 && (
        <div className="flex items-center justify-between gap-2 pb-0.5 text-[11px] font-medium tabular-nums text-[#B4B4AE]">
          <span>{isTie ? 'Hasil seri' : 'Hasil polling'}</span>
          <span>{totalVotes.toLocaleString('id-ID')} peserta</span>
        </div>
      )}
      {items.map((item, idx) => {
        const highlight = item.isSelected || Boolean(item.isLeader);
        return (
          <div key={item.id} role="listitem" className={isDense ? 'space-y-0' : 'space-y-0.5'}>
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0 flex items-start gap-1.5">
                <span
                  className={`${
                    isDense ? 'w-5 h-5 rounded-[6px]' : 'w-6 h-6 rounded-[8px]'
                  } flex items-center justify-center shrink-0 mt-0.5 ${
                    item.isSelected
                      ? 'bg-[#C4EE5D] text-[#161614]'
                      : 'bg-white/[0.08] text-[#B8B8B2]'
                  }`}
                >
                  <OptionLineIcon
                    name={item.iconName}
                    className={isDense ? 'w-3 h-3' : 'w-3.5 h-3.5'}
                    strokeWidth={2.2}
                  />
                </span>
                <span
                  className={`min-w-0 break-words leading-snug ${
                    isDense ? 'text-[12px]' : compact ? 'text-[12.5px]' : 'text-[13.5px]'
                  } font-semibold tracking-[-0.01em] ${
                    item.isSelected ? 'text-white' : 'text-[#D6D6D1]'
                  }`}
                >
                  {item.label}
                  {item.isSelected && (
                    <span className="ml-1.5 text-[11px] font-semibold text-[#C8F363]">
                      · Pilihanmu
                    </span>
                  )}
                </span>
              </div>

              <span
                className={`shrink-0 ${
                  isDense ? 'text-[13px]' : compact ? 'text-[14px]' : 'text-[15px]'
                } font-bold tabular-nums tracking-[-0.02em] ${
                  item.isSelected ? 'text-[#E3FA98]' : 'text-[#9E9E99]'
                }`}
              >
                <LuminousCountUpPct
                  target={item.pct}
                  animateFromZero={animateFromLeft}
                  delayMs={idx * 75}
                  durationMs={800}
                  reducedMotion={reducedMotion}
                />
              </span>
            </div>

            <LuminousSurveyTrack
              percentage={item.pct}
              animateFromLeft={animateFromLeft}
              delaySec={idx * 0.075}
              durationSec={0.82}
              heightPx={isDense ? 6 : compact ? 7 : 8}
              dimmed={!highlight}
              reducedMotion={reducedMotion}
              lowEnd={lowEnd}
            />
          </div>
        );
      })}
    </div>
  );
}
