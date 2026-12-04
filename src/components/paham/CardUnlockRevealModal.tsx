import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import { useReducedMotion } from 'motion/react';
import { Sparkles, X } from 'lucide-react';
import type { KoleksiCardUnlockEvent } from '../../lib/pollDebateTypes';
import { isLowEndDevice } from '../../lib/motionTokens';
import { playCardUnlockChime } from '../../lib/soundEffects';
import { WargaCard, WargaCardBack } from './WargaCard';

interface CardUnlockRevealModalProps {
  event: KoleksiCardUnlockEvent | null;
  onViewCollection: () => void;
  onContinue: () => void;
}

const CONFETTI_PIECES = [
  { cx: '-96px', cyPeak: '-72px', cyEnd: '36px', cr: '-140deg', color: '#6B4BF5' },
  { cx: '-68px', cyPeak: '-92px', cyEnd: '28px', cr: '115deg', color: '#FFD23F' },
  { cx: '-42px', cyPeak: '-64px', cyEnd: '44px', cr: '-95deg', color: '#3FD0A8' },
  { cx: '-18px', cyPeak: '-104px', cyEnd: '24px', cr: '160deg', color: '#FF4D4D' },
  { cx: '16px', cyPeak: '-98px', cyEnd: '30px', cr: '-130deg', color: '#1FA2FF' },
  { cx: '44px', cyPeak: '-76px', cyEnd: '42px', cr: '145deg', color: '#F5C43D' },
  { cx: '72px', cyPeak: '-88px', cyEnd: '34px', cr: '-110deg', color: '#8B6CFF' },
  { cx: '98px', cyPeak: '-66px', cyEnd: '40px', cr: '125deg', color: '#3FD0A8' },
  { cx: '-82px', cyPeak: '-44px', cyEnd: '56px', cr: '90deg', color: '#FF4D4D' },
  { cx: '84px', cyPeak: '-46px', cyEnd: '54px', cr: '-105deg', color: '#FFD23F' },
  { cx: '-30px', cyPeak: '-84px', cyEnd: '48px', cr: '150deg', color: '#1FA2FF' },
  { cx: '32px', cyPeak: '-82px', cyEnd: '46px', cr: '-155deg', color: '#6B4BF5' },
];

export function CardUnlockRevealModal({
  event,
  onViewCollection,
  onContinue,
}: CardUnlockRevealModalProps) {
  const prefersReducedMotion = Boolean(useReducedMotion());
  const lowEnd = useMemo(() => isLowEndDevice(), []);
  const [flipped, setFlipped] = useState(false);

  useEffect(() => {
    if (!event) {
      setFlipped(false);
      return;
    }

    if (prefersReducedMotion) {
      setFlipped(true);
      playCardUnlockChime(event.upgradedToGold);
      return;
    }

    setFlipped(false);
    const flipTimer = window.setTimeout(() => {
      setFlipped(true);
      playCardUnlockChime(event.upgradedToGold);
    }, 120);

    return () => {
      window.clearTimeout(flipTimer);
    };
  }, [event, prefersReducedMotion]);

  useEffect(() => {
    if (!event) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onContinue();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [event, onContinue]);

  if (!event) return null;

  const isGold = event.upgradedToGold || event.tier === 'gold';
  const headline = isGold
    ? `Kartu naik ke Emas: ${event.name}`
    : `Kartu baru: ${event.name}`;
  const description = isGold
    ? `Kamu sudah menyelesaikan 10 polling di kategori ${event.categoryLabel}.`
    : event.kind === 'special'
      ? event.cardId === 'valo'
        ? 'Kartu spesial pertama karena kamu sudah ikut menjawab polling.'
        : 'Kartu spesial karena kamu sudah mengumpulkan kartu dari 5 kategori berbeda.'
      : `Masuk ke koleksi Warga Kurioz kategori ${event.categoryLabel}.`;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={headline}
      data-testid="card-unlock-reveal-modal"
      className="fixed inset-0 z-[88] bg-black/55 flex items-center justify-center p-4"
      onClick={onContinue}
    >
      <div
        className="relative w-full max-w-[360px] rounded-[24px] bg-white dark:bg-[#191324] border border-[#231535]/10 dark:border-white/12 p-5 text-center space-y-4 overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onContinue}
          aria-label="Tutup"
          className="absolute top-3.5 right-3.5 w-9 h-9 rounded-full flex items-center justify-center text-[#595270] dark:text-[#B8B0CE] hover:bg-[#F2EFFA] dark:hover:bg-white/10 cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="space-y-1 pt-1">
          {isGold && (
            <div className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md bg-[#FFF4CC] dark:bg-[#F5C43D]/20 text-[#6A4A00] dark:text-[#FFE27A] text-[12px] font-bold">
              <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Naik ke Emas</span>
            </div>
          )}
          <h2 className="font-display text-[20px] font-bold leading-snug text-[#181326] dark:text-[#F8F7FB] px-4">
            {headline}
          </h2>
          <p className="text-[13px] leading-relaxed text-[#595270] dark:text-[#B8B0CE]">
            {description}
          </p>
        </div>

        {/* 3D Flip Card Stage + small confetti burst */}
        <div className="relative mx-auto w-[184px] sm:w-[200px] py-1">
          {!prefersReducedMotion && !lowEnd && flipped && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute left-1/2 top-1/2 z-10"
            >
              {CONFETTI_PIECES.map((piece, idx) => (
                <span
                  key={idx}
                  className="kurioz-confetti-piece absolute block w-2.5 h-2.5 rounded-[3px]"
                  style={
                    {
                      backgroundColor: piece.color,
                      '--cx': piece.cx,
                      '--cy-peak': piece.cyPeak,
                      '--cy-end': piece.cyEnd,
                      '--cr': piece.cr,
                    } as CSSProperties
                  }
                />
              ))}
            </div>
          )}

          {prefersReducedMotion ? (
            <WargaCard
              name={event.name}
              categoryLabel={event.categoryLabel}
              bgColor={event.bgColor}
              goldBgColor={event.goldBgColor}
              assetUrl={event.assetUrl}
              tier={event.tier}
            />
          ) : (
            <div className="warga-flip-scene">
              <div
                className="warga-flip-card"
                data-flipped={flipped ? 'true' : 'false'}
              >
                <div className="warga-flip-face">
                  <WargaCardBack />
                </div>
                <div className="warga-flip-face warga-flip-front">
                  <WargaCard
                    name={event.name}
                    categoryLabel={event.categoryLabel}
                    bgColor={event.bgColor}
                    goldBgColor={event.goldBgColor}
                    assetUrl={event.assetUrl}
                    tier={event.tier}
                  />
                </div>
              </div>
            </div>
          )}
        </div>

        <div className="grid grid-cols-2 gap-2.5 pt-1">
          <button
            type="button"
            onClick={onContinue}
            data-testid="card-unlock-continue-btn"
            className="min-h-[46px] px-3 rounded-xl bg-[#F2EFFA] hover:bg-[#E7E1F6] dark:bg-white/[0.08] dark:hover:bg-white/[0.12] text-[#231535] dark:text-[#F8F7FB] text-[14px] font-semibold transition-colors cursor-pointer"
          >
            Lanjut
          </button>
          <button
            type="button"
            onClick={onViewCollection}
            data-testid="card-unlock-view-collection-btn"
            className="min-h-[46px] px-3 rounded-xl bg-[#6B4BF5] hover:bg-[#5B3CE0] text-white text-[14px] font-semibold transition-colors cursor-pointer"
          >
            Lihat koleksi
          </button>
        </div>
      </div>
    </div>
  );
}
