import { useEffect, useMemo, useState } from 'react';
import {
  Search,
  Edit3,
  Trash2,
  EyeOff,
  History,
  FileStack,
  RefreshCw,
  ExternalLink,
  AlertTriangle,
} from 'lucide-react';
import { adminApi } from '../../lib/adminApi';
import type {
  AdminArticleRecord,
  AdminArticleStatus,
  AdminRole,
  AuditLogRecord,
  CoreCategoryId,
} from '../../admin-server/types';

const STATUS_OPTIONS: Array<{ value: string; label: string }> = [
  { value: 'all', label: 'Semua Status' },
  { value: 'draft', label: 'Draft' },
  { value: 'ready_to_publish', label: 'Siap terbit' },
  { value: 'published', label: 'Terbit' },
  { value: 'pending_review', label: 'Menunggu Review' },
  { value: 'needs_check', label: 'Perlu dicek' },
  { value: 'processing', label: 'Diproses' },
  { value: 'scheduled', label: 'Terjadwal' },
  { value: 'failed', label: 'Gagal' },
  { value: 'rejected', label: 'Ditolak' },
];

const STATUS_LABELS: Record<AdminArticleStatus, { text: string; color: string }> = {
  processing: { text: 'Diproses', color: 'text-blue-700 dark:text-blue-400' },
  pending_review: { text: 'Menunggu Review', color: 'text-amber-700 dark:text-amber-400' },
  needs_check: { text: 'Perlu dicek', color: 'text-orange-700 dark:text-orange-400' },
  draft: { text: 'Draft', color: 'text-stone-600 dark:text-slate-400' },
  ready_to_publish: { text: 'Siap terbit', color: 'text-indigo-700 dark:text-indigo-400' },
  scheduled: { text: 'Terjadwal', color: 'text-indigo-700 dark:text-indigo-400' },
  published: { text: 'Terbit', color: 'text-emerald-700 dark:text-emerald-400' },
  failed: { text: 'Gagal', color: 'text-rose-700 dark:text-rose-400' },
  rejected: { text: 'Ditolak', color: 'text-rose-700 dark:text-rose-400' },
};

const CATEGORIES: CoreCategoryId[] = [
  'Teknologi',
  'Keuangan',
  'Kesehatan',
  'Sains',
  'Gaya Hidup',
];

interface AdminContentListViewProps {
  articles: AdminArticleRecord[];
  userRole: AdminRole;
  onRefreshArticles: () => Promise<void>;
  onOpenReview: (articleId: string) => void;
  onGoToInput: () => void;
}

