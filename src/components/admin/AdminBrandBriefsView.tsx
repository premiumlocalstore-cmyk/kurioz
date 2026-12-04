import { useCallback, useEffect, useState } from 'react';
import {
  Briefcase,
  CheckCircle2,
  ExternalLink,
  Loader2,
  Mail,
  MessageSquare,
  PlusCircle,
  RefreshCw,
  Save,
  Users,
} from 'lucide-react';
import { adminApi } from '../../lib/adminApi';
import {
  BRAND_BRIEF_STATUSES,
  type BrandBriefRecord,
  type BrandBriefStatus,
  type BrandWaitlistRecord,
} from '../../lib/pollDebateTypes';

interface AdminBrandBriefsViewProps {
  onNewCountChange?: (count: number) => void;
  onOpenCreatedCardInEditor: (cardId: string) => Promise<void> | void;
}

const STATUS_BADGE_CLASSES: Record<BrandBriefStatus, string> = {
  Baru: 'bg-violet-100 text-violet-800 dark:bg-violet-900/40 dark:text-violet-300',
  Dihubungi: 'bg-sky-100 text-sky-800 dark:bg-sky-900/40 dark:text-sky-300',
  Draf: 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300',
  Tayang: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300',
  Selesai: 'bg-stone-200 text-stone-800 dark:bg-slate-800 dark:text-slate-300',
  Batal: 'bg-rose-100 text-rose-800 dark:bg-rose-900/40 dark:text-rose-300',
};

