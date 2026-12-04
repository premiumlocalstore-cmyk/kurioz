import { useCallback, useEffect, useState } from 'react';
import {
  Bookmark,
  Check,
  Edit3,
  Lightbulb,
  Loader2,
  RefreshCw,
  Save,
  Vote,
  X,
} from 'lucide-react';
import { adminApi } from '../../lib/adminApi';
import type {
  TopicSuggestionPublicItem,
  TopicSuggestionStatus,
  WeeklyPollCandidateItem,
} from '../../lib/pointsSystem';
import { DEFAULT_DEBATE_CATEGORIES } from '../../lib/pollDebateTypes';

interface AdminTopicSuggestionsViewProps {
  categories: string[];
  onPendingCountChange?: (count: number) => void;
  onOpenCreatedCardInEditor: (cardId: string) => Promise<void>;
}

const STATUS_BADGE: Record<TopicSuggestionStatus, { label: string; cls: string }> = {
  pending: {
    label: 'Dikirim',
    cls: 'bg-amber-100 text-amber-900 dark:bg-amber-950/60 dark:text-amber-300',
  },
  reviewing: {
    label: 'Ditinjau',
    cls: 'bg-indigo-100 text-indigo-900 dark:bg-indigo-950/60 dark:text-indigo-300',
  },
  saved: {
    label: 'Disimpan',
    cls: 'bg-sky-100 text-sky-900 dark:bg-sky-950/60 dark:text-sky-300',
  },
  accepted: {
    label: 'Diterima',
    cls: 'bg-emerald-100 text-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-300',
  },
  published: {
    label: 'Tayang',
    cls: 'bg-violet-100 text-violet-900 dark:bg-violet-950/60 dark:text-violet-300',
  },
  rejected: {
    label: 'Ditolak',
    cls: 'bg-stone-200 text-stone-700 dark:bg-slate-800 dark:text-slate-300',
  },
};

const REJECTION_REASON_PRESETS = [
  'Sudah pernah dibahas atau terlalu mirip topik lain.',
  'Pertanyaan terlalu umum atau opsi kurang kontras.',
  'Belum sesuai pedoman komunitas Kurioz.',
  'Belum masuk jadwal tema redaksi minggu ini.',
];

