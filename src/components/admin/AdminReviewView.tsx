import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  RefreshCw,
  Upload,
  CheckSquare,
  Square,
  ExternalLink,
  Sun,
  Moon,
  Send,
  CalendarClock,
  Save,
  XCircle,
  AlertTriangle,
  CheckCircle2,
  ShieldAlert,
  Plus,
  Trash2,
  Layers,
  Image as ImageIcon,
  Sparkles,
} from 'lucide-react';
import { adminApi } from '../../lib/adminApi';
import {
  buildArticleCarouselSlides,
  countWords,
  getSlideBankIcon,
  SLIDE_BANK,
  SLIDE_BANK_OPTIONS,
  type SlideBankTypeCode,
} from '../../lib/carouselSlides';
import { getShortSourceName } from '../../lib/articleMeta';
import {
  EDITORIAL_CATEGORIES,
  EDITORIAL_TO_CORE_CATEGORY,
  type EditorialCategory,
} from '../../lib/categoryIllustrations';
import type {
  AdminArticleRecord,
  AdminCarouselSlide,
  AdminImageSlide,
  AdminRole,
  ArticleCoverConfig,
  ArticleCoverType,
  CoreCategoryId,
  MediaSourceRule,
} from '../../admin-server/types';
import type { CuratedArticle } from '../../data/curatedArticles';
import { ArticleImage } from '../ArticleImage';
import { FeedCard } from '../paham/FeedCard';

const CATEGORIES: CoreCategoryId[] = [
  'Teknologi',
  'Keuangan',
  'Kesehatan',
  'Sains',
  'Gaya Hidup',
];

interface AdminReviewViewProps {
  articleId: string;
  userRole: AdminRole;
  onBack: () => void;
  onUpdated: () => Promise<void>;
}

