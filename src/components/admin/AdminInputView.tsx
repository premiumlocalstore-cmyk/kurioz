import { useEffect, useMemo, useState } from 'react';
import {
  Link2,
  ListPlus,
  Upload,
  RefreshCw,
  AlertTriangle,
  CheckCircle2,
  Clock,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Eye,
  FileText,
} from 'lucide-react';
import { adminApi, AdminApiError } from '../../lib/adminApi';
import type {
  AdminArticleRecord,
  CoreCategoryId,
  ImageSelectionMode,
  PipelineStage,
} from '../../admin-server/types';

const CATEGORIES: CoreCategoryId[] = [
  'Teknologi',
  'Keuangan',
  'Kesehatan',
  'Sains',
  'Gaya Hidup',
];

const STAGE_LABELS: Record<PipelineStage, string> = {
  queued: 'Dalam antrean',
  extracting: '1/4 Mengekstrak artikel (Readability)',
  rewriting: '2/4 Menulis ulang sederhana + Intinya & Poll',
  fact_guard: '3/4 Menandai angka, nama & klaim (Fact Guard)',
  imaging: '4/4 Menyiapkan visual rasio 4:5',
  completed: 'Selesai — siap ditinjau',
  failed: 'Gagal diproses',
};

const SAMPLE_PRESETS = [
  {
    label: 'Contoh Artikel Teknologi (Wikipedia Bahasa Indonesia)',
    url: 'https://id.wikipedia.org/wiki/Kecerdasan_buatan',
    category: 'Teknologi' as CoreCategoryId,
  },
  {
    label: 'Contoh Artikel Keuangan (Inflasi)',
    url: 'https://id.wikipedia.org/wiki/Inflasi',
    category: 'Keuangan' as CoreCategoryId,
  },
  {
    label: 'Contoh Artikel Sains (Energi surya)',
    url: 'https://id.wikipedia.org/wiki/Energi_surya',
    category: 'Sains' as CoreCategoryId,
  },
];

interface AdminInputViewProps {
  articles: AdminArticleRecord[];
  onRefreshArticles: () => Promise<void>;
  onOpenReview: (articleId: string) => void;
}

