import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  Camera,
  Copy,
  Download,
  Edit3,
  ImageOff,
  Loader2,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Upload,
} from 'lucide-react';
import { adminApi } from '../../lib/adminApi';
import {
  auditCardFactualSources,
  isHomepageOnlyUrl,
  isPlaceholderUrl,
  sanitizeSafeHttpUrl,
  type DebateCardStatus,
  type DebatePollCardRecord,
} from '../../lib/pollDebateTypes';
import { DebateCategoryIcon } from '../../lib/topicIcons';

export type AdminDebateCardListItem = DebatePollCardRecord & {
  totalVotes: number;
  voteRatePct: number;
};

interface AdminDebateCardsListViewProps {
  cards: AdminDebateCardListItem[];
  baselineMeta: {
    exportedAt: string;
    rowCount: number;
    purgedArticlesCount: number;
    purgedVotesCount: number;
  } | null;
  onRefresh: () => Promise<void>;
  onCreateNew: () => void;
  onGoBulkImport: () => void;
  onEditCard: (card: AdminDebateCardListItem) => void;
}

const STATUS_BADGE: Record<DebateCardStatus, { label: string; cls: string }> = {
  draft: {
    label: 'Draft',
    cls: 'bg-stone-100 text-stone-700 dark:bg-slate-800 dark:text-slate-300',
  },
  scheduled: {
    label: 'Terjadwal',
    cls: 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300',
  },
  published: {
    label: 'Terbit',
    cls: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300',
  },
  failed: {
    label: 'Gagal dibuat',
    cls: 'bg-rose-100 text-rose-800 dark:bg-rose-900/40 dark:text-rose-300',
  },
  archived: {
    label: 'Diarsipkan',
    cls: 'bg-stone-200 text-stone-600 dark:bg-slate-800 dark:text-slate-400',
  },
};