export function AdminTopicSuggestionsView({
  categories,
  onPendingCountChange,
  onOpenCreatedCardInEditor,
}: AdminTopicSuggestionsViewProps) {
  const [subTab, setSubTab] = useState<'queue' | 'candidates'>('queue');
  const [statusFilter, setStatusFilter] = useState<'all' | TopicSuggestionStatus>('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [suggestions, setSuggestions] = useState<
    Array<TopicSuggestionPublicItem & { adminNote?: string | null }>
  >([]);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editCategory, setEditCategory] = useState('');
  const [editOptions, setEditOptions] = useState<string[]>(['', '']);
  const [editReason, setEditReason] = useState('');
  const [rejectingId, setRejectingId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState(REJECTION_REASON_PRESETS[0]);

  const [weekKey, setWeekKey] = useState<string>('');
  const [candidates, setCandidates] = useState<WeeklyPollCandidateItem[]>([]);
  const [totalCandidateVotes, setTotalCandidateVotes] = useState<number>(0);
  const [savingCandidates, setSavingCandidates] = useState<boolean>(false);

  const categoryOptions = categories.length > 0 ? categories : [...DEFAULT_DEBATE_CATEGORIES];

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await adminApi.getTopicSuggestions();
      setSuggestions(res.suggestions);
      onPendingCountChange?.(res.pendingCount);
      setWeekKey(res.weeklyPoll.weekKey);
      setCandidates(res.weeklyPoll.candidates);
      setTotalCandidateVotes(res.weeklyPoll.totalVotes);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat usulan topik.');
    } finally {
      setLoading(false);
    }
  }, [onPendingCountChange]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const startInlineEdit = (item: TopicSuggestionPublicItem) => {
    setRejectingId(null);
    setEditingId(item.id);
    setEditTitle(item.polishedTitle || item.title);
    setEditCategory(item.category || categoryOptions[0]);
    setEditOptions([...(item.polishedOptions || item.options)]);
    setEditReason(item.reason || '');
  };

  const handleAction = async (
    id: string,
    action: 'accept' | 'edit_and_accept' | 'save' | 'reject',
    extra?: {
      rejectionReason?: string;
      editedTitle?: string;
      editedOptions?: string[];
      editedCategory?: string;
      editedReason?: string;
    }
  ) => {
    setBusyId(id);
    setNotice(null);
    setError(null);
    try {
      const res = await adminApi.actionTopicSuggestion(id, action, {
        ...extra,
        runAiPipeline: action === 'accept' || action === 'edit_and_accept',
      });
      setEditingId(null);
      setRejectingId(null);
      if (action === 'accept' || action === 'edit_and_accept') {
        setNotice(
          res.aiWarning
            ? `Usulan diterima! ${res.aiWarning}`
            : res.aiEnriched
              ? 'Usulan diterima, riset AI & foto cover otomatis selesai dibuat!'
              : 'Usulan diterima dan draft kartu polling berhasil dibuat!'
        );
      } else if (action === 'save') {
        setNotice('Usulan disimpan untuk nanti.');
      } else {
        setNotice('Usulan ditolak dengan alasan yang dipilih.');
      }
      await loadData();
      if ((action === 'accept' || action === 'edit_and_accept') && res.createdCardId) {
        await onOpenCreatedCardInEditor(res.createdCardId);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memproses aksi usulan.');
    } finally {
      setBusyId(null);
    }
  };

  const handleSaveCandidates = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingCandidates(true);
    setNotice(null);
    setError(null);
    try {
      const payload = candidates.slice(0, 3).map((c, idx) => ({
        id: c.id || `cand-${idx + 1}`,
        title: c.title.trim(),
        category: c.category.trim() || categoryOptions[0],
        description: c.description.trim(),
      }));
      const res = await adminApi.updateWeeklyPollCandidates(payload);
      setCandidates(res.weeklyPoll.candidates);
      setTotalCandidateVotes(res.weeklyPoll.totalVotes);
      setNotice('3 kandidat Poll Hari Ini minggu depan untuk Suara Kurioz berhasil disimpan.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan kandidat.');
    } finally {
      setSavingCandidates(false);
    }
  };

  const filteredSuggestions = suggestions.filter(
    (s) => statusFilter === 'all' || s.status === statusFilter
  );

  return (
    <div className="space-y-5">
      {/* Header + Sub-tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-stone-950 dark:text-slate-100 flex items-center gap-2">
            <Lightbulb className="w-5 h-5 text-amber-500" />
            <span>Usulan Polling &amp; Kandidat Suara Kurioz</span>
          </h1>
          <p className="text-xs text-stone-500 dark:text-slate-400 mt-0.5">
            Usulan dari level Juru Opini+ tampil paling atas (antrean prioritas). Menerima usulan otomatis menjalankan riset AI &amp; foto cover.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadData()}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-stone-200 dark:border-slate-700 text-xs font-semibold text-stone-700 dark:text-slate-200 hover:bg-stone-100 dark:hover:bg-slate-800 cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Muat ulang</span>
        </button>
      </div>

      <div className="flex items-center gap-2 border-b border-stone-200 dark:border-slate-800 pb-3">
        <button
          type="button"
          onClick={() => setSubTab('queue')}
          className={`px-4 py-2 rounded-xl text-xs font-bold cursor-pointer transition-colors ${
            subTab === 'queue'
              ? 'bg-stone-950 dark:bg-violet-600 text-white'
              : 'bg-stone-100 dark:bg-slate-800 text-stone-700 dark:text-slate-300'
          }`}
        >
          Antrean Usulan ({suggestions.length})
        </button>
        <button
          type="button"
          onClick={() => setSubTab('candidates')}
          className={`px-4 py-2 rounded-xl text-xs font-bold cursor-pointer transition-colors inline-flex items-center gap-1.5 ${
            subTab === 'candidates'
              ? 'bg-stone-950 dark:bg-violet-600 text-white'
              : 'bg-stone-100 dark:bg-slate-800 text-stone-700 dark:text-slate-300'
          }`}
        >
          <Vote className="w-3.5 h-3.5" />
          <span>3 Kandidat Poll Hari Ini ({weekKey || 'Minggu ini'})</span>
        </button>
      </div>

      {error && (
        <div className="rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 px-4 py-3 text-xs font-semibold text-rose-700 dark:text-rose-300">
          {error}
        </div>
      )}
      {notice && (
        <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 px-4 py-3 text-xs font-semibold text-emerald-800 dark:text-emerald-200">
          {notice}
        </div>
      )}

      {loading ? (
        <div className="py-16 flex items-center justify-center gap-2 text-xs text-stone-500">
          <Loader2 className="w-4 h-4 animate-spin" />
          <span>Memuat data usulan topik...</span>
        </div>
      ) : subTab === 'queue' ? (
        <div className="space-y-4">
          {/* Status filter pills */}
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                ['all', 'Semua'],
                ['pending', 'Dikirim'],
                ['saved', 'Disimpan'],
                ['accepted', 'Diterima'],
                ['published', 'Tayang'],
                ['rejected', 'Ditolak'],
              ] as const
            ).map(([val, label]) => (
              <button
                key={val}
                type="button"
                onClick={() => setStatusFilter(val)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                  statusFilter === val
                    ? 'bg-stone-900 dark:bg-slate-100 text-white dark:text-stone-950'
                    : 'bg-white dark:bg-[#121721] border border-stone-200 dark:border-slate-700 text-stone-700 dark:text-slate-300'
                }`}
              >
                {label} (
                {val === 'all'
                  ? suggestions.length
                  : suggestions.filter((s) => s.status === val).length}
                )
              </button>
            ))}
          </div>

          {filteredSuggestions.length === 0 ? (
            <div className="rounded-2xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-[#121721] p-10 text-center text-xs text-stone-500">
              Belum ada usulan topik pada status ini.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3">
              {filteredSuggestions.map((item) => {
                const badge = STATUS_BADGE[item.status] || STATUS_BADGE.pending;
                const isBusy = busyId === item.id;
                const isEditing = editingId === item.id;
                const isRejecting = rejectingId === item.id;
                const hasPolishedDiff =
                  typeof item.originalTitle === 'string' &&
                  item.originalTitle.trim().length > 0 &&
                  item.originalTitle.trim().toLowerCase() !== item.title.trim().toLowerCase();
                const isClosed =
                  item.status === 'accepted' || item.status === 'published';

                return (
                  <div
                    key={item.id}
                    className={`rounded-2xl border p-4 sm:p-5 space-y-3 ${
                      item.isPriority && !isClosed && item.status !== 'rejected'
                        ? 'border-violet-300 dark:border-violet-800 bg-violet-50/30 dark:bg-violet-950/15'
                        : 'border-stone-200 dark:border-slate-800 bg-white dark:bg-[#121721]'
                    }`}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`px-2 py-0.5 rounded-md text-[11px] font-bold ${badge.cls}`}
                          >
                            {item.publishedCardSlug ? 'Tayang' : badge.label}
                          </span>
                          {item.isPriority && (
                            <span className="px-2 py-0.5 rounded-md text-[11px] font-bold bg-violet-600 text-white">
                              Prioritas · {item.authorLevelId === 'suara_kurioz' ? 'Suara Kurioz' : 'Juru Opini'}
                            </span>
                          )}
                          {item.category && (
                            <span className="px-2 py-0.5 rounded-md text-[11px] font-semibold bg-stone-100 dark:bg-slate-800 text-stone-700 dark:text-slate-300">
                              {item.category}
                            </span>
                          )}
                          <span className="text-xs font-semibold text-stone-600 dark:text-slate-400">
                            Usulan dari <strong className="text-stone-950 dark:text-white">{item.authorNickname}</strong>
                          </span>
                          <span className="text-[11px] text-stone-400 font-mono">
                            {item.weekKey} ·{' '}
                            {new Date(item.createdAt).toLocaleDateString('id-ID', {
                              day: 'numeric',
                              month: 'short',
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </span>
                        </div>
                        <h3 className="text-base font-bold text-stone-950 dark:text-slate-100">
                          {item.title}
                        </h3>
                        {hasPolishedDiff && (
                          <p className="text-[11px] text-stone-500 dark:text-slate-400">
                            Asli dari user: <span className="italic">"{item.originalTitle}"</span>
                          </p>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        {item.linkedCardId ? (
                          <button
                            type="button"
                            onClick={() => void onOpenCreatedCardInEditor(item.linkedCardId!)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-violet-600 hover:bg-violet-700 text-white text-xs font-bold cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                            <span>Buka di Editor</span>
                          </button>
                        ) : (
                          <>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleAction(item.id, 'accept')}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                            >
                              {isBusy ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <Check className="w-3.5 h-3.5" />
                              )}
                              <span>Terima</span>
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() =>
                                isEditing ? setEditingId(null) : startInlineEdit(item)
                              }
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-violet-300 dark:border-violet-700 text-violet-700 dark:text-violet-300 hover:bg-violet-50 dark:hover:bg-violet-950/40 text-xs font-semibold cursor-pointer disabled:opacity-50"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                              <span>Edit lalu terima</span>
                            </button>
                          </>
                        )}
                        {item.status !== 'saved' && !isClosed && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleAction(item.id, 'save')}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-stone-200 dark:border-slate-700 text-stone-700 dark:text-slate-200 hover:bg-stone-100 dark:hover:bg-slate-800 text-xs font-semibold cursor-pointer disabled:opacity-50"
                          >
                            <Bookmark className="w-3.5 h-3.5" />
                            <span>Simpan untuk nanti</span>
                          </button>
                        )}
                        {item.status !== 'rejected' && !isClosed && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => {
                              setEditingId(null);
                              setRejectingId(isRejecting ? null : item.id);
                              setRejectReason(REJECTION_REASON_PRESETS[0]);
                            }}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-rose-200 dark:border-rose-800/70 text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/30 text-xs font-semibold cursor-pointer disabled:opacity-50"
                          >
                            <X className="w-3.5 h-3.5" />
                            <span>Tolak</span>
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-1.5">
                      {item.options.map((opt, idx) => (
                        <span
                          key={idx}
                          className="px-2.5 py-1 rounded-lg bg-stone-100 dark:bg-slate-800 text-xs font-medium text-stone-800 dark:text-slate-200"
                        >
                          {String.fromCharCode(65 + idx)}. {opt}
                        </span>
                      ))}
                    </div>

                    {item.reason && (
                      <p className="text-xs text-stone-600 dark:text-slate-400 bg-stone-50 dark:bg-slate-900/60 rounded-xl px-3 py-2">
                        <strong className="text-stone-800 dark:text-slate-200">Alasan pengusul:</strong>{' '}
                        {item.reason}
                      </p>
                    )}

                    {item.rejectionReason && (
                      <p className="text-xs text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/30 rounded-xl px-3 py-2">
                        <strong>Alasan penolakan:</strong> {item.rejectionReason}
                      </p>
                    )}

                    {/* Inline Edit lalu terima panel */}
                    {isEditing && (
                      <div className="rounded-xl border border-violet-200 dark:border-violet-800 bg-violet-50/40 dark:bg-violet-950/25 p-3.5 space-y-3">
                        <p className="text-xs font-bold text-violet-900 dark:text-violet-200">
                          Edit pertanyaan &amp; opsi sebelum membuat draft + riset AI
                        </p>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                          <div className="sm:col-span-2 space-y-1">
                            <label className="text-[11px] font-semibold text-stone-600 dark:text-slate-300">
                              Pertanyaan (maks. 80 karakter)
                            </label>
                            <input
                              type="text"
                              maxLength={80}
                              value={editTitle}
                              onChange={(e) => setEditTitle(e.target.value)}
                              className="w-full px-3 py-2 rounded-lg border border-stone-200 dark:border-slate-700 bg-white dark:bg-[#121721] text-xs"
                            />
                          </div>
                          <div className="space-y-1">
                            <label className="text-[11px] font-semibold text-stone-600 dark:text-slate-300">
                              Kategori
                            </label>
                            <select
                              value={editCategory}
                              onChange={(e) => setEditCategory(e.target.value)}
                              className="w-full px-3 py-2 rounded-lg border border-stone-200 dark:border-slate-700 bg-white dark:bg-[#121721] text-xs"
                            >
                              {categoryOptions.map((cat) => (
                                <option key={cat} value={cat}>
                                  {cat}
                                </option>
                              ))}
                            </select>
                          </div>
                        </div>
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                          {editOptions.map((opt, idx) => (
                            <input
                              key={idx}
                              type="text"
                              maxLength={24}
                              value={opt}
                              placeholder={`Opsi ${idx + 1}`}
                              onChange={(e) =>
                                setEditOptions((prev) =>
                                  prev.map((o, i) => (i === idx ? e.target.value : o))
                                )
                              }
                              className="px-2.5 py-1.5 rounded-lg border border-stone-200 dark:border-slate-700 bg-white dark:bg-[#121721] text-xs"
                            />
                          ))}
                        </div>
                        <div className="flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setEditingId(null)}
                            className="px-3 py-1.5 rounded-lg text-xs font-semibold text-stone-600 dark:text-slate-300 hover:bg-stone-100 dark:hover:bg-slate-800 cursor-pointer"
                          >
                            Batal
                          </button>
                          <button
                            type="button"
                            disabled={isBusy || editTitle.trim().length < 6}
                            onClick={() =>
                              void handleAction(item.id, 'edit_and_accept', {
                                editedTitle: editTitle.trim(),
                                editedCategory: editCategory,
                                editedOptions: editOptions.map((o) => o.trim()).filter(Boolean),
                                editedReason: editReason.trim(),
                              })
                            }
                            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-violet-600 hover:bg-violet-700 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                          >
                            {isBusy ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <Check className="w-3.5 h-3.5" />
                            )}
                            <span>Simpan &amp; Terima + Bantu AI</span>
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Inline Rejection reason picker */}
                    {isRejecting && (
                      <div className="rounded-xl border border-rose-200 dark:border-rose-800 bg-rose-50/40 dark:bg-rose-950/25 p-3.5 space-y-2.5">
                        <p className="text-xs font-bold text-rose-900 dark:text-rose-200">
                          Pilih alasan penolakan (tampil di halaman Usulanku)
                        </p>
                        <div className="flex flex-wrap gap-1.5">
                          {REJECTION_REASON_PRESETS.map((preset) => (
                            <button
                              key={preset}
                              type="button"
                              onClick={() => setRejectReason(preset)}
                              className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer ${
                                rejectReason === preset
                                  ? 'bg-rose-600 text-white'
                                  : 'bg-white dark:bg-[#121721] border border-rose-200 dark:border-rose-800 text-stone-700 dark:text-slate-300'
                              }`}
                            >
                              {preset}
                            </button>
                          ))}
                        </div>
                        <input
                          type="text"
                          maxLength={180}
                          value={rejectReason}
                          onChange={(e) => setRejectReason(e.target.value)}
                          placeholder="Atau tulis alasan singkat..."
                          className="w-full px-3 py-2 rounded-lg border border-rose-200 dark:border-rose-800 bg-white dark:bg-[#121721] text-xs"
                        />
                        <div className="flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setRejectingId(null)}
                            className="px-3 py-1.5 rounded-lg text-xs font-semibold text-stone-600 dark:text-slate-300 cursor-pointer"
                          >
                            Batal
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() =>
                              void handleAction(item.id, 'reject', {
                                rejectionReason: rejectReason.trim(),
                              })
                            }
                            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                          >
                            <X className="w-3.5 h-3.5" />
                            <span>Konfirmasi Tolak</span>
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        <form
          onSubmit={(e) => void handleSaveCandidates(e)}
          className="rounded-2xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-[#121721] p-5 space-y-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-stone-950 dark:text-slate-100">
                3 Kandidat Poll Hari Ini Minggu Depan (Minggu {weekKey})
              </h2>
              <p className="text-xs text-stone-500 dark:text-slate-400">
                Anggota level Suara Kurioz dapat memilih 1 kandidat favorit dari daftar ini. Total suara minggu ini:{' '}
                <strong className="font-mono">{totalCandidateVotes}</strong>.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            {candidates.slice(0, 3).map((cand, idx) => (
              <div
                key={cand.id || idx}
                className="rounded-xl border border-stone-200 dark:border-slate-700 p-4 space-y-3 bg-stone-50/70 dark:bg-slate-900/40"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-violet-700 dark:text-violet-400">
                    Kandidat #{idx + 1}
                  </span>
                  <span className="text-xs font-mono font-bold text-stone-700 dark:text-slate-300">
                    {cand.voteCount} suara
                  </span>
                </div>

                <div className="space-y-1">
                  <label className="text-[11px] font-semibold text-stone-600 dark:text-slate-400">
                    Judul Topik
                  </label>
                  <input
                    type="text"
                    maxLength={80}
                    required
                    value={cand.title}
                    onChange={(e) =>
                      setCandidates((prev) =>
                        prev.map((c, i) => (i === idx ? { ...c, title: e.target.value } : c))
                      )
                    }
                    className="w-full px-3 py-2 rounded-lg border border-stone-200 dark:border-slate-700 bg-white dark:bg-[#121721] text-xs text-stone-950 dark:text-white"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[11px] font-semibold text-stone-600 dark:text-slate-400">
                    Kategori
                  </label>
                  <select
                    value={cand.category}
                    onChange={(e) =>
                      setCandidates((prev) =>
                        prev.map((c, i) => (i === idx ? { ...c, category: e.target.value } : c))
                      )
                    }
                    className="w-full px-3 py-2 rounded-lg border border-stone-200 dark:border-slate-700 bg-white dark:bg-[#121721] text-xs text-stone-950 dark:text-white"
                  >
                    {categoryOptions.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-[11px] font-semibold text-stone-600 dark:text-slate-400">
                    Ringkasan Singkat
                  </label>
                  <textarea
                    rows={3}
                    maxLength={180}
                    value={cand.description}
                    onChange={(e) =>
                      setCandidates((prev) =>
                        prev.map((c, i) =>
                          i === idx ? { ...c, description: e.target.value } : c
                        )
                      )
                    }
                    className="w-full px-3 py-2 rounded-lg border border-stone-200 dark:border-slate-700 bg-white dark:bg-[#121721] text-xs text-stone-950 dark:text-white resize-none"
                  />
                </div>
              </div>
            ))}
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={savingCandidates}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-stone-950 dark:bg-violet-600 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
            >
              <Save className="w-4 h-4" />
              <span>{savingCandidates ? 'Menyimpan...' : 'Simpan 3 Kandidat'}</span>
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