export function AdminContentListView({
  articles,
  userRole,
  onRefreshArticles,
  onOpenReview,
  onGoToInput,
}: AdminContentListViewProps) {
  const [subTab, setSubTab] = useState<'list' | 'audit'>('list');
  const [statusFilter, setStatusFilter] = useState('all');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [sourceFilter, setSourceFilter] = useState('all');
  const [dateFilter, setDateFilter] = useState('all');
  const [search, setSearch] = useState('');

  const [auditLogs, setAuditLogs] = useState<AuditLogRecord[]>([]);
  const [loadingLogs, setLoadingLogs] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const uniqueSources = useMemo(() => {
    const set = new Set<string>();
    for (const a of articles) set.add(a.sourceName);
    return Array.from(set).sort();
  }, [articles]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const todayKey = new Date().toISOString().slice(0, 10);
    const nowMs = Date.now();

    return articles.filter((a) => {
      if (statusFilter !== 'all' && a.status !== statusFilter) return false;
      if (categoryFilter !== 'all' && a.category !== categoryFilter) return false;
      if (sourceFilter !== 'all' && a.sourceName !== sourceFilter) return false;
      if (dateFilter === 'today' && !a.createdAt.startsWith(todayKey)) return false;
      if (dateFilter === '7d' && nowMs - new Date(a.createdAt).getTime() > 7 * 86400 * 1000) {
        return false;
      }
      if (dateFilter === '30d' && nowMs - new Date(a.createdAt).getTime() > 30 * 86400 * 1000) {
        return false;
      }
      if (q) {
        const hay = `${a.title} ${a.originalTitle} ${a.sourceName} ${a.editorialCategory || ''} ${a.tags.join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [articles, statusFilter, categoryFilter, sourceFilter, dateFilter, search]);

  const loadAuditLogs = async () => {
    setLoadingLogs(true);
    try {
      const res = await adminApi.listAuditLogs(120);
      setAuditLogs(res.logs);
    } catch {
      // ignore
    } finally {
      setLoadingLogs(false);
    }
  };

  useEffect(() => {
    if (subTab === 'audit') {
      void loadAuditLogs();
    }
  }, [subTab]);

  const handleUnpublish = async (article: AdminArticleRecord) => {
    setActionError(null);
    try {
      await adminApi.articleAction(article.id, { action: 'unpublish' });
      await onRefreshArticles();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Gagal menarik berita.');
    }
  };

  const handleDelete = async (articleId: string) => {
    setActionError(null);
    try {
      await adminApi.deleteArticle(articleId);
      setConfirmDeleteId(null);
      await onRefreshArticles();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Gagal menghapus berita.');
    }
  };

  const handleRetry = async (articleId: string) => {
    setActionError(null);
    try {
      await adminApi.retryArticle(articleId);
      await onRefreshArticles();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Gagal memproses ulang.');
    }
  };

  return (
    <div className="space-y-6">
      {/* Header + Sub-tabs */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="font-display text-2xl font-semibold text-stone-950 dark:text-slate-50">
            Manajemen Konten
          </h1>
          <p className="text-sm text-stone-600 dark:text-slate-400">
            Kelola seluruh artikel hasil pipeline, status publikasi, dan riwayat perubahan tim redaksi.
          </p>
        </div>

        <div className="inline-flex items-center p-1 rounded-lg bg-stone-100 dark:bg-slate-800/80 border border-stone-200 dark:border-slate-700">
          <button
            type="button"
            onClick={() => setSubTab('list')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium cursor-pointer whitespace-nowrap ${
              subTab === 'list'
                ? 'bg-white dark:bg-[#121721] text-stone-950 dark:text-white shadow-xs'
                : 'text-stone-600 dark:text-slate-400'
            }`}
          >
            <FileStack className="w-3.5 h-3.5" />
            <span>Daftar Berita ({articles.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setSubTab('audit')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium cursor-pointer whitespace-nowrap ${
              subTab === 'audit'
                ? 'bg-white dark:bg-[#121721] text-stone-950 dark:text-white shadow-xs'
                : 'text-stone-600 dark:text-slate-400'
            }`}
          >
            <History className="w-3.5 h-3.5" />
            <span>Riwayat Perubahan</span>
          </button>
        </div>
      </div>

      {actionError && (
        <div
          role="alert"
          className="rounded-xl border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/30 p-3.5 text-xs text-rose-800 dark:text-rose-200 flex items-center gap-2"
        >
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{actionError}</span>
        </div>
      )}

      {subTab === 'list' ? (
        <div className="space-y-4">
          {/* Filter Bar */}
          <div className="rounded-2xl bg-white dark:bg-[#121721] border border-stone-200 dark:border-slate-800 p-4 flex flex-wrap items-center gap-3">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari judul, sumber, atau tag..."
                className="w-full h-9 pl-9 pr-3 rounded-lg border border-stone-200 dark:border-slate-700 bg-stone-50 dark:bg-[#0D1119] text-xs"
              />
            </div>

            <select
              aria-label="Filter status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="h-9 px-3 rounded-lg border border-stone-200 dark:border-slate-700 bg-white dark:bg-[#0D1119] text-xs"
            >
              {STATUS_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter kategori"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="h-9 px-3 rounded-lg border border-stone-200 dark:border-slate-700 bg-white dark:bg-[#0D1119] text-xs"
            >
              <option value="all">Semua Kategori</option>
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter sumber"
              value={sourceFilter}
              onChange={(e) => setSourceFilter(e.target.value)}
              className="h-9 px-3 rounded-lg border border-stone-200 dark:border-slate-700 bg-white dark:bg-[#0D1119] text-xs"
            >
              <option value="all">Semua Sumber</option>
              {uniqueSources.map((src) => (
                <option key={src} value={src}>
                  {src}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter tanggal"
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
              className="h-9 px-3 rounded-lg border border-stone-200 dark:border-slate-700 bg-white dark:bg-[#0D1119] text-xs"
            >
              <option value="all">Semua Tanggal</option>
              <option value="today">Hari ini</option>
              <option value="7d">7 hari terakhir</option>
              <option value="30d">30 hari terakhir</option>
            </select>
          </div>

          {/* Content Table */}
          {filtered.length === 0 ? (
            <div className="rounded-2xl bg-white dark:bg-[#121721] border border-stone-200 dark:border-slate-800 p-12 text-center space-y-3">
              <p className="text-sm font-semibold text-stone-900 dark:text-slate-100">
                Tidak ada berita yang cocok dengan filter
              </p>
              <p className="text-xs text-stone-500 dark:text-slate-400">
                Ubah filter pencarian atau kirim link artikel baru untuk mulai mengkurasi konten.
              </p>
              <button
                type="button"
                onClick={onGoToInput}
                className="px-4 py-2 rounded-lg bg-stone-950 dark:bg-blue-600 text-white text-xs font-semibold cursor-pointer"
              >
                Buat dari Instagram
              </button>
            </div>
          ) : (
            <div className="rounded-2xl bg-white dark:bg-[#121721] border border-stone-200 dark:border-slate-800 overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-stone-200 dark:border-slate-800 text-[11px] font-semibold text-stone-500 dark:text-slate-400">
                    <th className="py-3 px-4">Berita & Sumber</th>
                    <th className="py-3 px-3 whitespace-nowrap">Kategori</th>
                    <th className="py-3 px-3 whitespace-nowrap">Status</th>
                    <th className="py-3 px-3 text-right whitespace-nowrap">Biaya AI</th>
                    <th className="py-3 px-3 whitespace-nowrap">Diubah</th>
                    <th className="py-3 px-4 text-right whitespace-nowrap">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-200 dark:divide-slate-800 text-xs">
                  {filtered.map((art) => {
                    const st = STATUS_LABELS[art.status];
                    return (
                      <tr
                        key={art.id}
                        className="hover:bg-stone-50 dark:hover:bg-slate-800/40 transition-colors"
                      >
                        <td className="py-3.5 px-4 max-w-md">
                          <button
                            type="button"
                            onClick={() => onOpenReview(art.id)}
                            className="text-left font-semibold text-stone-950 dark:text-slate-100 hover:text-blue-700 dark:hover:text-blue-400 line-clamp-1 cursor-pointer"
                          >
                            {art.title}
                          </button>
                          <div className="flex items-center gap-1.5 text-[11px] text-stone-500 dark:text-slate-400 mt-0.5">
                            <span>{art.sourceName}</span>
                            {art.includeInStories && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="text-blue-700 dark:text-blue-400 font-medium">
                                  Stories
                                </span>
                              </>
                            )}
                            <span aria-hidden="true">·</span>
                            <a
                              href={art.sourceUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-0.5 hover:underline"
                            >
                              <span>Link asli</span>
                              <ExternalLink className="w-3 h-3" />
                            </a>
                          </div>
                        </td>
                        <td className="py-3.5 px-3 whitespace-nowrap text-stone-700 dark:text-slate-300">
                          {art.editorialCategory || art.category}
                        </td>
                        <td className="py-3.5 px-3 whitespace-nowrap">
                          <span className={`font-semibold ${st.color}`}>{st.text}</span>
                          {art.status === 'scheduled' && art.scheduledAt && (
                            <span className="block text-[11px] font-mono tabular-nums text-stone-500">
                              {new Date(art.scheduledAt).toLocaleString('id-ID', {
                                day: '2-digit',
                                month: 'short',
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                            </span>
                          )}
                        </td>
                        <td className="py-3.5 px-3 text-right font-mono tabular-nums text-stone-600 dark:text-slate-400 whitespace-nowrap">
                          {art.aiUsage.totalTokens > 0 ? (
                            <>
                              <span>Rp{art.aiUsage.estimatedIdr.toLocaleString('id-ID')}</span>
                              <span className="block text-[10px] text-stone-400">
                                {art.aiUsage.totalTokens.toLocaleString('id-ID')} tok
                              </span>
                            </>
                          ) : (
                            '—'
                          )}
                        </td>
                        <td className="py-3.5 px-3 whitespace-nowrap text-stone-500 dark:text-slate-400 font-mono tabular-nums">
                          {new Date(art.updatedAt).toLocaleDateString('id-ID', {
                            day: '2-digit',
                            month: 'short',
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </td>
                        <td className="py-3.5 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            {art.status === 'failed' ? (
                              <button
                                type="button"
                                onClick={() => void handleRetry(art.id)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-stone-300 dark:border-slate-700 text-xs font-medium hover:bg-stone-100 dark:hover:bg-slate-800 cursor-pointer"
                              >
                                <RefreshCw className="w-3.5 h-3.5" />
                                <span>Retry</span>
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => onOpenReview(art.id)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-stone-200 dark:border-slate-700 text-xs font-medium text-stone-800 dark:text-slate-200 hover:bg-stone-100 dark:hover:bg-slate-800 cursor-pointer"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                                <span>Edit</span>
                              </button>
                            )}

                            {art.status === 'published' && userRole === 'super_admin' && (
                              <button
                                type="button"
                                onClick={() => void handleUnpublish(art)}
                                title="Unpublish (tarik dari feed)"
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-amber-800 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/30 cursor-pointer"
                              >
                                <EyeOff className="w-3.5 h-3.5" />
                                <span>Unpublish</span>
                              </button>
                            )}

                            {userRole === 'super_admin' &&
                              (confirmDeleteId === art.id ? (
                                <button
                                  type="button"
                                  onClick={() => void handleDelete(art.id)}
                                  className="px-2.5 py-1.5 rounded-lg bg-rose-700 text-white text-xs font-semibold cursor-pointer"
                                >
                                  Yakin Hapus?
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(art.id)}
                                  title="Hapus permanen"
                                  aria-label={`Hapus ${art.title}`}
                                  className="p-2 rounded-lg text-stone-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-stone-100 dark:hover:bg-slate-800 cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              ))}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : (
        /* AUDIT LOG TABLE */
        <div className="rounded-2xl bg-white dark:bg-[#121721] border border-stone-200 dark:border-slate-800 overflow-hidden">
          <div className="px-5 py-3.5 border-b border-stone-200 dark:border-slate-800 flex items-center justify-between">
            <p className="text-xs font-semibold text-stone-700 dark:text-slate-300">
              Riwayat Perubahan Redaksi (Siapa mengubah apa, kapan)
            </p>
            <button
              type="button"
              onClick={() => void loadAuditLogs()}
              className="text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline cursor-pointer"
            >
              Segarkan
            </button>
          </div>

          {loadingLogs ? (
            <div className="p-8 text-center text-xs text-stone-500">Memuat riwayat...</div>
          ) : auditLogs.length === 0 ? (
            <div className="p-8 text-center text-xs text-stone-500">
              Belum ada aktivitas perubahan yang tercatat.
            </div>
          ) : (
            <div className="divide-y divide-stone-200 dark:divide-slate-800">
              {auditLogs.map((log) => (
                <div
                  key={log.id}
                  className="px-5 py-3.5 flex flex-wrap items-start justify-between gap-2 text-xs"
                >
                  <div className="space-y-0.5 min-w-0">
                    <p className="text-stone-900 dark:text-slate-100 font-medium">
                      <span className="font-semibold">{log.actorEmail}</span>{' '}
                      <span className="text-stone-500 dark:text-slate-400">
                        ({log.actorRole === 'super_admin' ? 'Super Admin' : 'Editor'})
                      </span>{' '}
                      — {log.summary}
                    </p>
                    {log.articleTitle && (
                      <p className="text-[11px] text-stone-500 dark:text-slate-400 truncate max-w-xl">
                        Berita: {log.articleTitle}
                      </p>
                    )}
                  </div>
                  <span className="text-[11px] font-mono tabular-nums text-stone-500 dark:text-slate-400 shrink-0">
                    {new Date(log.createdAt).toLocaleString('id-ID', {
                      day: '2-digit',
                      month: 'short',
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
