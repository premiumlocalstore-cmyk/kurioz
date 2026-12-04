import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { ArrowUpRight } from 'lucide-react';
import type { CoreCategory } from '../../../data/curatedArticles';
import { CATEGORY_THEME, type MascotPose } from './designTokens';
import { MascotBubo } from './MascotBubo';
import { FloatingOrnaments } from './FloatingOrnaments';

interface PrimaryPillButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  children: ReactNode;
  fullWidth?: boolean;
  size?: 'sm' | 'md' | 'lg';
}

/**
 * Primary CTA Pill Button: Solid crisp white pill on velvet dark (obsidian pill on light),
 * matching the signature "Start course now" button.
 */
export function PrimaryPillButton({
  children,
  fullWidth = false,
  size = 'md',
  className = '',
  disabled,
  ...rest
}: PrimaryPillButtonProps) {
  const sizeCls =
    size === 'lg'
      ? 'h-13 px-7 text-[15px]'
      : size === 'sm'
        ? 'min-h-[44px] px-4 py-2 text-xs'
        : 'min-h-[46px] px-6 py-2.5 text-sm';

  return (
    <button
      disabled={disabled}
      className={`inline-flex items-center justify-center gap-2 font-display font-semibold tracking-tight whitespace-nowrap cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed disabled:shadow-none ${
        disabled
          ? 'bg-[#E2E0EC] dark:bg-white/10 text-[#7A748E] dark:text-[#87809B] rounded-full'
          : 'paham-cta-pill'
      } ${sizeCls} ${fullWidth ? 'w-full' : ''} ${className}`}
      {...rest}
    >
      {children}
    </button>
  );
}

interface CategoryChipProps {
  category: CoreCategory;
  label?: string;
  neutral?: boolean;
  onPastel?: boolean;
  size?: 'sm' | 'md';
}

/**
 * Clean category label chip. Supports standard dark-glass/light surfaces,
 * inside-pastel-card contrast mode (`onPastel`), and neutral slate for sensitive news.
 */
export function CategoryChip({
  category,
  label,
  neutral = false,
  onPastel = false,
  size = 'sm',
}: CategoryChipProps) {
  const theme = CATEGORY_THEME[category];
  const displayLabel = label?.trim() || category;
  const padCls = size === 'md' ? 'px-3 py-1 text-[13px]' : 'px-2.5 py-0.5 text-[13px]';

  if (neutral) {
    return (
      <span
        className={`inline-flex items-center gap-1.5 rounded-full font-semibold whitespace-nowrap bg-[#E6E7EE] dark:bg-white/10 text-[#3F4252] dark:text-[#D5D7E2] ${padCls}`}
      >
        <span className="w-1.5 h-1.5 rounded-full bg-[#686C80] dark:bg-[#A6AAB8]" />
        <span>{displayLabel}</span>
      </span>
    );
  }

  if (onPastel) {
    return (
      <span
        className={`inline-flex items-center gap-1.5 rounded-full font-semibold whitespace-nowrap backdrop-blur-sm ${theme.pastelPillBg} ${padCls}`}
      >
        <span>{displayLabel}</span>
      </span>
    );
  }

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full font-semibold whitespace-nowrap ${theme.chipBg} ${theme.chipText} ${padCls}`}
    >
      <span className={`w-1.5 h-1.5 rounded-full ${theme.dotColor}`} />
      <span>{displayLabel}</span>
    </span>
  );
}

/**
 * Circular Progress Ring (matches the signature "87%" progress ring widget).
 */
export function ProgressRing({
  percentage,
  size = 64,
  strokeWidth = 4.5,
  accentColor = '#F3B4E8',
  label,
}: {
  percentage: number;
  size?: number;
  strokeWidth?: number;
  accentColor?: string;
  label?: string;
}) {
  const clamped = Math.max(0, Math.min(100, Math.round(percentage)));
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (clamped / 100) * circumference;

  return (
    <div
      className="relative inline-flex items-center justify-center shrink-0"
      style={{ width: size, height: size }}
      aria-label={`Progres ${clamped}%`}
    >
      <svg width={size} height={size} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="currentColor"
          strokeWidth={strokeWidth}
          className="text-[#12101A]/10 dark:text-white/12"
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={accentColor}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          style={{ transition: 'stroke-dashoffset 550ms cubic-bezier(0.22, 1, 0.36, 1)' }}
        />
      </svg>
      <span className="absolute font-display text-[15px] font-semibold tabular-nums text-[#12101A] dark:text-[#F8F7FB]">
        {label ?? `${clamped}%`}
      </span>
    </div>
  );
}

/**
 * Signature solid white circular diagonal arrow badge (`↗`) placed top-right on pastel fluid cards.
 */
export function PastelArrowBadge({
  size = 'md',
  className = '',
}: {
  size?: 'sm' | 'md';
  className?: string;
}) {
  const dim = size === 'sm' ? 'w-8 h-8' : 'w-9 h-9';
  return (
    <span
      aria-hidden="true"
      className={`inline-flex items-center justify-center rounded-full bg-white text-[#12101A] shadow-[0_6px_16px_rgba(18,16,26,0.14)] shrink-0 transition-transform duration-200 group-hover:scale-105 ${dim} ${className}`}
    >
      <ArrowUpRight className={size === 'sm' ? 'w-4 h-4' : 'w-[18px] h-[18px]'} />
    </span>
  );
}