export function AdminReviewView({
  articleId,
  userRole,
  onBack,
  onUpdated,
}: AdminReviewViewProps) {
  const [article, setArticle] = useState<AdminArticleRecord | null>(null);
  const [sourceRule, setSourceRule] = useState<MediaSourceRule | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [regenLoading, setRegenLoading] = useState<'title' | 'summary' | 'image' | 'imageSlide' | null>(null);
  const [regenSlideIdx, setRegenSlideIdx] = useState<number | null>(null);
  const [generatingSlide, setGeneratingSlide] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);

  const [previewDark, setPreviewDark] = useState(false);
  const [showScheduleBox, setShowScheduleBox] = useState(false);
  const [scheduleDateTime, setScheduleDateTime] = useState('');
  const [showRejectBox, setShowRejectBox] = useState(false);
  const [rejectReason, setRejectReason] = useState('');
  const [toast, setToast] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  const resolveImageSlide = (art: AdminArticleRecord): AdminImageSlide => ({
    imageUrl: art.imageSlide?.imageUrl || art.imageUrl || '',
    imageAlt: art.imageSlide?.imageAlt || art.imageAlt || art.title || '',
    promptHint: art.imageSlide?.promptHint || art.imagePromptHint || '',
    mode: art.imageSlide?.mode || art.imageMode || 'ai_illustration',
    aspectRatio: '4:5',
    visualLayout: art.imageSlide?.visualLayout,
  });

  const hydrateArticle = (art: AdminArticleRecord): AdminArticleRecord => ({
    ...art,
    imageSlide: resolveImageSlide(art),
  });

  const loadArticle = async () => {
    setLoading(true);
    try {
      const res = await adminApi.getArticle(articleId);
      setArticle(hydrateArticle(res.article));
      setSourceRule(res.sourceRule);
      if (res.article.scheduledAt) {
        const dt = new Date(res.article.scheduledAt);
        setScheduleDateTime(
          new Date(dt.getTime() - dt.getTimezoneOffset() * 60000).toISOString().slice(0, 16)
        );
      }
    } catch (err) {
      setToast({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Gagal memuat artikel.',
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadArticle();
  }, [articleId]);

  const showNote = (kind: 'ok' | 'err', text: string) => {
    setToast({ kind, text });
    window.setTimeout(() => setToast(null), 4500);
  };

  const [swappingCandidateId, setSwappingCandidateId] = useState<string | null>(null);

  const handleSaveChanges = async () => {
    if (!article || saving) return;
    setSaving(true);
    try {
      const res = await adminApi.updateArticle(article.id, article);
      setArticle(hydrateArticle(res.article));
      await onUpdated();
      showNote('ok', 'Perubahan berhasil disimpan.');
    } catch (err) {
      showNote('err', err instanceof Error ? err.message : 'Gagal menyimpan perubahan.');
    } finally {
      setSaving(false);
    }
  };

  const handleSelectPollCandidate = async (candidateId: string) => {
    if (!article || swappingCandidateId) return;
    setSwappingCandidateId(candidateId);
    try {
      const res = await adminApi.selectArticlePollCandidate(article.id, candidateId);
      setArticle(hydrateArticle(res.article));
      await onUpdated();
      showNote('ok', 'Calon poll berhasil dipilih sebagai poll aktif.');
    } catch (err) {
      showNote('err', err instanceof Error ? err.message : 'Gagal menukar calon poll.');
    } finally {
      setSwappingCandidateId(null);
    }
  };

  const handleRegenerate = async (section: 'title' | 'summary' | 'image' | 'imageSlide') => {
    if (!article || regenLoading) return;
    setRegenLoading(section);
    try {
      await adminApi.updateArticle(article.id, article);
      const activeSlide = resolveImageSlide(article);
      const res = await adminApi.regenerateSection(
        article.id,
        section,
        section === 'imageSlide' ? activeSlide.promptHint || article.imagePromptHint : article.imagePromptHint
      );
      setArticle(hydrateArticle(res.article));
      await onUpdated();
      showNote(
        'ok',
        section === 'title'
          ? 'Judul baru berhasil dibuat ulang oleh AI.'
          : section === 'summary'
            ? 'Ringkasan Intinya & Kenapa Penting dibuat ulang oleh AI.'
            : 'Cover Slide 1 (rasio 4:5) baru berhasil dibuat oleh AI.'
      );
    } catch (err) {
      showNote('err', err instanceof Error ? err.message : 'Gagal generate ulang.');
    } finally {
      setRegenLoading(null);
    }
  };

  const handleGenerateSlide = async () => {
    if (!article || generatingSlide) return;
    setGeneratingSlide(true);
    try {
      const activeSlide = resolveImageSlide(article);
      const res = await adminApi.generateSlide(article.id, {
        title: article.title,
        paragraphs: article.paragraphs,
        intinya: article.intinya,
        whyImportant: article.whyImportant,
        category: article.category,
        promptHint: activeSlide.promptHint,
      });
      setArticle(hydrateArticle(res.article));
      await onUpdated();
      showNote(
        'ok',
        `Slide cover 4:5 berhasil dibuat dengan Gemini (${res.layout.layoutVariant.replace('_', ' ')}).`
      );
    } catch (err) {
      showNote(
        'err',
        err instanceof Error ? err.message : 'Gagal membuat slide visual dengan Gemini API.'
      );
    } finally {
      setGeneratingSlide(false);
    }
  };

  const handleRegenerateCarouselSlide = async (
    slideIndex: number,
    slideType: SlideBankTypeCode,
    currentSlides: AdminCarouselSlide[]
  ) => {
    if (!article || regenSlideIdx !== null) return;
    setRegenSlideIdx(slideIndex);
    try {
      const res = await adminApi.regenerateCarouselSlide(article.id, {
        slideIndex,
        slideType,
        currentSlides,
      });
      setArticle(hydrateArticle(res.article));
      await onUpdated();
      const label = SLIDE_BANK[slideType]?.label || slideType;
      showNote('ok', `Slide ${slideIndex + 1} (${label}) berhasil di-generate ulang oleh AI.`);
    } catch (err) {
      showNote(
        'err',
        err instanceof Error ? err.message : 'Gagal generate ulang slide carousel.'
      );
    } finally {
      setRegenSlideIdx(null);
    }
  };

  const handleUploadImageSlide = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !article) return;
    setUploadingImage(true);
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Gagal membaca file gambar.'));
        reader.readAsDataURL(file);
      });
      const uploaded = await adminApi.uploadImage(dataUrl);
      const currentSlide = resolveImageSlide(article);
      const nextImageSlide: AdminImageSlide = {
        ...currentSlide,
        imageUrl: uploaded.imageUrl,
        mode: 'uploaded',
        aspectRatio: '4:5',
      };
      const syncedCarousel = buildArticleCarouselSlides({
        title: article.title,
        imageUrl: uploaded.imageUrl,
        category: article.category,
        tags: article.tags,
        sourceName: article.sourceName,
        shortName: getShortSourceName(article.sourceName, undefined, article.sourceUrl),
        whyImportant: article.whyImportant,
        intinya: article.intinya,
        paragraphs: article.paragraphs,
        isSensitive: Boolean(article.isSensitive),
        carouselSlides: Array.isArray(article.carouselSlides)
          ? article.carouselSlides.map((s, idx) =>
              idx === 0 ? { ...s, imageUrl: uploaded.imageUrl } : s
            )
          : undefined,
      });
      const next: AdminArticleRecord = {
        ...article,
        imageMode: 'uploaded',
        imageUrl: uploaded.imageUrl,
        imageSlide: nextImageSlide,
        carouselSlides: syncedCarousel,
      };
      setArticle(next);
      const saved = await adminApi.updateArticle(article.id, {
        imageMode: 'uploaded',
        imageUrl: uploaded.imageUrl,
        imageSlide: nextImageSlide,
        carouselSlides: syncedCarousel,
      });
      setArticle(hydrateArticle(saved.article));
      showNote('ok', 'Cover Slide 1 (rasio 4:5) berhasil diunggah dan dipasang.');
    } catch (err) {
      showNote('err', err instanceof Error ? err.message : 'Gagal mengunggah gambar cover.');
    } finally {
      setUploadingImage(false);
      e.target.value = '';
    }
  };

  const handleStatusAction = async (
    action: 'publish' | 'schedule' | 'draft' | 'reject' | 'unpublish'
  ) => {
    if (!article || saving) return;
    setSaving(true);
    try {
      // Save latest field edits first before transitioning status
      await adminApi.updateArticle(article.id, article);
      const res = await adminApi.articleAction(article.id, {
        action,
        scheduledAt: action === 'schedule' ? new Date(scheduleDateTime).toISOString() : undefined,
        reason: action === 'reject' ? rejectReason : undefined,
      });
      setArticle(hydrateArticle(res.article));
      setShowScheduleBox(false);
      setShowRejectBox(false);
      await onUpdated();
      const labels: Record<typeof action, string> = {
        publish: 'Berita berhasil dipublikasikan dan langsung tampil di feed pembaca.',
        schedule: 'Berita dijadwalkan untuk publikasi otomatis.',
        draft: 'Berita disimpan sebagai draft.',
        reject: 'Berita ditandai sebagai ditolak.',
        unpublish: 'Berita ditarik kembali ke draft (unpublish).',
      };
      showNote('ok', labels[action]);
    } catch (err) {
      showNote('err', err instanceof Error ? err.message : 'Gagal memperbarui status.');
    } finally {
      setSaving(false);
    }
  };

  const previewCardArticle = useMemo<CuratedArticle | null>(() => {
    if (!article) return null;
    const activeImageSlide = resolveImageSlide(article);
    const coverImageUrl = activeImageSlide.imageUrl || article.imageUrl;
    const coverImageAlt = activeImageSlide.imageAlt || article.imageAlt || article.title;
    return {
      id: article.id,
      category: article.category,
      title: article.title,
      readMinutes: article.readMinutes,
      publishedLabel: 'Pratinjau',
      trendingScore: 90,
      imageUrl: coverImageUrl,
      imageAlt: coverImageAlt,
      sourceName: article.sourceName,
      sourceUrl: article.sourceUrl,
      intinya: article.intinya,
      paragraphs: article.paragraphs,
      carouselSlides: buildArticleCarouselSlides({
        title: article.title,
        imageUrl: coverImageUrl,
        category: article.category,
        tags: article.tags,
        sourceName: article.sourceName,
        shortName: getShortSourceName(article.sourceName, undefined, article.sourceUrl),
        whyImportant: article.whyImportant,
        intinya: article.intinya,
        paragraphs: article.paragraphs,
        isSensitive: Boolean(article.isSensitive),
        carouselSlides: Array.isArray(article.carouselSlides)
          ? article.carouselSlides.map((s, idx) =>
              idx === 0 ? { ...s, imageUrl: coverImageUrl } : s
            )
          : undefined,
      }),
      whyImportant: article.whyImportant,
      tags: article.tags,
      contentKind: article.contentKind,
      curationLabel: article.curationLabel,
      isSensitive: Boolean(article.isSensitive),
      poll: article.poll ?? (
        article.isSensitive
          ? {
              question: 'Apakah info ini membantu?',
              format: 'chips',
              kind: 'helpful',
              options: [
                { id: 'yes', label: 'Ya', initialVotes: 18 },
                { id: 'no', label: 'Tidak', initialVotes: 4 },
              ],
            }
          : {
              question: 'Bagaimana pandanganmu soal kabar ini?',
              format: 'chips',
              kind: 'opinion',
              options: [
                { id: 'opt-a', label: 'Setuju', initialVotes: 12 },
                { id: 'opt-b', label: 'Ragu', initialVotes: 8 },
                { id: 'opt-c', label: 'Tidak', initialVotes: 4 },
              ],
            }
      ),
      offlineSimple: {
        ringkasan3Kalimat: article.intinya,
        kamusKecil: [],
        poinPraktis: article.whyImportant,
      },
      initialLikes: 0,
    };
  }, [article]);

  if (loading || !article) {
    return (
      <div className="space-y-4">
        <div className="h-10 w-48 rounded-lg bg-stone-200 dark:bg-slate-800 animate-pulse" />
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
          <div className="h-96 rounded-2xl bg-stone-100 dark:bg-slate-800/60 animate-pulse" />
          <div className="h-96 rounded-2xl bg-stone-100 dark:bg-slate-800/60 animate-pulse" />
        </div>
      </div>
    );
  }

  const verifiedCount = article.factGuard.filter((f) => f.verified).length;
  const wordCountTitle = article.title.trim().split(/\s+/).filter(Boolean).length;

  return (
    <div className="space-y-6 pb-14">
      {/* Top Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-stone-200 dark:border-slate-800">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-stone-200 dark:border-slate-700 text-xs font-medium text-stone-700 dark:text-slate-300 hover:bg-stone-100 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Kembali</span>
          </button>

          <div className="min-w-0">
            <h1 className="font-display text-xl font-semibold text-stone-950 dark:text-slate-50 truncate">
              Review & Publikasi
            </h1>
            <p className="text-xs text-stone-500 dark:text-slate-400 tabular-nums">
              Status: {article.status} · {article.aiUsage.totalTokens.toLocaleString('id-ID')} token · Estimasi biaya $
              {article.aiUsage.estimatedUsd.toFixed(5)} (~Rp
              {article.aiUsage.estimatedIdr.toLocaleString('id-ID')})
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSaveChanges()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-stone-300 dark:border-slate-700 text-xs font-semibold text-stone-800 dark:text-slate-200 hover:bg-stone-100 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
          >
            <Save className="w-3.5 h-3.5" />
            <span>Simpan Perubahan</span>
          </button>

          <button
            type="button"
            disabled={saving}
            onClick={() => void handleStatusAction('draft')}
            className="px-3.5 py-2 rounded-lg border border-stone-300 dark:border-slate-700 text-xs font-semibold text-stone-700 dark:text-slate-300 hover:bg-stone-100 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
          >
            Simpan Draft
          </button>

          <button
            type="button"
            disabled={saving}
            onClick={() => {
              setShowScheduleBox((v) => !v);
              setShowRejectBox(false);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-blue-300 dark:border-blue-800 text-xs font-semibold text-blue-700 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/30 cursor-pointer whitespace-nowrap"
          >
            <CalendarClock className="w-3.5 h-3.5" />
            <span>Jadwalkan</span>
          </button>

          <button
            type="button"
            disabled={saving}
            onClick={() => {
              setShowRejectBox((v) => !v);
              setShowScheduleBox(false);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-rose-300 dark:border-rose-800 text-xs font-semibold text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer whitespace-nowrap"
          >
            <XCircle className="w-3.5 h-3.5" />
            <span>Tolak</span>
          </button>

          {article.status === 'published' && userRole === 'super_admin' && (
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleStatusAction('unpublish')}
              className="px-3.5 py-2 rounded-lg border border-amber-400 dark:border-amber-700 text-xs font-semibold text-amber-800 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/30 cursor-pointer whitespace-nowrap"
            >
              Unpublish
            </button>
          )}

          <button
            type="button"
            disabled={saving}
            onClick={() => void handleStatusAction('publish')}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
          >
            <Send className="w-3.5 h-3.5" />
            <span>Publikasikan Sekarang</span>
          </button>
        </div>
      </div>

      {/* Inline Schedule / Reject Panels */}
      {showScheduleBox && (
        <div className="rounded-xl bg-white dark:bg-[#121721] border border-blue-200 dark:border-blue-800 p-4 flex flex-wrap items-end gap-3">
          <div className="space-y-1">
            <label htmlFor="schedule-dt" className="block text-xs font-semibold text-stone-700 dark:text-slate-300">
              Waktu Publikasi Terjadwal
            </label>
            <input
              id="schedule-dt"
              type="datetime-local"
              value={scheduleDateTime}
              onChange={(e) => setScheduleDateTime(e.target.value)}
              className="h-10 px-3 rounded-lg border border-stone-300 dark:border-slate-700 bg-white dark:bg-[#0D1119] text-sm"
            />
          </div>
          <button
            type="button"
            disabled={!scheduleDateTime || saving}
            onClick={() => void handleStatusAction('schedule')}
            className="h-10 px-4 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
          >
            Simpan Jadwal
          </button>
        </div>
      )}

      {showRejectBox && (
        <div className="rounded-xl bg-white dark:bg-[#121721] border border-rose-200 dark:border-rose-800 p-4 flex flex-wrap items-end gap-3">
          <div className="flex-1 min-w-[240px] space-y-1">
            <label htmlFor="reject-reason" className="block text-xs font-semibold text-stone-700 dark:text-slate-300">
              Alasan Penolakan (tersimpan di riwayat perubahan)
            </label>
            <input
              id="reject-reason"
              type="text"
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="Contoh: Sumber kurang tepercaya atau fakta tidak lengkap"
              className="w-full h-10 px-3 rounded-lg border border-stone-300 dark:border-slate-700 bg-white dark:bg-[#0D1119] text-sm"
            />
          </div>
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleStatusAction('reject')}
            className="h-10 px-4 rounded-lg bg-rose-700 hover:bg-rose-800 text-white text-xs font-semibold cursor-pointer"
          >
            Konfirmasi Tolak
          </button>
        </div>
      )}

      {toast && (
        <div
          role="status"
          className={`rounded-xl p-3.5 text-xs flex items-center gap-2 border ${
            toast.kind === 'ok'
              ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
              : 'bg-rose-50 dark:bg-rose-950/30 border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200'
          }`}
        >
          {toast.kind === 'ok' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          ) : (
            <AlertTriangle className="w-4 h-4 shrink-0" />
          )}
          <span>{toast.text}</span>
        </div>
      )}

      {/* SIDE-BY-SIDE: Artikel Asli (Kiri) vs Hasil AI Editable (Kanan) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* LEFT COLUMN (5 cols): Original Source + Fact Guard Checklist */}
        <div className="xl:col-span-5 space-y-6">
          <section className="rounded-2xl bg-white dark:bg-[#121721] border border-stone-200 dark:border-slate-800 p-5 space-y-4">
            <div className="flex items-start justify-between gap-2 pb-3 border-b border-stone-200 dark:border-slate-800">
              <div>
                <h2 className="font-display text-base font-semibold text-stone-950 dark:text-slate-50">
                  Artikel Sumber Asli
                </h2>
                <p className="text-xs text-stone-500 dark:text-slate-400 mt-0.5">
                  {article.sourceName} · {article.sourceAuthor} · {article.sourcePublishedAt}
                </p>
              </div>
              <a
                href={article.sourceUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-xs font-semibold text-blue-700 dark:text-blue-400 hover:underline shrink-0"
              >
                <span>Buka Asli</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>

            <div className="space-y-2">
              <p className="text-xs font-semibold text-stone-500 dark:text-slate-400">Judul Asli</p>
              <p className="text-sm font-semibold text-stone-900 dark:text-slate-100 leading-snug">
                {article.originalTitle}
              </p>
            </div>

            <div className="space-y-2">
              <p className="text-xs font-semibold text-stone-500 dark:text-slate-400">
                Isi Teks Ekstraksi (Readability)
              </p>
              <div className="max-h-[420px] overflow-y-auto rounded-xl bg-stone-50 dark:bg-[#0D1119] border border-stone-200 dark:border-slate-800 p-4 text-xs text-stone-700 dark:text-slate-300 leading-relaxed whitespace-pre-line">
                {article.originalContent || 'Teks sumber tidak tersedia.'}
              </div>
            </div>
          </section>

          {/* FACT GUARD CHECKLIST */}
          <section className="rounded-2xl bg-white dark:bg-[#121721] border border-stone-200 dark:border-slate-800 p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <ShieldAlert className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                <h2 className="font-display text-base font-semibold text-stone-950 dark:text-slate-50">
                  Fact Guard (Cek Manual)
                </h2>
              </div>
              <span className="text-xs tabular-nums text-stone-600 dark:text-slate-400">
                {verifiedCount}/{article.factGuard.length} terverifikasi
              </span>
            </div>

            <p className="text-xs text-stone-500 dark:text-slate-400">
              AI menandai angka, nama, kutipan, dan klaim penting. Centang setelah dicocokkan dengan teks asli di atas.
            </p>

            {article.factGuard.length === 0 ? (
              <p className="text-xs text-stone-500 dark:text-slate-400 italic">
                Tidak ada penanda fakta khusus dari AI pada artikel ini.
              </p>
            ) : (
              <div className="divide-y divide-stone-200 dark:divide-slate-800 border border-stone-200 dark:border-slate-800 rounded-xl">
                {article.factGuard.map((fg) => (
                  <button
                    key={fg.id}
                    type="button"
                    onClick={() =>
                      setArticle((prev) =>
                        prev
                          ? {
                              ...prev,
                              factGuard: prev.factGuard.map((item) =>
                                item.id === fg.id ? { ...item, verified: !item.verified } : item
                              ),
                            }
                          : prev
                      )
                    }
                    className="w-full text-left p-3.5 flex items-start gap-3 hover:bg-stone-50 dark:hover:bg-slate-800/50 transition-colors cursor-pointer"
                  >
                    {fg.verified ? (
                      <CheckSquare className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                    ) : (
                      <Square className="w-4 h-4 text-stone-400 dark:text-slate-500 shrink-0 mt-0.5" />
                    )}
                    <div className="min-w-0 space-y-1 text-xs">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold uppercase text-[10px] tracking-wider text-amber-800 dark:text-amber-300">
                          {fg.kind}
                        </span>
                        <span aria-hidden="true" className="text-stone-400">
                          ·
                        </span>
                        <span
                          className={
                            fg.verified
                              ? 'line-through text-stone-400 dark:text-slate-500'
                              : 'font-semibold text-stone-900 dark:text-slate-100'
                          }
                        >
                          {fg.claimText}
                        </span>
                      </div>
                      <p className="text-stone-500 dark:text-slate-400 leading-relaxed">
                        Sumber: “{fg.sourceExcerpt}”
                      </p>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </section>

          {/* BAGIAN 9: RINGKASAN RISET & 3 CALON POLL */}
          {(article.researchSummary || (article.pollCandidates && article.pollCandidates.length > 0)) && (
            <section className="rounded-2xl bg-white dark:bg-[#121721] border border-stone-200 dark:border-slate-800 p-5 space-y-4">
              <h2 className="font-display text-base font-semibold text-stone-950 dark:text-slate-50">
                Riset &amp; 3 Calon Poll (Bagian 9)
              </h2>

              {article.researchSummary && (
                <div className="rounded-xl bg-stone-50 dark:bg-[#0D1119] border border-stone-200 dark:border-slate-800 p-3.5 space-y-2 text-xs">
                  <p className="font-semibold text-stone-800 dark:text-slate-200">
                    Ringkasan Riset
                  </p>
                  <p className="text-stone-700 dark:text-slate-300 leading-relaxed">
                    {article.researchSummary.topicHeadline}
                  </p>
                  {article.researchSummary.factPoints.length > 0 && (
                    <ul className="list-disc pl-5 text-stone-600 dark:text-slate-400 space-y-0.5">
                      {article.researchSummary.factPoints.map((pt, i) => (
                        <li key={i}>{pt}</li>
                      ))}
                    </ul>
                  )}
                </div>
              )}

              {article.pollCandidates && article.pollCandidates.length > 0 && (
                <div className="space-y-2.5">
                  <p className="text-xs font-semibold text-stone-700 dark:text-slate-300">
                    Pilih / Tukar Calon Poll:
                  </p>
                  {article.pollCandidates.map((cand) => (
                    <div
                      key={cand.id}
                      className={`rounded-xl border p-3 text-xs space-y-1.5 ${
                        cand.selected
                          ? 'border-violet-400 dark:border-violet-600 bg-violet-50/60 dark:bg-violet-950/30'
                          : 'border-stone-200 dark:border-slate-800 bg-stone-50/40 dark:bg-[#0D1119]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-stone-800 dark:text-slate-200">
                          {cand.pollType}
                        </span>
                        <span className="font-mono font-bold text-emerald-700 dark:text-emerald-400">
                          Skor {cand.scores.rataRata.toFixed(2)}/5
                        </span>
                      </div>
                      <p className="font-semibold text-stone-950 dark:text-white">
                        {cand.question}
                      </p>
                      <p className="text-[11px] text-stone-500 dark:text-slate-400">
                        Opsi: {cand.options.map((o) => o.label).join(' · ')}
                      </p>
                      {cand.selected ? (
                        <span className="inline-flex items-center gap-1 text-[11px] font-bold text-violet-700 dark:text-violet-300">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Aktif di konten ini</span>
                        </span>
                      ) : (
                        <button
                          type="button"
                          disabled={swappingCandidateId === cand.id}
                          onClick={() => void handleSelectPollCandidate(cand.id)}
                          className="px-2.5 py-1 rounded-lg bg-stone-950 dark:bg-violet-600 text-white text-[11px] font-semibold cursor-pointer disabled:opacity-50"
                        >
                          {swappingCandidateId === cand.id ? 'Menukar...' : 'Pakai Poll Ini'}
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}
        </div>

        {/* RIGHT COLUMN (7 cols): Editable AI Output */}
        <div className="xl:col-span-7 space-y-6">
          <section className="rounded-2xl bg-white dark:bg-[#121721] border border-stone-200 dark:border-slate-800 p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-stone-200 dark:border-slate-800">
              <h2 className="font-display text-base font-semibold text-stone-950 dark:text-slate-50">
                Hasil Penulisan Ulang AI (Semua Field Dapat Diedit)
              </h2>

              <div className="flex flex-wrap items-center gap-4">
                <label className="inline-flex items-center gap-2 text-xs font-medium text-stone-800 dark:text-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(article.isSensitive)}
                    onChange={(e) => {
                      const nextSensitive = e.target.checked;
                      const nextPoll = nextSensitive
                        ? {
                            question: 'Apakah info ini membantu?',
                            format: 'chips' as const,
                            kind: 'helpful' as const,
                            options: [
                              { id: 'yes', label: 'Ya', initialVotes: 0 },
                              { id: 'no', label: 'Tidak', initialVotes: 0 },
                            ],
                          }
                        : article.poll && article.poll.kind === 'opinion'
                          ? article.poll
                          : {
                              question: 'Bagaimana pandanganmu soal kabar ini?',
                              format: 'chips' as const,
                              kind: 'opinion' as const,
                              options: [
                                { id: 'opt-a', label: 'Setuju', initialVotes: 0 },
                                { id: 'opt-b', label: 'Ragu', initialVotes: 0 },
                                { id: 'opt-c', label: 'Tidak', initialVotes: 0 },
                              ],
                            };
                      setArticle({
                        ...article,
                        isSensitive: nextSensitive,
                        poll: nextPoll,
                      });
                    }}
                    className="w-4 h-4 accent-amber-600 rounded"
                  />
                  <span>Berita sensitif</span>
                  {article.aiDetectedSensitive && (
                    <span className="px-2 py-0.5 rounded-full bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 text-[10px] font-bold">
                      Terdeteksi AI
                    </span>
                  )}
                </label>

                <label className="inline-flex items-center gap-2 text-xs font-medium text-stone-800 dark:text-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={article.includeInStories}
                    onChange={(e) =>
                      setArticle({ ...article, includeInStories: e.target.checked })
                    }
                    className="w-4 h-4 accent-blue-600 rounded"
                  />
                  <span>Masukkan ke Kabar Hari Ini</span>
                </label>
              </div>
            </div>

            {article.isSensitive && (
              <div className="rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/70 px-3.5 py-2.5 text-xs text-amber-900 dark:text-amber-200 flex items-start gap-2">
                <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
                <span>
                  Mode berita sensitif aktif: elemen playful disembunyikan, tone kartu netral, dan poll opini diganti dengan &ldquo;Apakah info ini membantu?&rdquo; atau kuis fakta 2 pilihan.
                </span>
              </div>
            )}

            {/* Title + Regenerate Title */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label className="text-xs font-semibold text-stone-700 dark:text-slate-300">
                  Judul Sederhana (maks. 12 kata · saat ini{' '}
                  <span className={wordCountTitle > 12 ? 'text-rose-600 tabular-nums font-bold' : 'tabular-nums font-bold'}>
                    {wordCountTitle} kata
                  </span>
                  )
                </label>
                <button
                  type="button"
                  disabled={regenLoading !== null}
                  onClick={() => void handleRegenerate('title')}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-blue-700 dark:text-blue-400 hover:underline cursor-pointer disabled:opacity-50"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${regenLoading === 'title' ? 'animate-spin' : ''}`} />
                  <span>Generate ulang judul</span>
                </button>
              </div>
              <input
                type="text"
                value={article.title}
                onChange={(e) => setArticle({ ...article, title: e.target.value })}
                className="w-full h-11 px-3.5 rounded-xl border border-stone-300 dark:border-slate-700 bg-white dark:bg-[#0D1119] text-sm font-semibold text-stone-950 dark:text-slate-100"
              />
            </div>

            {/* Metadata row: 13 Editorial Categories, Core, Format, Read Minutes */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="space-y-1">
                <label className="block text-xs font-semibold text-stone-700 dark:text-slate-300">
                  Kategori (13 Kategori Kurioz)
                </label>
                <select
                  value={article.editorialCategory || EDITORIAL_CATEGORIES[0]}
                  onChange={(e) => {
                    const nextEd = e.target.value as EditorialCategory;
                    const mappedCore =
                      (EDITORIAL_TO_CORE_CATEGORY[nextEd] as CoreCategoryId | undefined) ||
                      article.category;
                    setArticle({
                      ...article,
                      editorialCategory: nextEd,
                      category: mappedCore,
                    });
                  }}
                  className="w-full h-10 px-3 rounded-xl border border-stone-300 dark:border-slate-700 bg-white dark:bg-[#0D1119] text-xs"
                >
                  {EDITORIAL_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-semibold text-stone-700 dark:text-slate-300">
                  Jenis Cover (Slide 1)
                </label>
                <select
                  value={article.cover?.type || 'pertanyaan'}
                  onChange={(e) => {
                    const nextType = e.target.value as ArticleCoverType;
                    const prevCover: ArticleCoverConfig = article.cover ?? { type: nextType };
                    setArticle({
                      ...article,
                      cover: {
                        ...prevCover,
                        type: nextType,
                        questionText: prevCover.questionText || article.poll?.question || article.title,
                        optionChips:
                          prevCover.optionChips ||
                          article.poll?.options.map((o) => o.label) ||
                          [],
                        hookTitle: prevCover.hookTitle || article.title,
                      },
                    });
                  }}
                  className="w-full h-10 px-3 rounded-xl border border-stone-300 dark:border-slate-700 bg-white dark:bg-[#0D1119] text-xs"
                >
                  <option value="pertanyaan">Kartu Pertanyaan Poll</option>
                  <option value="angka">Kartu Angka</option>
                  <option value="ilustrasi">Ilustrasi Kustom</option>
                </select>
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-semibold text-stone-700 dark:text-slate-300">
                  Format Konten
                </label>
                <select
                  value={article.contentKind}
                  onChange={(e) =>
                    setArticle({
                      ...article,
                      contentKind: e.target.value === 'explainer' ? 'explainer' : 'berita',
                    })
                  }
                  className="w-full h-10 px-3 rounded-xl border border-stone-300 dark:border-slate-700 bg-white dark:bg-[#0D1119] text-xs"
                >
                  <option value="berita">Berita (Fakta)</option>
                  <option value="explainer">Edukasi / Explainer</option>
                </select>
              </div>
            </div>

            {/* Cover-specific quick editor */}
            {article.cover?.type === 'angka' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-xl bg-stone-50 dark:bg-[#0D1119] border border-stone-200 dark:border-slate-800 p-3">
                <label className="space-y-1 text-xs">
                  <span className="font-semibold text-stone-700 dark:text-slate-300">
                    Angka Utama Cover
                  </span>
                  <input
                    type="text"
                    value={article.cover.statValue || ''}
                    onChange={(e) =>
                      setArticle({
                        ...article,
                        cover: { ...article.cover!, statValue: e.target.value },
                      })
                    }
                    placeholder="Contoh: 12% atau Rp150 rb"
                    className="w-full h-9 px-3 rounded-lg border border-stone-300 dark:border-slate-700 bg-white dark:bg-[#121721] text-xs"
                  />
                </label>
                <label className="space-y-1 text-xs">
                  <span className="font-semibold text-stone-700 dark:text-slate-300">
                    Konteks Angka (maks. 10 kata)
                  </span>
                  <input
                    type="text"
                    value={article.cover.statContext || ''}
                    onChange={(e) =>
                      setArticle({
                        ...article,
                        cover: { ...article.cover!, statContext: e.target.value },
                      })
                    }
                    className="w-full h-9 px-3 rounded-lg border border-stone-300 dark:border-slate-700 bg-white dark:bg-[#121721] text-xs"
                  />
                </label>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="space-y-1">
                <label className="block text-xs font-semibold text-stone-700 dark:text-slate-300">
                  Grup Inti (Otomatis)
                </label>
                <select
                  value={article.category}
                  onChange={(e) =>
                    setArticle({ ...article, category: e.target.value as CoreCategoryId })
                  }
                  className="w-full h-10 px-3 rounded-xl border border-stone-300 dark:border-slate-700 bg-white dark:bg-[#0D1119] text-xs"
                >
                  {CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-semibold text-stone-700 dark:text-slate-300">
                  Waktu Baca (menit)
                </label>
                <input
                  type="number"
                  min={1}
                  max={15}
                  value={article.readMinutes}
                  onChange={(e) =>
                    setArticle({ ...article, readMinutes: Math.max(1, Number(e.target.value) || 1) })
                  }
                  className="w-full h-10 px-3 rounded-xl border border-stone-300 dark:border-slate-700 bg-white dark:bg-[#0D1119] text-xs tabular-nums"
                />
              </div>
            </div>

            <div className="space-y-1">
              <label className="block text-xs font-semibold text-stone-700 dark:text-slate-300">
                Tag Minat (pisahkan dengan koma — dipakai untuk konteks personal FeedCard)
              </label>
              <input
                type="text"
                value={article.tags.join(', ')}
                onChange={(e) =>
                  setArticle({
                    ...article,
                    tags: e.target.value
                      .split(',')
                      .map((t) => t.trim().toLowerCase())
                      .filter(Boolean),
                  })
                }
                className="w-full h-10 px-3 rounded-xl border border-stone-300 dark:border-slate-700 bg-white dark:bg-[#0D1119] text-xs"
              />
            </div>

            {/* Intinya 3 poin + Kenapa ini penting buat kamu + Regenerate summary */}
            <div className="space-y-3 pt-2 border-t border-stone-200 dark:border-slate-800">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-stone-700 dark:text-slate-300">
                  Ringkasan “Intinya” (3 Poin) & “Kenapa ini penting buat kamu?”
                </span>
                <button
                  type="button"
                  disabled={regenLoading !== null}
                  onClick={() => void handleRegenerate('summary')}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-blue-700 dark:text-blue-400 hover:underline cursor-pointer disabled:opacity-50"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${regenLoading === 'summary' ? 'animate-spin' : ''}`} />
                  <span>Generate ulang ringkasan</span>
                </button>
              </div>

              {[0, 1, 2].map((idx) => (
                <input
                  key={idx}
                  type="text"
                  value={article.intinya[idx] || ''}
                  onChange={(e) => {
                    const next: [string, string, string] = [...article.intinya] as [
                      string,
                      string,
                      string,
                    ];
                    next[idx] = e.target.value;
                    setArticle({ ...article, intinya: next });
                  }}
                  placeholder={`Poin Intinya #${idx + 1}`}
                  className="w-full h-10 px-3 rounded-xl border border-stone-300 dark:border-slate-700 bg-white dark:bg-[#0D1119] text-xs"
                />
              ))}

              <div className="space-y-1">
                <label className="block text-xs font-semibold text-stone-700 dark:text-slate-300">
                  Kenapa ini penting buat kamu? (1 kalimat)
                </label>
                <input
                  type="text"
                  value={article.whyImportant}
                  onChange={(e) => setArticle({ ...article, whyImportant: e.target.value })}
                  className="w-full h-10 px-3 rounded-xl border border-stone-300 dark:border-slate-700 bg-white dark:bg-[#0D1119] text-xs"
                />
              </div>
            </div>

            {/* Simplified Article Paragraphs */}
            <div className="space-y-1.5 pt-2 border-t border-stone-200 dark:border-slate-800">
              <label className="block text-xs font-semibold text-stone-700 dark:text-slate-300">
                Isi Artikel Versi Sederhana (1 ide per paragraf, pisahkan dengan baris kosong)
              </label>
              <textarea
                rows={8}
                value={article.paragraphs.join('\n\n')}
                onChange={(e) =>
                  setArticle({
                    ...article,
                    paragraphs: e.target.value
                      .split(/\n{2,}/)
                      .map((p) => p.trim())
                      .filter(Boolean),
                  })
                }
                className="w-full p-3.5 rounded-xl border border-stone-300 dark:border-slate-700 bg-white dark:bg-[#0D1119] text-sm leading-relaxed"
              />
            </div>

            {/* Carousel 5-Slide Editor (3 slides for sensitive): Cover + Typed Bank Slides + Closing */}
            {(() => {
              const activeImageSlide = resolveImageSlide(article);
              const coverImageUrl = activeImageSlide.imageUrl || article.imageUrl;
              const isSensitive = Boolean(article.isSensitive);
              const shortSource = getShortSourceName(article.sourceName, undefined, article.sourceUrl);
              const normalizedSlides: AdminCarouselSlide[] = buildArticleCarouselSlides({
                title: article.title,
                imageUrl: coverImageUrl,
                category: article.category,
                tags: article.tags,
                sourceName: article.sourceName,
                shortName: shortSource,
                whyImportant: article.whyImportant,
                intinya: article.intinya,
                paragraphs: article.paragraphs,
                isSensitive,
                carouselSlides: Array.isArray(article.carouselSlides)
                  ? article.carouselSlides.map((s, idx) =>
                      idx === 0 ? { ...s, imageUrl: coverImageUrl } : s
                    )
                  : undefined,
              });

              const contentSlideEntries = normalizedSlides
                .map((slide, absoluteIndex) => ({ slide, absoluteIndex }))
                .filter(({ slide }) => slide.role === 'content');
              const closingSlide = normalizedSlides[normalizedSlides.length - 1];

              const previewCardTone: Record<CoreCategoryId, { bg: string; chip: string }> = {
                Teknologi: { bg: 'bg-[#ECEBFF]', chip: 'bg-[#DDD9FF] text-[#2B1B66]' },
                Keuangan: { bg: 'bg-[#FFF3D1]', chip: 'bg-[#FFE49B] text-[#4F3100]' },
                Kesehatan: { bg: 'bg-[#DEF6EF]', chip: 'bg-[#C1EDE0] text-[#0D4A3B]' },
                Sains: { bg: 'bg-[#E3EEFF]', chip: 'bg-[#C9DEFF] text-[#153975]' },
                'Gaya Hidup': { bg: 'bg-[#FCEAF7]', chip: 'bg-[#F7D4EE] text-[#5C184B]' },
              };
              const cardSurface = isSensitive
                ? { bg: 'bg-[#ECEEF4]', chip: 'bg-[#DDE1EC] text-[#282D3C]' }
                : previewCardTone[article.category];

              const updateImageSlide = (patch: Partial<AdminImageSlide>) => {
                const nextSlide: AdminImageSlide = {
                  ...activeImageSlide,
                  ...patch,
                  aspectRatio: '4:5',
                };
                const syncedCarousel = buildArticleCarouselSlides({
                  title: article.title,
                  imageUrl: nextSlide.imageUrl,
                  category: article.category,
                  tags: article.tags,
                  sourceName: article.sourceName,
                  shortName: shortSource,
                  whyImportant: article.whyImportant,
                  intinya: article.intinya,
                  paragraphs: article.paragraphs,
                  isSensitive,
                  carouselSlides: normalizedSlides.map((s, idx) =>
                    idx === 0 ? { ...s, imageUrl: nextSlide.imageUrl } : s
                  ),
                });
                setArticle({
                  ...article,
                  imageSlide: nextSlide,
                  imageUrl: nextSlide.imageUrl,
                  imageAlt: nextSlide.imageAlt,
                  imagePromptHint: nextSlide.promptHint,
                  imageMode: nextSlide.mode,
                  carouselSlides: syncedCarousel,
                });
              };

              const updateSlideAt = (absoluteIndex: number, updater: (prev: AdminCarouselSlide) => AdminCarouselSlide) => {
                const nextAll = normalizedSlides.map((s, i) => (i === absoluteIndex ? updater(s) : s));
                setArticle({
                  ...article,
                  carouselSlides: nextAll,
                });
              };

              const slideModeLabel =
                activeImageSlide.mode === 'ai_illustration'
                  ? 'Ilustrasi AI'
                  : activeImageSlide.mode === 'uploaded'
                    ? 'Upload Redaksi'
                    : 'Gambar Sumber Berizin';

              return (
                <div className="space-y-4 pt-3 border-t border-stone-200 dark:border-slate-800">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Layers className="w-4 h-4 text-purple-600 dark:text-purple-400 shrink-0" />
                      <div>
                        <span className="block text-xs font-semibold text-stone-900 dark:text-slate-100">
                          Carousel Berita · {normalizedSlides.length} Slide
                          {isSensitive ? ' (Mode Berita Sensitif)' : ' (Cover · 3 Isi · Penutup)'}
                        </span>
                        <p className="text-[11px] text-stone-500 dark:text-slate-400">
                          {isSensitive
                            ? 'Berita sensitif wajib 3 slide (Cover, 1 Fakta penting tanpa ikon/emoji, Penutup).'
                            : 'Slide 1 Cover · Slide 2–4 dari Bank Slide (maks. 8 kata judul, maks. 25 kata / 3 poin) · Slide 5 Penutup.'}
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() =>
                        setArticle({
                          ...article,
                          carouselSlides: buildArticleCarouselSlides({
                            title: article.title,
                            imageUrl: coverImageUrl,
                            category: article.category,
                            tags: article.tags,
                            sourceName: article.sourceName,
                            shortName: shortSource,
                            whyImportant: article.whyImportant,
                            intinya: article.intinya,
                            paragraphs: article.paragraphs,
                            isSensitive,
                          }),
                        })
                      }
                      className="px-3 py-1.5 rounded-lg border border-stone-300 dark:border-slate-700 text-[11px] font-semibold text-stone-700 dark:text-slate-300 hover:bg-stone-100 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap shrink-0"
                    >
                      Reset Default Kategori
                    </button>
                  </div>

                  {/* LIVE VISUAL PREVIEW STRIP OF ALL 5 SLIDES (3 IF SENSITIVE) */}
                  <div className="space-y-1.5">
                    <span className="block text-[11px] font-semibold text-stone-600 dark:text-slate-400">
                      Preview Semua {normalizedSlides.length} Slide (Tampilan Mobile 390px)
                    </span>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                      {normalizedSlides.map((slide, sIdx) => {
                        if (slide.role === 'cover' || sIdx === 0) {
                          return (
                            <div
                              key={`preview-${sIdx}`}
                              className="relative aspect-[16/10] rounded-xl overflow-hidden border border-stone-200 dark:border-slate-700 bg-stone-900"
                            >
                              {coverImageUrl ? (
                                <ArticleImage
                                  src={coverImageUrl}
                                  alt={activeImageSlide.imageAlt || article.title}
                                  category={article.category}
                                  className="w-full h-full object-cover"
                                />
                              ) : (
                                <div className="w-full h-full flex items-center justify-center text-xs text-stone-400">
                                  Belum ada cover
                                </div>
                              )}
                              <span className="absolute top-2 left-2 px-2 py-0.5 rounded-full bg-[#1A1226]/75 text-white text-[10px] font-semibold">
                                {slide.badge || article.category}
                              </span>
                              <span className="absolute bottom-2 right-2 px-2 py-0.5 rounded-full bg-black/60 text-white text-[10px] font-medium">
                                1. Cover
                              </span>
                            </div>
                          );
                        }

                        if (slide.role === 'closing' || sIdx === normalizedSlides.length - 1) {
                          return (
                            <div
                              key={`preview-${sIdx}`}
                              className={`relative aspect-[16/10] rounded-xl border border-stone-200 dark:border-slate-700 ${cardSurface.bg} text-[#1A1226] p-3 flex flex-col items-center justify-center text-center gap-1.5`}
                            >
                              <p className="font-display font-bold text-[13px] leading-snug">
                                {slide.heading || 'Mau tahu lebih lengkap?'}
                              </p>
                              <span className="inline-flex items-center px-3 py-1 rounded-full bg-[#1A1226] text-white text-[10.5px] font-semibold">
                                Baca selengkapnya →
                              </span>
                              <p className="text-[10px] font-medium text-[#4A4362]">
                                Sumber: {slide.sourceName || shortSource}
                              </p>
                              <span className="absolute bottom-1.5 right-2 text-[9.5px] font-medium text-[#4A4362]/75">
                                {sIdx + 1}. Penutup
                              </span>
                            </div>
                          );
                        }

                        const icon = getSlideBankIcon(slide.slideType, isSensitive);
                        const hasBullets = Array.isArray(slide.bullets) && slide.bullets.length > 0;
                        return (
                          <div
                            key={`preview-${sIdx}`}
                            className={`relative aspect-[16/10] rounded-xl border border-stone-200 dark:border-slate-700 ${cardSurface.bg} text-[#1A1226] p-3 flex flex-col justify-center gap-1.5 overflow-hidden`}
                          >
                            <div className="flex items-center justify-between gap-1">
                              <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold ${cardSurface.chip}`}>
                                {icon && <span aria-hidden="true">{icon}</span>}
                                <span>{slide.badge}</span>
                              </span>
                              <span className="text-[9.5px] font-medium text-[#4A4362]/80">
                                {sIdx + 1}. Isi
                              </span>
                            </div>
                            <p className="font-display font-bold text-[13px] leading-tight line-clamp-2">
                              {slide.heading}
                            </p>
                            {hasBullets ? (
                              <ul className="space-y-0.5 text-[10.5px] text-[#2B2438] leading-snug">
                                {slide.bullets!.slice(0, 3).map((b, bIdx) => (
                                  <li key={bIdx} className="truncate">• {b}</li>
                                ))}
                              </ul>
                            ) : (
                              <p className="text-[11px] text-[#2B2438] leading-snug line-clamp-3">
                                {slide.caption}
                              </p>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* SLIDE 1 COVER EDITOR */}
                  <div className="rounded-xl border border-stone-200 dark:border-slate-800 bg-stone-50 dark:bg-[#0D1119] p-4">
                    <div className="flex flex-col sm:flex-row gap-4 items-start">
                      <div className="w-36 sm:w-40 shrink-0 space-y-1.5">
                        <div className="relative aspect-[4/5] w-full rounded-lg overflow-hidden border border-stone-200 dark:border-slate-700 bg-stone-200 dark:bg-slate-900">
                          {coverImageUrl ? (
                            <ArticleImage
                              src={coverImageUrl}
                              alt={activeImageSlide.imageAlt || article.title}
                              category={article.category}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <div className="w-full h-full flex flex-col items-center justify-center gap-1.5 p-3 text-center text-stone-500 dark:text-slate-400">
                              <ImageIcon className="w-6 h-6 opacity-70" />
                              <span className="text-[11px] font-medium">Belum ada cover</span>
                            </div>
                          )}
                          <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 via-black/30 to-transparent px-2.5 py-2 flex items-center justify-between text-[10px] font-semibold text-white tabular-nums">
                            <span>Slide 1 · Cover</span>
                            <span>4:5</span>
                          </div>
                        </div>
                      </div>

                      <div className="flex-1 min-w-0 w-full space-y-3">
                        <div className="space-y-0.5">
                          <div className="flex items-center gap-2 text-xs font-semibold text-stone-900 dark:text-slate-100">
                            <span>Slide 1 · Cover Ilustrasi</span>
                            <span aria-hidden="true" className="text-stone-400">·</span>
                            <span className="text-stone-500 dark:text-slate-400 font-medium">
                              Hanya gambar + label kecil kategori
                            </span>
                          </div>
                          <p className="text-[11px] text-stone-500 dark:text-slate-400">
                            Sumber saat ini: {slideModeLabel}
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            disabled={generatingSlide || regenLoading !== null}
                            onClick={() => void handleGenerateSlide()}
                            className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg bg-purple-700 hover:bg-purple-800 dark:bg-purple-500 dark:hover:bg-purple-400 text-white dark:text-slate-950 text-xs font-semibold cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0 transition-colors"
                          >
                            {generatingSlide ? (
                              <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <Sparkles className="w-3.5 h-3.5" />
                            )}
                            <span>{generatingSlide ? 'Generating Cover...' : 'Generate Cover AI'}</span>
                          </button>

                          <label className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg border border-stone-300 dark:border-slate-700 bg-white dark:bg-[#121721] text-stone-800 dark:text-slate-200 hover:bg-stone-100 dark:hover:bg-slate-800 text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0 transition-colors">
                            <Upload className="w-3.5 h-3.5" />
                            <span>{uploadingImage ? 'Mengunggah...' : 'Upload Cover'}</span>
                            <input
                              type="file"
                              accept="image/png,image/jpeg,image/webp"
                              onChange={handleUploadImageSlide}
                              disabled={uploadingImage}
                              className="hidden"
                            />
                          </label>

                          {sourceRule?.hasImageLicense && article.sourceImageUrl && (
                            <button
                              type="button"
                              onClick={() =>
                                updateImageSlide({
                                  mode: 'licensed_source',
                                  imageUrl: article.sourceImageUrl!,
                                  visualLayout: undefined,
                                })
                              }
                              className="inline-flex items-center h-9 px-3 rounded-lg border border-emerald-300 dark:border-emerald-800 text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/30 cursor-pointer whitespace-nowrap shrink-0"
                            >
                              Pakai Gambar Sumber Berizin
                            </button>
                          )}
                        </div>

                        <div className="space-y-2">
                          <div className="space-y-1">
                            <label
                              htmlFor="image-slide-prompt"
                              className="block text-[11px] font-semibold text-stone-600 dark:text-slate-400"
                            >
                              Arahan Visual Generate Cover AI (tanpa wajah tokoh nyata)
                            </label>
                            <input
                              id="image-slide-prompt"
                              type="text"
                              value={activeImageSlide.promptHint}
                              onChange={(e) => updateImageSlide({ promptHint: e.target.value })}
                              placeholder="Contoh: Komposisi geometris modern bertema teknologi baterai ramah lingkungan..."
                              className="w-full h-9 px-3 rounded-lg border border-stone-300 dark:border-slate-700 bg-white dark:bg-[#121721] text-xs"
                            />
                          </div>

                          <div className="space-y-1">
                            <label
                              htmlFor="image-slide-alt"
                              className="block text-[11px] font-semibold text-stone-600 dark:text-slate-400"
                            >
                              Teks Alt Cover (Aksesibilitas)
                            </label>
                            <input
                              id="image-slide-alt"
                              type="text"
                              value={activeImageSlide.imageAlt}
                              onChange={(e) => updateImageSlide({ imageAlt: e.target.value })}
                              placeholder="Deskripsi singkat visual cover untuk pembaca layar..."
                              className="w-full h-9 px-3 rounded-lg border border-stone-300 dark:border-slate-700 bg-white dark:bg-[#121721] text-xs"
                            />
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* SLIDES 2–4 CONTENT EDITORS (OR SLIDE 2 ONLY IF SENSITIVE) */}
                  <div className="space-y-3">
                    {contentSlideEntries.map(({ slide, absoluteIndex }) => {
                      const currentType: SlideBankTypeCode = isSensitive
                        ? 'SENSITIVE_FACT'
                        : slide.slideType && SLIDE_BANK[slide.slideType]
                          ? slide.slideType
                          : 'A';
                      const hasBullets = Array.isArray(slide.bullets) && slide.bullets.length > 0;
                      const headingWords = countWords(slide.heading || '');
                      const captionWords = countWords(slide.caption || '');
                      const isRegeneratingThis = regenSlideIdx === absoluteIndex;

                      return (
                        <div
                          key={`content-editor-${absoluteIndex}`}
                          className="rounded-xl border border-stone-200 dark:border-slate-800 bg-stone-50 dark:bg-[#0D1119] p-3.5 space-y-2.5"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-xs font-semibold text-stone-900 dark:text-slate-100">
                                Slide {absoluteIndex + 1} · Isi
                              </span>

                              {isSensitive ? (
                                <span className="px-2.5 py-1 rounded-lg bg-stone-200 dark:bg-slate-800 text-[11px] font-semibold text-stone-700 dark:text-slate-300">
                                  Fakta penting (Sensitif · tanpa ikon)
                                </span>
                              ) : (
                                <select
                                  aria-label={`Tipe Slide ${absoluteIndex + 1}`}
                                  value={currentType}
                                  onChange={(e) => {
                                    const nextType = e.target.value as SlideBankTypeCode;
                                    const nextDef = SLIDE_BANK[nextType];
                                    updateSlideAt(absoluteIndex, (prev) => ({
                                      ...prev,
                                      role: 'content',
                                      slideType: nextType,
                                      badge: nextDef.label,
                                    }));
                                  }}
                                  className="h-8 px-2.5 rounded-lg border border-stone-300 dark:border-slate-700 bg-white dark:bg-[#121721] text-xs font-medium text-stone-900 dark:text-slate-100 cursor-pointer"
                                >
                                  {SLIDE_BANK_OPTIONS.map((opt) => (
                                    <option key={opt.code} value={opt.code}>
                                      {opt.icon} {opt.code} — {opt.label}
                                    </option>
                                  ))}
                                </select>
                              )}
                            </div>

                            <div className="flex items-center gap-2">
                              <div className="inline-flex rounded-lg border border-stone-300 dark:border-slate-700 p-0.5 text-[11px]">
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateSlideAt(absoluteIndex, (prev) => ({
                                      ...prev,
                                      caption: prev.caption || (prev.bullets ? prev.bullets.join('. ') : ''),
                                      bullets: undefined,
                                    }))
                                  }
                                  className={`px-2 py-0.5 rounded font-semibold cursor-pointer ${
                                    !hasBullets
                                      ? 'bg-stone-900 dark:bg-slate-100 text-white dark:text-slate-900'
                                      : 'text-stone-600 dark:text-slate-400'
                                  }`}
                                >
                                  Paragraf
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateSlideAt(absoluteIndex, (prev) => {
                                      const seed = prev.bullets?.length
                                        ? prev.bullets
                                        : (prev.caption || '')
                                            .split(/[.;!?]+/)
                                            .map((s) => s.trim())
                                            .filter(Boolean)
                                            .slice(0, 3);
                                      while (seed.length < 3) seed.push('');
                                      return {
                                        ...prev,
                                        caption: '',
                                        bullets: seed.slice(0, 3),
                                      };
                                    })
                                  }
                                  className={`px-2 py-0.5 rounded font-semibold cursor-pointer ${
                                    hasBullets
                                      ? 'bg-stone-900 dark:bg-slate-100 text-white dark:text-slate-900'
                                      : 'text-stone-600 dark:text-slate-400'
                                  }`}
                                >
                                  3 Poin
                                </button>
                              </div>

                              <button
                                type="button"
                                disabled={regenSlideIdx !== null}
                                onClick={() =>
                                  void handleRegenerateCarouselSlide(
                                    absoluteIndex,
                                    currentType,
                                    normalizedSlides
                                  )
                                }
                                className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg border border-purple-300 dark:border-purple-700 bg-purple-50 dark:bg-purple-950/40 text-purple-700 dark:text-purple-300 hover:bg-purple-100 dark:hover:bg-purple-900/50 text-[11px] font-semibold cursor-pointer disabled:opacity-50 whitespace-nowrap"
                              >
                                <RefreshCw className={`w-3 h-3 ${isRegeneratingThis ? 'animate-spin' : ''}`} />
                                <span>{isRegeneratingThis ? 'Membuat...' : 'Generate ulang'}</span>
                              </button>
                            </div>
                          </div>

                          <div className="space-y-1">
                            <div className="flex items-center justify-between text-[11px]">
                              <span className="text-stone-500 dark:text-slate-400">
                                Judul slide (maks. 8 kata)
                              </span>
                              <span
                                className={`font-semibold tabular-nums ${
                                  headingWords > 8
                                    ? 'text-amber-600 dark:text-amber-400'
                                    : 'text-stone-500 dark:text-slate-400'
                                }`}
                              >
                                {headingWords}/8 kata
                              </span>
                            </div>
                            <input
                              type="text"
                              value={slide.heading}
                              onChange={(e) =>
                                updateSlideAt(absoluteIndex, (prev) => ({
                                  ...prev,
                                  heading: e.target.value,
                                }))
                              }
                              placeholder="Judul singkat slide (maks. 8 kata)"
                              className="w-full h-9 px-3 rounded-lg border border-stone-300 dark:border-slate-700 bg-white dark:bg-[#121721] text-xs font-semibold"
                            />
                          </div>

                          {hasBullets ? (
                            <div className="space-y-1.5">
                              <span className="block text-[11px] text-stone-500 dark:text-slate-400">
                                Maks. 3 poin pendek (tidak mengulang bullet Intinya)
                              </span>
                              {[0, 1, 2].map((bIdx) => (
                                <input
                                  key={bIdx}
                                  type="text"
                                  value={slide.bullets?.[bIdx] || ''}
                                  onChange={(e) =>
                                    updateSlideAt(absoluteIndex, (prev) => {
                                      const nextBullets = [...(prev.bullets ?? ['', '', ''])];
                                      while (nextBullets.length < 3) nextBullets.push('');
                                      nextBullets[bIdx] = e.target.value;
                                      return {
                                        ...prev,
                                        caption: '',
                                        bullets: nextBullets.slice(0, 3),
                                      };
                                    })
                                  }
                                  placeholder={`Poin ${bIdx + 1}...`}
                                  className="w-full h-8 px-3 rounded-lg border border-stone-300 dark:border-slate-700 bg-white dark:bg-[#121721] text-xs"
                                />
                              ))}
                            </div>
                          ) : (
                            <div className="space-y-1">
                              <div className="flex items-center justify-between text-[11px]">
                                <span className="text-stone-500 dark:text-slate-400">
                                  Isi slide (maks. 25 kata · jangan ulang bullet Intinya)
                                </span>
                                <span
                                  className={`font-semibold tabular-nums ${
                                    captionWords > 25
                                      ? 'text-amber-600 dark:text-amber-400'
                                      : 'text-stone-500 dark:text-slate-400'
                                  }`}
                                >
                                  {captionWords}/25 kata
                                </span>
                              </div>
                              <textarea
                                rows={2}
                                value={slide.caption}
                                onChange={(e) =>
                                  updateSlideAt(absoluteIndex, (prev) => ({
                                    ...prev,
                                    caption: e.target.value,
                                    bullets: undefined,
                                  }))
                                }
                                placeholder="Isi ringkas maks. 25 kata dari fakta artikel sumber..."
                                className="w-full p-2.5 rounded-lg border border-stone-300 dark:border-slate-700 bg-white dark:bg-[#121721] text-xs leading-relaxed"
                              />
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  {/* FINAL CLOSING SLIDE (SLIDE 5, OR SLIDE 3 IF SENSITIVE) */}
                  {closingSlide && (
                    <div className="rounded-xl border border-stone-200 dark:border-slate-800 bg-stone-50 dark:bg-[#0D1119] p-3.5 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-stone-900 dark:text-slate-100">
                          Slide {normalizedSlides.length} · Penutup (CTA ke /berita/slug)
                        </span>
                        <span className="text-[11px] text-stone-500 dark:text-slate-400">
                          Sumber: {closingSlide.sourceName || shortSource}
                        </span>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <input
                          type="text"
                          value={closingSlide.heading}
                          onChange={(e) =>
                            updateSlideAt(normalizedSlides.length - 1, (prev) => ({
                              ...prev,
                              heading: e.target.value,
                            }))
                          }
                          placeholder="Mau tahu lebih lengkap?"
                          className="h-9 px-3 rounded-lg border border-stone-300 dark:border-slate-700 bg-white dark:bg-[#121721] text-xs font-semibold"
                        />
                        <input
                          type="text"
                          value={closingSlide.sourceName || shortSource}
                          onChange={(e) =>
                            updateSlideAt(normalizedSlides.length - 1, (prev) => ({
                              ...prev,
                              sourceName: e.target.value,
                            }))
                          }
                          placeholder="Nama media sumber"
                          className="h-9 px-3 rounded-lg border border-stone-300 dark:border-slate-700 bg-white dark:bg-[#121721] text-xs"
                        />
                      </div>
                    </div>
                  )}
                </div>
              );
            })()}

            {/* Editable Compact Poll (Wajib di setiap kartu) */}
            <div className="space-y-3 pt-2 border-t border-stone-200 dark:border-slate-800">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="block text-xs font-semibold text-stone-700 dark:text-slate-300">
                    Poll Ringkas Kartu (Wajib · 1 baris maks. 8–10 kata, opsi 1–2 kata)
                  </span>
                  <p className="text-[11px] text-stone-500 dark:text-slate-400">
                    {article.isSensitive
                      ? 'Berita sensitif: gunakan "Apakah info ini membantu?" atau kuis fakta 2 pilihan.'
                      : 'Pertanyaan netral, tidak menggiring, dan tidak memihak secara politik.'}
                  </p>
                </div>

                {article.isSensitive ? (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        setArticle({
                          ...article,
                          poll: {
                            question: 'Apakah info ini membantu?',
                            format: 'chips',
                            kind: 'helpful',
                            options: [
                              { id: 'yes', label: 'Ya', initialVotes: 0 },
                              { id: 'no', label: 'Tidak', initialVotes: 0 },
                            ],
                          },
                        })
                      }
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border cursor-pointer ${
                        article.poll?.kind !== 'fact-quiz'
                          ? 'bg-amber-100 dark:bg-amber-950/50 border-amber-300 dark:border-amber-700 text-amber-900 dark:text-amber-200'
                          : 'border-stone-300 dark:border-slate-700 text-stone-600 dark:text-slate-400'
                      }`}
                    >
                      Info Membantu (Ya/Tidak)
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setArticle({
                          ...article,
                          poll: {
                            question: 'Sudah tahu informasi faktual ini sebelumnya?',
                            format: 'chips',
                            kind: 'fact-quiz',
                            options: [
                              { id: 'opt-a', label: 'Sudah tahu', initialVotes: 0 },
                              { id: 'opt-b', label: 'Baru tahu', initialVotes: 0 },
                            ],
                          },
                        })
                      }
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border cursor-pointer ${
                        article.poll?.kind === 'fact-quiz'
                          ? 'bg-amber-100 dark:bg-amber-950/50 border-amber-300 dark:border-amber-700 text-amber-900 dark:text-amber-200'
                          : 'border-stone-300 dark:border-slate-700 text-stone-600 dark:text-slate-400'
                      }`}
                    >
                      Quiz Fakta 2 Opsi
                    </button>
                  </div>
                ) : (
                  <div className="inline-flex items-center rounded-lg border border-stone-300 dark:border-slate-700 p-0.5 text-[11px]">
                    <button
                      type="button"
                      onClick={() =>
                        setArticle({
                          ...article,
                          poll: article.poll
                            ? { ...article.poll, format: 'chips', kind: 'opinion' }
                            : {
                                question: 'Bagaimana pandanganmu soal kabar ini?',
                                format: 'chips',
                                kind: 'opinion',
                                options: [
                                  { id: 'opt-a', label: 'Setuju', initialVotes: 0 },
                                  { id: 'opt-b', label: 'Ragu', initialVotes: 0 },
                                  { id: 'opt-c', label: 'Tidak', initialVotes: 0 },
                                ],
                              },
                        })
                      }
                      className={`px-2.5 py-1 rounded-md font-semibold cursor-pointer ${
                        article.poll?.format !== 'emoji'
                          ? 'bg-stone-900 dark:bg-slate-100 text-white dark:text-slate-900'
                          : 'text-stone-600 dark:text-slate-400'
                      }`}
                    >
                      Chip Pill
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const defaultEmojis = ['😟', '😐', '🙂', '😊', '🤩'];
                        const baseOpts = article.poll?.options?.length
                          ? article.poll.options
                          : [
                              { id: 'opt-a', label: 'Khawatir', initialVotes: 0 },
                              { id: 'opt-b', label: 'Biasa', initialVotes: 0 },
                              { id: 'opt-c', label: 'Tenang', initialVotes: 0 },
                            ];
                        setArticle({
                          ...article,
                          poll: {
                            question:
                              article.poll?.question || 'Apa perasaanmu soal kabar ini?',
                            format: 'emoji',
                            kind: 'opinion',
                            options: baseOpts.map((opt, idx) => ({
                              ...opt,
                              emoji: opt.emoji || defaultEmojis[idx] || '🙂',
                            })),
                          },
                        });
                      }}
                      className={`px-2.5 py-1 rounded-md font-semibold cursor-pointer ${
                        article.poll?.format === 'emoji'
                          ? 'bg-stone-900 dark:bg-slate-100 text-white dark:text-slate-900'
                          : 'text-stone-600 dark:text-slate-400'
                      }`}
                    >
                      Skala Emoji
                    </button>
                  </div>
                )}
              </div>

              {article.poll && (
                <>
                  <input
                    type="text"
                    value={article.poll.question}
                    onChange={(e) =>
                      setArticle({
                        ...article,
                        poll: article.poll ? { ...article.poll, question: e.target.value } : null,
                      })
                    }
                    placeholder="Pertanyaan poll singkat (maks. 8–10 kata)..."
                    className="w-full h-10 px-3 rounded-xl border border-stone-300 dark:border-slate-700 bg-white dark:bg-[#0D1119] text-xs font-medium"
                  />

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    {article.poll.options.map((opt, idx) => (
                      <div key={opt.id} className="flex items-center gap-1.5">
                        {article.poll?.format === 'emoji' && !article.isSensitive && (
                          <input
                            type="text"
                            value={opt.emoji ?? ''}
                            onChange={(e) => {
                              if (!article.poll) return;
                              const nextOpts = [...article.poll.options];
                              nextOpts[idx] = { ...nextOpts[idx], emoji: e.target.value };
                              setArticle({
                                ...article,
                                poll: { ...article.poll, options: nextOpts },
                              });
                            }}
                            aria-label={`Emoji opsi ${idx + 1}`}
                            className="w-10 h-9 text-center rounded-lg border border-stone-300 dark:border-slate-700 bg-white dark:bg-[#0D1119] text-sm shrink-0"
                          />
                        )}
                        <input
                          type="text"
                          value={opt.label}
                          onChange={(e) => {
                            if (!article.poll) return;
                            const nextOpts = [...article.poll.options];
                            nextOpts[idx] = { ...nextOpts[idx], label: e.target.value };
                            setArticle({
                              ...article,
                              poll: { ...article.poll, options: nextOpts },
                            });
                          }}
                          placeholder={`Opsi ${idx + 1} (1–2 kata)`}
                          className="flex-1 min-w-0 h-9 px-3 rounded-lg border border-stone-300 dark:border-slate-700 bg-white dark:bg-[#0D1119] text-xs"
                        />
                        {(article.poll?.options.length ?? 0) > 2 && (
                          <button
                            type="button"
                            onClick={() => {
                              if (!article.poll || article.poll.options.length <= 2) return;
                              setArticle({
                                ...article,
                                poll: {
                                  ...article.poll,
                                  options: article.poll.options.filter((_, i) => i !== idx),
                                },
                              });
                            }}
                            aria-label={`Hapus opsi ${idx + 1}`}
                            className="w-8 h-9 rounded-lg border border-stone-200 dark:border-slate-700 text-stone-500 hover:text-rose-600 flex items-center justify-center shrink-0 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>

                  {!article.isSensitive &&
                    article.poll.options.length < (article.poll.format === 'emoji' ? 5 : 3) && (
                      <button
                        type="button"
                        onClick={() => {
                          if (!article.poll) return;
                          const idx = article.poll.options.length;
                          const emojis = ['😟', '😐', '🙂', '😊', '🤩'];
                          setArticle({
                            ...article,
                            poll: {
                              ...article.poll,
                              options: [
                                ...article.poll.options,
                                {
                                  id: `opt-${String.fromCharCode(97 + idx)}`,
                                  label: `Opsi ${idx + 1}`,
                                  ...(article.poll.format === 'emoji'
                                    ? { emoji: emojis[idx] || '🙂' }
                                    : {}),
                                  initialVotes: 0,
                                },
                              ],
                            },
                          });
                        }}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-blue-700 dark:text-blue-400 hover:underline cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Tambah opsi</span>
                      </button>
                    )}
                </>
              )}
            </div>
          </section>
        </div>
      </div>

      {/* LIVE FEED CARD PREVIEW (Light & Dark Mode Toggle) */}
      {previewCardArticle && (
        <section className="rounded-2xl bg-white dark:bg-[#121721] border border-stone-200 dark:border-slate-800 p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-lg font-semibold text-stone-950 dark:text-slate-50">
                Pratinjau Kartu Feed Pembaca
              </h2>
              <p className="text-xs text-stone-500 dark:text-slate-400">
                Tampilan identik seperti yang akan dilihat pembaca di aplikasi Kurioz (termasuk link sumber asli wajib).
              </p>
            </div>

            <div className="inline-flex items-center p-1 rounded-lg bg-stone-100 dark:bg-slate-800 border border-stone-200 dark:border-slate-700">
              <button
                type="button"
                onClick={() => setPreviewDark(false)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium cursor-pointer ${
                  !previewDark
                    ? 'bg-white text-stone-950 shadow-xs'
                    : 'text-stone-600 dark:text-slate-400'
                }`}
              >
                <Sun className="w-3.5 h-3.5" />
                <span>Light Mode</span>
              </button>
              <button
                type="button"
                onClick={() => setPreviewDark(true)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium cursor-pointer ${
                  previewDark
                    ? 'bg-slate-900 text-white shadow-xs'
                    : 'text-stone-600 dark:text-slate-400'
                }`}
              >
                <Moon className="w-3.5 h-3.5" />
                <span>Dark Mode</span>
              </button>
            </div>
          </div>

          <div
            className={`rounded-2xl p-4 sm:p-8 flex justify-center border border-stone-200 dark:border-slate-800 ${
              previewDark ? 'dark bg-[#0A0D12]' : 'bg-[#FAFAFA]'
            }`}
          >
            <div className="w-full max-w-[520px]">
              <FeedCard
                article={previewCardArticle}
                bucket="minat"
                reasonText={`Sesuai minatmu · ${previewCardArticle.category}`}
                selectedTopicIds={previewCardArticle.tags?.slice(0, 2)}
                isLiked={false}
                isSaved={false}
                isRead={false}
                dataSaverMode={false}
                onToggleLike={() => {}}
                onToggleSave={() => {}}
                onOpenShare={() => {}}
                onLessInterested={() => {}}
                onReadFull={() => {}}
                onVotePoll={() => {}}
                onListenArticle={() => {}}
              />
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