function formatDateTimeId(iso: string): string {
  try {
    const d = new Date(iso);
    return d.toLocaleString('id-ID', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso.slice(0, 16);
  }
}

export function AdminBrandBriefsView({
  onNewCountChange,
  onOpenCreatedCardInEditor,
}: AdminBrandBriefsViewProps) {
  const [activeTab, setActiveTab] = useState<'briefs' | 'waitlist'>('briefs');
  const [statusFilter, setStatusFilter] = useState<'Semua' | BrandBriefStatus>('Semua');
  const [briefs, setBriefs] = useState<BrandBriefRecord[]>([]);
  const [waitlist, setWaitlist] = useState<BrandWaitlistRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Per-brief editable status and internal notes
  const [draftStatusById, setDraftStatusById] = useState<Record<string, BrandBriefStatus>>({});
  const [draftNotesById, setDraftNotesById] = useState<Record<string, string>>({});
  const [savingId, setSavingId] = useState<string | null>(null);
  const [creatingPollId, setCreatingPollId] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await adminApi.listBrandBriefs(false);
      setBriefs(res.briefs);
      setWaitlist(res.waitlist);
      onNewCountChange?.(res.newCount);

      const nextStatus: Record<string, BrandBriefStatus> = {};
      const nextNotes: Record<string, string> = {};
      for (const b of res.briefs) {
        nextStatus[b.id] = b.status;
        nextNotes[b.id] = b.internalNotes || '';
      }
      setDraftStatusById(nextStatus);
      setDraftNotesById(nextNotes);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat daftar brief brand.');
    } finally {
      setLoading(false);
    }
  }, [onNewCountChange]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleSaveBrief = async (brief: BrandBriefRecord) => {
    setSavingId(brief.id);
    setError(null);
    setNotice(null);
    try {
      const nextStatus = draftStatusById[brief.id] ?? brief.status;
      const nextNotes = draftNotesById[brief.id] ?? brief.internalNotes;
      const res = await adminApi.updateBrandBrief(brief.id, {
        status: nextStatus,
        internalNotes: nextNotes,
      });
      setBriefs((prev) => {
        const updated = prev.map((item) => (item.id === brief.id ? res.brief : item));
        onNewCountChange?.(updated.filter((x) => x.status === 'Baru').length);
        return updated;
      });
      setNotice(`Perubahan untuk ${brief.brandName} berhasil disimpan.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan perubahan brief.');
    } finally {
      setSavingId(null);
    }
  };

  const handleCreateOrOpenSponsoredPoll = async (brief: BrandBriefRecord) => {
    if (brief.linkedCardId) {
      await onOpenCreatedCardInEditor(brief.linkedCardId);
      return;
    }
    setCreatingPollId(brief.id);
    setError(null);
    setNotice(null);
    try {
      const res = await adminApi.createSponsoredPollFromBrief(brief.id);
      if (res.brief) {
        setBriefs((prev) => {
          const updated = prev.map((item) => (item.id === brief.id ? res.brief! : item));
          onNewCountChange?.(updated.filter((x) => x.status === 'Baru').length);
          return updated;
        });
        setDraftStatusById((prev) => ({ ...prev, [brief.id]: res.brief!.status }));
      }
      setNotice(
        `Draf polling bersponsor untuk ${brief.brandName} siap diedit. Membuka editor...`
      );
      await onOpenCreatedCardInEditor(res.card.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal membuat draf polling bersponsor.');
    } finally {
      setCreatingPollId(null);
    }
  };

  const filteredBriefs =
    statusFilter === 'Semua'
      ? briefs
      : briefs.filter((b) => b.status === statusFilter);

  const countByStatus = (st: BrandBriefStatus) =>
    briefs.filter((b) => b.status === st).length;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-display font-bold text-stone-950 dark:text-white">
            Brief brand
          </h1>
          <p className="text-xs sm:text-sm text-stone-500 dark:text-slate-400 mt-0.5">
            Kelola pengajuan polling bersponsor dari halaman /untuk-brand, ubah status tindak lanjut, dan buat draf kartu bersponsor langsung ke editor.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadAll()}
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-stone-200 dark:border-slate-700 bg-white dark:bg-[#121721] text-xs font-semibold text-stone-700 dark:text-slate-200 hover:bg-stone-50 dark:hover:bg-slate-800 cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Muat ulang</span>
        </button>
      </div>

      {/* Tabs: Brief brand vs Daftar tunggu tren */}
      <div className="flex flex-wrap items-center gap-2 border-b border-stone-200 dark:border-slate-800 pb-3">
        <button
          type="button"
          onClick={() => setActiveTab('briefs')}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
            activeTab === 'briefs'
              ? 'bg-stone-950 dark:bg-violet-600 text-white'
              : 'bg-white dark:bg-[#121721] text-stone-700 dark:text-slate-300 border border-stone-200 dark:border-slate-800'
          }`}
        >
          <Briefcase className="w-3.5 h-3.5" />
          <span>Brief polling</span>
          <span className="font-mono tabular-nums opacity-80">({briefs.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('waitlist')}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
            activeTab === 'waitlist'
              ? 'bg-stone-950 dark:bg-violet-600 text-white'
              : 'bg-white dark:bg-[#121721] text-stone-700 dark:text-slate-300 border border-stone-200 dark:border-slate-800'
          }`}
        >
          <Users className="w-3.5 h-3.5" />
          <span>Daftar tunggu laporan tren</span>
          <span className="font-mono tabular-nums opacity-80">({waitlist.length})</span>
        </button>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 dark:border-rose-900/50 bg-rose-50 dark:bg-rose-950/30 px-4 py-3 text-xs font-medium text-rose-700 dark:text-rose-300">
          {error}
        </div>
      )}

      {notice && (
        <div className="rounded-xl border border-emerald-200 dark:border-emerald-900/50 bg-emerald-50 dark:bg-emerald-950/30 px-4 py-3 text-xs font-medium text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {loading ? (
        <div className="rounded-2xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-[#121721] p-8 flex items-center justify-center gap-2 text-xs text-stone-500">
          <Loader2 className="w-4 h-4 animate-spin" />
          <span>Memuat data brief brand...</span>
        </div>
      ) : activeTab === 'briefs' ? (
        <div className="space-y-4">
          {/* Status filter bar */}
          <div className="flex flex-wrap items-center gap-1.5">
            {(['Semua', ...BRAND_BRIEF_STATUSES] as const).map((st) => {
              const count = st === 'Semua' ? briefs.length : countByStatus(st);
              const active = statusFilter === st;
              return (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                    active
                      ? 'bg-violet-600 text-white'
                      : 'bg-white dark:bg-[#121721] text-stone-600 dark:text-slate-300 border border-stone-200 dark:border-slate-800 hover:bg-stone-50 dark:hover:bg-slate-800'
                  }`}
                >
                  {st}{' '}
                  <span className="font-mono tabular-nums opacity-75">({count})</span>
                </button>
              );
            })}
          </div>

          {filteredBriefs.length === 0 ? (
            <div className="rounded-2xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-[#121721] p-8 text-center text-sm text-stone-500 dark:text-slate-400">
              Belum ada brief brand pada filter ini.
            </div>
          ) : (
            <div className="space-y-4">
              {filteredBriefs.map((brief) => {
                const editedStatus = draftStatusById[brief.id] ?? brief.status;
                const editedNotes = draftNotesById[brief.id] ?? brief.internalNotes;
                const isDirty =
                  editedStatus !== brief.status || editedNotes !== (brief.internalNotes || '');
                const isSaving = savingId === brief.id;
                const isCreatingPoll = creatingPollId === brief.id;

                return (
                  <article
                    key={brief.id}
                    className="rounded-2xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-[#121721] p-5 space-y-4"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h2 className="text-base font-bold text-stone-950 dark:text-white">
                            {brief.brandName}
                          </h2>
                          <span
                            className={`px-2.5 py-0.5 rounded-md text-[11px] font-semibold ${STATUS_BADGE_CLASSES[brief.status]}`}
                          >
                            {brief.status}
                          </span>
                          <span className="px-2.5 py-0.5 rounded-md bg-stone-100 dark:bg-slate-800 text-[11px] font-semibold text-stone-700 dark:text-slate-300 tabular-nums">
                            Target: {brief.targetResponses} jawaban
                          </span>
                        </div>
                        <p className="text-xs text-stone-600 dark:text-slate-300">
                          Pengaju: <strong className="font-semibold">{brief.name}</strong> ·{' '}
                          <a
                            href={`mailto:${brief.workEmail}`}
                            className="text-violet-700 dark:text-violet-400 hover:underline"
                          >
                            {brief.workEmail}
                          </a>
                          {brief.whatsapp ? ` · WhatsApp: ${brief.whatsapp}` : ''}
                        </p>
                        <p className="text-[11px] text-stone-400 dark:text-slate-500 tabular-nums">
                          Masuk {formatDateTimeId(brief.createdAt)} · Notifikasi email:{' '}
                          {brief.emailNotificationStatus === 'sent'
                            ? 'terkirim'
                            : 'tercatat di server'}
                        </p>
                      </div>

                      <button
                        type="button"
                        disabled={isCreatingPoll}
                        onClick={() => void handleCreateOrOpenSponsoredPoll(brief)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-violet-600 hover:bg-violet-700 text-white text-xs font-semibold disabled:opacity-50 cursor-pointer shrink-0"
                      >
                        {isCreatingPoll ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : brief.linkedCardId ? (
                          <ExternalLink className="w-3.5 h-3.5" />
                        ) : (
                          <PlusCircle className="w-3.5 h-3.5" />
                        )}
                        <span>
                          {brief.linkedCardId
                            ? 'Buka draf polling bersponsor'
                            : 'Buat draf polling bersponsor'}
                        </span>
                      </button>
                    </div>

                    <div className="rounded-xl bg-stone-50 dark:bg-[#0D1119] border border-stone-200/80 dark:border-slate-800 p-3.5 space-y-1">
                      <p className="text-[11px] font-semibold text-stone-500 dark:text-slate-400 flex items-center gap-1.5">
                        <MessageSquare className="w-3.5 h-3.5" />
                        <span>Hal yang ingin ditanyakan</span>
                      </p>
                      <p className="text-sm text-stone-900 dark:text-slate-100 whitespace-pre-wrap leading-relaxed">
                        {brief.inquiry}
                      </p>
                    </div>

                    {/* Status & Internal Notes Editor */}
                    <div className="grid grid-cols-1 md:grid-cols-[200px_1fr] gap-3 pt-1">
                      <div className="space-y-1">
                        <label
                          htmlFor={`brief-status-${brief.id}`}
                          className="block text-xs font-semibold text-stone-700 dark:text-slate-300"
                        >
                          Status brief
                        </label>
                        <select
                          id={`brief-status-${brief.id}`}
                          value={editedStatus}
                          onChange={(e) =>
                            setDraftStatusById((prev) => ({
                              ...prev,
                              [brief.id]: e.target.value as BrandBriefStatus,
                            }))
                          }
                          className="w-full px-3 py-2 rounded-xl border border-stone-200 dark:border-slate-700 bg-white dark:bg-[#0D1119] text-xs font-semibold"
                        >
                          {BRAND_BRIEF_STATUSES.map((st) => (
                            <option key={st} value={st}>
                              {st}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="space-y-1">
                        <label
                          htmlFor={`brief-notes-${brief.id}`}
                          className="block text-xs font-semibold text-stone-700 dark:text-slate-300"
                        >
                          Catatan internal
                        </label>
                        <textarea
                          id={`brief-notes-${brief.id}`}
                          rows={2}
                          maxLength={2000}
                          value={editedNotes}
                          onChange={(e) =>
                            setDraftNotesById((prev) => ({
                              ...prev,
                              [brief.id]: e.target.value,
                            }))
                          }
                          placeholder="Tulis catatan tindak lanjut, kesepakatan jadwal, atau hasil review..."
                          className="w-full px-3 py-2 rounded-xl border border-stone-200 dark:border-slate-700 bg-transparent text-xs leading-relaxed"
                        />
                      </div>
                    </div>

                    <div className="flex items-center justify-end gap-2">
                      <button
                        type="button"
                        disabled={!isDirty || isSaving}
                        onClick={() => void handleSaveBrief(brief)}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-stone-950 dark:bg-[#FFC83B] text-white dark:text-[#1E1230] text-xs font-semibold disabled:opacity-40 cursor-pointer"
                      >
                        {isSaving ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Save className="w-3.5 h-3.5" />
                        )}
                        <span>Simpan perubahan</span>
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        <div className="rounded-2xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-[#121721] overflow-hidden">
          {waitlist.length === 0 ? (
            <div className="p-8 text-center text-sm text-stone-500 dark:text-slate-400">
              Belum ada pendaftar daftar tunggu laporan tren bulanan.
            </div>
          ) : (
            <div className="divide-y divide-stone-100 dark:divide-slate-800">
              {waitlist.map((entry) => (
                <div
                  key={entry.id}
                  className="p-4 flex flex-wrap items-center justify-between gap-3 text-xs"
                >
                  <div className="space-y-0.5">
                    <p className="font-semibold text-stone-950 dark:text-white flex items-center gap-1.5">
                      <Mail className="w-3.5 h-3.5 text-violet-600" />
                      <span>{entry.name}</span>
                      <span className="text-stone-400">·</span>
                      <a
                        href={`mailto:${entry.email}`}
                        className="text-violet-700 dark:text-violet-400 hover:underline"
                      >
                        {entry.email}
                      </a>
                    </p>
                    <p className="text-stone-500 dark:text-slate-400">
                      Kategori diminati:{' '}
                      <strong className="font-medium text-stone-700 dark:text-slate-200">
                        {entry.category}
                      </strong>
                    </p>
                  </div>
                  <span className="text-[11px] text-stone-400 tabular-nums">
                    {formatDateTimeId(entry.createdAt)}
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
