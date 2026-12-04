import { useEffect, useState } from 'react';
import { Download, RefreshCw, TrendingUp, BarChart2 } from 'lucide-react';
import { adminApi } from '../../lib/adminApi';
import type {
  AdminAnalyticsOverviewResponse,
  AdminBudgetSettings,
  ArticleStatsRecord,
  CoreCategoryId,
  TokenCostRecord,
} from '../../admin-server/types';

type StatsPayload = {
  summary: {
    publishedToday: number;
    totalPublishedAdmin: number;
    pendingReviewCount: number;
    processingCount: number;
    failedCount: number;
    totalViews: number;
    topArticle: ArticleStatsRecord | null;
    topCategory: CoreCategoryId;
    totalAiTokens: number;
    totalAiUsd: number;
    totalAiIdr: number;
    todayAiUsd: number;
    todayAiIdr: number;
    budget: AdminBudgetSettings;
  };
  perArticle: Array<
    ArticleStatsRecord & {
      avgReadSeconds: number;
      aiUsage: TokenCostRecord | null;
    }
  >;
};

const POLL_TYPE_LABELS: Record<string, string> = {
  PILIH_AB: 'Pilih A/B',
  PREDIKSI: 'Prediksi',
  PENGALAMAN: 'Pengalaman',
  NIAT: 'Niat',
  MITOS_FAKTA: 'Mitos / Fakta',
  LAINNYA: 'Lainnya',
};

function formatPctValue(pct: number): string {
  return `${pct.toFixed(1)}%`;
}

