import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  CheckCircle2,
  PlayCircle,
  Ban,
  Star,
  AlertTriangle,
  RefreshCw,
  Search,
  ShieldAlert,
  Download,
  Calendar,
} from 'lucide-react';
import { adminApi } from '../../lib/adminApi';
import type { AdminPollModerationItem, PollModerationStatus } from '../../admin-server/types';

type PollFilterTab = 'all' | PollModerationStatus | 'suspicious';

const STATUS_BADGE_CONFIG: Record<
  PollModerationStatus,
  {
    label: string;
    shortDesc: string;
    badgeClass: string;
    cardBorderClass: string;
    countTextClass: string;
  }
> = {
  active: {
    label: 'Active',
    shortDesc: 'Menerima suara',
    badgeClass:
      'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/80',
    cardBorderClass: 'border-stone-200 dark:border-slate-800',
    countTextClass: 'text-emerald-700 dark:text-emerald-400',
  },
  completed: {
    label: 'Completed',
    shortDesc: 'Selesai & ditutup',
    badgeClass:
      'bg-blue-50 dark:bg-blue-950/60 text-blue-800 dark:text-blue-300 border border-blue-200 dark:border-blue-800/80',
    cardBorderClass: 'border-blue-200/80 dark:border-blue-900/60',
    countTextClass: 'text-blue-700 dark:text-blue-400',
  },
  suspended: {
    label: 'Suspended',
    shortDesc: 'Ditangguhkan redaksi',
    badgeClass:
      'bg-rose-50 dark:bg-rose-950/60 text-rose-800 dark:text-rose-300 border border-rose-200 dark:border-rose-800/80',
    cardBorderClass: 'border-rose-200 dark:border-rose-900/70',
    countTextClass: 'text-rose-700 dark:text-rose-400',
  },
};

