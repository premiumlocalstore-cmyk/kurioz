import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Ban,
  CalendarClock,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  FileText,
  ImageOff,
  Loader2,
  RefreshCw,
  Save,
  Send,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { adminApi } from '../../lib/adminApi';
import {
  DEFAULT_DEBATE_CATEGORIES,
  INDUSTRY_CATEGORIES,
  validateDebateCard,
  type CoverPhotoStatus,
  type DebateCardKind,
  type DebateCardResearch,
  type DebateCarouselSlide,
  type DebatePollOption,
  type IndustryCategory,
} from '../../lib/pollDebateTypes';

interface BulkItemRow {
  tempId: string;
  selected: boolean;
  category: string;
  title: string;
  context: string;
  narrative: string;
  question: string;
  options: DebatePollOption[];
  isScale: boolean;
  tujuanInsight: string;
  jenisKartu: DebateCardKind;
  kategoriIndustri: IndustryCategory;
  sourceLabel: string | null;
  research: DebateCardResearch | null;
  slides: DebateCarouselSlide[];
  coverImageUrl: string | null;
  coverImagePrompt: string | null;
  coverPhotoStatus: CoverPhotoStatus;
  coverPhotoError: string | null;
  aiStatus: 'idle' | 'ready' | 'failed';
  generationError: string | null;
}

interface AdminBulkImportViewProps {
  categories: string[];
  defaultPerDay: number;
  defaultWibHours: string[];
  onSaved: () => Promise<void>;
}

const SAMPLE_BULK_TEXT = `Makanan & Kebiasaan
1. Bubur ayam
Sebagian orang mengaduk bubur ayam sampai rata biar semua bumbu menyatu. Sebagian lagi memilih makan per lapisan supaya tekstur kerupuk dan topping tetap terasa.
Kalau makan bubur ayam, kamu tim mana?
A. Diaduk rata
B. Tidak diaduk
C. Tergantung mood

Harga & Belanja
2. Beli kopi tiap pagi
Membeli kopi susu kekinian tiap hari terasa praktis untuk memulai kerja. Namun kalau dihitung sebulan, pengeluarannya bisa setara tagihan listrik rumah.
Kebiasaan beli kopi harianmu sekarang seperti apa?
A. Hampir tiap hari beli
B. Cuma sesekali seminggu
C. Lebih pilih seduh sendiri
D. Tidak minum kopi
→ Dipakai untuk: mengukur sensitivitas pengeluaran F&B harian & frekuensi konsumsi kopi`;