export function AdminDebateCardsListView({
  cards,
  baselineMeta,
  onRefresh,
  onCreateNew,
  onGoBulkImport,
  onEditCard,
}: AdminDebateCardsListViewProps) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'fact_review' | DebateCardStatus>('all');
  const [jenisFilter, setJenisFilter] = useState<'all' | 'RINGAN' | 'INSIGHT'>('all');
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const cardAuditMap = useMemo(() => {
    const map = new Map<string, ReturnType<typeof auditCardFactualSources>>();
    for (const c of cards) {
      map.set(c.id, auditCardFactualSources(c));
    }
    return map;
  }, [cards]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return cards.filter((c) => {
      if (statusFilter === 'fact_review') {
        const audit = cardAuditMap.get(c.id);
        if (!audit?.needsEditorialReview || c.status === 'archived') return false;
      } else if (statusFilter !== 'all' && c.status !== statusFilter) {
        return false;
      }
      if (jenisFilter !== 'all' && c.jenisKartu !== jenisFilter) return false;
      if (
        q &&
        !c.title.toLowerCase().includes(q) &&
        !c.question.toLowerCase().includes(q) &&
        !c.category.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [cardAuditMap, cards, jenisFilter, search, statusFilter]);

  const counts = useMemo(() => {
    const published = cards.filter((c) => c.status === 'published').length;
    const scheduled = cards.filter((c) => c.status === 'scheduled').length;
    const draft = cards.filter((c) => c.status === 'draft').length;
    const failed = cards.filter((c) => c.status === 'failed').length;
    const photoIssue = cards.filter(
      (c) =>
        c.status !== 'archived' &&
        (c.coverPhotoStatus === 'failed' || c.coverNeedsPhoto || !c.coverImageUrl)
    ).length;
    const factReview = cards.filter(
      (c) => c.status !== 'archived' && Boolean(cardAuditMap.get(c.id)?.needsEditorialReview)
    ).length;
    return { published, scheduled, draft, failed, photoIssue, factReview };
  }, [cardAuditMap, cards]);

  const handleAction = async (
    cardId: string,
    action: 'duplicate' | 'archive' | 'poll_of_day' | 'retry' | 'regen_photo'
  ) => {
    setBusyKey(`${cardId}:${action}`);
    setFeedback(null);
    try {
      if (action === 'duplicate') {
        await adminApi.duplicateDebateCard(cardId);
        setFeedback({ type: 'ok', text: 'Kartu berhasil diduplikat sebagai Draft.' });
      } else if (action === 'archive') {
        await adminApi.archiveDebateCard(cardId);
        setFeedback({ type: 'ok', text: 'Kartu berhasil diarsipkan.' });
      } else if (action === 'poll_of_day') {
        await adminApi.setPollOfTheDayCard(cardId);
        setFeedback({
          type: 'ok',
          text: 'Kartu ditetapkan sebagai "Poll Hari Ini" di posisi teratas feed.',
        });
      } else if (action === 'retry') {
        const res = await adminApi.retryDebateCard(cardId);
        setFeedback({
          type: res.coverError ? 'err' : 'ok',
          text: res.coverError
            ? `Riset & konten berhasil dibuat ulang sebagai Draft, tetapi foto gagal: ${res.coverError}`
            : 'Riset Google Search, slide, & foto AI berhasil dibuat ulang sebagai Draft.',
        });
      } else {
        const res = await adminApi.regenerateDebateCardPhoto(cardId);
        if (res.status === 'ready') {
          setFeedback({ type: 'ok', text: 'Foto cover AI berhasil dibuat ulang (WebP 1080×1080).' });
        } else {
          setFeedback({
            type: 'err',
            text: res.error || 'Foto cover masih gagal dibuat. Coba lagi beberapa saat lagi.',
          });
        }
      }
      await onRefresh();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal memproses aksi.',
      });
    } finally {
      setBusyKey(null);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header & Quick Actions */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-stone-950 dark:text-white">Daftar Kartu Polling</h1>
          <p className="text-xs text-stone-500 dark:text-slate-400 mt-0.5">
            Kelola kartu opini berbasis riset, pantau status foto AI, dan tangani kartu yang gagal dibuat.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onGoBulkImport}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-stone-200 dark:border-slate-700 bg-white dark:bg-[#121721] text-xs font-semibold hover:bg-stone-50 dark:hover:bg-slate-800 cursor-pointer min-h-[40px]"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>Import Massal</span>
          </button>
          <button
            type="button"
            onClick={onCreateNew}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#231535] dark:bg-[#FFC83B] text-white dark:text-[#1A1226] text-xs font-bold hover:opacity-95 cursor-pointer min-h-[40px]"
          >
            <Plus className="w-4 h-4" />
            <span>Buat Kartu Baru</span>
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        <div className="rounded-2xl bg-white dark:bg-[#121721] border border-stone-200 dark:border-slate-800 p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-stone-500">Terbit</p>
          <p className="text-2xl font-bold tabular-nums mt-1">{counts.published}</p>
        </div>
        <div className="rounded-2xl bg-white dark:bg-[#121721] border border-stone-200 dark:border-slate-800 p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-stone-500">Terjadwal</p>
          <p className="text-2xl font-bold tabular-nums mt-1 text-amber-600 dark:text-amber-400">
            {counts.scheduled}
          </p>
        </div>
        <div className="rounded-2xl bg-white dark:bg-[#121721] border border-stone-200 dark:border-slate-800 p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-stone-500">Draft</p>
          <p className="text-2xl font-bold tabular-nums mt-1">{counts.draft}</p>
        </div>
        <div className="rounded-2xl bg-white dark:bg-[#121721] border border-stone-200 dark:border-slate-800 p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-stone-500">Gagal dibuat</p>
          <p className="text-2xl font-bold tabular-nums mt-1 text-rose-600 dark:text-rose-400">
            {counts.failed}
          </p>
        </div>
        <div className="rounded-2xl bg-white dark:bg-[#121721] border border-stone-200 dark:border-slate-800 p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-stone-500">Foto kosong</p>
          <p className="text-2xl font-bold tabular-nums mt-1 text-orange-600 dark:text-orange-400">
            {counts.photoIssue}
          </p>
        </div>
        <button
          type="button"
          onClick={() =>
            setStatusFilter((prev) => (prev === 'fact_review' ? 'all' : 'fact_review'))
          }
          className={`text-left rounded-2xl border p-4 transition-colors cursor-pointer ${
            statusFilter === 'fact_review'
              ? 'bg-amber-50 dark:bg-amber-950/30 border-amber-400 dark:border-amber-700'
              : 'bg-white dark:bg-[#121721] border-stone-200 dark:border-slate-800 hover:border-amber-300'
          }`}
        >
          <p className="text-[11px] font-semibold uppercase tracking-wider text-stone-500">
            Perlu review fakta
          </p>
          <p className="text-2xl font-bold tabular-nums mt-1 text-amber-700 dark:text-amber-400">
            {counts.factReview}
          </p>
        </button>
      </div>

      {/* Baseline CSV Banner */}
      {baselineMeta && (
        <div className="rounded-2xl bg-[#F4F1FF] dark:bg-[#1E1730] border border-[#C8B6FF]/50 dark:border-[#C8B6FF]/20 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs text-[#2E214A] dark:text-[#DFD5FF]">
            <strong>Arsip Baseline Berita Lama Tersimpan:</strong> {baselineMeta.rowCount} baris
            diekspor sebelum pembersihan ({baselineMeta.purgedArticlesCount} artikel &amp;{' '}
            {baselineMeta.purgedVotesCount} suara lama dibersihkan).
          </div>
          <a
            href="/api/admin/baseline-csv"
            download="kurioz-baseline-lama.csv"
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#231535] dark:bg-[#FFC83B] text-white dark:text-[#1A1226] text-xs font-bold shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Unduh Baseline CSV</span>
          </a>
        </div>
      )}

      {feedback && (
        <div
          className={`rounded-xl px-4 py-2.5 text-xs font-semibold border ${
            feedback.type === 'ok'
              ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
              : 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-2.5">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari judul, pertanyaan, kategori..."
            className="w-full pl-9 pr-3 py-2 rounded-xl border border-stone-200 dark:border-slate-700 bg-white dark:bg-[#121721] text-xs"
          />
        </div>

        <select
          value={statusFilter}
          onChange={(e) =>
            setStatusFilter(e.target.value as 'all' | 'fact_review' | DebateCardStatus)
          }
          className="px-3 py-2 rounded-xl border border-stone-200 dark:border-slate-700 bg-white dark:bg-[#121721] text-xs font-semibold"
        >
          <option value="all">Semua status</option>
          <option value="fact_review">Perlu review fakta ({counts.factReview})</option>
          <option value="published">Terbit</option>
          <option value="scheduled">Terjadwal</option>
          <option value="draft">Draft</option>
          <option value="failed">Gagal dibuat</option>
          <option value="archived">Diarsipkan</option>
        </select>

        <select
          value={jenisFilter}
          onChange={(e) => setJenisFilter(e.target.value as 'all' | 'RINGAN' | 'INSIGHT')}
          className="px-3 py-2 rounded-xl border border-stone-200 dark:border-slate-700 bg-white dark:bg-[#121721] text-xs font-semibold"
        >
          <option value="all">Semua Jenis</option>
          <option value="RINGAN">RINGAN</option>
          <option value="INSIGHT">INSIGHT</option>
        </select>
      </div>

      {/* Table */}
      <div className="rounded-2xl bg-white dark:bg-[#121721] border border-stone-200 dark:border-slate-800 overflow-x-auto">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="border-b border-stone-200 dark:border-slate-800 text-[11px] uppercase tracking-wider text-stone-500">
              <th className="py-3 px-4">Kartu &amp; Topik</th>
              <th className="py-3 px-3">Jenis</th>
              <th className="py-3 px-3">Kategori</th>
              <th className="py-3 px-3">Status</th>
              <th className="py-3 px-3 text-right">Vote</th>
              <th className="py-3 px-3 text-right">Vote Rate</th>
              <th className="py-3 px-3 text-right">Share</th>
              <th className="py-3 px-4 text-right">Aksi</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-100 dark:divide-slate-800/80">
            {filtered.map((card) => {
              const st = STATUS_BADGE[card.status] || STATUS_BADGE.draft;
              const audit = cardAuditMap.get(card.id) || auditCardFactualSources(card);
              const factCount =
                card.research?.fakta?.filter(
                  (f) =>
                    f.teks?.trim() &&
                    f.sumber?.trim() &&
                    Boolean(sanitizeSafeHttpUrl(f.url)) &&
                    !isPlaceholderUrl(f.url) &&
                    !isHomepageOnlyUrl(f.url)
                ).length ?? 0;
              const needsFactCheckApproval = audit.hasFactualClaims && !card.factCheckApproved;
              const isPhotoFailed = card.coverPhotoStatus === 'failed';
              const isNoPhoto = !card.coverImageUrl;
              const isRetrying = busyKey === `${card.id}:retry`;
              const isRegenPhoto = busyKey === `${card.id}:regen_photo`;
              const rowBusy = busyKey?.startsWith(`${card.id}:`) ?? false;

              return (
                <tr key={card.id} className="hover:bg-stone-50/70 dark:hover:bg-slate-800/40">
                  <td className="py-3 px-4 max-w-[330px]">
                    <div className="flex items-start gap-2.5">
                      {card.coverImageUrl ? (
                        <img
                          src={card.coverImageUrl}
                          alt={card.title}
                          className="w-10 h-10 rounded-lg object-cover shrink-0 border border-stone-200 dark:border-slate-700"
                        />
                      ) : (
                        <span
                          title={card.coverPhotoError || 'Belum ada foto cover'}
                          className="w-10 h-10 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 flex items-center justify-center text-rose-600 shrink-0"
                        >
                          <ImageOff className="w-4 h-4" />
                        </span>
                      )}
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-bold text-stone-950 dark:text-white truncate">
                            {card.title}
                          </span>
                          {card.isPollOfTheDay && (
                            <span className="px-1.5 py-0.5 rounded bg-[#FFC83B]/30 text-[#6E4500] dark:text-[#FFE082] text-[10px] font-bold">
                              Poll hari ini
                            </span>
                          )}
                          {isPhotoFailed ? (
                            <span
                              title={card.coverPhotoError || 'Gagal membuat foto AI'}
                              className="px-1.5 py-0.5 rounded bg-rose-100 dark:bg-rose-900/40 text-rose-700 dark:text-rose-300 text-[10px] font-bold"
                            >
                              Foto gagal
                            </span>
                          ) : isNoPhoto ? (
                            <span className="px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-900/40 text-amber-800 dark:text-amber-300 text-[10px] font-bold">
                              Perlu foto
                            </span>
                          ) : null}

                          {audit.placeholderUrls.length > 0 && (
                            <span
                              title={`Tautan contoh terdeteksi: ${audit.placeholderUrls.join(', ')}`}
                              className="px-1.5 py-0.5 rounded bg-rose-100 dark:bg-rose-900/40 text-rose-700 dark:text-rose-300 text-[10px] font-bold"
                            >
                              URL contoh
                            </span>
                          )}
                          {audit.homepageUrls.length > 0 && (
                            <span
                              title={`Tautan masih menuju halaman depan: ${audit.homepageUrls.join(', ')}`}
                              className="px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-900/40 text-amber-800 dark:text-amber-300 text-[10px] font-bold"
                            >
                              URL beranda
                            </span>
                          )}
                          {audit.missingSource ? (
                            <span
                              title="Kartu memuat klaim angka/statistik atau berjenis INSIGHT tetapi belum memiliki tautan sumber spesifik"
                              className="px-1.5 py-0.5 rounded bg-rose-100 dark:bg-rose-900/40 text-rose-700 dark:text-rose-300 text-[10px] font-bold"
                            >
                              Perlu sumber
                            </span>
                          ) : needsFactCheckApproval ? (
                            <span
                              title="Fakta dan tautan sumber belum dicentang terverifikasi oleh editor"
                              className="px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-900/40 text-amber-800 dark:text-amber-300 text-[10px] font-bold"
                            >
                              Perlu cek fakta
                            </span>
                          ) : factCount === 0 ? (
                            <span
                              title="Tidak ada angka statistik (boleh terbit untuk kartu RINGAN)"
                              className="px-1.5 py-0.5 rounded bg-stone-100 dark:bg-slate-800 text-stone-600 dark:text-slate-300 text-[10px] font-bold"
                            >
                              Tanpa data
                            </span>
                          ) : (
                            <span className="px-1.5 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 text-[10px] font-semibold">
                              {factCount} sumber
                            </span>
                          )}
                        </div>

                        <p className="text-[11px] text-stone-500 dark:text-slate-400 line-clamp-1">
                          {card.question}
                        </p>

                        {card.status === 'failed' && card.generationError && (
                          <p className="text-[11px] font-semibold text-rose-600 dark:text-rose-400 flex items-start gap-1">
                            <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                            <span className="line-clamp-2">{card.generationError}</span>
                          </p>
                        )}

                        {isPhotoFailed && card.coverPhotoError && (
                          <p className="text-[10.5px] text-orange-700 dark:text-orange-300 line-clamp-1">
                            Foto: {card.coverPhotoError}
                          </p>
                        )}
                      </div>
                    </div>
                  </td>

                  <td className="py-3 px-3 whitespace-nowrap">
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        card.jenisKartu === 'INSIGHT'
                          ? 'bg-purple-100 text-purple-800 dark:bg-purple-900/40 dark:text-purple-300'
                          : 'bg-sky-100 text-sky-800 dark:bg-sky-900/40 dark:text-sky-300'
                      }`}
                    >
                      {card.jenisKartu}
                    </span>
                  </td>

                  <td className="py-3 px-3 whitespace-nowrap">
                    <span className="inline-flex items-center gap-1.5 text-stone-700 dark:text-slate-300">
                      <DebateCategoryIcon category={card.category} className="w-3.5 h-3.5" />
                      <span>{card.category}</span>
                    </span>
                  </td>

                  <td className="py-3 px-3 whitespace-nowrap">
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${st.cls}`}>
                      {st.label}
                    </span>
                    {card.status === 'scheduled' && card.scheduledAt && (
                      <p className="text-[10px] text-stone-400 mt-0.5">
                        {new Date(card.scheduledAt).toLocaleString('id-ID', {
                          day: '2-digit',
                          month: 'short',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </p>
                    )}
                  </td>

                  <td className="py-3 px-3 text-right font-bold tabular-nums">{card.totalVotes}</td>
                  <td className="py-3 px-3 text-right tabular-nums">{card.voteRatePct}%</td>
                  <td className="py-3 px-3 text-right tabular-nums">{card.sharesCount}</td>

                  <td className="py-3 px-4 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-1">
                      {card.status === 'failed' && (
                        <button
                          type="button"
                          disabled={rowBusy}
                          onClick={() => void handleAction(card.id, 'retry')}
                          title="Coba lagi riset & buat konten AI"
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-bold cursor-pointer disabled:opacity-50"
                        >
                          {isRetrying ? (
                            <Loader2 className="w-3 h-3 animate-spin" />
                          ) : (
                            <RefreshCw className="w-3 h-3" />
                          )}
                          <span>Coba lagi</span>
                        </button>
                      )}

                      {(isPhotoFailed || isNoPhoto) && card.status !== 'archived' && (
                        <button
                          type="button"
                          disabled={rowBusy}
                          onClick={() => void handleAction(card.id, 'regen_photo')}
                          title="Generate ulang foto cover AI"
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-amber-100 hover:bg-amber-200 dark:bg-amber-900/40 dark:hover:bg-amber-900/60 text-amber-900 dark:text-amber-200 text-[11px] font-bold cursor-pointer disabled:opacity-50"
                        >
                          {isRegenPhoto ? (
                            <Loader2 className="w-3 h-3 animate-spin" />
                          ) : (
                            <Camera className="w-3 h-3" />
                          )}
                          <span>Generate ulang</span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => onEditCard(card)}
                        title="Review & Edit kartu"
                        className="p-1.5 rounded-lg hover:bg-stone-100 dark:hover:bg-slate-800 text-stone-700 dark:text-slate-300 cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>

                      <button
                        type="button"
                        disabled={rowBusy}
                        onClick={() => void handleAction(card.id, 'duplicate')}
                        title="Duplikat"
                        className="p-1.5 rounded-lg hover:bg-stone-100 dark:hover:bg-slate-800 text-stone-700 dark:text-slate-300 cursor-pointer"
                      >
                        <Copy className="w-3.5 h-3.5" />
                      </button>

                      {!card.isPollOfTheDay &&
                        card.status !== 'archived' &&
                        card.status !== 'failed' && (
                          <button
                            type="button"
                            disabled={rowBusy}
                            onClick={() => void handleAction(card.id, 'poll_of_day')}
                            title='Jadikan "Poll Hari Ini"'
                            className="p-1.5 rounded-lg hover:bg-amber-100 dark:hover:bg-amber-900/30 text-amber-700 dark:text-amber-300 cursor-pointer"
                          >
                            <Sparkles className="w-3.5 h-3.5" />
                          </button>
                        )}

                      {card.status !== 'archived' && (
                        <button
                          type="button"
                          disabled={rowBusy}
                          onClick={() => void handleAction(card.id, 'archive')}
                          title="Arsipkan"
                          className="p-1.5 rounded-lg hover:bg-rose-100 dark:hover:bg-rose-900/30 text-rose-700 dark:text-rose-300 cursor-pointer"
                        >
                          <Archive className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
            {filtered.length === 0 && (
              <tr>
                <td colSpan={8} className="py-12 text-center text-stone-500 dark:text-slate-400">
                  Belum ada kartu polling yang cocok. Klik <strong>Buat Kartu Baru</strong> atau{' '}
                  <strong>Import Massal</strong> untuk mulai mengisi feed Kurioz.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