function StatusBadge({ status }: { status: PollModerationStatus }) {
  const cfg = STATUS_BADGE_CONFIG[status] ?? STATUS_BADGE_CONFIG.active;
  const Icon = status === 'active' ? PlayCircle : status === 'completed' ? CheckCircle2 : Ban;

  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold tracking-tight whitespace-nowrap shrink-0 ${cfg.badgeClass}`}
      title={cfg.shortDesc}
    >
      <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      <span>{cfg.label}</span>
    </span>
  );
}

export function AdminPollsView() {
  const [polls, setPolls] = useState<AdminPollModerationItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<PollFilterTab>('all');
  const [exportFromDate, setExportFromDate] = useState('');
  const [exportToDate, setExportToDate] = useState('');
  const [exportingCsv, setExportingCsv] = useState(false);

  const handleExportCsv = async () => {
    setExportingCsv(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (exportFromDate) params.set('from', exportFromDate);
      if (exportToDate) params.set('to', exportToDate);
      const qs = params.toString();
      const res = await fetch(`/api/admin/polls/export.csv${qs ? `?${qs}` : ''}`, {
        credentials: 'include',
        headers: { 'X-Requested-With': 'PahamAdmin' },
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(data.error || 'Gagal mengekspor data vote.');
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `kurioz-votes-${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengekspor CSV vote.');
    } finally {
      setExportingCsv(false);
    }
  };

  const fetchPolls = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await adminApi.listPolls();
      setPolls(res.polls);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat daftar poll.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchPolls();
  }, [fetchPolls]);

  const handleSetStatus = async (item: AdminPollModerationItem, nextStatus: PollModerationStatus) => {
    if (item.status === nextStatus) return;
    setBusyId(item.articleId);
    setError(null);
    try {
      await adminApi.setPollStatus(item.articleId, nextStatus);
      await fetchPolls();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengubah status poll.');
    } finally {
      setBusyId(null);
    }
  };

  const handleSetFeatured = async (item: AdminPollModerationItem) => {
    setBusyId(item.articleId);
    setError(null);
    try {
      await adminApi.setFeaturedPoll(item.isFeatured ? null : item.articleId);
      await fetchPolls();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengatur Suara Pembaca.');
    } finally {
      setBusyId(null);
    }
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return polls.filter((p) => {
      if (statusFilter === 'active' && p.status !== 'active') return false;
      if (statusFilter === 'completed' && p.status !== 'completed') return false;
      if (statusFilter === 'suspended' && p.status !== 'suspended') return false;
      if (statusFilter === 'suspicious' && p.suspiciousVotes <= 0) return false;
      if (!q) return true;
      return (
        p.question.toLowerCase().includes(q) ||
        p.title.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        p.sourceName.toLowerCase().includes(q)
      );
    });
  }, [polls, search, statusFilter]);

  const totals = useMemo(() => {
    return {
      totalPolls: polls.length,
      activePolls: polls.filter((p) => p.status === 'active').length,
      completedPolls: polls.filter((p) => p.status === 'completed').length,
      suspendedPolls: polls.filter((p) => p.status === 'suspended').length,
      suspiciousPolls: polls.filter((p) => p.suspiciousVotes > 0).length,
      totalVotes: polls.reduce((s, p) => s + p.totalVotes, 0),
      totalSuspicious: polls.reduce((s, p) => s + p.suspiciousVotes, 0),
    };
  }, [polls]);

  const filterTabs: Array<{ id: PollFilterTab; label: string; count: number }> = [
    { id: 'all', label: 'Semua', count: totals.totalPolls },
    { id: 'active', label: 'Active', count: totals.activePolls },
    { id: 'completed', label: 'Completed', count: totals.completedPolls },
    { id: 'suspended', label: 'Suspended', count: totals.suspendedPolls },
    { id: 'suspicious', label: 'Flag Bot', count: totals.suspiciousPolls },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-stone-950 dark:text-white flex items-center gap-2">
            <BarChart3 className="w-6 h-6 text-blue-600 dark:text-blue-400" />
            <span>Moderasi Poll &amp; Suara Pembaca</span>
          </h1>
          <p className="text-sm text-stone-500 dark:text-slate-400 mt-1">
            Pantau status Active, Completed, dan Suspended pada setiap poll, tinjau flag bot, serta pilih poll unggulan untuk kartu &ldquo;Suara Pembaca&rdquo;.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex flex-wrap items-center gap-1.5 px-2.5 py-1.5 rounded-xl border border-stone-200 dark:border-slate-700 bg-white dark:bg-[#121721] text-xs">
            <Calendar className="w-3.5 h-3.5 text-stone-400 shrink-0" aria-hidden="true" />
            <input
              type="date"
              value={exportFromDate}
              onChange={(e) => setExportFromDate(e.target.value)}
              aria-label="Dari tanggal export"
              className="bg-transparent text-xs text-stone-700 dark:text-slate-200 focus:outline-none"
            />
            <span className="text-stone-400">–</span>
            <input
              type="date"
              value={exportToDate}
              onChange={(e) => setExportToDate(e.target.value)}
              aria-label="Sampai tanggal export"
              className="bg-transparent text-xs text-stone-700 dark:text-slate-200 focus:outline-none"
            />
          </div>

          <button
            type="button"
            onClick={() => void handleExportCsv()}
            disabled={exportingCsv}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-stone-950 dark:bg-blue-600 text-white text-xs font-semibold hover:opacity-90 disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{exportingCsv ? 'Mengekspor...' : 'Export Vote (CSV)'}</span>
          </button>

          <button
            type="button"
            onClick={() => void fetchPolls()}
            disabled={loading}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-stone-200 dark:border-slate-700 bg-white dark:bg-[#121721] text-xs font-semibold hover:bg-stone-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Segarkan</span>
          </button>
        </div>
      </div>

      {/* Status Summary Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3.5">
        <div className="rounded-2xl bg-white dark:bg-[#121721] border border-stone-200 dark:border-slate-800 p-4">
          <p className="text-xs text-stone-500 dark:text-slate-400">Total Poll</p>
          <p className="mt-1 text-2xl font-bold tabular-nums">{totals.totalPolls}</p>
          <p className="mt-0.5 text-[11px] text-stone-500 dark:text-slate-400 tabular-nums">
            {totals.totalVotes.toLocaleString('id-ID')} suara sah
          </p>
        </div>
        <div className="rounded-2xl bg-white dark:bg-[#121721] border border-stone-200 dark:border-slate-800 p-4">
          <p className="text-xs text-stone-500 dark:text-slate-400">Active</p>
          <p className={`mt-1 text-2xl font-bold tabular-nums ${STATUS_BADGE_CONFIG.active.countTextClass}`}>
            {totals.activePolls}
          </p>
          <p className="mt-0.5 text-[11px] text-stone-500 dark:text-slate-400">Menerima suara</p>
        </div>
        <div className="rounded-2xl bg-white dark:bg-[#121721] border border-stone-200 dark:border-slate-800 p-4">
          <p className="text-xs text-stone-500 dark:text-slate-400">Completed</p>
          <p className={`mt-1 text-2xl font-bold tabular-nums ${STATUS_BADGE_CONFIG.completed.countTextClass}`}>
            {totals.completedPolls}
          </p>
          <p className="mt-0.5 text-[11px] text-stone-500 dark:text-slate-400">Selesai &amp; terkunci</p>
        </div>
        <div className="rounded-2xl bg-white dark:bg-[#121721] border border-stone-200 dark:border-slate-800 p-4">
          <p className="text-xs text-stone-500 dark:text-slate-400">Suspended</p>
          <p className={`mt-1 text-2xl font-bold tabular-nums ${STATUS_BADGE_CONFIG.suspended.countTextClass}`}>
            {totals.suspendedPolls}
          </p>
          <p className="mt-0.5 text-[11px] text-stone-500 dark:text-slate-400">Ditangguhkan</p>
        </div>
        <div className="rounded-2xl bg-white dark:bg-[#121721] border border-stone-200 dark:border-slate-800 p-4 col-span-2 sm:col-span-1">
          <p className="text-xs text-stone-500 dark:text-slate-400">Vote Bot Ditahan</p>
          <p className="mt-1 text-2xl font-bold tabular-nums text-amber-600 dark:text-amber-400">
            {totals.totalSuspicious}
          </p>
          <p className="mt-0.5 text-[11px] text-stone-500 dark:text-slate-400">Tidak dihitung</p>
        </div>
      </div>

      {/* Policy Reminder */}
      <div className="rounded-2xl border border-blue-200 dark:border-blue-900/50 bg-blue-50/70 dark:bg-blue-950/30 p-4 text-xs text-blue-900 dark:text-blue-200 flex items-start gap-2.5">
        <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
        <p className="leading-relaxed">
          <strong>Aturan Konten Poll Kurioz:</strong> Pertanyaan wajib netral dengan opsi berimbang, dilarang menanyakan pilihan partai/kandidat politik atau SARA. Berita sensitif otomatis menggunakan poll &ldquo;Apakah info ini membantu?&rdquo; dan mewajibkan login pembaca.
        </p>
      </div>

      {error && (
        <div className="rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 p-3 text-xs text-rose-700 dark:text-rose-300">
          {error}
        </div>
      )}

      {/* Search + Segmented Status Filter */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari pertanyaan poll, judul berita, sumber, atau kategori..."
            className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-stone-200 dark:border-slate-700 bg-white dark:bg-[#121721] text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>

        <div className="inline-flex flex-wrap items-center gap-1 p-1 rounded-xl bg-white dark:bg-[#121721] border border-stone-200 dark:border-slate-800 text-xs">
          {filterTabs.map((tab) => {
            const active = statusFilter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusFilter(tab.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-stone-950 dark:bg-blue-600 text-white'
                    : 'text-stone-600 dark:text-slate-400 hover:text-stone-950 dark:hover:text-white'
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`tabular-nums text-[11px] ${
                    active ? 'text-white/80' : 'text-stone-400 dark:text-slate-500'
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Poll Moderation List */}
      <div className="space-y-3">
        {loading && polls.length === 0 ? (
          <div className="rounded-2xl bg-white dark:bg-[#121721] border border-stone-200 dark:border-slate-800 p-8 text-center text-sm text-stone-500">
            Memuat daftar polling...
          </div>
        ) : filtered.length === 0 ? (
          <div className="rounded-2xl bg-white dark:bg-[#121721] border border-stone-200 dark:border-slate-800 p-8 text-center text-sm text-stone-500">
            Tidak ada poll yang cocok dengan filter saat ini.
          </div>
        ) : (
          filtered.map((item) => {
            const isBusy = busyId === item.articleId;
            const statusCfg = STATUS_BADGE_CONFIG[item.status] ?? STATUS_BADGE_CONFIG.active;

            return (
              <div
                key={item.articleId}
                className={`rounded-2xl bg-white dark:bg-[#121721] border p-4 sm:p-5 space-y-3.5 transition-colors ${
                  item.isFeatured
                    ? 'border-amber-400 dark:border-amber-500/70 ring-1 ring-amber-300/40'
                    : statusCfg.cardBorderClass
                }`}
              >
                <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-3">
                  <div className="space-y-1.5 min-w-0">
                    {/* Visual Status Badge + Unboxed Contextual Metadata */}
                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5 text-xs">
                      <StatusBadge status={item.status} />

                      <span className="text-stone-500 dark:text-slate-400 font-medium">
                        {item.category}
                        <span className="mx-1.5" aria-hidden="true">·</span>
                        {item.sourceName}
                        <span className="mx-1.5" aria-hidden="true">·</span>
                        <span className="tabular-nums font-semibold text-stone-700 dark:text-slate-300">
                          {item.totalVotes.toLocaleString('id-ID')} suara
                        </span>
                      </span>

                      {item.isSensitive && (
                        <span className="text-rose-700 dark:text-rose-400 font-semibold">
                          · Sensitif (Wajib Login)
                        </span>
                      )}

                      {item.isFeatured && (
                        <span className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-300 font-semibold">
                          <Star className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
                          <span>Suara Pembaca Hari Ini</span>
                        </span>
                      )}

                      {item.suspiciousVotes > 0 && (
                        <span className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-400 font-semibold tabular-nums">
                          <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>{item.suspiciousVotes} bot ditahan</span>
                        </span>
                      )}
                    </div>

                    <h2 className="text-base font-bold text-stone-950 dark:text-white leading-snug">
                      {item.question}
                    </h2>
                    <p className="text-xs text-stone-500 dark:text-slate-400 truncate">
                      Artikel: {item.title}
                    </p>
                  </div>

                  {/* Moderation Actions */}
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {!item.isSensitive && item.status !== 'suspended' && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleSetFeatured(item)}
                        className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                          item.isFeatured
                            ? 'bg-amber-100 dark:bg-amber-950/60 border-amber-300 dark:border-amber-700 text-amber-900 dark:text-amber-200'
                            : 'bg-white dark:bg-slate-900 border-stone-200 dark:border-slate-700 text-stone-700 dark:text-slate-200 hover:bg-stone-50 dark:hover:bg-slate-800'
                        }`}
                      >
                        <Star className={`w-3.5 h-3.5 ${item.isFeatured ? 'fill-current' : ''}`} />
                        <span>{item.isFeatured ? 'Unggulan Aktif' : 'Suara Pembaca'}</span>
                      </button>
                    )}

                    {/* Direct 3-state Status Switcher */}
                    <div
                      className="inline-flex items-center p-0.5 rounded-xl bg-stone-100 dark:bg-slate-900 border border-stone-200 dark:border-slate-800"
                      role="group"
                      aria-label={`Ubah status poll ${item.question}`}
                    >
                      {(
                        [
                          {
                            id: 'active' as const,
                            label: 'Active',
                            activeClass:
                              'bg-emerald-600 text-white shadow-xs',
                          },
                          {
                            id: 'completed' as const,
                            label: 'Completed',
                            activeClass:
                              'bg-blue-600 text-white shadow-xs',
                          },
                          {
                            id: 'suspended' as const,
                            label: 'Suspended',
                            activeClass:
                              'bg-rose-600 text-white shadow-xs',
                          },
                        ] as const
                      ).map((opt) => {
                        const isCurrent = item.status === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            disabled={isBusy || isCurrent}
                            onClick={() => void handleSetStatus(item, opt.id)}
                            className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                              isCurrent
                                ? `${opt.activeClass} cursor-default`
                                : 'text-stone-600 dark:text-slate-400 hover:text-stone-950 dark:hover:text-white cursor-pointer'
                            }`}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {/* Distribution Snapshot */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1">
                  {item.options.map((opt) => (
                    <div
                      key={opt.id}
                      className="rounded-xl bg-stone-50 dark:bg-slate-900/70 border border-stone-200/70 dark:border-slate-800 px-3 py-2 flex items-center justify-between gap-2 text-xs"
                    >
                      <span className="font-medium truncate">
                        {opt.emoji ? `${opt.emoji} ` : ''}
                        {opt.label}
                      </span>
                      <span className="font-bold tabular-nums shrink-0">
                        {opt.pct}% ({opt.votes.toLocaleString('id-ID')})
                      </span>
                    </div>
                  ))}
                </div>

                {/* Audit / Flag Footer */}
                {(item.closedBy || item.suspiciousReasons.length > 0) && (
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-stone-100 dark:border-slate-800/80 text-[11px]">
                    {item.closedBy ? (
                      <span className="text-stone-500 dark:text-slate-400">
                        Status {statusCfg.label} ditetapkan oleh <strong className="font-semibold text-stone-700 dark:text-slate-300">{item.closedBy}</strong>
                      </span>
                    ) : (
                      <span />
                    )}
                    {item.suspiciousReasons.length > 0 && (
                      <span className="text-amber-700 dark:text-amber-300 font-medium">
                        Flag terakhir: {item.suspiciousReasons[item.suspiciousReasons.length - 1]}
                      </span>
                    )}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