export function AdminBulkImportView({
  categories,
  defaultPerDay,
  defaultWibHours,
  onSaved,
}: AdminBulkImportViewProps) {
  const catOptions = categories.length > 0 ? categories : DEFAULT_DEBATE_CATEGORIES;
  const [rawText, setRawText] = useState('');
  const [rows, setRows] = useState<BulkItemRow[]>([]);
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const [parsing, setParsing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [retryingRowId, setRetryingRowId] = useState<string | null>(null);
  const [enrichProgress, setEnrichProgress] = useState<{ current: number; total: number } | null>(
    null
  );
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Auto-schedule controls
  const [perDay, setPerDay] = useState<number>(defaultPerDay || 5);
  const [wibHoursText, setWibHoursText] = useState<string>(
    (defaultWibHours.length > 0 ? defaultWibHours : ['07:00', '11:00', '15:00', '19:00', '21:00']).join(', ')
  );

  const handleParse = async () => {
    if (!rawText.trim()) {
      setError('Tempel daftar topik terlebih dahulu.');
      return;
    }
    setParsing(true);
    setError(null);
    setSuccessMsg(null);
    try {
      const res = await adminApi.parseBulkDebateText(rawText);
      const mapped: BulkItemRow[] = res.items.map((item) => ({
        tempId: item.tempId,
        selected: true,
        category: item.category,
        title: item.title,
        context: item.context,
        narrative: item.context,
        question: item.question,
        options: item.options,
        isScale: item.isScale,
        tujuanInsight: item.tujuanInsight,
        jenisKartu: item.jenisKartu,
        kategoriIndustri: item.kategoriIndustri,
        sourceLabel: item.sourceLabel,
        research: null,
        slides: [],
        coverImageUrl: null,
        coverImagePrompt: null,
        coverPhotoStatus: 'missing',
        coverPhotoError: null,
        aiStatus: 'idle',
        generationError: null,
      }));
      setRows(mapped);
      if (mapped.length === 0) {
        setError('Tidak ada topik yang terdeteksi. Pastikan format mengikuti contoh.');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memproses teks import.');
    } finally {
      setParsing(false);
    }
  };

  const validatedRows = useMemo(() => {
    return rows.map((r) => ({
      row: r,
      publishValidation: validateDebateCard({
        title: r.title,
        context: r.context,
        narrative: r.narrative,
        question: r.question,
        options: r.options,
        slides: r.slides,
        research: r.research,
        coverImageUrl: r.coverImageUrl,
        jenisKartu: r.jenisKartu,
        tujuanInsight: r.tujuanInsight,
        sourceLabel: r.sourceLabel,
        targetStatus: 'published',
      }),
      draftValidation: validateDebateCard({
        title: r.title,
        context: r.context,
        narrative: r.narrative,
        question: r.question,
        options: r.options,
        slides: r.slides,
        research: r.research,
        coverImageUrl: r.coverImageUrl,
        jenisKartu: r.jenisKartu,
        tujuanInsight: r.tujuanInsight,
        sourceLabel: r.sourceLabel,
        targetStatus: 'draft',
      }),
    }));
  }, [rows]);

  const selectedRows = validatedRows.filter((x) => x.row.selected);
  const readyToPublishCount = selectedRows.filter(
    (x) => x.row.aiStatus !== 'failed' && x.publishValidation.blockers.length === 0
  ).length;
  const failedSelectedCount = selectedRows.filter((x) => x.row.aiStatus === 'failed').length;

  const updateRow = (tempId: string, patch: Partial<BulkItemRow>) => {
    setRows((prev) => prev.map((r) => (r.tempId === tempId ? { ...r, ...patch } : r)));
  };

  const removeRow = (tempId: string) => {
    setRows((prev) => prev.filter((r) => r.tempId !== tempId));
  };

  const enrichSingleRow = async (target: BulkItemRow): Promise<boolean> => {
    try {
      const res = await adminApi.generateDebateAiDraft({
        topic: target.title,
        category: target.category,
        jenisKartu: target.jenisKartu,
        kategoriIndustri: target.kategoriIndustri,
        tujuanInsight: target.tujuanInsight || undefined,
        existingContext: target.context || undefined,
        existingQuestion: target.question,
        existingOptions: target.options,
        generateCover: true,
        photoCount: 1,
      });
      const firstPhoto = res.coverVariations[0];
      updateRow(target.tempId, {
        narrative: res.draft.narrative || res.draft.context || target.context,
        context: res.draft.context || target.context,
        research: res.draft.research,
        slides: res.draft.slides,
        coverImageUrl: firstPhoto?.url ?? null,
        coverImagePrompt: firstPhoto?.prompt ?? null,
        coverPhotoStatus: firstPhoto ? 'ready' : res.coverPhotoStatus || 'failed',
        coverPhotoError: firstPhoto ? null : res.coverError || 'Foto cover gagal dibuat.',
        aiStatus: 'ready',
        generationError: null,
      });
      return true;
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Gagal riset AI. Coba lagi beberapa saat lagi.';
      updateRow(target.tempId, {
        aiStatus: 'failed',
        generationError: msg,
        slides: [],
      });
      return false;
    }
  };

  const handleRetrySingleRow = async (row: BulkItemRow) => {
    setRetryingRowId(row.tempId);
    setError(null);
    try {
      await enrichSingleRow(row);
    } finally {
      setRetryingRowId(null);
    }
  };

  const handleBatchEnrichWithAi = async () => {
    const targets = rows.filter((r) => r.selected && r.aiStatus !== 'ready');
    if (targets.length === 0) {
      setSuccessMsg('Semua kartu terpilih sudah diriset oleh AI.');
      return;
    }
    setError(null);
    setSuccessMsg(null);
    setEnrichProgress({ current: 0, total: targets.length });

    let okCount = 0;
    let failCount = 0;
    for (let i = 0; i < targets.length; i += 1) {
      const target = targets[i];
      setEnrichProgress({ current: i + 1, total: targets.length });
      const ok = await enrichSingleRow(target);
      if (ok) okCount += 1;
      else failCount += 1;
    }

    setEnrichProgress(null);
    if (failCount > 0) {
      setError(
        `${okCount} kartu berhasil diriset, ${failCount} kartu gagal dibuat (ditandai "Gagal dibuat" — bisa klik "Coba lagi" atau simpan sebagai status Gagal dibuat).`
      );
    } else {
      setSuccessMsg(
        `Berhasil meriset ${okCount} dari ${targets.length} kartu dengan Google Search, slide carousel, & foto AI.`
      );
    }
  };

  const handleBulkSave = async (mode: 'draft' | 'auto_schedule' | 'publish_now') => {
    if (selectedRows.length === 0) {
      setError('Pilih minimal 1 kartu untuk disimpan.');
      return;
    }

    // For publish_now / auto_schedule, only rows passing publishValidation can be published;
    // failed rows are persisted explicitly with status: 'failed' (never published!).
    const saveable =
      mode === 'draft'
        ? selectedRows.filter(
            (x) => x.row.aiStatus === 'failed' || x.draftValidation.blockers.length === 0
          )
        : selectedRows.filter(
            (x) => x.row.aiStatus === 'failed' || x.publishValidation.blockers.length === 0
          );

    if (saveable.length === 0) {
      setError(
        mode === 'draft'
          ? 'Tidak ada kartu valid untuk disimpan sebagai Draft.'
          : 'Belum ada kartu yang lolos syarat terbit. Jalankan "Riset Google Search & Foto AI (Batch)" terlebih dahulu agar setiap kartu punya narasi & slide nyata (tanpa template).'
      );
      return;
    }

    const parsedHours = wibHoursText
      .split(/[,;\s]+/)
      .map((h) => h.trim())
      .filter((h) => /^\d{1,2}:\d{2}$/.test(h));

    setSaving(true);
    setError(null);
    setSuccessMsg(null);
    try {
      const result = await adminApi.bulkSaveDebateCards({
        mode,
        perDay: Math.max(1, Math.min(20, perDay)),
        wibHours: parsedHours.length > 0 ? parsedHours : undefined,
        items: saveable.map(({ row }) => ({
          title: row.title,
          category: row.category,
          context: row.context,
          narrative: row.narrative,
          question: row.question,
          options: row.options,
          isScale: row.isScale,
          tujuanInsight: row.tujuanInsight,
          jenisKartu: row.jenisKartu,
          kategoriIndustri: row.kategoriIndustri,
          research: row.research,
          slides: row.slides,
          coverImageUrl: row.coverImageUrl,
          coverImagePrompt: row.coverImagePrompt,
          coverPhotoStatus: row.coverImageUrl ? 'ready' : row.coverPhotoStatus,
          coverPhotoError: row.coverImageUrl ? null : row.coverPhotoError,
          coverIsAiGenerated: Boolean(row.coverImageUrl),
          ...(row.aiStatus === 'failed'
            ? {
                status: 'failed' as const,
                generationError: row.generationError || 'Gagal dibuat oleh AI.',
              }
            : {}),
        })),
      });

      const modeLabel =
        mode === 'draft'
          ? 'Draft'
          : mode === 'auto_schedule'
            ? `Terjadwal otomatis (${perDay}/hari WIB)`
            : 'Terbit sekarang';
      const failedSavedCount = result.created.filter((c) => c.status === 'failed').length;
      setSuccessMsg(
        `Berhasil menyimpan ${result.created.length} kartu (${modeLabel}${
          failedSavedCount > 0 ? `, termasuk ${failedSavedCount} berstatus Gagal dibuat` : ''
        })${result.skipped.length > 0 ? `, dilewati ${result.skipped.length}` : ''}.`
      );
      setRows([]);
      setRawText('');
      await onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan kartu massal.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-display font-bold text-stone-950 dark:text-white">
            Import Massal Kartu Polling
          </h1>
          <p className="text-xs sm:text-sm text-stone-500 dark:text-slate-400 mt-0.5">
            Tempel daftar topik, jalankan riset Google Search + foto AI per kartu (tanpa template), lalu review sebelum diterbitkan.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setRawText(SAMPLE_BULK_TEXT);
            setError(null);
          }}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-stone-200 dark:border-slate-700 text-xs font-semibold text-stone-700 dark:text-slate-200 hover:bg-stone-100 dark:hover:bg-slate-800 cursor-pointer"
        >
          <FileText className="w-3.5 h-3.5" />
          <span>Isi Contoh Format</span>
        </button>
      </div>

      {/* Paste Box */}
      <div className="rounded-2xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-[#121721] p-4 sm:p-5 space-y-3">
        <label className="block text-xs font-bold uppercase tracking-wider text-stone-500 dark:text-slate-400">
          Daftar Topik (Paste Teks)
        </label>
        <textarea
          value={rawText}
          onChange={(e) => setRawText(e.target.value)}
          rows={10}
          placeholder={`Makanan & Kebiasaan\n1. Judul topik singkat\nKonteks 1–3 kalimat seimbang.\nPertanyaan netral?\nA. Pilihan pertama\nB. Pilihan kedua\n→ Dipakai untuk: (opsional, otomatis menandai kartu sebagai INSIGHT)`}
          className="w-full px-3.5 py-3 rounded-xl border border-stone-200 dark:border-slate-700 bg-stone-50 dark:bg-[#0D1119] text-sm font-mono text-stone-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-violet-500"
        />

        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-stone-500 dark:text-slate-400">
            Baris <span className="font-mono font-semibold">→ Dipakai untuk:</span> otomatis mengisi{' '}
            <span className="font-semibold">tujuan_insight</span> dan menandai kartu sebagai{' '}
            <span className="font-semibold">INSIGHT</span>.
          </p>

          <button
            type="button"
            disabled={parsing || !rawText.trim()}
            onClick={() => void handleParse()}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-stone-950 dark:bg-[#FFC83B] text-white dark:text-[#1E1230] text-xs font-bold disabled:opacity-50 cursor-pointer"
          >
            {parsing ? <Loader2 className="w-4 h-4 animate-spin" /> : <FileText className="w-4 h-4" />}
            <span>Proses &amp; Preview Daftar</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 dark:border-rose-800/60 bg-rose-50 dark:bg-rose-950/30 px-4 py-3 text-xs font-semibold text-rose-700 dark:text-rose-300 flex items-center gap-2">
          <Ban className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {successMsg && (
        <div className="rounded-xl border border-emerald-200 dark:border-emerald-800/60 bg-emerald-50 dark:bg-emerald-950/30 px-4 py-3 text-xs font-semibold text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      {/* Parsed Preview Table */}
      {rows.length > 0 && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="text-sm font-bold text-stone-900 dark:text-white">
              Preview Hasil Parse ({selectedRows.length} / {rows.length} dipilih ·{' '}
              <span className="text-emerald-700 dark:text-emerald-400">
                {readyToPublishCount} siap terbit
              </span>
              {failedSelectedCount > 0 && (
                <span className="text-rose-600 dark:text-rose-400">
                  {' '}
                  · {failedSelectedCount} gagal dibuat
                </span>
              )}
              )
            </div>

            <button
              type="button"
              disabled={Boolean(enrichProgress) || selectedRows.length === 0}
              onClick={() => void handleBatchEnrichWithAi()}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-violet-600 hover:bg-violet-700 text-white text-xs font-bold disabled:opacity-50 cursor-pointer"
            >
              {enrichProgress ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>
                    Riset Google Search &amp; Foto AI ({enrichProgress.current}/{enrichProgress.total})...
                  </span>
                </>
              ) : (
                <>
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Riset Google Search &amp; Foto AI (Batch)</span>
                </>
              )}
            </button>
          </div>

          <div className="rounded-2xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-[#121721] overflow-hidden divide-y divide-stone-100 dark:divide-slate-800/80">
            {validatedRows.map(({ row, publishValidation }) => {
              const isExpanded = expandedId === row.tempId;
              const isBlocked = publishValidation.blockers.length > 0;
              const factCount =
                row.research?.fakta?.filter((f) => f.teks?.trim() && f.sumber?.trim()).length ?? 0;

              return (
                <div key={row.tempId} className="p-3.5 sm:p-4 space-y-2.5">
                  <div className="flex items-start gap-3">
                    <input
                      type="checkbox"
                      checked={row.selected}
                      onChange={(e) => updateRow(row.tempId, { selected: e.target.checked })}
                      className="mt-1 rounded border-stone-300 text-violet-600 focus:ring-violet-500 cursor-pointer"
                    />

                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-sm font-bold text-stone-950 dark:text-white">
                          {row.title}
                        </span>
                        <span className="text-[11px] font-semibold px-2 py-0.5 rounded-md bg-stone-100 dark:bg-slate-800 text-stone-600 dark:text-slate-300">
                          {row.category}
                        </span>
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-md ${
                            row.jenisKartu === 'INSIGHT'
                              ? 'bg-violet-100 text-violet-800 dark:bg-violet-900/40 dark:text-violet-300'
                              : 'bg-sky-100 text-sky-800 dark:bg-sky-900/40 dark:text-sky-300'
                          }`}
                        >
                          {row.jenisKartu}
                        </span>

                        {row.aiStatus === 'idle' && (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300">
                            Belum diriset
                          </span>
                        )}
                        {row.aiStatus === 'ready' && (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300">
                            Riset siap ({row.slides.length} slide · {factCount > 0 ? `${factCount} sumber` : 'Tanpa data'})
                          </span>
                        )}
                        {row.aiStatus === 'failed' && (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-rose-100 text-rose-800 dark:bg-rose-900/40 dark:text-rose-300">
                            Gagal dibuat
                          </span>
                        )}

                        {row.coverImageUrl ? (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300">
                            Foto AI Siap
                          </span>
                        ) : row.coverPhotoStatus === 'failed' ? (
                          <span
                            title={row.coverPhotoError || 'Foto gagal dibuat'}
                            className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-md bg-rose-100 text-rose-800 dark:bg-rose-900/40 dark:text-rose-300"
                          >
                            <ImageOff className="w-3 h-3" />
                            <span>Foto gagal</span>
                          </span>
                        ) : null}
                      </div>

                      <p className="text-xs text-stone-700 dark:text-slate-300 font-medium">
                        {row.question}
                      </p>

                      {row.narrative && row.aiStatus === 'ready' && (
                        <p className="text-[11.5px] text-stone-600 dark:text-slate-400 leading-relaxed">
                          {row.narrative}
                        </p>
                      )}

                      <div className="flex flex-wrap gap-1.5 pt-0.5">
                        {row.options.map((o) => (
                          <span
                            key={o.id}
                            className="text-[11px] px-2 py-0.5 rounded-lg border border-stone-200 dark:border-slate-700 text-stone-600 dark:text-slate-300"
                          >
                            {o.id}. {o.label}
                          </span>
                        ))}
                      </div>

                      {row.tujuanInsight && (
                        <p className="text-[11px] text-violet-700 dark:text-violet-300">
                          Tujuan insight (internal): {row.tujuanInsight}
                        </p>
                      )}

                      {row.aiStatus === 'failed' && row.generationError && (
                        <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold text-rose-600 dark:text-rose-400">
                          <Ban className="w-3.5 h-3.5 shrink-0" />
                          <span>{row.generationError}</span>
                          <button
                            type="button"
                            disabled={retryingRowId === row.tempId || Boolean(enrichProgress)}
                            onClick={() => void handleRetrySingleRow(row)}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-rose-600 text-white text-[10.5px] font-bold cursor-pointer disabled:opacity-50"
                          >
                            {retryingRowId === row.tempId ? (
                              <Loader2 className="w-3 h-3 animate-spin" />
                            ) : (
                              <RefreshCw className="w-3 h-3" />
                            )}
                            <span>Coba lagi</span>
                          </button>
                        </div>
                      )}

                      {row.aiStatus !== 'failed' && isBlocked && (
                        <p className="text-[11px] font-semibold text-amber-700 dark:text-amber-400 flex items-center gap-1">
                          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                          <span>Syarat terbit: {publishValidation.blockers[0].message}</span>
                        </p>
                      )}
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => setExpandedId(isExpanded ? null : row.tempId)}
                        className="p-2 rounded-lg text-stone-500 hover:bg-stone-100 dark:hover:bg-slate-800 cursor-pointer"
                        title="Edit cepat"
                      >
                        {isExpanded ? (
                          <ChevronUp className="w-4 h-4" />
                        ) : (
                          <ChevronDown className="w-4 h-4" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => removeRow(row.tempId)}
                        className="p-2 rounded-lg text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer"
                        title="Hapus dari daftar"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {isExpanded && (
                    <div className="mt-3 pt-3 border-t border-stone-100 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-2 gap-3 pl-7">
                      <div>
                        <label className="block text-[11px] font-semibold text-stone-500 mb-1">
                          Judul Topik
                        </label>
                        <input
                          type="text"
                          value={row.title}
                          onChange={(e) => updateRow(row.tempId, { title: e.target.value })}
                          className="w-full px-3 py-1.5 rounded-lg border border-stone-200 dark:border-slate-700 bg-transparent text-xs"
                        />
                      </div>

                      <div>
                        <label className="block text-[11px] font-semibold text-stone-500 mb-1">
                          Kategori
                        </label>
                        <select
                          value={row.category}
                          onChange={(e) => updateRow(row.tempId, { category: e.target.value })}
                          className="w-full px-3 py-1.5 rounded-lg border border-stone-200 dark:border-slate-700 bg-white dark:bg-[#121721] text-xs"
                        >
                          {catOptions.map((c) => (
                            <option key={c} value={c}>
                              {c}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="sm:col-span-2">
                        <label className="block text-[11px] font-semibold text-stone-500 mb-1">
                          Narasi / Konteks
                        </label>
                        <textarea
                          rows={2}
                          value={row.narrative}
                          onChange={(e) =>
                            updateRow(row.tempId, {
                              narrative: e.target.value,
                              context: e.target.value,
                            })
                          }
                          className="w-full px-3 py-1.5 rounded-lg border border-stone-200 dark:border-slate-700 bg-transparent text-xs"
                        />
                      </div>

                      <div className="sm:col-span-2">
                        <label className="block text-[11px] font-semibold text-stone-500 mb-1">
                          Pertanyaan
                        </label>
                        <input
                          type="text"
                          value={row.question}
                          onChange={(e) => updateRow(row.tempId, { question: e.target.value })}
                          className="w-full px-3 py-1.5 rounded-lg border border-stone-200 dark:border-slate-700 bg-transparent text-xs"
                        />
                      </div>

                      <div>
                        <label className="block text-[11px] font-semibold text-stone-500 mb-1">
                          Jenis Kartu (Internal)
                        </label>
                        <select
                          value={row.jenisKartu}
                          onChange={(e) =>
                            updateRow(row.tempId, {
                              jenisKartu: e.target.value as DebateCardKind,
                            })
                          }
                          className="w-full px-3 py-1.5 rounded-lg border border-stone-200 dark:border-slate-700 bg-white dark:bg-[#121721] text-xs"
                        >
                          <option value="RINGAN">RINGAN</option>
                          <option value="INSIGHT">INSIGHT</option>
                        </select>
                      </div>

                      <div>
                        <label className="block text-[11px] font-semibold text-stone-500 mb-1">
                          Industri (Internal)
                        </label>
                        <select
                          value={row.kategoriIndustri}
                          onChange={(e) =>
                            updateRow(row.tempId, {
                              kategoriIndustri: e.target.value as IndustryCategory,
                            })
                          }
                          className="w-full px-3 py-1.5 rounded-lg border border-stone-200 dark:border-slate-700 bg-white dark:bg-[#121721] text-xs"
                        >
                          {INDUSTRY_CATEGORIES.map((ind) => (
                            <option key={ind} value={ind}>
                              {ind}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="sm:col-span-2">
                        <label className="block text-[11px] font-semibold text-stone-500 mb-1">
                          Tujuan Insight (Internal)
                        </label>
                        <input
                          type="text"
                          value={row.tujuanInsight}
                          onChange={(e) =>
                            updateRow(row.tempId, { tujuanInsight: e.target.value })
                          }
                          className="w-full px-3 py-1.5 rounded-lg border border-stone-200 dark:border-slate-700 bg-transparent text-xs"
                        />
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Save & Auto-Schedule Footer */}
          <div className="rounded-2xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-[#121721] p-4 sm:p-5 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-stone-700 dark:text-slate-300 mb-1">
                  Jadwal Otomatis: Jumlah Kartu per Hari
                </label>
                <input
                  type="number"
                  min={1}
                  max={20}
                  value={perDay}
                  onChange={(e) => setPerDay(Number(e.target.value) || 5)}
                  className="w-full px-3 py-2 rounded-xl border border-stone-200 dark:border-slate-700 bg-transparent text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-stone-700 dark:text-slate-300 mb-1">
                  Jam Terbit WIB (pisahkan koma)
                </label>
                <input
                  type="text"
                  value={wibHoursText}
                  onChange={(e) => setWibHoursText(e.target.value)}
                  placeholder="07:00, 11:00, 15:00, 19:00, 21:00"
                  className="w-full px-3 py-2 rounded-xl border border-stone-200 dark:border-slate-700 bg-transparent text-sm font-mono"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <button
                type="button"
                disabled={saving || selectedRows.length === 0}
                onClick={() => void handleBulkSave('draft')}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-stone-300 dark:border-slate-700 text-xs font-bold text-stone-800 dark:text-slate-200 hover:bg-stone-100 dark:hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
              >
                <Save className="w-4 h-4" />
                <span>Simpan sebagai Draft</span>
              </button>

              <button
                type="button"
                disabled={saving || (readyToPublishCount === 0 && failedSelectedCount === 0)}
                onClick={() => void handleBulkSave('auto_schedule')}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-500 text-stone-950 text-xs font-bold disabled:opacity-50 cursor-pointer"
              >
                {saving ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <CalendarClock className="w-4 h-4" />
                )}
                <span>Jadwalkan Otomatis ({readyToPublishCount} siap)</span>
              </button>

              <button
                type="button"
                disabled={saving || readyToPublishCount === 0}
                onClick={() => void handleBulkSave('publish_now')}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-stone-950 dark:bg-violet-600 text-white text-xs font-bold disabled:opacity-50 cursor-pointer"
              >
                <Send className="w-4 h-4" />
                <span>Terbitkan ({readyToPublishCount} siap)</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
