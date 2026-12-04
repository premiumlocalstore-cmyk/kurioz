import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Bot,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Edit3,
  ExternalLink,
  Flame,
  Loader2,
  Pause,
  Play,
  Plus,
  RefreshCw,
  Save,
  ShieldAlert,
  Sparkles,
  Trash2,
  XCircle,
} from 'lucide-react';
import { adminApi, AdminApiError } from '../../lib/adminApi';
import type {
  AdminArticleRecord,
  AutoContentEngineOverviewResponse,
  AutoContentEngineRunLog,
} from '../../admin-server/types';
import { EDITORIAL_CATEGORIES } from '../../lib/categoryIllustrations';
import { D3_AGE_SEGMENTS, D3_PROFESSIONS } from '../../lib/pointsSystem';

interface AdminContentEngineViewProps {
  onRefreshArticles: () => void;
  onOpenReview: (articleId: string) => void;
}

type EngineSubTab = 'review' | 'runs' | 'settings' | 'topics';

function formatIdr(value: number): string {
  return `Rp${Math.round(value || 0).toLocaleString('id-ID')}`;
}

function formatUsd(value: number): string {
  return `$${Number(value || 0).toFixed(4)}`;
}

function formatShortWibTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return '—';
  return (
    dt.toLocaleString('id-ID', {
      timeZone: 'Asia/Jakarta',
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    }) + ' WIB'
  );
}

function isTopicInCooldown(lastUsedAt: string | null): boolean {
  if (!lastUsedAt) return false;
  const ts = new Date(lastUsedAt).getTime();
  if (Number.isNaN(ts)) return false;
  return Date.now() - ts < 60 * 24 * 60 * 60 * 1000;
}

