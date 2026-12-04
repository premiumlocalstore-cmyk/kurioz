import { useState } from 'react';
import type { WargaCardTier } from '../../lib/wargaKuriozCatalog';

export interface WargaCardProps {
  name: string;
  categoryLabel: string;
  bgColor: string;
  goldBgColor: string;
  assetUrl: string;
  tier: WargaCardTier;
  newParticipants?: number;
  compact?: boolean;
  className?: string;
}

/**
 * 3:4 collectible "Warga Kurioz" character card.
 * Flat 2D poster style: 16px rounded corners, solid saturated fill (or gold + subtle shimmer),
 * top-left "Warga\nKurioz", centered transparent WebP, bottom-left "kurioz", bottom-right name + category.
 * Locked state renders a crisp black silhouette on flat gray.
 */
export function WargaCard({
  name,
  categoryLabel,
  bgColor,
  goldBgColor,
  assetUrl,
  tier,
  newParticipants = 0,
  compact = false,
  className = '',
}: WargaCardProps) {
  const [imgFailed, setImgFailed] = useState(false);

  const isLocked = tier === 'locked';
  const isGold = tier === 'gold';
  const isWhiteSurface = !isLocked && !isGold && bgColor.toUpperCase() === '#FFFFFF';

  const surfaceBg = isLocked ? undefined : isGold ? goldBgColor : bgColor;

  return (
    <div
      className={[
        'relative w-full aspect-[3/4] rounded-[16px] overflow-hidden select-none flex flex-col justify-between text-left',
        compact ? 'p-2' : 'p-2.5 sm:p-3',
        isLocked
          ? 'bg-[#EAE7F2] dark:bg-[#241E33] border border-[#231535]/[0.10] dark:border-white/[0.12]'
          : isWhiteSurface
            ? 'border border-[#231535]/[0.16]'
            : 'border border-black/[0.12]',
        isGold ? 'warga-gold-shimmer' : '',
        className,
      ].join(' ')}
      style={surfaceBg ? { backgroundColor: surfaceBg } : undefined}
    >
      {/* Top row: "Warga\nKurioz" + optional Emas / +N badge */}
      <div className="relative z-[2] flex items-start justify-between gap-1">
        <span
          className={[
            'font-display font-bold leading-[1.02] tracking-[-0.01em] whitespace-pre-line',
            compact ? 'text-[9.5px]' : 'text-[11px] sm:text-[12px]',
            isLocked ? 'text-[#595270]/70 dark:text-[#A9A1C2]/70' : 'text-[#14111C]',
          ].join(' ')}
        >
          {'Warga\nKurioz'}
        </span>

        <div className="flex flex-col items-end gap-1 shrink-0">
          {isGold && (
            <span
              className={[
                'rounded-[6px] bg-[#181326] text-[#FFE27A] font-bold leading-none',
                compact ? 'px-1.5 py-0.5 text-[8.5px]' : 'px-2 py-0.5 text-[10px]',
              ].join(' ')}
            >
              Emas
            </span>
          )}
          {!isLocked && newParticipants >= 1 && (
            <span
              className={[
                'rounded-full bg-[#6B4BF5] text-white font-bold tabular-nums leading-none border border-white/80',
                compact ? 'px-1.5 py-0.5 text-[9px]' : 'px-1.5 py-0.5 text-[10px]',
              ].join(' ')}
            >
              +{newParticipants}
              <span className="sr-only"> {newParticipants} peserta baru</span>
            </span>
          )}
        </div>
      </div>

      {/* Centered character artwork */}
      <div className="relative z-[1] flex-1 flex items-center justify-center min-h-0 my-0.5">
        {!imgFailed ? (
          <img
            src={assetUrl}
            alt={isLocked ? `Siluet ${name}` : name}
            loading="lazy"
            decoding="async"
            width={256}
            height={256}
            onError={() => setImgFailed(true)}
            className={[
              'w-[88%] h-[88%] object-contain pointer-events-none select-none',
              isLocked ? 'brightness-0 opacity-75 dark:opacity-80' : '',
            ].join(' ')}
          />
        ) : (
          <div
            className={[
              'w-12 h-12 rounded-full flex items-center justify-center font-display font-bold text-[15px]',
              isLocked
                ? 'bg-black/25 text-white/80'
                : 'bg-black/10 text-[#14111C]',
            ].join(' ')}
          >
            {name.slice(0, 2)}
          </div>
        )}
      </div>

      {/* Bottom row: "kurioz" left, character name + category right */}
      <div className="relative z-[2] flex items-end justify-between gap-1.5 min-w-0">
        <span
          className={[
            'font-display font-bold tracking-[-0.02em] leading-none shrink-0',
            compact ? 'text-[9.5px]' : 'text-[11px] sm:text-[12px]',
            isLocked ? 'text-[#595270]/65 dark:text-[#A9A1C2]/65' : 'text-[#14111C]',
          ].join(' ')}
        >
          kurioz
        </span>

        <div className="min-w-0 text-right leading-[1.08]">
          <p
            className={[
              'font-display font-bold truncate',
              compact ? 'text-[9.5px]' : 'text-[11.5px] sm:text-[12.5px]',
              isLocked ? 'text-[#4B4560] dark:text-[#B8B0CE]' : 'text-[#14111C]',
            ].join(' ')}
          >
            {name}
          </p>
          <p
            className={[
              'font-medium truncate',
              compact ? 'text-[8px]' : 'text-[9.5px] sm:text-[10px]',
              isLocked ? 'text-[#6A6382] dark:text-[#968EAE]' : 'text-[#14111C]/80',
            ].join(' ')}
          >
            {categoryLabel}
          </p>
        </div>
      </div>
    </div>
  );
}

/**
 * Face-down back of a Warga Kurioz card for the 600ms reveal flip animation.
 */
export function WargaCardBack({ className = '' }: { className?: string }) {
  return (
    <div
      className={[
        'relative w-full aspect-[3/4] rounded-[16px] overflow-hidden select-none bg-[#6B4BF5] border-2 border-[#181326] p-3 flex flex-col items-center justify-between text-white',
        className,
      ].join(' ')}
    >
      <div className="w-full flex items-center justify-between text-[11px] font-bold tracking-[-0.01em] opacity-90">
        <span>Warga Kurioz</span>
        <span>•</span>
      </div>

      <div className="w-20 h-20 rounded-full bg-white/15 border-2 border-white/40 flex items-center justify-center">
        <span className="font-display text-[30px] font-bold tracking-[-0.03em] text-white">
          k
        </span>
      </div>

      <span className="font-display text-[13px] font-bold tracking-[-0.02em] opacity-95">
        kurioz
      </span>
    </div>
  );
}
