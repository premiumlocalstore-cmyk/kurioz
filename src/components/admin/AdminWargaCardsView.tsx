import { useCallback, useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Download,
  RefreshCw,
  RotateCcw,
  Search,
  Sparkles,
  Wand2,
} from 'lucide-react';
import { adminApi } from '../../lib/adminApi';
import type {
  AdminKoleksiSharePreview,
  AdminWargaCardRow,
  AdminWargaCardsOverview,
} from '../../admin-server/debatePollStore';
import {
  TOTAL_CATEGORY_CARDS,
  TOTAL_WARGA_CARDS,
  type WargaCardId,
  type WargaCardTier,
} from '../../lib/wargaKuriozCatalog';
import {
  renderKoleksiShareCanvas,
  renderRecentResultExperimentCanvas,
} from '../../lib/koleksiShareCanvas';
import { WargaCard } from '../paham/WargaCard';

function formatKb(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 KB';
  return `${(bytes / 1024).toFixed(1)} KB`;
}

export function AdminWargaCardsView() {
  const [overview, setOverview] = useState<AdminWargaCardsOverview | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [previewTier, setPreviewTier] = useState<'regular' | 'gold'>('regular');
  const [busyCardId, setBusyCardId] = useState<WargaCardId | null>(null);
  const [busyMode, setBusyMode] = useState<'ai' | 'vector' | null>(null);
  const [cacheBusters, setCacheBusters] = useState<Partial<Record<WargaCardId, number>>>({});

  // Admin WhatsApp preview helper (by public shareCode, zero personal data)
  const [shareCodeInput, setShareCodeInput] = useState<string>('');
  const [previewLoading, setPreviewLoading] = useState<boolean>(false);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [sharePreview, setSharePreview] = useState<AdminKoleksiSharePreview | null>(null);
  const koleksiCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const recentCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await adminApi.getWargaCardsOverview();
      setOverview(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat daftar kartu Warga Kurioz.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  const handleRegenerate = async (card: AdminWargaCardRow, mode: 'ai' | 'vector') => {
    setBusyCardId(card.id);
    setBusyMode(mode);
    setError(null);
    setStatusMessage(null);
    try {
      const res = await adminApi.regenerateWargaCard(card.id, mode);
      if (!res.ok) {
        setError(res.error || `Gagal memperbarui ilustrasi ${card.name}.`);
      } else {
        setCacheBusters((prev) => ({ ...prev, [card.id]: Date.now() }));
        setStatusMessage(
          mode === 'ai'
            ? `Ilustrasi AI ${card.name} selesai diperbarui (${formatKb(res.asset?.sizeBytes ?? 0)}).`
            : `Ilustrasi vektor ${card.name} berhasil dikembalikan (${formatKb(res.asset?.sizeBytes ?? 0)}).`
        );
        await loadOverview();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : `Gagal memproses ${card.name}.`);
    } finally {
      setBusyCardId(null);
      setBusyMode(null);
    }
  };

  const handleLoadSharePreview = async () => {
    const code = shareCodeInput.trim();
    if (!code) {
      setPreviewError('Masukkan kode berbagi (share code) terlebih dahulu.');
      return;
    }
    setPreviewLoading(true);
    setPreviewError(null);
    setSharePreview(null);
    try {
      const res = await adminApi.getKoleksiPreviewByShareCode(code);
      if (!res.ok || !res.preview?.ok) {
        setPreviewError(res.preview?.error || 'Kode berbagi tidak ditemukan.');
        return;
      }
      setSharePreview(res.preview);
    } catch (err) {
      setPreviewError(err instanceof Error ? err.message : 'Gagal memuat pratinjau koleksi.');
    } finally {
      setPreviewLoading(false);
    }
  };

  useEffect(() => {
    if (!sharePreview?.ok || !sharePreview.cards) return;
    let cancelled = false;
    const frame = window.requestAnimationFrame(() => {
      if (cancelled) return;
      const cardsList = sharePreview.cards ?? [];
      const goldCount = cardsList.filter((c) => c.tier === 'gold').length;
      const unlockedCategoryCount = cardsList.filter(
        (c) => c.id !== 'valo' && c.id !== 'si-peta' && c.tier !== 'locked'
      ).length;

      if (koleksiCanvasRef.current) {
        void renderKoleksiShareCanvas(koleksiCanvasRef.current, {
          ownedCount: sharePreview.ownedCount ?? 0,
          totalCards: sharePreview.totalCards ?? TOTAL_WARGA_CARDS,
          goldCount,
          unlockedCategoryCount,
          cards: cardsList,
        });
      }

      if (recentCanvasRef.current && sharePreview.recentPoll) {
        void renderRecentResultExperimentCanvas(recentCanvasRef.current, {
          title: sharePreview.recentPoll.title,
          category: sharePreview.recentPoll.category,
          totalVotes: sharePreview.recentPoll.totalVotes,
          newParticipants: sharePreview.recentPoll.newParticipants,
          options: sharePreview.recentPoll.options.map((o) => ({
            id: o.id,
            label: o.label,
            count: o.count,
            pct: o.percentage,
          })),
          valoAssetUrl: '/warga-kurioz/valo.webp',
        });
      }
    });
    return () => {
      cancelled = true;
      window.cancelAnimationFrame(frame);
    };
  }, [sharePreview]);

  const downloadCanvasPng = (canvas: HTMLCanvasElement | null, filename: string) => {
    if (!canvas) return;
    canvas.toBlob((blob) => {
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1500);
    }, 'image/png');
  };

  return (
    <div className="space-y-6" data-testid="admin-warga-cards-view">
      {/* Header & Asset Health Summary */}
      <section className="rounded-2xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-[#121721] p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-lg font-bold text-stone-950 dark:text-slate-100">
              Kartu Warga Kurioz ({TOTAL_WARGA_CARDS} karakter)
            </h1>
            <p className="text-xs text-stone-500 dark:text-slate-400 mt-0.5">
              {TOTAL_CATEGORY_CARDS} karakter kategori + 2 kartu spesial (Valo &amp; Si Peta). Aset transparan 768x768 WebP dengan batas ukuran di bawah 120 KB per karakter.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-xl border border-stone-200 dark:border-slate-700 p-0.5 bg-stone-50 dark:bg-slate-900">
              <button
                type="button"
                onClick={() => setPreviewTier('regular')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                  previewTier === 'regular'
                    ? 'bg-stone-950 dark:bg-violet-600 text-white'
                    : 'text-stone-600 dark:text-slate-300'
                }`}
              >
                Tampilan biasa
              </button>
              <button
                type="button"
                onClick={() => setPreviewTier('gold')}
                className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                  previewTier === 'gold'
                    ? 'bg-amber-500 text-stone-950'
                    : 'text-stone-600 dark:text-slate-300'
                }`}
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Pratinjau Emas</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => void loadOverview()}
              disabled={loading}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-stone-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-stone-700 dark:text-slate-200 hover:bg-stone-50 dark:hover:bg-slate-800 cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Muat ulang</span>
            </button>
          </div>
        </div>

        {overview && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="rounded-xl bg-stone-50 dark:bg-slate-900/60 border border-stone-200/70 dark:border-slate-800 p-3">
              <p className="text-[11px] font-semibold text-stone-500 dark:text-slate-400">
                Aset siap
              </p>
              <p className="text-lg font-bold tabular-nums text-stone-950 dark:text-white mt-0.5">
                {overview.assetsReadyCount} / {overview.totalCards}
              </p>
            </div>
            <div className="rounded-xl bg-stone-50 dark:bg-slate-900/60 border border-stone-200/70 dark:border-slate-800 p-3">
              <p className="text-[11px] font-semibold text-stone-500 dark:text-slate-400">
                Ukuran terkecil
              </p>
              <p className="text-lg font-bold tabular-nums text-stone-950 dark:text-white mt-0.5">
                {formatKb(overview.sizeStats.minBytes)}
              </p>
            </div>
            <div className="rounded-xl bg-stone-50 dark:bg-slate-900/60 border border-stone-200/70 dark:border-slate-800 p-3">
              <p className="text-[11px] font-semibold text-stone-500 dark:text-slate-400">
                Ukuran rata-rata
              </p>
              <p className="text-lg font-bold tabular-nums text-stone-950 dark:text-white mt-0.5">
                {formatKb(overview.sizeStats.avgBytes)}
              </p>
            </div>
            <div className="rounded-xl bg-stone-50 dark:bg-slate-900/60 border border-stone-200/70 dark:border-slate-800 p-3">
              <p className="text-[11px] font-semibold text-stone-500 dark:text-slate-400">
                Ukuran terbesar (batas 120 KB)
              </p>
              <p
                className={`text-lg font-bold tabular-nums mt-0.5 ${
                  overview.sizeStats.maxBytes <= overview.maxAssetBudgetBytes
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : 'text-rose-600 dark:text-rose-400'
                }`}
              >
                {formatKb(overview.sizeStats.maxBytes)}
              </p>
            </div>
          </div>
        )}

        {statusMessage && (
          <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/60 px-3.5 py-2.5 text-xs font-medium text-emerald-800 dark:text-emerald-200 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{statusMessage}</span>
          </div>
        )}

        {error && (
          <div className="rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800/60 px-3.5 py-2.5 text-xs font-medium text-rose-700 dark:text-rose-200">
            {error}
          </div>
        )}
      </section>

      {/* 12 Warga Kurioz Card Grid */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
        {(overview?.items ?? []).map((card) => {
          const isBusy = busyCardId === card.id;
          const buster = cacheBusters[card.id] ?? (card.updatedAt ? Date.parse(card.updatedAt) : 0);
          const assetSrc = buster ? `${card.assetUrl}?v=${buster}` : card.assetUrl;
          const withinBudget =
            card.exists && card.sizeBytes > 0 && card.sizeBytes <= (overview?.maxAssetBudgetBytes ?? 122880);
          const shownTier: WargaCardTier =
            previewTier === 'gold' && card.kind === 'category' ? 'gold' : 'regular';

          return (
            <div
              key={card.id}
              data-testid={`admin-warga-card-${card.id}`}
              className="rounded-2xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-[#121721] p-4 flex flex-col gap-3"
            >
              <div className="w-full max-w-[200px] mx-auto">
                <WargaCard
                  name={card.name}
                  categoryLabel={card.categoryLabel}
                  bgColor={card.bgColor}
                  goldBgColor={card.goldBgColor}
                  assetUrl={assetSrc}
                  tier={shownTier}
                />
              </div>

              <div className="space-y-1 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-sm font-bold text-stone-950 dark:text-white truncate">
                    {card.order}. {card.name}
                  </h2>
                  <span className="text-[11px] font-semibold px-2 py-0.5 rounded-md bg-stone-100 dark:bg-slate-800 text-stone-600 dark:text-slate-300 shrink-0">
                    {card.categoryLabel}
                  </span>
                </div>
                <p className="text-xs text-stone-500 dark:text-slate-400 leading-snug">
                  {card.visualConcept}
                </p>
                <div className="flex flex-wrap items-center justify-between gap-1 pt-1 text-[11px] tabular-nums">
                  <span
                    className={
                      withinBudget
                        ? 'font-semibold text-emerald-700 dark:text-emerald-400'
                        : 'font-semibold text-rose-600 dark:text-rose-400'
                    }
                  >
                    {card.exists ? `${card.width}x${card.height} · ${formatKb(card.sizeBytes)}` : 'Belum ada file'}
                  </span>
                  <span className="text-stone-500 dark:text-slate-400">
                    {card.regularOwnersCount} biasa · {card.goldOwnersCount} Emas
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 pt-1">
                <button
                  type="button"
                  disabled={busyCardId !== null}
                  onClick={() => void handleRegenerate(card, 'ai')}
                  className="inline-flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-xl bg-violet-600 hover:bg-violet-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                >
                  <Wand2 className={`w-3.5 h-3.5 ${isBusy && busyMode === 'ai' ? 'animate-spin' : ''}`} />
                  <span>{isBusy && busyMode === 'ai' ? 'Proses...' : 'Generate ulang'}</span>
                </button>
                <button
                  type="button"
                  disabled={busyCardId !== null}
                  onClick={() => void handleRegenerate(card, 'vector')}
                  className="inline-flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-xl border border-stone-200 dark:border-slate-700 bg-stone-50 dark:bg-slate-900 hover:bg-stone-100 dark:hover:bg-slate-800 text-stone-700 dark:text-slate-200 text-xs font-semibold cursor-pointer disabled:opacity-50"
                >
                  <RotateCcw className={`w-3.5 h-3.5 ${isBusy && busyMode === 'vector' ? 'animate-spin' : ''}`} />
                  <span>{isBusy && busyMode === 'vector' ? 'Proses...' : 'Reset vektor'}</span>
                </button>
              </div>
            </div>
          );
        })}
      </section>

      {/* WhatsApp Share-Code Preview Tool (Privacy-safe, zero personal data) */}
      <section className="rounded-2xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-[#121721] p-5 space-y-4">
        <div>
          <h2 className="text-base font-bold text-stone-950 dark:text-white">
            Pratinjau gambar WhatsApp dari kode berbagi
          </h2>
          <p className="text-xs text-stone-500 dark:text-slate-400 mt-0.5">
            Masukkan kode berbagi (share code) untuk menyiapkan gambar koleksi {TOTAL_WARGA_CARDS} kartu Warga Kurioz atau hasil polling terbaru (1080x1350 PNG) tanpa nama atau pilihan pribadi.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            type="text"
            value={shareCodeInput}
            onChange={(e) => setShareCodeInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') void handleLoadSharePreview();
            }}
            placeholder="Contoh: kz_a1b2c3"
            className="flex-1 min-w-[200px] max-w-[320px] px-3.5 py-2 rounded-xl border border-stone-200 dark:border-slate-700 bg-stone-50 dark:bg-slate-900 text-sm text-stone-900 dark:text-white"
          />
          <button
            type="button"
            disabled={previewLoading}
            onClick={() => void handleLoadSharePreview()}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-stone-950 dark:bg-violet-600 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
          >
            <Search className="w-3.5 h-3.5" />
            <span>{previewLoading ? 'Memuat...' : 'Muat pratinjau'}</span>
          </button>
        </div>

        {previewError && (
          <p className="text-xs font-medium text-rose-600 dark:text-rose-400">{previewError}</p>
        )}

        {sharePreview?.ok && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1">
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-bold text-stone-800 dark:text-slate-200">
                  Kartu Koleksi ({sharePreview.ownedCount ?? 0}/{sharePreview.totalCards ?? TOTAL_WARGA_CARDS})
                </p>
                <button
                  type="button"
                  onClick={() =>
                    downloadCanvasPng(
                      koleksiCanvasRef.current,
                      `warga-kurioz-${sharePreview.shareCode || 'koleksi'}.png`
                    )
                  }
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-stone-100 dark:bg-slate-800 text-xs font-semibold text-stone-700 dark:text-slate-200 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Unduh PNG</span>
                </button>
              </div>
              <div className="w-full max-w-[320px] aspect-[4/5] rounded-2xl overflow-hidden border border-stone-200 dark:border-slate-800 bg-[#FAF8FF]">
                <canvas ref={koleksiCanvasRef} className="w-full h-full object-contain" />
              </div>
            </div>

            {sharePreview.recentPoll && (
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-bold text-stone-800 dark:text-slate-200">
                    Hasil polling terakhir (agregat)
                  </p>
                  <button
                    type="button"
                    onClick={() =>
                      downloadCanvasPng(
                        recentCanvasRef.current,
                        `hasil-polling-${sharePreview.shareCode || 'terakhir'}.png`
                      )
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-stone-100 dark:bg-slate-800 text-xs font-semibold text-stone-700 dark:text-slate-200 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Unduh PNG</span>
                  </button>
                </div>
                <div className="w-full max-w-[320px] aspect-[4/5] rounded-2xl overflow-hidden border border-stone-200 dark:border-slate-800 bg-[#FAF8FF]">
                  <canvas ref={recentCanvasRef} className="w-full h-full object-contain" />
                </div>
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
