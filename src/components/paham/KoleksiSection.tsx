import { useEffect, useRef, useState } from 'react';
import { ChevronRight, Download, Share2, Sparkles, X } from 'lucide-react';
import type { KoleksiCardItem, KoleksiPayload } from '../../lib/pollDebateTypes';
import {
  buildKoleksiShareDataFromPayload,
  renderKoleksiShareCanvas,
} from '../../lib/koleksiShareCanvas';
import { TOTAL_CATEGORY_CARDS, TOTAL_WARGA_CARDS } from '../../lib/wargaKuriozCatalog';
import { WargaCard } from './WargaCard';

interface KoleksiSectionProps {
  koleksi: KoleksiPayload | null;
  loading?: boolean;
  mode?: 'preview' | 'full';
  onTapCard: (card: KoleksiCardItem) => void;
  onStartPolling: () => void;
  onOpenAll?: () => void;
  onKoleksiShared?: () => void;
}

const FLAT_CARD =
  'rounded-[18px] bg-white dark:bg-[#191324] border border-[#231535]/[0.08] dark:border-white/[0.10]';

export function KoleksiSection({
  koleksi,
  loading = false,
  mode = 'full',
  onTapCard,
  onStartPolling,
  onOpenAll,
  onKoleksiShared,
}: KoleksiSectionProps) {
  const cards = koleksi?.cards ?? [];
  const recentOwnedCards = koleksi?.recentOwnedCards ?? [];
  const ownedCount = koleksi?.ownedCount ?? 0;
  const totalCards = koleksi?.totalCards ?? TOTAL_WARGA_CARDS;
  const goldCount = koleksi?.goldCount ?? 0;
  const unlockedCategoryCount = koleksi?.unlockedCategoryCount ?? 0;

  const [shareOpen, setShareOpen] = useState(false);
  const [shareRendering, setShareRendering] = useState(false);
  const [shareNote, setShareNote] = useState<string | null>(null);
  const shareCanvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (!shareOpen || !koleksi) return;
    let cancelled = false;
    setShareRendering(true);
    setShareNote(null);
    const frame = window.requestAnimationFrame(() => {
      const canvas = shareCanvasRef.current;
      if (!canvas || cancelled) return;
      void renderKoleksiShareCanvas(
        canvas,
        buildKoleksiShareDataFromPayload(koleksi)
      ).finally(() => {
        if (!cancelled) setShareRendering(false);
      });
    });
    return () => {
      cancelled = true;
      window.cancelAnimationFrame(frame);
    };
  }, [shareOpen, koleksi]);

  const handleDownloadOrShareImage = async (action: 'share' | 'download') => {
    const canvas = shareCanvasRef.current;
    if (!canvas) return;
    setShareNote(null);

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((b) => resolve(b), 'image/png')
    );
    if (!blob) {
      setShareNote('Gagal menyiapkan gambar koleksi.');
      return;
    }

    if (action === 'share' && typeof navigator !== 'undefined' && navigator.share) {
      try {
        const file = new File([blob], 'koleksi-warga-kurioz.png', { type: 'image/png' });
        const navWithCanShare = navigator as Navigator & {
          canShare?: (data: ShareData) => boolean;
        };
        if (navWithCanShare.canShare && navWithCanShare.canShare({ files: [file] })) {
          await navigator.share({
            files: [file],
            title: 'Koleksi Warga Kurioz',
            text: `Koleksiku di Kurioz: ${ownedCount} dari ${totalCards} kartu Warga Kurioz`,
          });
          onKoleksiShared?.();
          setShareNote('Gambar siap dibagikan.');
          return;
        }
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') return;
      }
    }

    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `koleksi-warga-kurioz-${ownedCount}-kartu.png`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1500);
    onKoleksiShared?.();
    setShareNote('Gambar koleksi berhasil diunduh.');
  };

  const categoryProgressPct = Math.min(
    100,
    Math.round((unlockedCategoryCount / TOTAL_CATEGORY_CARDS) * 100)
  );

  return (
    <section
      aria-label="Koleksi Warga Kurioz"
      data-testid={mode === 'preview' ? 'koleksi-preview-section' : 'koleksi-section'}
      className="space-y-3"
    >
      {/* Header */}
      {mode === 'preview' ? (
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-baseline gap-2 min-w-0">
            <h2 className="font-display text-[18px] font-bold text-[#181326] dark:text-[#F8F7FB]">
              Koleksi
            </h2>
            <span
              data-testid="koleksi-count"
              className="text-[13px] font-medium tabular-nums text-[#595270] dark:text-[#B8B0CE]"
            >
              {ownedCount} dari {totalCards} kartu
            </span>
          </div>

          {onOpenAll && (
            <button
              type="button"
              onClick={onOpenAll}
              data-testid="koleksi-view-all-button"
              className="inline-flex items-center gap-0.5 px-2.5 min-h-[36px] rounded-xl text-[13px] font-semibold text-[#6B4BF5] dark:text-[#C5B3FF] hover:bg-[#F2EFFA] dark:hover:bg-white/[0.06] transition-colors cursor-pointer shrink-0"
            >
              <span>Lihat semua</span>
              <ChevronRight className="w-4 h-4" aria-hidden="true" />
            </button>
          )}
        </div>
      ) : (
        <div className={`${FLAT_CARD} p-4 space-y-3`}>
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-1 min-w-0">
              <p className="text-[12.5px] font-medium text-[#595270] dark:text-[#B8B0CE]">
                Warga Kurioz
              </p>
              <div className="flex flex-wrap items-baseline gap-2">
                <h2
                  data-testid="koleksi-count"
                  className="font-display text-[20px] font-bold tabular-nums text-[#181326] dark:text-[#F8F7FB]"
                >
                  {unlockedCategoryCount} dari {TOTAL_CATEGORY_CARDS} kategori
                </h2>
                {goldCount > 0 && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#FFF4CC] dark:bg-[#F5C43D]/20 text-[#6A4A00] dark:text-[#FFE27A] text-[12px] font-bold tabular-nums">
                    <Sparkles className="w-3 h-3" aria-hidden="true" />
                    {goldCount} Emas
                  </span>
                )}
              </div>
              <p className="text-[12.5px] text-[#595270] dark:text-[#B8B0CE]">
                Total {ownedCount} dari {totalCards} kartu terbuka. Ketuk kartu untuk melihat hasil pollingmu.
              </p>
            </div>

            {ownedCount > 0 && (
              <button
                type="button"
                onClick={() => setShareOpen(true)}
                data-testid="koleksi-share-button"
                className="inline-flex items-center gap-1.5 px-3 min-h-[40px] rounded-xl bg-[#F2EFFA] hover:bg-[#E7E1F6] dark:bg-white/[0.08] dark:hover:bg-white/[0.12] text-[12.5px] font-semibold text-[#231535] dark:text-[#F8F7FB] transition-colors cursor-pointer shrink-0"
              >
                <Share2 className="w-3.5 h-3.5 text-[#6B4BF5] dark:text-[#C5B3FF]" aria-hidden="true" />
                <span>Bagikan koleksiku</span>
              </button>
            )}
          </div>

          <div className="space-y-1">
            <div className="h-2.5 rounded-full bg-[#EFEAFA] dark:bg-white/10 overflow-hidden">
              <div
                className="h-full rounded-full bg-[#6B4BF5] transition-all duration-300"
                style={{ width: `${categoryProgressPct}%` }}
              />
            </div>
            <div className="flex items-center justify-between text-[11.5px] text-[#595270] dark:text-[#B8B0CE]">
              <span>Kartu biasa: 3 polling per kategori</span>
              <span>Kartu Emas: 10 polling</span>
            </div>
          </div>
        </div>
      )}

      {/* Body */}
      {loading && cards.length === 0 ? (
        <div
          className={`${FLAT_CARD} p-3.5 grid ${
            mode === 'preview' ? 'grid-cols-3' : 'grid-cols-3 min-[390px]:grid-cols-4'
          } gap-2.5`}
        >
          {Array.from({ length: mode === 'preview' ? 3 : 8 }).map((_, i) => (
            <div
              key={i}
              className="w-full aspect-[3/4] rounded-[16px] bg-[#EFEAFA] dark:bg-[#241B38] animate-pulse"
            />
          ))}
        </div>
      ) : mode === 'preview' ? (
        ownedCount === 0 ? (
          <div
            data-testid="koleksi-empty-state"
            className={`${FLAT_CARD} p-5 text-center space-y-3`}
          >
            <p className="text-[14px] leading-relaxed text-[#595270] dark:text-[#B8B0CE]">
              Jawab polling pertamamu untuk membuka kartu Valo dan mulai mengumpulkan Warga Kurioz.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2">
              <button
                type="button"
                onClick={onStartPolling}
                data-testid="koleksi-empty-cta"
                className="inline-flex items-center justify-center gap-1.5 px-5 min-h-[44px] rounded-xl bg-[#6B4BF5] hover:bg-[#5B3CE0] text-white text-[14px] font-semibold transition-colors cursor-pointer"
              >
                <span>Jawab polling</span>
                <ChevronRight className="w-4 h-4" aria-hidden="true" />
              </button>
              {onOpenAll && (
                <button
                  type="button"
                  onClick={onOpenAll}
                  className="inline-flex items-center justify-center px-4 min-h-[44px] rounded-xl bg-[#F2EFFA] hover:bg-[#E7E1F6] dark:bg-white/[0.08] text-[#231535] dark:text-[#F8F7FB] text-[13.5px] font-semibold transition-colors cursor-pointer"
                >
                  Lihat {totalCards} karakter
                </button>
              )}
            </div>
          </div>
        ) : (
          <div className={`${FLAT_CARD} p-3 space-y-3`}>
            <div
              data-testid="koleksi-preview-grid"
              className="grid grid-cols-3 gap-2.5"
            >
              {recentOwnedCards.slice(0, 6).map((card) => (
                <button
                  key={card.id}
                  type="button"
                  onClick={() => onTapCard(card)}
                  aria-label={`Buka kartu ${card.name} (${card.categoryLabel})`}
                  data-testid={`koleksi-card-${card.id}`}
                  className="block w-full rounded-[16px] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#6B4BF5] cursor-pointer"
                >
                  <WargaCard
                    name={card.name}
                    categoryLabel={card.categoryLabel}
                    bgColor={card.bgColor}
                    goldBgColor={card.goldBgColor}
                    assetUrl={card.assetUrl}
                    tier={card.tier}
                    newParticipants={card.newParticipantsTotal}
                    compact
                  />
                </button>
              ))}
            </div>

            <div className="flex items-center justify-between gap-2 pt-1 border-t border-[#231535]/[0.06] dark:border-white/[0.08]">
              <button
                type="button"
                onClick={() => setShareOpen(true)}
                data-testid="koleksi-share-button"
                className="inline-flex items-center gap-1.5 px-3 min-h-[38px] rounded-xl bg-[#F2EFFA] hover:bg-[#E7E1F6] dark:bg-white/[0.08] text-[12.5px] font-semibold text-[#231535] dark:text-[#F8F7FB] transition-colors cursor-pointer"
              >
                <Share2 className="w-3.5 h-3.5 text-[#6B4BF5] dark:text-[#C5B3FF]" aria-hidden="true" />
                <span>Bagikan koleksiku</span>
              </button>

              {onOpenAll && (
                <button
                  type="button"
                  onClick={onOpenAll}
                  className="inline-flex items-center gap-1 px-2.5 min-h-[38px] rounded-xl text-[12.5px] font-semibold text-[#595270] dark:text-[#B8B0CE] hover:text-[#181326] dark:hover:text-white cursor-pointer"
                >
                  <span>{unlockedCategoryCount} dari {TOTAL_CATEGORY_CARDS} kategori</span>
                  <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              )}
            </div>
          </div>
        )
      ) : (
        <div
          data-testid="koleksi-grid"
          className="grid grid-cols-3 min-[390px]:grid-cols-4 gap-2.5 sm:gap-3"
        >
          {cards.map((card) => {
            const isLocked = card.tier === 'locked';
            return (
              <button
                key={card.id}
                type="button"
                onClick={() => onTapCard(card)}
                aria-label={
                  isLocked
                    ? `${card.name}, belum terbuka: ${card.lockedRequirementText}`
                    : `Buka kartu ${card.name} (${card.categoryLabel})`
                }
                data-testid={`koleksi-card-${card.id}`}
                className="flex flex-col items-stretch text-left rounded-[16px] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#6B4BF5] cursor-pointer"
              >
                <WargaCard
                  name={card.name}
                  categoryLabel={card.categoryLabel}
                  bgColor={card.bgColor}
                  goldBgColor={card.goldBgColor}
                  assetUrl={card.assetUrl}
                  tier={card.tier}
                  newParticipants={card.newParticipantsTotal}
                  compact
                />

                {isLocked ? (
                  <div className="mt-1.5 px-0.5 space-y-0.5">
                    <p className="text-[11px] font-bold leading-tight text-[#181326] dark:text-[#F8F7FB] truncate">
                      {card.name}
                    </p>
                    <p className="text-[10.5px] leading-snug text-[#595270] dark:text-[#B8B0CE] line-clamp-2">
                      {card.lockedRequirementText}
                    </p>
                  </div>
                ) : (
                  <div className="mt-1.5 px-0.5">
                    <p className="text-[10.5px] leading-snug font-medium text-[#595270] dark:text-[#B8B0CE] truncate">
                      {card.tier === 'gold'
                        ? 'Kartu Emas'
                        : card.answeredPollsCount > 0
                          ? `${card.answeredPollsCount} polling dijawab`
                          : card.categoryLabel}
                    </p>
                  </div>
                )}
              </button>
            );
          })}
        </div>
      )}

      {/* Share Koleksi Modal (1080x1350 PNG, strictly zero personal info) */}
      {shareOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Bagikan koleksiku"
          className="fixed inset-0 z-[85] bg-black/50 flex items-center justify-center p-4"
          onClick={() => setShareOpen(false)}
        >
          <div
            className="w-full max-w-[400px] rounded-[20px] bg-white dark:bg-[#191324] border border-[#231535]/10 dark:border-white/12 p-4 space-y-3.5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-display text-[17px] font-bold text-[#181326] dark:text-[#F8F7FB]">
                Bagikan koleksiku
              </h3>
              <button
                type="button"
                onClick={() => setShareOpen(false)}
                aria-label="Tutup bagikan koleksi"
                className="w-9 h-9 rounded-full flex items-center justify-center text-[#595270] dark:text-[#B8B0CE] hover:bg-[#F2EFFA] dark:hover:bg-white/10 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="w-full aspect-[4/5] rounded-2xl overflow-hidden bg-[#FAF8FF] border border-[#231535]/[0.08] flex items-center justify-center relative">
              <canvas
                ref={shareCanvasRef}
                className="w-full h-full object-contain"
              />
              {shareRendering && (
                <div className="absolute inset-0 bg-white/75 flex items-center justify-center text-[13px] font-medium text-[#595270]">
                  Menyiapkan gambar...
                </div>
              )}
            </div>

            <p className="text-[12px] text-[#595270] dark:text-[#B8B0CE]">
              Hanya menampilkan kartu Warga Kurioz milikmu, tanpa nama atau pilihan jawaban.
            </p>

            {shareNote && (
              <p className="text-[12.5px] font-medium text-[#6B4BF5] dark:text-[#C5B3FF]">
                {shareNote}
              </p>
            )}

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={shareRendering}
                onClick={() => void handleDownloadOrShareImage('share')}
                className="min-h-[44px] px-3 rounded-xl bg-[#6B4BF5] hover:bg-[#5B3CE0] text-white text-[13.5px] font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-50 cursor-pointer"
              >
                <Share2 className="w-4 h-4" aria-hidden="true" />
                <span>Bagikan</span>
              </button>
              <button
                type="button"
                disabled={shareRendering}
                onClick={() => void handleDownloadOrShareImage('download')}
                className="min-h-[44px] px-3 rounded-xl bg-[#F2EFFA] hover:bg-[#E7E1F6] dark:bg-white/[0.08] dark:hover:bg-white/[0.12] text-[#231535] dark:text-[#F8F7FB] text-[13.5px] font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-50 cursor-pointer"
              >
                <Download className="w-4 h-4" aria-hidden="true" />
                <span>Unduh PNG</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