interface EmptyErrorStateProps {
  pose?: MascotPose;
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
  secondaryLabel?: string;
  onSecondaryAction?: () => void;
  showOrnaments?: boolean;
}

/**
 * Empty State & Error State ramah dengan maskot resmi Kurioz (Valo) + CTA pill.
 */
export function EmptyErrorState({
  pose = 'sorry',
  title,
  description,
  actionLabel,
  onAction,
  secondaryLabel,
  onSecondaryAction,
  showOrnaments = true,
}: EmptyErrorStateProps) {
  return (
    <div className="relative overflow-hidden paham-card p-8 sm:p-10 text-center space-y-5">
      {showOrnaments && <FloatingOrnaments variant="empty" />}
      <div className="relative z-10 flex flex-col items-center space-y-4">
        <MascotBubo pose={pose} size="lg" float />
        <div className="space-y-1.5 max-w-sm">
          <h2 className="font-display text-[20px] sm:text-[22px] font-semibold text-[#12101A] dark:text-[#F8F7FB] leading-snug">
            {title}
          </h2>
          <p className="text-sm text-[#4E4668] dark:text-[#C5BFD9] leading-relaxed">
            {description}
          </p>
        </div>
        {(actionLabel || secondaryLabel) && (
          <div className="pt-1 flex flex-wrap items-center justify-center gap-3">
            {actionLabel && onAction && (
              <PrimaryPillButton type="button" onClick={onAction}>
                {actionLabel}
              </PrimaryPillButton>
            )}
            {secondaryLabel && onSecondaryAction && (
              <button
                type="button"
                onClick={onSecondaryAction}
                className="px-5 py-2.5 rounded-full bg-[#EFEDF7] dark:bg-white/10 hover:bg-[#E5E2F2] dark:hover:bg-white/15 text-[#12101A] dark:text-[#F8F7FB] text-xs font-semibold transition-transform active:scale-95 cursor-pointer min-h-[44px]"
              >
                {secondaryLabel}
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

/**
 * Micro-animation partikel halus untuk tombol Like / Simpan.
 */
export function ActionParticleBurst({
  active,
  color = '#F9C6EE',
}: {
  active: boolean;
  color?: string;
}) {
  const prefersReduced = useReducedMotion();
  if (prefersReduced) return null;

  const dots = [
    { x: -14, y: -14 },
    { x: 14, y: -14 },
    { x: -18, y: 2 },
    { x: 18, y: 2 },
    { x: 0, y: -20 },
  ];

  return (
    <AnimatePresence>
      {active && (
        <span
          className="pointer-events-none absolute inset-0 flex items-center justify-center"
          aria-hidden="true"
        >
          {dots.map((d, i) => (
            <motion.span
              key={i}
              initial={{ opacity: 0.95, scale: 0.5, x: 0, y: 0 }}
              animate={{ opacity: 0, scale: 1.1, x: d.x, y: d.y }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.42, ease: [0.22, 1, 0.36, 1] }}
              style={{ backgroundColor: color }}
              className="absolute w-1.5 h-1.5 rounded-full"
            />
          ))}
        </span>
      )}
    </AnimatePresence>
  );
}