export function AdminStatsView() {
  const [stats, setStats] = useState<StatsPayload | null>(null);
  const [analytics, setAnalytics] = useState<AdminAnalyticsOverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);

  const loadAll = async () => {
    setLoading(true);
    try {
      const [statsRes, analyticsRes] = await Promise.all([
        adminApi.getStats().catch(() => null),
        adminApi.getAnalyticsOverview().catch(() => null),
      ]);
      if (statsRes) setStats(statsRes);
      if (analyticsRes) setAnalytics(analyticsRes);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadAll();
  }, []);

  if (loading && !analytics && !stats) {
    return (
      <div className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="h-28 rounded-2xl bg-stone-100 dark:bg-slate-800/60 animate-pulse" />
          ))}
        </div>
        <div className="h-72 rounded-2xl bg-stone-100 dark:bg-slate-800/60 animate-pulse" />
      </div>
    );
  }

  const summary = stats?.summary;
  const budgetPct = summary
    ? Math.min(100, Math.round((summary.todayAiUsd / Math.max(0.01, summary.budget.dailyUsdLimit)) * 100))
    : 0;

  const currentTotals = analytics?.currentTotals ?? {
    totalPublished: 0,
    totalImpressions: 0,
    totalVotes: 0,
    totalShares: 0,
    avgVoteRatePct: 0,
  };
  const baseline = analytics?.baseline ?? null;
  const deltaPct = baseline?.deltaVoteRatePct ?? null;

  return (
    <div className="space-y-7 pb-12">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="font-display text-2xl font-semibold text-stone-950 dark:text-slate-50">
            Analitik Poll &amp; Biaya AI
          </h1>
          <p className="text-sm text-stone-600 dark:text-slate-400">
            Pantau impresi kartu, jumlah vote, vote rate per tipe poll &amp; kategori, serta perbandingan terhadap baseline lama.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <a
            href={adminApi.getBaselineCsvDownloadUrl()}
            download="kurioz-baseline-lama.csv"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-violet-300 dark:border-violet-700 bg-violet-50 dark:bg-violet-950/40 text-xs font-semibold text-violet-800 dark:text-violet-300 hover:bg-violet-100 dark:hover:bg-violet-950/70"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Unduh Baseline CSV</span>
          </a>

          <button
            type="button"
            onClick={() => void loadAll()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-stone-200 dark:border-slate-700 text-xs font-medium text-stone-700 dark:text-slate-300 hover:bg-stone-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Segarkan Data</span>
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl bg-white dark:bg-[#121721] border border-stone-200 dark:border-slate-800 p-5 space-y-1">
          <p className="text-xs text-stone-500 dark:text-slate-400">Rata-rata Vote Rate (Baru)</p>
          <p className="text-2xl font-mono tabular-nums font-bold text-stone-950 dark:text-slate-50">
            {formatPctValue(currentTotals.avgVoteRatePct)}
          </p>
          <p className="text-[11px] text-stone-500 dark:text-slate-400 font-mono tabular-nums">
            {currentTotals.totalVotes.toLocaleString('id-ID')} vote /{' '}
            {currentTotals.totalImpressions.toLocaleString('id-ID')} impresi
          </p>
        </div>

        <div className="rounded-2xl bg-white dark:bg-[#121721] border border-stone-200 dark:border-slate-800 p-5 space-y-1">
          <p className="text-xs text-stone-500 dark:text-slate-400">Perbandingan vs Baseline Lama</p>
          <p
            className={`text-2xl font-mono tabular-nums font-bold ${
              deltaPct === null
                ? 'text-stone-500 dark:text-slate-400'
                : deltaPct >= 0
                  ? 'text-emerald-700 dark:text-emerald-400'
                  : 'text-rose-600 dark:text-rose-400'
            }`}
          >
            {deltaPct === null ? '—' : `${deltaPct >= 0 ? '+' : ''}${deltaPct.toFixed(1)} pp`}
          </p>
          <p className="text-[11px] text-stone-500 dark:text-slate-400">
            {baseline && baseline.available
              ? `Baseline: ${formatPctValue(baseline.avgVoteRatePct)} (${baseline.totalArticles} konten, ${baseline.totalVotes} vote)`
              : 'Belum ada snapshot baseline'}
          </p>
        </div>

        <div className="rounded-2xl bg-white dark:bg-[#121721] border border-stone-200 dark:border-slate-800 p-5 space-y-1">
          <p className="text-xs text-stone-500 dark:text-slate-400">Konten Aktif &amp; Share</p>
          <p className="text-2xl font-mono tabular-nums font-bold text-stone-950 dark:text-slate-50">
            {currentTotals.totalPublished} konten
          </p>
          <p className="text-[11px] text-stone-500 dark:text-slate-400 font-mono tabular-nums">
            {currentTotals.totalShares.toLocaleString('id-ID')} total share · Menunggu review:{' '}
            {summary?.pendingReviewCount ?? 0}
          </p>
        </div>

        <div className="rounded-2xl bg-white dark:bg-[#121721] border border-stone-200 dark:border-slate-800 p-5 space-y-2">
          <p className="text-xs text-stone-500 dark:text-slate-400">Estimasi Biaya AI Hari Ini</p>
          <p className="text-2xl font-mono tabular-nums font-bold text-stone-950 dark:text-slate-50">
            Rp{(summary?.todayAiIdr ?? 0).toLocaleString('id-ID')}
          </p>
          {summary && (
            <div className="space-y-1">
              <div className="h-1.5 w-full rounded-full bg-stone-100 dark:bg-slate-800 overflow-hidden">
                <div
                  className={`h-full rounded-full ${
                    budgetPct > 85 ? 'bg-rose-600' : 'bg-blue-600 dark:bg-blue-400'
                  }`}
                  style={{ width: `${Math.max(2, budgetPct)}%` }}
                />
              </div>
              <p className="text-[11px] font-mono tabular-nums text-stone-500 dark:text-slate-400">
                ${summary.todayAiUsd.toFixed(4)} / batas ${summary.budget.dailyUsdLimit.toFixed(2)}
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Rata-rata Vote Rate per Tipe Poll & per Kategori */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <section className="rounded-2xl bg-white dark:bg-[#121721] border border-stone-200 dark:border-slate-800 p-5 space-y-3.5">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-base font-semibold text-stone-950 dark:text-slate-50 flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-violet-600 dark:text-violet-400" />
              <span>Rata-rata Vote Rate per Tipe Poll</span>
            </h2>
          </div>

          {!analytics || analytics.byPollType.length === 0 ? (
            <p className="text-xs text-stone-500 dark:text-slate-400 py-4">
              Belum ada data vote rate per tipe poll.
            </p>
          ) : (
            <div className="space-y-2.5">
              {analytics.byPollType.map((row) => {
                const pct = Math.min(100, row.avgVoteRatePct);
                return (
                  <div key={row.key} className="space-y-1 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-stone-800 dark:text-slate-200">
                        {POLL_TYPE_LABELS[row.key] || row.label}
                        <span className="font-normal text-stone-500 dark:text-slate-400 ml-1.5">
                          ({row.count} konten · {row.votes} vote)
                        </span>
                      </span>
                      <span className="font-mono tabular-nums font-bold text-stone-950 dark:text-white">
                        {formatPctValue(row.avgVoteRatePct)}
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-stone-100 dark:bg-slate-800 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-violet-600 dark:bg-violet-400"
                        style={{ width: `${Math.max(2, pct)}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <section className="rounded-2xl bg-white dark:bg-[#121721] border border-stone-200 dark:border-slate-800 p-5 space-y-3.5">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-base font-semibold text-stone-950 dark:text-slate-50 flex items-center gap-2">
              <BarChart2 className="w-4 h-4 text-amber-600 dark:text-amber-400" />
              <span>Rata-rata Vote Rate per Kategori (13 Kategori)</span>
            </h2>
          </div>

          {!analytics || analytics.byCategory.length === 0 ? (
            <p className="text-xs text-stone-500 dark:text-slate-400 py-4">
              Belum ada data vote rate per kategori.
            </p>
          ) : (
            <div className="space-y-2 max-h-[260px] overflow-y-auto pr-1">
              {analytics.byCategory.map((row) => {
                const pct = Math.min(100, row.avgVoteRatePct);
                return (
                  <div key={row.key} className="space-y-1 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium text-stone-800 dark:text-slate-200 truncate">
                        {row.label}{' '}
                        <span className="text-stone-500 dark:text-slate-400">
                          ({row.count} · {row.votes} vote)
                        </span>
                      </span>
                      <span className="font-mono tabular-nums font-semibold text-stone-900 dark:text-white shrink-0">
                        {formatPctValue(row.avgVoteRatePct)}
                      </span>
                    </div>
                    <div className="h-1.5 rounded-full bg-stone-100 dark:bg-slate-800 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-amber-500 dark:bg-amber-400"
                        style={{ width: `${Math.max(2, pct)}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* Per Konten Table (Bagian 9) */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-lg font-semibold text-stone-950 dark:text-slate-50">
            Performa Per Konten (Impresi · Vote · Vote Rate · Share)
          </h2>
          {baseline?.capturedAt && (
            <span className="text-xs text-stone-500 dark:text-slate-400">
              Baseline tersimpan: {new Date(baseline.capturedAt).toLocaleDateString('id-ID')}
            </span>
          )}
        </div>

        <div className="rounded-2xl bg-white dark:bg-[#121721] border border-stone-200 dark:border-slate-800 overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-stone-200 dark:border-slate-800 text-[11px] font-semibold text-stone-500 dark:text-slate-400">
                <th className="py-3 px-4">Konten</th>
                <th className="py-3 px-3 whitespace-nowrap">Tipe Poll</th>
                <th className="py-3 px-3 whitespace-nowrap">Cover</th>
                <th className="py-3 px-3 text-right whitespace-nowrap">Impresi</th>
                <th className="py-3 px-3 text-right whitespace-nowrap">Vote</th>
                <th className="py-3 px-3 text-right whitespace-nowrap">Vote Rate</th>
                <th className="py-3 px-4 text-right whitespace-nowrap">Share</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-200 dark:divide-slate-800 text-xs">
              {!analytics || analytics.perContent.length === 0 ? (
                <tr>
                  <td
                    colSpan={7}
                    className="py-8 px-4 text-center text-stone-500 dark:text-slate-400"
                  >
                    Belum ada konten terbit di sistem baru. Jalankan Mesin Konten untuk mulai
                    mengumpulkan data analitik.
                  </td>
                </tr>
              ) : (
                analytics.perContent.map((row) => (
                  <tr
                    key={row.articleId}
                    className="hover:bg-stone-50 dark:hover:bg-slate-800/40 transition-colors"
                  >
                    <td className="py-3 px-4 max-w-sm">
                      <p className="font-semibold text-stone-950 dark:text-slate-100 line-clamp-1">
                        {row.title}
                      </p>
                      <p className="text-[11px] text-stone-500 dark:text-slate-400">
                        {row.editorialCategory}
                        {row.adminReviewed ? ' · Dicek redaksi' : ' · Auto-terbit AI'}
                      </p>
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      <span className="px-2 py-0.5 rounded-md bg-violet-50 dark:bg-violet-950/50 text-violet-800 dark:text-violet-300 font-medium text-[11px]">
                        {POLL_TYPE_LABELS[row.pollType] || row.pollType}
                      </span>
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap text-stone-600 dark:text-slate-300 capitalize">
                      {row.coverType}
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-stone-700 dark:text-slate-300">
                      {row.impressions.toLocaleString('id-ID')}
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums font-semibold text-stone-950 dark:text-white">
                      {row.votes.toLocaleString('id-ID')}
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums font-bold text-emerald-700 dark:text-emerald-400">
                      {formatPctValue(row.voteRatePct)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-stone-600 dark:text-slate-300">
                      {row.shares.toLocaleString('id-ID')}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