export function AdminContentEngineView({
  onRefreshArticles,
  onOpenReview,
}: AdminContentEngineViewProps) {
  const [overview, setOverview] = useState<AutoContentEngineOverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [subTab, setSubTab] = useState<EngineSubTab>('review');

  const [togglingPause, setTogglingPause] = useState(false);
  const [runningManual, setRunningManual] = useState(false);
  const [selectingPollOfDay, setSelectingPollOfDay] = useState(false);

  // Perlu Review quick actions
  const [busyArticleId, setBusyArticleId] = useState<string | null>(null);
  const [swappingCandidateKey, setSwappingCandidateKey] = useState<string | null>(null);
  const [rejectingId, setRejectingId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState('');

  // Run logs expandable rows
  const [expandedRunId, setExpandedRunId] = useState<string | null>(null);

  // Settings form (Bagian 2)
  const [savingConfig, setSavingConfig] = useState(false);
  const [formTotalPerHour, setFormTotalPerHour] = useState(2);
  const [formActiveStartWib, setFormActiveStartWib] = useState(7);
  const [formActiveEndWib, setFormActiveEndWib] = useState(21);
  const [formNewsRatioPct, setFormNewsRatioPct] = useState(60);
  const [formPollOfDayHourWib, setFormPollOfDayHourWib] = useState(6);
  const [formBudgetWarn, setFormBudgetWarn] = useState(1_500_000);

  // Education Topic Bank
  const [topicCategoryFilter, setTopicCategoryFilter] = useState<string>('all');
  const [generatingTopics, setGeneratingTopics] = useState(false);
  const [addingTopic, setAddingTopic] = useState(false);
  const [deletingTopicId, setDeletingTopicId] = useState<string | null>(null);
  const [newTopicCategory, setNewTopicCategory] = useState<string>(EDITORIAL_CATEGORIES[0]);
  const [newTopicTitle, setNewTopicTitle] = useState('');
  const [newTopicAngle, setNewTopicAngle] = useState('');
  const [newTopicNeedsLive, setNewTopicNeedsLive] = useState(false);

  const loadOverview = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    setError(null);
    try {
      const data = await adminApi.getContentEngineOverview();
      setOverview(data);
      setFormTotalPerHour(data.config.totalPerHour ?? 2);
      setFormActiveStartWib(data.config.daytimeStartWib ?? 7);
      setFormActiveEndWib(data.config.daytimeEndWib ?? 21);
      setFormNewsRatioPct(data.config.newsRatioPct ?? 60);
      setFormPollOfDayHourWib(data.config.pollOfDayHourWib ?? 6);
      setFormBudgetWarn(data.config.monthlyBudgetWarnIdr ?? 1_500_000);
    } catch (err) {
      setError(
        err instanceof AdminApiError
          ? err.message
          : 'Gagal memuat status Mesin Konten Berbasis Poll.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  const handleTogglePause = async () => {
    if (!overview || togglingPause) return;
    setTogglingPause(true);
    setError(null);
    setFeedback(null);
    try {
      const nextPaused = !overview.config.paused;
      await adminApi.updateContentEngineConfig({ paused: nextPaused });
      setFeedback(
        nextPaused
          ? 'Scheduler Mesin Konten dijeda.'
          : `Scheduler aktif kembali (${formActiveStartWib}.00–${formActiveEndWib}.00 WIB, ${formTotalPerHour} konten/jam).`
      );
      await loadOverview(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengubah status scheduler.');
    } finally {
      setTogglingPause(false);
    }
  };

  const handleRunNow = async () => {
    if (runningManual) return;
    setRunningManual(true);
    setError(null);
    setFeedback(null);
    try {
      const res = await adminApi.runContentEngineNow();
      const r = res.run;
      setFeedback(
        `Run selesai (${r.wibLabel}): ${r.candidatesFound ?? r.slotsPlanned} kandidat, ${r.createdCount} dibuat (${r.publishedCount} terbit, ${r.reviewCount} perlu review, ${r.discardedCount} dibuang). Search: ${r.searchQueryCount} query · Gambar: ${r.imagesGeneratedCount ?? 0} · Biaya: ${formatIdr(r.estimatedIdr)}.`
      );
      await loadOverview(true);
      onRefreshArticles();
      if (r.reviewCount > 0) {
        setSubTab('review');
      } else {
        setSubTab('runs');
        setExpandedRunId(r.id);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menjalankan Mesin Konten.');
    } finally {
      setRunningManual(false);
    }
  };

  const handleSelectPollOfDayNow = async () => {
    if (selectingPollOfDay) return;
    setSelectingPollOfDay(true);
    setError(null);
    setFeedback(null);
    try {
      const res = await adminApi.selectPollOfTheDayNow();
      if (res.record) {
        setFeedback(
          `🔥 Poll Hari Ini ditetapkan: "${res.record.pollQuestion}" (skor ${res.record.pollScore.toFixed(2)}).`
        );
      } else {
        setFeedback('Belum ada konten yang memenuhi syarat untuk Poll Hari Ini.');
      }
      await loadOverview(true);
      onRefreshArticles();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memilih Poll Hari Ini.');
    } finally {
      setSelectingPollOfDay(false);
    }
  };

  const handleSwapCandidate = async (articleId: string, candidateId: string) => {
    const key = `${articleId}:${candidateId}`;
    setSwappingCandidateKey(key);
    setError(null);
    setFeedback(null);
    try {
      await adminApi.selectArticlePollCandidate(articleId, candidateId);
      setFeedback('Pertanyaan poll berhasil ditukar dengan calon poll terpilih.');
      await loadOverview(true);
      onRefreshArticles();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menukar calon poll.');
    } finally {
      setSwappingCandidateKey(null);
    }
  };

  const handlePublishReviewItem = async (article: AdminArticleRecord) => {
    setBusyArticleId(article.id);
    setError(null);
    setFeedback(null);
    try {
      await adminApi.articleAction(article.id, { action: 'publish' });
      setFeedback(`"${article.title}" diterbitkan & ditandai Dicek redaksi.`);
      await loadOverview(true);
      onRefreshArticles();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menerbitkan artikel.');
    } finally {
      setBusyArticleId(null);
    }
  };

  const handleRejectReviewItem = async (article: AdminArticleRecord) => {
    const trimmed = rejectReason.trim();
    if (!trimmed) {
      setError('Tulis alasan penolakan terlebih dahulu.');
      return;
    }
    setBusyArticleId(article.id);
    setError(null);
    setFeedback(null);
    try {
      await adminApi.articleAction(article.id, { action: 'reject', reason: trimmed });
      setFeedback(`"${article.title}" ditolak (${trimmed}).`);
      setRejectingId(null);
      setRejectReason('');
      await loadOverview(true);
      onRefreshArticles();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menolak artikel.');
    } finally {
      setBusyArticleId(null);
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingConfig(true);
    setError(null);
    setFeedback(null);
    try {
      await adminApi.updateContentEngineConfig({
        totalPerHour: Number(formTotalPerHour),
        daytimeStartWib: Number(formActiveStartWib),
        daytimeEndWib: Number(formActiveEndWib),
        newsRatioPct: Number(formNewsRatioPct),
        pollOfDayHourWib: Number(formPollOfDayHourWib),
        monthlyBudgetWarnIdr: Number(formBudgetWarn),
      });
      setFeedback('Pengaturan jadwal, rasio Berita/Edukasi, Poll Hari Ini, dan batas biaya tersimpan.');
      await loadOverview(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan pengaturan.');
    } finally {
      setSavingConfig(false);
    }
  };

  const handleAddTopic = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTopicTitle.trim()) {
      setError('Judul topik edukasi wajib diisi.');
      return;
    }
    setAddingTopic(true);
    setError(null);
    setFeedback(null);
    try {
      await adminApi.addEducationTopic({
        category: newTopicCategory,
        title: newTopicTitle.trim(),
        angleHint: newTopicAngle.trim() || undefined,
        needsLiveFacts: newTopicNeedsLive,
      });
      setNewTopicTitle('');
      setNewTopicAngle('');
      setNewTopicNeedsLive(false);
      setFeedback('Topik edukasi baru ditambahkan ke Bank Topik.');
      await loadOverview(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menambah topik edukasi.');
    } finally {
      setAddingTopic(false);
    }
  };

  const handleGenerateWeeklyTopics = async () => {
    if (generatingTopics) return;
    setGeneratingTopics(true);
    setError(null);
    setFeedback(null);
    try {
      const res = await adminApi.generateWeeklyEducationTopics(50);
      setFeedback(
        `AI mengusulkan ${res.addedCount} topik edukasi baru (estimasi biaya ${formatUsd(res.estimatedUsd)}).`
      );
      await loadOverview(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menghasilkan topik edukasi mingguan.');
    } finally {
      setGeneratingTopics(false);
    }
  };

  const handleDeleteTopic = async (topicId: string) => {
    setDeletingTopicId(topicId);
    setError(null);
    try {
      await adminApi.deleteEducationTopic(topicId);
      await loadOverview(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menghapus topik.');
    } finally {
      setDeletingTopicId(null);
    }
  };

  if (loading && !overview) {
    return (
      <div className="rounded-2xl bg-white dark:bg-[#121721] border border-stone-200 dark:border-slate-800 p-12 flex items-center justify-center gap-3 text-sm text-stone-500 dark:text-slate-400">
        <Loader2 className="w-4 h-4 animate-spin" />
        <span>Memuat Mesin Konten Berbasis Poll...</span>
      </div>
    );
  }

  if (!overview) {
    return (
      <div className="rounded-2xl bg-white dark:bg-[#121721] border border-rose-200 dark:border-rose-900 p-6 space-y-3">
        <p className="text-sm font-semibold text-rose-700 dark:text-rose-400">
          {error || 'Gagal memuat dashboard Mesin Konten.'}
        </p>
        <button
          type="button"
          onClick={() => void loadOverview()}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-stone-950 dark:bg-blue-600 text-white text-xs font-semibold cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Coba Lagi</span>
        </button>
      </div>
    );
  }

  const {
    config,
    monthlyCost,
    reviewQueue,
    recentRuns,
    educationTopics,
    segmentCoverage24h,
    pollOfTheDay,
  } = overview;

  const startWib = config.daytimeStartWib ?? 7;
  const endWib = config.daytimeEndWib ?? 21;
  const isWithinWindow = overview.currentWibHour >= startWib && overview.currentWibHour <= endWib;

  const filteredTopics =
    topicCategoryFilter === 'all'
      ? educationTopics
      : educationTopics.filter((t) => t.category === topicCategoryFilter);

  return (
    <div className="space-y-5">
      {/* Header & Controls */}
      <div className="rounded-2xl bg-white dark:bg-[#121721] border border-stone-200 dark:border-slate-800 p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-lg font-bold tracking-tight text-stone-950 dark:text-white flex items-center gap-2">
              <Bot className="w-5 h-5 text-violet-600 dark:text-violet-400" />
              <span>Mesin Konten Berbasis Poll</span>
            </h1>
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md text-xs font-semibold ${
                config.paused
                  ? 'bg-amber-100 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300'
                  : 'bg-emerald-100 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300'
              }`}
            >
              <Clock className="w-3 h-3" />
              {config.paused
                ? 'Dijeda'
                : `Aktif · ${String(startWib).padStart(2, '0')}.00–${String(endWib).padStart(2, '0')}.00 WIB`}
            </span>
            <span className="inline-flex items-center px-2.5 py-0.5 rounded-md text-xs font-medium bg-stone-100 dark:bg-slate-800 text-stone-700 dark:text-slate-300">
              Jam {String(overview.currentWibHour).padStart(2, '0')}:xx WIB ·{' '}
              {isWithinWindow
                ? `${config.totalPerHour} konten/run (${config.newsRatioPct ?? 60}% Berita / ${100 - (config.newsRatioPct ?? 60)}% Edukasi)`
                : 'Di luar jam operasional (standby)'}
            </span>
          </div>
          <p className="text-xs text-stone-500 dark:text-slate-400">
            Pipeline 5 langkah: 1 panggilan Riset Search ({config.researchModel}) → 3 calon poll →
            Filter skor ≥ 4.0 → Penulisan {config.writerModel} + Cover berbasis isi (Angka /
            Ilustrasi Kustom / Pertanyaan).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={togglingPause}
            onClick={() => void handleTogglePause()}
            className={`inline-flex items-center gap-1.5 h-10 px-3.5 rounded-xl border text-xs font-semibold transition-colors cursor-pointer disabled:opacity-60 ${
              config.paused
                ? 'border-emerald-300 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300'
                : 'border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300'
            }`}
          >
            {togglingPause ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : config.paused ? (
              <Play className="w-3.5 h-3.5" />
            ) : (
              <Pause className="w-3.5 h-3.5" />
            )}
            <span>{config.paused ? 'Aktifkan Scheduler' : 'Jeda'}</span>
          </button>

          <button
            type="button"
            disabled={selectingPollOfDay}
            onClick={() => void handleSelectPollOfDayNow()}
            className="inline-flex items-center gap-1.5 h-10 px-3.5 rounded-xl border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/40 text-amber-900 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-950/60 text-xs font-semibold transition-colors cursor-pointer disabled:opacity-60"
          >
            {selectingPollOfDay ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Flame className="w-3.5 h-3.5" />
            )}
            <span>Pilih Poll Hari Ini</span>
          </button>

          <button
            type="button"
            disabled={runningManual || overview.isRunning}
            onClick={() => void handleRunNow()}
            className="inline-flex items-center gap-1.5 h-10 px-4 rounded-xl bg-stone-950 dark:bg-violet-600 hover:bg-stone-800 dark:hover:bg-violet-500 text-white text-xs font-semibold transition-colors cursor-pointer disabled:opacity-60"
          >
            {runningManual || overview.isRunning ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Sparkles className="w-3.5 h-3.5" />
            )}
            <span>
              {runningManual || overview.isRunning ? 'Menjalankan Pipeline...' : 'Jalankan 1x Sekarang'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => void loadOverview(true)}
            aria-label="Muat ulang data mesin konten"
            className="h-10 w-10 rounded-xl border border-stone-200 dark:border-slate-700 flex items-center justify-center text-stone-600 dark:text-slate-300 hover:bg-stone-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Active Poll Hari Ini Banner (Bagian 6) */}
      {pollOfTheDay && (
        <div className="rounded-2xl border border-amber-300 dark:border-amber-800/80 bg-amber-50/80 dark:bg-amber-950/30 px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-0.5 min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-wider text-amber-800 dark:text-amber-300 flex items-center gap-1.5">
              <Flame className="w-3.5 h-3.5 shrink-0" />
              <span>Poll Hari Ini Aktif ({pollOfTheDay.dateWib}) · Pin #1 untuk Semua User</span>
            </p>
            <p className="text-sm font-bold text-stone-950 dark:text-white truncate">
              {pollOfTheDay.pollQuestion || pollOfTheDay.title}
            </p>
            <p className="text-xs text-stone-600 dark:text-slate-300 truncate">
              {pollOfTheDay.title} · Skor {pollOfTheDay.pollScore.toFixed(2)}/5 ({pollOfTheDay.source === 'manual_admin' ? 'Pilihan admin' : 'Otomatis'})
            </p>
          </div>
          <button
            type="button"
            onClick={() => onOpenReview(pollOfTheDay.articleId)}
            className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-xl bg-white dark:bg-[#121721] border border-amber-300 dark:border-amber-800 text-xs font-semibold text-stone-900 dark:text-white hover:bg-amber-100/70 dark:hover:bg-slate-800 cursor-pointer shrink-0"
          >
            <Edit3 className="w-3.5 h-3.5" />
            <span>Buka Konten</span>
          </button>
        </div>
      )}

      {/* Monthly Cost Budget Warning (>Rp1.500.000) */}
      {monthlyCost.exceedsBudgetWarning && (
        <div
          role="alert"
          className="rounded-xl border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 px-4 py-3.5 text-xs text-rose-900 dark:text-rose-200 flex items-start gap-3"
        >
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600 dark:text-rose-400" />
          <div className="space-y-0.5">
            <p className="font-bold">
              Peringatan Proyeksi Biaya AI Melebihi {formatIdr(monthlyCost.budgetWarnIdr)}
            </p>
            <p>
              Proyeksi bulan {monthlyCost.monthKey} mencapai{' '}
              <span className="font-mono font-semibold">
                {formatIdr(monthlyCost.projectedMonthIdr)}
              </span>{' '}
              ({formatUsd(monthlyCost.projectedMonthUsd)}). Pertimbangkan menurunkan jumlah konten
              per jam atau menjeda scheduler sementara.
            </p>
          </div>
        </div>
      )}

      {/* Feedback / Error banners */}
      {error && (
        <div
          role="alert"
          className="rounded-xl border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/30 px-4 py-3 text-xs text-rose-800 dark:text-rose-200 flex items-center justify-between gap-2"
        >
          <span>{error}</span>
          <button
            type="button"
            onClick={() => setError(null)}
            className="font-semibold underline cursor-pointer"
          >
            Tutup
          </button>
        </div>
      )}
      {feedback && (
        <div
          role="status"
          className="rounded-xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/30 px-4 py-3 text-xs text-emerald-900 dark:text-emerald-200 flex items-center justify-between gap-2"
        >
          <span>{feedback}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="font-semibold underline cursor-pointer"
          >
            Tutup
          </button>
        </div>
      )}

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
        <div className="rounded-2xl bg-white dark:bg-[#121721] border border-stone-200 dark:border-slate-800 p-4 space-y-1">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-stone-500 dark:text-slate-400">
            Estimasi Biaya ({monthlyCost.monthKey})
          </p>
          <p className="text-xl font-bold font-mono tabular-nums text-stone-950 dark:text-white">
            {formatIdr(monthlyCost.currentMonthIdr)}
          </p>
          <p
            className={`text-xs font-mono tabular-nums ${
              monthlyCost.exceedsBudgetWarning
                ? 'text-rose-600 dark:text-rose-400 font-semibold'
                : 'text-stone-500 dark:text-slate-400'
            }`}
          >
            Proyeksi: {formatIdr(monthlyCost.projectedMonthIdr)} ({formatUsd(monthlyCost.currentMonthUsd)})
          </p>
        </div>

        <div className="rounded-2xl bg-white dark:bg-[#121721] border border-stone-200 dark:border-slate-800 p-4 space-y-1">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-stone-500 dark:text-slate-400">
            Antrean Perlu Review
          </p>
          <p className="text-xl font-bold font-mono tabular-nums text-amber-700 dark:text-amber-400">
            {reviewQueue.length}
          </p>
          <p className="text-xs text-stone-500 dark:text-slate-400">
            Politik, Hukum/Kriminal, Sensitif, atau Cek Fakta
          </p>
        </div>

        <div className="rounded-2xl bg-white dark:bg-[#121721] border border-stone-200 dark:border-slate-800 p-4 space-y-1">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-stone-500 dark:text-slate-400">
            Konten Bulan Ini
          </p>
          <p className="text-xl font-bold font-mono tabular-nums text-stone-950 dark:text-white">
            {monthlyCost.totalCreated}
          </p>
          <p className="text-xs text-stone-500 dark:text-slate-400 font-mono tabular-nums">
            {monthlyCost.totalPublished} terbit · {monthlyCost.totalReview} ditahan ·{' '}
            {monthlyCost.totalDiscarded} dibuang
          </p>
        </div>

        <div className="rounded-2xl bg-white dark:bg-[#121721] border border-stone-200 dark:border-slate-800 p-4 space-y-1">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-stone-500 dark:text-slate-400">
            Search &amp; Ilustrasi Kustom
          </p>
          <p className="text-xl font-bold font-mono tabular-nums text-stone-950 dark:text-white">
            {monthlyCost.totalSearchQueries} query · {monthlyCost.totalImagesGenerated ?? 0} gbr
          </p>
          <p className="text-xs text-stone-500 dark:text-slate-400 font-mono tabular-nums">
            {monthlyCost.runsCount} run bulan ini · 1 search call/run
          </p>
        </div>
      </div>

      {/* Sub-tab Navigation */}
      <div className="flex flex-wrap items-center gap-2 border-b border-stone-200 dark:border-slate-800 pb-3">
        {(
          [
            { id: 'review', label: 'Perlu Review', count: reviewQueue.length },
            { id: 'runs', label: 'Log per Run', count: recentRuns.length },
            { id: 'settings', label: 'Pengaturan & 13 Kategori' },
            { id: 'topics', label: 'Bank Topik Edukasi', count: educationTopics.length },
          ] as Array<{ id: EngineSubTab; label: string; count?: number }>
        ).map((tab) => {
          const active = subTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSubTab(tab.id)}
              className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                active
                  ? 'bg-stone-950 dark:bg-blue-600 text-white'
                  : 'bg-white dark:bg-[#121721] border border-stone-200 dark:border-slate-800 text-stone-700 dark:text-slate-300 hover:bg-stone-100 dark:hover:bg-slate-800'
              }`}
            >
              <span>{tab.label}</span>
              {tab.count !== undefined && (
                <span
                  className={`font-mono tabular-nums text-[11px] px-1.5 py-0.5 rounded-md ${
                    active
                      ? 'bg-white/20 text-white'
                      : 'bg-stone-100 dark:bg-slate-800 text-stone-600 dark:text-slate-300'
                  }`}
                >
                  {tab.count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* TAB 1: ANTREAN PERLU REVIEW (Bagian 9: Riset, Sumber, 3 Calon Poll + Skor + Tukar) */}
      {subTab === 'review' && (
        <div className="space-y-3.5">
          {reviewQueue.length === 0 ? (
            <div className="rounded-2xl bg-white dark:bg-[#121721] border border-stone-200 dark:border-slate-800 p-10 text-center space-y-2">
              <CheckCircle2 className="w-8 h-8 mx-auto text-emerald-600 dark:text-emerald-400" />
              <p className="text-sm font-semibold text-stone-900 dark:text-white">
                Tidak ada konten yang menunggu review
              </p>
              <p className="text-xs text-stone-500 dark:text-slate-400">
                Konten Politik &amp; Kebijakan, Hukum &amp; Kriminal, topik sensitif, atau yang gagal cek
                fakta/URL otomatis ditahan di sini.
              </p>
            </div>
          ) : (
            reviewQueue.map((article) => {
              const isBusy = busyArticleId === article.id;
              const isRejecting = rejectingId === article.id;
              const candidates = article.pollCandidates ?? [];
              const research = article.researchSummary;

              return (
                <div
                  key={article.id}
                  className="rounded-2xl bg-white dark:bg-[#121721] border border-stone-200 dark:border-slate-800 p-4 sm:p-5 space-y-3.5"
                >
                  <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-3">
                    <div className="space-y-1.5 min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                        <span
                          className={`px-2 py-0.5 rounded-md font-semibold ${
                            article.contentType === 'edukasi'
                              ? 'bg-violet-100 dark:bg-violet-950/60 text-violet-800 dark:text-violet-300'
                              : 'bg-blue-100 dark:bg-blue-950/60 text-blue-800 dark:text-blue-300'
                          }`}
                        >
                          {article.contentType === 'edukasi' ? 'Edukasi' : 'Berita'}
                        </span>
                        <span className="px-2 py-0.5 rounded-md font-semibold bg-stone-100 dark:bg-slate-800 text-stone-700 dark:text-slate-300">
                          {article.editorialCategory || article.category}
                        </span>
                        {article.pollType && (
                          <span className="px-2 py-0.5 rounded-md bg-indigo-100 dark:bg-indigo-950/60 text-indigo-800 dark:text-indigo-300 font-semibold">
                            Poll: {article.pollType}
                          </span>
                        )}
                        {article.cover?.type && (
                          <span className="px-2 py-0.5 rounded-md bg-stone-100 dark:bg-slate-800 text-stone-600 dark:text-slate-300 capitalize">
                            Cover: {article.cover.type}
                          </span>
                        )}
                        <span className="text-stone-400 dark:text-slate-500">
                          · {formatShortWibTime(article.createdAt)}
                        </span>
                      </div>

                      <h3 className="text-base font-bold text-stone-950 dark:text-white leading-snug">
                        {article.title}
                      </h3>

                      {article.sourceUrl && (
                        <a
                          href={article.sourceUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-xs text-blue-700 dark:text-blue-400 hover:underline break-all"
                        >
                          <span>Sumber: {article.sourceName || article.sourceDomain}</span>
                          <ExternalLink className="w-3 h-3 shrink-0" />
                        </a>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => onOpenReview(article.id)}
                        className="inline-flex items-center gap-1.5 h-9 px-3 rounded-xl border border-stone-300 dark:border-slate-700 text-xs font-semibold text-stone-700 dark:text-slate-200 hover:bg-stone-100 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        <span>Edit Lengkap</span>
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handlePublishReviewItem(article)}
                        className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
                      >
                        {isBusy ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <CheckCircle2 className="w-3.5 h-3.5" />
                        )}
                        <span>Setujui &amp; Terbitkan</span>
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => {
                          setRejectingId(isRejecting ? null : article.id);
                          setRejectReason('');
                        }}
                        className="inline-flex items-center gap-1.5 h-9 px-3 rounded-xl border border-rose-300 dark:border-rose-800 text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-xs font-semibold cursor-pointer disabled:opacity-60"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        <span>Tolak</span>
                      </button>
                    </div>
                  </div>

                  {/* Ringkasan Riset & Sumber (Bagian 9) */}
                  {research && (
                    <div className="rounded-xl bg-stone-50 dark:bg-[#0D1119] border border-stone-200 dark:border-slate-800 p-3.5 space-y-2 text-xs">
                      <p className="font-bold text-stone-800 dark:text-slate-200">
                        Ringkasan Riset AI
                      </p>
                      <p className="text-stone-700 dark:text-slate-300 leading-relaxed">
                        {research.topicHeadline}
                      </p>
                      {research.factPoints.length > 0 && (
                        <ul className="list-disc pl-5 text-stone-600 dark:text-slate-400 space-y-0.5">
                          {research.factPoints.slice(0, 4).map((pt, i) => (
                            <li key={i}>{pt}</li>
                          ))}
                        </ul>
                      )}
                      {research.sources.length > 0 && (
                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          {research.sources.map((src, i) => (
                            <a
                              key={i}
                              href={src.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white dark:bg-[#121721] border border-stone-200 dark:border-slate-700 text-[11px] font-medium text-blue-700 dark:text-blue-400 hover:underline"
                            >
                              <span>{src.name}</span>
                              <ExternalLink className="w-2.5 h-2.5" />
                            </a>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {/* 3 Calon Poll + Skor + Tombol Tukar (Bagian 9) */}
                  {candidates.length > 0 && (
                    <div className="space-y-2">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-stone-500 dark:text-slate-400">
                        3 Calon Poll &amp; Skor Kualitas (Klik untuk Tukar Poll)
                      </p>
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
                        {candidates.map((cand) => {
                          const isSelected = Boolean(cand.selected);
                          const swapKey = `${article.id}:${cand.id}`;
                          const isSwapping = swappingCandidateKey === swapKey;
                          return (
                            <div
                              key={cand.id}
                              className={`rounded-xl border p-3 space-y-2 text-xs ${
                                isSelected
                                  ? 'border-violet-400 dark:border-violet-600 bg-violet-50/70 dark:bg-violet-950/30'
                                  : 'border-stone-200 dark:border-slate-800 bg-stone-50/50 dark:bg-[#0E131C]'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-1.5">
                                <span className="px-1.5 py-0.5 rounded bg-white dark:bg-slate-800 text-[10.5px] font-bold text-stone-700 dark:text-slate-200">
                                  {cand.pollType}
                                </span>
                                <span className="font-mono tabular-nums font-bold text-[11px] text-emerald-700 dark:text-emerald-400">
                                  Skor {cand.scores.rataRata.toFixed(2)}/5
                                </span>
                              </div>
                              <p className="font-semibold text-stone-900 dark:text-white leading-snug">
                                {cand.question}
                              </p>
                              <div className="flex flex-wrap gap-1">
                                {cand.options.map((opt, idx) => (
                                  <span
                                    key={opt.id || idx}
                                    className="px-2 py-0.5 rounded-full bg-white dark:bg-slate-800 border border-stone-200 dark:border-slate-700 text-[10.5px] text-stone-700 dark:text-slate-300"
                                  >
                                    {opt.label}
                                  </span>
                                ))}
                              </div>
                              <div className="text-[10.5px] text-stone-500 dark:text-slate-400 font-mono">
                                Pribadi:{cand.scores.kepentinganPribadi} · 2Sisi:{cand.scores.duaSisiNyata} · 3Dtk:
                                {cand.scores.jawabTigaDetik} · Spesifik:{cand.scores.spesifikBerita}
                              </div>
                              {isSelected ? (
                                <span className="inline-flex items-center gap-1 text-[11px] font-bold text-violet-700 dark:text-violet-300">
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                  <span>Poll Aktif</span>
                                </span>
                              ) : (
                                <button
                                  type="button"
                                  disabled={isSwapping}
                                  onClick={() => void handleSwapCandidate(article.id, cand.id)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-stone-900 dark:bg-violet-600 text-white text-[11px] font-semibold hover:opacity-90 cursor-pointer disabled:opacity-50"
                                >
                                  {isSwapping && <Loader2 className="w-3 h-3 animate-spin" />}
                                  <span>Pilih Poll Ini</span>
                                </button>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Auto-guard reasons */}
                  {article.autoGuardReasons && article.autoGuardReasons.length > 0 && (
                    <div className="rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/60 px-3.5 py-2.5 space-y-1">
                      <p className="text-[11px] font-bold text-amber-900 dark:text-amber-300 flex items-center gap-1.5">
                        <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
                        <span>Alasan ditahan Pengaman Otomatis:</span>
                      </p>
                      <ul className="list-disc pl-5 text-xs text-amber-900/90 dark:text-amber-200/90 space-y-0.5">
                        {article.autoGuardReasons.map((reason, idx) => (
                          <li key={idx}>{reason}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {/* Inline rejection input */}
                  {isRejecting && (
                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 pt-1">
                      <input
                        type="text"
                        value={rejectReason}
                        onChange={(e) => setRejectReason(e.target.value)}
                        placeholder="Alasan penolakan (misal: dilema kurang kuat / sumber lemah)..."
                        className="flex-1 h-9 px-3 rounded-xl border border-stone-300 dark:border-slate-700 bg-white dark:bg-[#0D1119] text-xs text-stone-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-rose-500"
                      />
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleRejectReviewItem(article)}
                        className="h-9 px-4 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
                      >
                        Konfirmasi Tolak
                      </button>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      )}

      {/* TAB 2: LOG PER RUN (Bagian 9) */}
      {subTab === 'runs' && (
        <div className="rounded-2xl bg-white dark:bg-[#121721] border border-stone-200 dark:border-slate-800 overflow-hidden">
          {recentRuns.length === 0 ? (
            <div className="p-10 text-center text-xs text-stone-500 dark:text-slate-400">
              Belum ada riwayat run. Klik &quot;Jalankan 1x Sekarang&quot; untuk menjalankan pipeline
              pertama.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-stone-200 dark:border-slate-800 bg-stone-50 dark:bg-[#0E131C] text-[11px] font-semibold text-stone-500 dark:text-slate-400">
                    <th className="py-3 px-4">Waktu (WIB)</th>
                    <th className="py-3 px-3">Pemicu</th>
                    <th className="py-3 px-3 text-right">Kandidat</th>
                    <th className="py-3 px-3 text-right">Terbit</th>
                    <th className="py-3 px-3 text-right">Ditahan</th>
                    <th className="py-3 px-3 text-right">Dibuang</th>
                    <th className="py-3 px-3 text-right">Search &amp; Gbr</th>
                    <th className="py-3 px-4 text-right">Estimasi Biaya</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100 dark:divide-slate-800/80">
                  {recentRuns.map((run: AutoContentEngineRunLog) => {
                    const expanded = expandedRunId === run.id;
                    return (
                      <RunLogRow
                        key={run.id}
                        run={run}
                        expanded={expanded}
                        onToggle={() => setExpandedRunId(expanded ? null : run.id)}
                        onOpenReview={onOpenReview}
                      />
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* TAB 3: PENGATURAN & 13 KATEGORI */}
      {subTab === 'settings' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* Scheduler & Ratio Form (Bagian 2) */}
          <form
            onSubmit={(e) => void handleSaveSettings(e)}
            className="rounded-2xl bg-white dark:bg-[#121721] border border-stone-200 dark:border-slate-800 p-5 space-y-4"
          >
            <div>
              <h2 className="text-sm font-bold text-stone-950 dark:text-white">
                Jadwal &amp; Rasio Mesin Konten (Bagian 2)
              </h2>
              <p className="text-xs text-stone-500 dark:text-slate-400 mt-0.5">
                Default: 07.00–21.00 WIB, 2 konten/jam (~30/hari), rasio 60% Berita / 40% Edukasi,
                dan Poll Hari Ini dipilih jam 06.00 WIB.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <label className="space-y-1 text-xs">
                <span className="font-semibold text-stone-700 dark:text-slate-300">
                  Konten per Run (Jam)
                </span>
                <input
                  type="number"
                  min={1}
                  max={10}
                  value={formTotalPerHour}
                  onChange={(e) => setFormTotalPerHour(Number(e.target.value))}
                  className="w-full h-9 px-3 rounded-xl border border-stone-300 dark:border-slate-700 bg-white dark:bg-[#0D1119] font-mono text-stone-950 dark:text-white"
                />
              </label>

              <label className="space-y-1 text-xs">
                <span className="font-semibold text-stone-700 dark:text-slate-300">
                  Rasio Berita (%)
                </span>
                <input
                  type="number"
                  min={0}
                  max={100}
                  step={5}
                  value={formNewsRatioPct}
                  onChange={(e) => setFormNewsRatioPct(Number(e.target.value))}
                  className="w-full h-9 px-3 rounded-xl border border-stone-300 dark:border-slate-700 bg-white dark:bg-[#0D1119] font-mono text-stone-950 dark:text-white"
                />
              </label>

              <label className="space-y-1 text-xs">
                <span className="font-semibold text-stone-700 dark:text-slate-300">
                  Jam Mulai Aktif (WIB)
                </span>
                <input
                  type="number"
                  min={0}
                  max={23}
                  value={formActiveStartWib}
                  onChange={(e) => setFormActiveStartWib(Number(e.target.value))}
                  className="w-full h-9 px-3 rounded-xl border border-stone-300 dark:border-slate-700 bg-white dark:bg-[#0D1119] font-mono text-stone-950 dark:text-white"
                />
              </label>

              <label className="space-y-1 text-xs">
                <span className="font-semibold text-stone-700 dark:text-slate-300">
                  Jam Selesai Aktif (WIB)
                </span>
                <input
                  type="number"
                  min={0}
                  max={23}
                  value={formActiveEndWib}
                  onChange={(e) => setFormActiveEndWib(Number(e.target.value))}
                  className="w-full h-9 px-3 rounded-xl border border-stone-300 dark:border-slate-700 bg-white dark:bg-[#0D1119] font-mono text-stone-950 dark:text-white"
                />
              </label>

              <label className="space-y-1 text-xs">
                <span className="font-semibold text-stone-700 dark:text-slate-300">
                  Jam Poll Hari Ini (WIB)
                </span>
                <input
                  type="number"
                  min={0}
                  max={23}
                  value={formPollOfDayHourWib}
                  onChange={(e) => setFormPollOfDayHourWib(Number(e.target.value))}
                  className="w-full h-9 px-3 rounded-xl border border-stone-300 dark:border-slate-700 bg-white dark:bg-[#0D1119] font-mono text-stone-950 dark:text-white"
                />
              </label>

              <label className="space-y-1 text-xs">
                <span className="font-semibold text-stone-700 dark:text-slate-300">
                  Batas Alert Biaya / Bulan (Rp)
                </span>
                <input
                  type="number"
                  min={100000}
                  step={50000}
                  value={formBudgetWarn}
                  onChange={(e) => setFormBudgetWarn(Number(e.target.value))}
                  className="w-full h-9 px-3 rounded-xl border border-stone-300 dark:border-slate-700 bg-white dark:bg-[#0D1119] font-mono text-stone-950 dark:text-white"
                />
              </label>
            </div>

            <div className="rounded-xl bg-stone-50 dark:bg-[#0E131C] border border-stone-200 dark:border-slate-800 p-3 text-[11px] space-y-1 text-stone-600 dark:text-slate-400">
              <p className="font-semibold text-stone-800 dark:text-slate-200">
                Endpoint Cloud Scheduler Terproteksi (<span className="font-mono">CLOUD_SCHEDULER_SECRET</span>)
              </p>
              <p className="font-mono break-all">
                POST /api/cron/auto-content-engine (tiap jam 07.00–21.00 WIB)
              </p>
              <p className="font-mono break-all">
                POST /api/cron/poll-of-the-day (harian 06.00 WIB)
              </p>
              <p>
                Header:{' '}
                <span className="font-mono">X-Cloud-Scheduler-Secret</span> · Status:{' '}
                <span
                  className={
                    overview.schedulerSecretConfigured
                      ? 'text-emerald-600 dark:text-emerald-400 font-semibold'
                      : 'text-amber-600 dark:text-amber-400 font-semibold'
                  }
                >
                  {overview.schedulerSecretConfigured ? 'Terkonfigurasi' : 'Belum diset di env'}
                </span>
              </p>
            </div>

            <button
              type="submit"
              disabled={savingConfig}
              className="inline-flex items-center gap-1.5 h-10 px-4 rounded-xl bg-stone-950 dark:bg-blue-600 hover:bg-stone-800 dark:hover:bg-blue-500 text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
            >
              {savingConfig ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Save className="w-3.5 h-3.5" />
              )}
              <span>Simpan Pengaturan</span>
            </button>
          </form>

          {/* 13 Category Weights & Segment Coverage */}
          <div className="space-y-5">
            <div className="rounded-2xl bg-white dark:bg-[#121721] border border-stone-200 dark:border-slate-800 p-5 space-y-3">
              <div>
                <h2 className="text-sm font-bold text-stone-950 dark:text-white">
                  Bobot 13 Kategori Kurioz (User Aktif 7 Hari: {overview.activeUsers7d})
                </h2>
                <p className="text-xs text-stone-500 dark:text-slate-400 mt-0.5">
                  {overview.activeUsers7d < 100
                    ? 'User aktif < 100 — bobot dibagi rata otomatis antar 13 kategori.'
                    : 'Proporsional berdasarkan minat user aktif 7 hari terakhir.'}
                </p>
              </div>
              <div className="space-y-1.5">
                {EDITORIAL_CATEGORIES.map((cat) => {
                  const weight = overview.categoryWeights[cat] ?? 1 / EDITORIAL_CATEGORIES.length;
                  const pct = Math.round(weight * 1000) / 10;
                  return (
                    <div key={cat} className="flex items-center gap-2.5 text-xs">
                      <span className="w-40 truncate text-stone-700 dark:text-slate-300">
                        {cat}
                      </span>
                      <div className="flex-1 h-2 rounded-full bg-stone-100 dark:bg-slate-800 overflow-hidden">
                        <div
                          className="h-full bg-violet-600 dark:bg-violet-500 rounded-full"
                          style={{ width: `${Math.min(100, pct * 3)}%` }}
                        />
                      </div>
                      <span className="w-12 text-right font-mono tabular-nums text-[11px] text-stone-500 dark:text-slate-400">
                        {pct.toFixed(1)}%
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="rounded-2xl bg-white dark:bg-[#121721] border border-stone-200 dark:border-slate-800 p-5 space-y-3">
              <h2 className="text-sm font-bold text-stone-950 dark:text-white">
                Cakupan Segmen 24 Jam Terakhir
              </h2>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {D3_AGE_SEGMENTS.map((age) => {
                  const count = segmentCoverage24h.ages[age] ?? 0;
                  return (
                    <div
                      key={age}
                      className="rounded-xl border border-stone-200 dark:border-slate-800 bg-stone-50 dark:bg-[#0E131C] px-3 py-2 text-xs"
                    >
                      <p className="font-semibold text-stone-800 dark:text-slate-200">{age}</p>
                      <p className="font-mono tabular-nums text-[11px] text-stone-500 dark:text-slate-400">
                        {count} konten
                      </p>
                    </div>
                  );
                })}
              </div>
              <div className="grid grid-cols-2 gap-2">
                {D3_PROFESSIONS.map((prof) => {
                  const count = segmentCoverage24h.professions[prof] ?? 0;
                  return (
                    <div
                      key={prof}
                      className="rounded-xl border border-stone-200 dark:border-slate-800 bg-stone-50 dark:bg-[#0E131C] px-3 py-2 text-xs flex items-center justify-between gap-2"
                    >
                      <span className="font-medium text-stone-800 dark:text-slate-200 truncate">
                        {prof}
                      </span>
                      <span className="font-mono tabular-nums text-[11px] text-stone-500 dark:text-slate-400 shrink-0">
                        {count}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: BANK TOPIK EDUKASI */}
      {subTab === 'topics' && (
        <div className="space-y-4">
          <div className="rounded-2xl bg-white dark:bg-[#121721] border border-stone-200 dark:border-slate-800 p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div>
                <h2 className="text-sm font-bold text-stone-950 dark:text-white flex items-center gap-2">
                  <BookOpen className="w-4 h-4 text-violet-600 dark:text-violet-400" />
                  <span>Bank Topik Edukasi Dilema Sehari-hari (Cooldown 60 Hari)</span>
                </h2>
                <p className="text-xs text-stone-500 dark:text-slate-400 mt-0.5">
                  Fokus ke uang, waktu, kerja, keluarga, dan kebiasaan pembaca.
                </p>
              </div>

              <button
                type="button"
                disabled={generatingTopics}
                onClick={() => void handleGenerateWeeklyTopics()}
                className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-xl bg-violet-600 hover:bg-violet-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-60 shrink-0"
              >
                {generatingTopics ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Sparkles className="w-3.5 h-3.5" />
                )}
                <span>{generatingTopics ? 'Menghasilkan...' : 'Usulkan 50 Topik AI'}</span>
              </button>
            </div>

            <form
              onSubmit={(e) => void handleAddTopic(e)}
              className="grid grid-cols-1 md:grid-cols-12 gap-2.5 pt-2 border-t border-stone-100 dark:border-slate-800"
            >
              <select
                value={newTopicCategory}
                onChange={(e) => setNewTopicCategory(e.target.value)}
                className="md:col-span-3 h-9 px-3 rounded-xl border border-stone-300 dark:border-slate-700 bg-white dark:bg-[#0D1119] text-xs text-stone-900 dark:text-white"
              >
                {EDITORIAL_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
              <input
                type="text"
                value={newTopicTitle}
                onChange={(e) => setNewTopicTitle(e.target.value)}
                placeholder="Judul topik edukasi (mis. Cicil rumah vs kontrak dekat kantor)"
                className="md:col-span-4 h-9 px-3 rounded-xl border border-stone-300 dark:border-slate-700 bg-white dark:bg-[#0D1119] text-xs text-stone-900 dark:text-white"
              />
              <input
                type="text"
                value={newTopicAngle}
                onChange={(e) => setNewTopicAngle(e.target.value)}
                placeholder="Sudut dilema poll (opsional)"
                className="md:col-span-3 h-9 px-3 rounded-xl border border-stone-300 dark:border-slate-700 bg-white dark:bg-[#0D1119] text-xs text-stone-900 dark:text-white"
              />
              <button
                type="submit"
                disabled={addingTopic}
                className="md:col-span-2 inline-flex items-center justify-center gap-1.5 h-9 px-3 rounded-xl bg-stone-950 dark:bg-blue-600 text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
              >
                {addingTopic ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Plus className="w-3.5 h-3.5" />
                )}
                <span>Tambah</span>
              </button>
              <label className="md:col-span-12 inline-flex items-center gap-2 text-xs text-stone-600 dark:text-slate-400">
                <input
                  type="checkbox"
                  checked={newTopicNeedsLive}
                  onChange={(e) => setNewTopicNeedsLive(e.target.checked)}
                  className="rounded border-stone-300"
                />
                <span>Butuh angka terkini (ikut dicari pada 1 panggilan Search Riset)</span>
              </label>
            </form>
          </div>

          <div className="rounded-2xl bg-white dark:bg-[#121721] border border-stone-200 dark:border-slate-800 overflow-hidden">
            <div className="px-4 py-3 border-b border-stone-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-stone-700 dark:text-slate-300">
                Menampilkan {filteredTopics.length} dari {educationTopics.length} topik
              </span>
              <select
                value={topicCategoryFilter}
                onChange={(e) => setTopicCategoryFilter(e.target.value)}
                className="h-8 px-2.5 rounded-lg border border-stone-300 dark:border-slate-700 bg-white dark:bg-[#0D1119] text-xs text-stone-800 dark:text-slate-200"
              >
                <option value="all">Semua Kategori ({EDITORIAL_CATEGORIES.length})</option>
                {EDITORIAL_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div className="divide-y divide-stone-100 dark:divide-slate-800/80 max-h-[540px] overflow-y-auto">
              {filteredTopics.map((topic) => {
                const cooldown = isTopicInCooldown(topic.lastUsedAt);
                return (
                  <div
                    key={topic.id}
                    className="px-4 py-3 flex items-start justify-between gap-3 text-xs hover:bg-stone-50/70 dark:hover:bg-slate-800/30"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="px-2 py-0.5 rounded-md bg-stone-100 dark:bg-slate-800 text-stone-700 dark:text-slate-300 font-medium text-[11px]">
                          {topic.category}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-md font-semibold text-[11px] ${
                            cooldown
                              ? 'bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300'
                              : 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300'
                          }`}
                        >
                          {cooldown ? 'Cooldown 60 hari' : 'Siap dipakai'}
                        </span>
                        {topic.needsLiveFacts && (
                          <span className="px-2 py-0.5 rounded-md bg-blue-100 dark:bg-blue-950/60 text-blue-800 dark:text-blue-300 text-[11px]">
                            Fakta terkini
                          </span>
                        )}
                      </div>
                      <p className="font-semibold text-stone-900 dark:text-white">{topic.title}</p>
                      {topic.angleHint && (
                        <p className="text-stone-500 dark:text-slate-400">{topic.angleHint}</p>
                      )}
                    </div>

                    <button
                      type="button"
                      disabled={deletingTopicId === topic.id}
                      onClick={() => void handleDeleteTopic(topic.id)}
                      aria-label="Hapus topik"
                      className="p-1.5 rounded-lg text-stone-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer shrink-0 disabled:opacity-50"
                    >
                      {deletingTopicId === topic.id ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Trash2 className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function RunLogRow({
  run,
  expanded,
  onToggle,
  onOpenReview,
}: {
  run: AutoContentEngineRunLog;
  expanded: boolean;
  onToggle: () => void;
  onOpenReview: (articleId: string) => void;
}) {
  const discardedList = run.discardedCandidates ?? [];

  return (
    <>
      <tr
        onClick={onToggle}
        className="hover:bg-stone-50 dark:hover:bg-slate-800/40 cursor-pointer"
      >
        <td className="py-3 px-4 font-medium text-stone-900 dark:text-white whitespace-nowrap">
          <span className="inline-flex items-center gap-1.5">
            {expanded ? (
              <ChevronUp className="w-3.5 h-3.5 text-stone-400" />
            ) : (
              <ChevronDown className="w-3.5 h-3.5 text-stone-400" />
            )}
            <span>{run.wibLabel || formatShortWibTime(run.startedAt)}</span>
          </span>
        </td>
        <td className="py-3 px-3 text-stone-600 dark:text-slate-300 whitespace-nowrap">
          {run.trigger === 'cloud_scheduler'
            ? 'Cloud Scheduler'
            : run.trigger === 'poll_of_day'
              ? 'Poll Hari Ini'
              : run.trigger === 'scheduler'
                ? 'Scheduler WIB'
                : 'Manual'}
        </td>
        <td className="py-3 px-3 text-right font-mono tabular-nums font-semibold text-stone-900 dark:text-white">
          {run.candidatesFound ?? run.slotsPlanned} → {run.createdCount}
        </td>
        <td className="py-3 px-3 text-right font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
          {run.publishedCount}
        </td>
        <td className="py-3 px-3 text-right font-mono tabular-nums text-amber-700 dark:text-amber-400">
          {run.reviewCount}
        </td>
        <td className="py-3 px-3 text-right font-mono tabular-nums text-stone-500 dark:text-slate-400">
          {run.discardedCount}
        </td>
        <td className="py-3 px-3 text-right font-mono tabular-nums text-stone-700 dark:text-slate-300 whitespace-nowrap">
          {run.searchQueryCount}q · {run.imagesGeneratedCount ?? 0} gbr
        </td>
        <td className="py-3 px-4 text-right font-mono tabular-nums text-stone-900 dark:text-white whitespace-nowrap">
          {formatIdr(run.estimatedIdr)}{' '}
          <span className="text-stone-400 dark:text-slate-500">({formatUsd(run.estimatedUsd)})</span>
        </td>
      </tr>
      {expanded && (
        <tr className="bg-stone-50/80 dark:bg-[#0D1119]">
          <td colSpan={8} className="p-4 space-y-3">
            {run.error && (
              <p className="text-xs text-rose-600 dark:text-rose-400 font-semibold">
                Error: {run.error}
              </p>
            )}

            {/* Konten yang Diproses */}
            {run.items.length > 0 && (
              <div className="space-y-1.5">
                <p className="text-[11px] font-bold uppercase tracking-wider text-stone-500 dark:text-slate-400">
                  Konten Diproses ({run.items.length})
                </p>
                {run.items.map((item) => (
                  <div
                    key={`${run.id}-${item.slotIndex}`}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-xl bg-white dark:bg-[#121721] border border-stone-200 dark:border-slate-800 px-3 py-2 text-xs"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                        <span className="font-mono text-stone-400">#{item.slotIndex + 1}</span>
                        <span
                          className={`px-1.5 py-0.5 rounded font-semibold ${
                            item.kind === 'edukasi'
                              ? 'bg-violet-100 dark:bg-violet-950/60 text-violet-800 dark:text-violet-300'
                              : 'bg-blue-100 dark:bg-blue-950/60 text-blue-800 dark:text-blue-300'
                          }`}
                        >
                          {item.kind === 'edukasi' ? 'Edukasi' : 'Berita'}
                        </span>
                        <span className="text-stone-600 dark:text-slate-400">{item.category}</span>
                        {item.pollType && (
                          <span className="px-1.5 py-0.5 rounded bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 font-semibold">
                            {item.pollType}
                          </span>
                        )}
                        {typeof item.pollScore === 'number' && (
                          <span className="font-mono text-emerald-700 dark:text-emerald-400">
                            Skor {item.pollScore.toFixed(1)}
                          </span>
                        )}
                        {item.coverType && (
                          <span className="text-stone-500 capitalize">· Cover {item.coverType}</span>
                        )}
                      </div>
                      <p className="font-semibold text-stone-900 dark:text-white truncate">
                        {item.title || '(tanpa judul)'}
                      </p>
                      {item.reasons.length > 0 && (
                        <p className="text-[11px] text-amber-700 dark:text-amber-300">
                          {item.reasons.join(' · ')}
                        </p>
                      )}
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <span
                        className={`px-2 py-0.5 rounded-md text-[11px] font-semibold ${
                          item.outcome === 'published'
                            ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300'
                            : item.outcome === 'review'
                              ? 'bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300'
                              : 'bg-stone-200 dark:bg-slate-800 text-stone-700 dark:text-slate-300'
                        }`}
                      >
                        {item.outcome === 'published'
                          ? 'Terbit'
                          : item.outcome === 'review'
                            ? 'Perlu Review'
                            : item.outcome === 'discarded'
                              ? 'Dibuang'
                              : 'Gagal'}
                      </span>
                      {item.articleId && (
                        <button
                          type="button"
                          onClick={() => onOpenReview(item.articleId!)}
                          className="text-[11px] font-semibold text-blue-700 dark:text-blue-400 hover:underline cursor-pointer"
                        >
                          Buka
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Kandidat yang Dibuang + Alasannya (Bagian 9) */}
            {discardedList.length > 0 && (
              <div className="space-y-1.5">
                <p className="text-[11px] font-bold uppercase tracking-wider text-stone-500 dark:text-slate-400">
                  Kandidat Dibuang ({discardedList.length})
                </p>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-1.5">
                  {discardedList.map((d, idx) => (
                    <div
                      key={idx}
                      className="rounded-lg bg-white dark:bg-[#121721] border border-stone-200 dark:border-slate-800 px-3 py-2 text-[11px] space-y-0.5"
                    >
                      <p className="font-semibold text-stone-800 dark:text-slate-200 line-clamp-1">
                        {d.title}
                      </p>
                      <p className="text-rose-700 dark:text-rose-400">
                        Alasan: {d.reason}
                        {typeof d.pollScore === 'number' ? ` (skor ${d.pollScore.toFixed(2)})` : ''}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </td>
        </tr>
      )}
    </>
  );
}