export function AdminInputView({
  articles,
  onRefreshArticles,
  onOpenReview,
}: AdminInputViewProps) {
  const [bulkMode, setBulkMode] = useState(false);
  const [singleUrl, setSingleUrl] = useState('');
  const [bulkUrlsText, setBulkUrlsText] = useState('');
  const [category, setCategory] = useState<CoreCategoryId | ''>('');
  const [imageMode, setImageMode] = useState<ImageSelectionMode>('ai_illustration');
  const [uploadedImageUrl, setUploadedImageUrl] = useState<string>('');
  const [uploadingImage, setUploadingImage] = useState(false);

  const [showManualFallback, setShowManualFallback] = useState(false);
  const [manualSourceText, setManualSourceText] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [feedbackError, setFeedbackError] = useState<string | null>(null);
  const [rejectedItems, setRejectedItems] = useState<
    Array<{ url: string; reason: string; existingArticleId?: string }>
  >([]);
  const [successNote, setSuccessNote] = useState<string | null>(null);
  const [expandedLogsId, setExpandedLogsId] = useState<string | null>(null);

  const queueItems = useMemo(() => {
    return articles.slice(0, 12);
  }, [articles]);

  const hasActiveProcessing = useMemo(
    () => articles.some((a) => a.status === 'processing'),
    [articles]
  );

  // Live poll while any job is running in the async queue
  useEffect(() => {
    if (!hasActiveProcessing) return;
    const interval = setInterval(() => {
      void onRefreshArticles();
    }, 2000);
    return () => clearInterval(interval);
  }, [hasActiveProcessing, onRefreshArticles]);

  const handleImageFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      setFeedbackError('Ukuran gambar maksimal 5 MB.');
      return;
    }
    setUploadingImage(true);
    setFeedbackError(null);
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Gagal membaca file gambar.'));
        reader.readAsDataURL(file);
      });
      const res = await adminApi.uploadImage(dataUrl);
      setUploadedImageUrl(res.imageUrl);
      setImageMode('uploaded');
    } catch (err) {
      setFeedbackError(err instanceof Error ? err.message : 'Gagal mengunggah gambar.');
    } finally {
      setUploadingImage(false);
      e.target.value = '';
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setFeedbackError(null);
    setRejectedItems([]);
    setSuccessNote(null);

    const urls = bulkMode
      ? bulkUrlsText
          .split(/\r?\n/)
          .map((line) => line.trim())
          .filter(Boolean)
      : [singleUrl.trim()].filter(Boolean);

    if (urls.length === 0) {
      setFeedbackError('Masukkan minimal satu URL artikel yang diawali https://.');
      return;
    }

    if (imageMode === 'uploaded' && !uploadedImageUrl) {
      setFeedbackError('Unggah gambar terlebih dahulu atau pilih opsi Generate Ilustrasi AI.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await adminApi.ingestLinks({
        urls,
        category,
        imageMode,
        uploadedImageUrl: imageMode === 'uploaded' ? uploadedImageUrl : undefined,
        manualSourceText: !bulkMode && showManualFallback ? manualSourceText : undefined,
      });

      if (res.rejected.length > 0) {
        setRejectedItems(res.rejected);
      }
      if (res.accepted.length > 0) {
        setSuccessNote(
          `${res.accepted.length} link masuk antrean pipeline otomatis. Pantau progres di bawah.`
        );
        setSingleUrl('');
        setBulkUrlsText('');
        setManualSourceText('');
        await onRefreshArticles();
      }
    } catch (err) {
      if (err instanceof AdminApiError) {
        setFeedbackError(err.message);
      } else {
        setFeedbackError('Gagal mengirim link ke pipeline.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleRetry = async (articleId: string) => {
    try {
      await adminApi.retryArticle(articleId);
      await onRefreshArticles();
    } catch (err) {
      setFeedbackError(err instanceof Error ? err.message : 'Gagal memproses ulang.');
    }
  };

  return (
    <div className="space-y-8 max-w-5xl">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="font-display text-2xl font-semibold text-stone-950 dark:text-slate-50">
            Input Berita via Link
          </h1>
          <p className="text-sm text-stone-600 dark:text-slate-400">
            Tempel 1 link atau banyak link sekaligus. Sistem otomatis mengekstrak, menulis ulang sederhana, menandai Fact Guard, dan menyiapkan ilustrasi 4:5.
          </p>
        </div>

        <div className="inline-flex items-center p-1 rounded-lg bg-stone-100 dark:bg-slate-800/80 border border-stone-200 dark:border-slate-700">
          <button
            type="button"
            onClick={() => setBulkMode(false)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
              !bulkMode
                ? 'bg-white dark:bg-[#121721] text-stone-950 dark:text-white shadow-xs'
                : 'text-stone-600 dark:text-slate-400 hover:text-stone-900 dark:hover:text-slate-200'
            }`}
          >
            <Link2 className="w-3.5 h-3.5" />
            <span>Satu Link</span>
          </button>
          <button
            type="button"
            onClick={() => setBulkMode(true)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
              bulkMode
                ? 'bg-white dark:bg-[#121721] text-stone-950 dark:text-white shadow-xs'
                : 'text-stone-600 dark:text-slate-400 hover:text-stone-900 dark:hover:text-slate-200'
            }`}
          >
            <ListPlus className="w-3.5 h-3.5" />
            <span>Bulk (Banyak Link)</span>
          </button>
        </div>
      </div>

      {/* Submission Form */}
      <form
        onSubmit={handleSubmit}
        className="rounded-2xl bg-white dark:bg-[#121721] border border-stone-200 dark:border-slate-800 p-6 space-y-5"
      >
        <div className="space-y-2">
          <label
            htmlFor="ingest-url-input"
            className="block text-xs font-semibold text-stone-700 dark:text-slate-300"
          >
            {bulkMode ? 'Daftar URL Artikel (1 link per baris, maks. 20 link)' : 'URL Artikel Sumber'}
          </label>

          {!bulkMode ? (
            <input
              id="ingest-url-input"
              type="url"
              required
              value={singleUrl}
              onChange={(e) => setSingleUrl(e.target.value)}
              placeholder="https://kompas.com/read/..."
              className="w-full h-11 px-3.5 rounded-xl border border-stone-300 dark:border-slate-700 bg-white dark:bg-[#0D1119] text-sm text-stone-950 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          ) : (
            <textarea
              id="ingest-url-input"
              rows={5}
              required
              value={bulkUrlsText}
              onChange={(e) => setBulkUrlsText(e.target.value)}
              placeholder={
                'https://id.wikipedia.org/wiki/Kecerdasan_buatan\nhttps://id.wikipedia.org/wiki/Inflasi\nhttps://id.wikipedia.org/wiki/Energi_surya'
              }
              className="w-full p-3.5 rounded-xl border border-stone-300 dark:border-slate-700 bg-white dark:bg-[#0D1119] text-sm font-mono text-stone-950 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          )}

          {/* Quick sample links to test the live pipeline immediately */}
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 pt-1 text-xs text-stone-500 dark:text-slate-400">
            <span>Coba cepat:</span>
            {SAMPLE_PRESETS.map((preset) => (
              <button
                key={preset.url}
                type="button"
                onClick={() => {
                  setBulkMode(false);
                  setSingleUrl(preset.url);
                  setCategory(preset.category);
                }}
                className="text-blue-700 dark:text-blue-400 hover:underline cursor-pointer"
              >
                {preset.label}
              </button>
            ))}
          </div>
        </div>

        {/* Category + Image Option Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5 pt-2 border-t border-stone-200 dark:border-slate-800">
          <div className="space-y-1.5">
            <label
              htmlFor="ingest-category"
              className="block text-xs font-semibold text-stone-700 dark:text-slate-300"
            >
              Kategori Berita (Opsional)
            </label>
            <select
              id="ingest-category"
              value={category}
              onChange={(e) => setCategory(e.target.value as CoreCategoryId | '')}
              className="w-full h-11 px-3.5 rounded-xl border border-stone-300 dark:border-slate-700 bg-white dark:bg-[#0D1119] text-sm text-stone-950 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
            >
              <option value="">Otomatis ditentukan oleh AI</option>
              {CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
            <p className="text-xs text-stone-500 dark:text-slate-400">
              AI juga otomatis menentukan tag minat dan estimasi waktu baca.
            </p>
          </div>

          <div className="space-y-2">
            <span className="block text-xs font-semibold text-stone-700 dark:text-slate-300">
              Sumber Gambar Kartu (Rasio 4:5)
            </span>
            <div className="space-y-2 text-xs">
              <label className="flex items-start gap-2.5 cursor-pointer">
                <input
                  type="radio"
                  name="imageMode"
                  checked={imageMode === 'ai_illustration'}
                  onChange={() => setImageMode('ai_illustration')}
                  className="mt-0.5 accent-blue-600"
                />
                <span>
                  <strong className="text-stone-950 dark:text-slate-100">
                    A. Generate ilustrasi AI Kurioz (Default)
                  </strong>
                  <span className="block text-stone-500 dark:text-slate-400">
                    Gaya visual editorial konsisten, rasio 4:5, tanpa wajah tokoh nyata.
                  </span>
                </span>
              </label>

              <label className="flex items-start gap-2.5 cursor-pointer">
                <input
                  type="radio"
                  name="imageMode"
                  checked={imageMode === 'uploaded'}
                  onChange={() => setImageMode('uploaded')}
                  className="mt-0.5 accent-blue-600"
                />
                <span className="flex-1">
                  <strong className="text-stone-950 dark:text-slate-100">
                    B. Upload gambar sendiri / berlisensi
                  </strong>
                  <span className="block text-stone-500 dark:text-slate-400">
                    PNG, JPG, atau WebP (maks. 5 MB).
                  </span>
                </span>
              </label>

              <label className="flex items-start gap-2.5 cursor-pointer">
                <input
                  type="radio"
                  name="imageMode"
                  checked={imageMode === 'licensed_source'}
                  onChange={() => setImageMode('licensed_source')}
                  className="mt-0.5 accent-blue-600"
                />
                <span>
                  <strong className="text-stone-950 dark:text-slate-100">
                    C. Gambar dari artikel sumber (hanya media berizin)
                  </strong>
                  <span className="block text-stone-500 dark:text-slate-400">
                    Hanya dipakai jika domain memiliki izin/kerja sama di Daftar Sumber Media; jika tidak, otomatis beralih ke ilustrasi AI.
                  </span>
                </span>
              </label>
            </div>

            {imageMode === 'uploaded' && (
              <div className="pt-2 flex items-center gap-3">
                <label className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-stone-300 dark:border-slate-700 text-xs font-medium text-stone-800 dark:text-slate-200 hover:bg-stone-50 dark:hover:bg-slate-800 cursor-pointer">
                  <Upload className="w-3.5 h-3.5" />
                  <span>{uploadingImage ? 'Mengunggah...' : 'Pilih File Gambar'}</span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={handleImageFileSelect}
                    className="hidden"
                  />
                </label>
                {uploadedImageUrl && (
                  <span className="text-xs text-emerald-700 dark:text-emerald-400 font-medium">
                    Gambar siap dipakai
                  </span>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Optional Manual Source Text Fallback for Paywalled Sites */}
        {!bulkMode && (
          <div className="pt-2 border-t border-stone-200 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setShowManualFallback((v) => !v)}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-stone-600 dark:text-slate-400 hover:text-stone-950 dark:hover:text-slate-100 cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5" />
              <span>
                {showManualFallback
                  ? 'Sembunyikan tempel teks manual'
                  : 'Opsi lanjutan: Tempel teks sumber manual (jika situs paywall/anti-bot)'}
              </span>
            </button>

            {showManualFallback && (
              <textarea
                rows={4}
                value={manualSourceText}
                onChange={(e) => setManualSourceText(e.target.value)}
                placeholder="Jika situs sumber memblokir bot atau berbayar (paywall) namun redaksi memiliki akses sah, tempel teks artikel asli di sini (minimal 120 karakter)..."
                className="mt-2.5 w-full p-3.5 rounded-xl border border-stone-300 dark:border-slate-700 bg-white dark:bg-[#0D1119] text-sm text-stone-950 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            )}
          </div>
        )}

        {/* Validation & Submission Feedback */}
        {feedbackError && (
          <div
            role="alert"
            className="rounded-xl border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/30 p-3.5 text-xs text-rose-800 dark:text-rose-200 flex items-start gap-2"
          >
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{feedbackError}</span>
          </div>
        )}

        {successNote && (
          <div
            role="status"
            className="rounded-xl border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/30 p-3.5 text-xs text-emerald-800 dark:text-emerald-200 flex items-start gap-2"
          >
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{successNote}</span>
          </div>
        )}

        {rejectedItems.length > 0 && (
          <div className="rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 p-4 space-y-2 text-xs text-amber-900 dark:text-amber-200">
            <p className="font-semibold">
              {rejectedItems.length} link dilewati saat validasi (duplikat / blacklist / URL tidak valid):
            </p>
            <ul className="space-y-1.5">
              {rejectedItems.map((item, idx) => (
                <li key={idx} className="flex flex-wrap items-center justify-between gap-2">
                  <span className="break-all">
                    <strong className="font-mono">{item.url}</strong> — {item.reason}
                  </span>
                  {item.existingArticleId && (
                    <button
                      type="button"
                      onClick={() => onOpenReview(item.existingArticleId!)}
                      className="text-blue-700 dark:text-blue-400 font-semibold hover:underline cursor-pointer whitespace-nowrap"
                    >
                      Buka berita yang sudah ada
                    </button>
                  )}
                </li>
              ))}
            </ul>
          </div>
        )}

        <div className="flex items-center justify-between gap-4 pt-1">
          <p className="text-xs text-stone-500 dark:text-slate-400">
            Validasi URL, deteksi duplikat, dan pengecekan daftar hitam media dijalankan otomatis sebelum masuk antrean.
          </p>
          <button
            type="submit"
            disabled={submitting}
            className="px-5 py-2.5 rounded-xl bg-stone-950 hover:bg-stone-800 dark:bg-blue-600 dark:hover:bg-blue-500 text-white text-sm font-semibold transition-colors disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0"
          >
            {submitting ? 'Memvalidasi...' : bulkMode ? 'Proses Semua Link' : 'Proses'}
          </button>
        </div>
      </form>

      {/* Async Pipeline Queue Monitor */}
      <section className="space-y-3">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-lg font-semibold text-stone-950 dark:text-slate-50">
              Antrean & Progres Pipeline
            </h2>
            <p className="text-xs text-stone-500 dark:text-slate-400">
              Status pemrosesan async per link, retry otomatis, dan log error yang dapat dibaca.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void onRefreshArticles()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-stone-200 dark:border-slate-700 text-xs font-medium text-stone-700 dark:text-slate-300 hover:bg-stone-100 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${hasActiveProcessing ? 'animate-spin' : ''}`} />
            <span>Segarkan</span>
          </button>
        </div>

        {queueItems.length === 0 ? (
          <div className="rounded-2xl bg-white dark:bg-[#121721] border border-stone-200 dark:border-slate-800 p-10 text-center space-y-2">
            <p className="text-sm font-semibold text-stone-900 dark:text-slate-100">
              Belum ada link yang diproses
            </p>
            <p className="text-xs text-stone-500 dark:text-slate-400 max-w-md mx-auto">
              Tempel link berita di atas atau pilih salah satu contoh cepat untuk melihat ekstraksi, penulisan ulang AI, Fact Guard, dan ilustrasi 4:5 bekerja otomatis.
            </p>
          </div>
        ) : (
          <div className="rounded-2xl bg-white dark:bg-[#121721] border border-stone-200 dark:border-slate-800 divide-y divide-stone-200 dark:divide-slate-800">
            {queueItems.map((item) => {
              const logsOpen = expandedLogsId === item.id;
              return (
                <div key={item.id} className="p-4 sm:p-5 space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-stone-500 dark:text-slate-400">
                        <span
                          className={`font-semibold ${
                            item.status === 'published'
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : item.status === 'failed'
                                ? 'text-rose-700 dark:text-rose-400'
                                : item.status === 'needs_check'
                                  ? 'text-orange-700 dark:text-orange-400'
                                  : item.status === 'pending_review'
                                    ? 'text-amber-700 dark:text-amber-400'
                                    : 'text-blue-700 dark:text-blue-400'
                          }`}
                        >
                          {item.status === 'processing'
                            ? STAGE_LABELS[item.pipelineStage]
                            : item.status === 'pending_review'
                              ? 'Menunggu Review'
                              : item.status === 'needs_check'
                                ? 'Perlu dicek'
                                : item.status === 'published'
                                  ? 'Terbit'
                                  : item.status === 'scheduled'
                                    ? 'Terjadwal'
                                    : item.status === 'draft'
                                      ? 'Draft'
                                      : item.status === 'rejected'
                                        ? 'Ditolak'
                                        : 'Gagal'}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{item.sourceName}</span>
                        <span aria-hidden="true">·</span>
                        <span>{item.category}</span>
                        {item.aiUsage.totalTokens > 0 && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono tabular-nums">
                              {item.aiUsage.totalTokens.toLocaleString('id-ID')} token (~Rp
                              {item.aiUsage.estimatedIdr.toLocaleString('id-ID')})
                            </span>
                          </>
                        )}
                      </div>

                      <p className="text-sm font-semibold text-stone-950 dark:text-slate-100 leading-snug">
                        {item.title}
                      </p>
                      <a
                        href={item.sourceUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-xs text-stone-500 dark:text-slate-400 hover:text-blue-700 dark:hover:text-blue-400 break-all"
                      >
                        <span>{item.sourceUrl}</span>
                        <ExternalLink className="w-3 h-3 shrink-0" />
                      </a>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {item.status === 'failed' && (
                        <button
                          type="button"
                          onClick={() => void handleRetry(item.id)}
                          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-stone-300 dark:border-slate-700 text-xs font-semibold text-stone-800 dark:text-slate-200 hover:bg-stone-100 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
                        >
                          <RefreshCw className="w-3.5 h-3.5" />
                          <span>Coba Lagi</span>
                        </button>
                      )}

                      {item.status !== 'processing' && item.status !== 'failed' && (
                        <button
                          type="button"
                          onClick={() => onOpenReview(item.id)}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-stone-950 hover:bg-stone-800 dark:bg-blue-600 dark:hover:bg-blue-500 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>Review & Edit</span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => setExpandedLogsId(logsOpen ? null : item.id)}
                        className="inline-flex items-center gap-1 px-2.5 py-2 rounded-lg text-xs font-medium text-stone-600 dark:text-slate-400 hover:bg-stone-100 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
                      >
                        <span>Log</span>
                        {logsOpen ? (
                          <ChevronUp className="w-3.5 h-3.5" />
                        ) : (
                          <ChevronDown className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </div>
                  </div>

                  {/* Progress bar during processing */}
                  {item.status === 'processing' && (
                    <div className="space-y-1">
                      <div className="h-1.5 w-full rounded-full bg-stone-100 dark:bg-slate-800 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-blue-600 dark:bg-blue-400 transition-all duration-500"
                          style={{ width: `${item.pipelineProgress}%` }}
                        />
                      </div>
                      <p className="text-[11px] font-mono tabular-nums text-stone-500 dark:text-slate-400">
                        Progres {item.pipelineProgress}% · Percobaan #{item.retryCount + 1}
                      </p>
                    </div>
                  )}

                  {/* Readable error message */}
                  {item.errorMessage && (
                    <div className="rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900/60 p-3 text-xs text-rose-800 dark:text-rose-200 flex items-start gap-2">
                      <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>{item.errorMessage}</span>
                    </div>
                  )}

                  {/* Expandable Pipeline Logs */}
                  {logsOpen && (
                    <div className="rounded-xl bg-stone-50 dark:bg-[#0D1119] border border-stone-200 dark:border-slate-800 p-3.5 space-y-1.5 text-xs font-mono">
                      {item.pipelineLogs.map((log, i) => (
                        <div key={i} className="flex items-start gap-2 leading-relaxed">
                          <span className="text-stone-400 dark:text-slate-500 shrink-0 tabular-nums">
                            {new Date(log.timestamp).toLocaleTimeString('id-ID')}
                          </span>
                          <span
                            className={
                              log.level === 'error'
                                ? 'text-rose-700 dark:text-rose-400'
                                : log.level === 'warn'
                                  ? 'text-amber-700 dark:text-amber-400'
                                  : 'text-stone-700 dark:text-slate-300'
                            }
                          >
                            {log.message}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
