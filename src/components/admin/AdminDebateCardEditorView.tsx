import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Ban,
  BookOpen,
  Camera,
  Check,
  ExternalLink,
  ImageOff,
  Loader2,
  Lock,
  Plus,
  RefreshCw,
  Save,
  Send,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { adminApi } from '../../lib/adminApi';
import {
  DEFAULT_DEBATE_CATEGORIES,
  INDUSTRY_CATEGORIES,
  MAX_SLIDE_CHARS,
  MAX_SLIDE_POINTS,
  alignTeamSlidesToOptionOrder,
  auditCardFactualSources,
  buildSlidesFromResearch,
  checkSlideFits4x3At360px,
  checkTeamSlideOrderMatchesOptions,
  extractSourceNameAndYear,
  isHomepageOnlyUrl,
  isPlaceholderUrl,
  isTeamSlideType,
  sanitizeSafeHttpUrl,
  validateDebateCard,
  type BehaviorFollowUpQuestion,
  type CoverPhotoStatus,
  type DebateCardResearch,
  type DebateCardStatus,
  type DebateCarouselSlide,
  type DebatePollOption,
  type OptionArgumentItem,
  type ResearchFactItem,
} from '../../lib/pollDebateTypes';
import { DebatePollCard, type PublicDebateFeedCard } from '../paham/DebatePollCard';
import type { AdminDebateCardListItem } from './AdminDebateCardsListView';

interface AdminDebateCardEditorViewProps {
  editingCard: AdminDebateCardListItem | null;
  allCards?: AdminDebateCardListItem[];
  categories: string[];
  onSaved: () => Promise<void>;
  onCancel: () => void;
}

const OPTION_LETTERS = ['A', 'B', 'C', 'D'];

function countWords(text: string): number {
  return text.trim().split(/\s+/).filter(Boolean).length;
}

function createEmptyResearch(options: DebatePollOption[]): DebateCardResearch {
  return {
    fakta: [],
    pemicuTerkini: '',
    argumenPerOpsi: options.map((o) => ({
      optionId: o.id,
      teamName: '',
      alasan: ['', ''],
    })),
    takeaway: [''],
    researchedAt: null,
  };
}

export function AdminDebateCardEditorView({
  editingCard,
  allCards = [],
  categories,
  onSaved,
  onCancel,
}: AdminDebateCardEditorViewProps) {
  const catOptions = categories.length > 0 ? categories : [...DEFAULT_DEBATE_CATEGORIES];
  const isLocked = Boolean(editingCard && editingCard.totalVotes > 0);

  const initialOptions: DebatePollOption[] =
    editingCard?.options?.length && editingCard.options.length >= 2
      ? editingCard.options
      : [
          { id: 'A', label: '' },
          { id: 'B', label: '' },
        ];

  const [title, setTitle] = useState(editingCard?.title ?? '');
  const [category, setCategory] = useState(editingCard?.category ?? catOptions[0]);
  const [narrative, setNarrative] = useState(
    editingCard?.narrative || editingCard?.context || ''
  );
  const [question, setQuestion] = useState(editingCard?.question ?? '');
  const [options, setOptions] = useState<DebatePollOption[]>(initialOptions);
  const [isScale, setIsScale] = useState(Boolean(editingCard?.isScale));

  const [research, setResearch] = useState<DebateCardResearch>(
    editingCard?.research ?? createEmptyResearch(initialOptions)
  );
  const [generationError, setGenerationError] = useState<string | null>(
    editingCard?.generationError ?? null
  );

  const [coverImageUrl, setCoverImageUrl] = useState<string | null>(
    editingCard?.coverImageUrl ?? null
  );
  const [coverImagePrompt, setCoverImagePrompt] = useState<string>(
    editingCard?.coverImagePrompt ?? ''
  );
  const [coverIsAiGenerated, setCoverIsAiGenerated] = useState<boolean>(
    editingCard?.coverIsAiGenerated ?? true
  );
  const [coverPhotoStatus, setCoverPhotoStatus] = useState<CoverPhotoStatus>(
    editingCard?.coverPhotoStatus ?? (editingCard?.coverImageUrl ? 'ready' : 'missing')
  );
  const [coverPhotoError, setCoverPhotoError] = useState<string | null>(
    editingCard?.coverPhotoError ?? null
  );
  const [photoVariations, setPhotoVariations] = useState<Array<{ url: string; prompt: string }>>(
    []
  );
  const [photoAdminNote, setPhotoAdminNote] = useState('');

  // NEVER auto-seed with fake template slides
  const [slides, setSlides] = useState<DebateCarouselSlide[]>(
    editingCard?.slides?.length ? editingCard.slides : []
  );

  // Internal fields (NEVER shown to public users!)
  const [jenisKartu, setJenisKartu] = useState<'RINGAN' | 'INSIGHT'>(
    editingCard?.jenisKartu ?? 'RINGAN'
  );
  const [kategoriIndustri, setKategoriIndustri] = useState<string>(
    editingCard?.kategoriIndustri ?? 'Lainnya'
  );
  const [tujuanInsight, setTujuanInsight] = useState<string>(editingCard?.tujuanInsight ?? '');

  // Optional sponsor, sensitive topic flag, editorial fact-check sign-off & attitude-behavior paired card
  const [isSponsored, setIsSponsored] = useState<boolean>(Boolean(editingCard?.isSponsored));
  const [sponsorName, setSponsorName] = useState<string>(editingCard?.sponsorName ?? '');
  const [isSensitive, setIsSensitive] = useState<boolean>(Boolean(editingCard?.isSensitive));
  const [pairedCardId, setPairedCardId] = useState<string>(editingCard?.pairedCardId ?? '');
  const [factCheckApproved, setFactCheckApproved] = useState<boolean>(
    Boolean(editingCard?.factCheckApproved)
  );

  // Behavior Follow-up
  const [enableBehavior, setEnableBehavior] = useState<boolean>(
    Boolean(editingCard?.pertanyaanPerilakuTerkait)
  );
  const [behaviorQuestion, setBehaviorQuestion] = useState<string>(
    editingCard?.pertanyaanPerilakuTerkait?.question ?? ''
  );
  const [behaviorTiming, setBehaviorTiming] = useState<'immediate' | 'different_day'>(
    editingCard?.pertanyaanPerilakuTerkait?.timing ?? 'immediate'
  );
  const [behaviorOptions, setBehaviorOptions] = useState<DebatePollOption[]>(
    editingCard?.pertanyaanPerilakuTerkait?.options?.length
      ? editingCard.pertanyaanPerilakuTerkait.options
      : [
          { id: 'A', label: '' },
          { id: 'B', label: '' },
        ]
  );

  const [scheduledAt, setScheduledAt] = useState<string>(
    editingCard?.scheduledAt ? editingCard.scheduledAt.slice(0, 16) : ''
  );

  const [aiLoading, setAiLoading] = useState(false);
  const [photoLoading, setPhotoLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null
  );

  const behaviorPayload: BehaviorFollowUpQuestion | null = useMemo(() => {
    if (!enableBehavior || !behaviorQuestion.trim()) return null;
    const validOpts = behaviorOptions.filter((o) => o.label.trim());
    if (validOpts.length < 2) return null;
    return {
      question: behaviorQuestion.trim(),
      options: validOpts,
      timing: behaviorTiming,
    };
  }, [behaviorOptions, behaviorQuestion, behaviorTiming, enableBehavior]);

  const cleanedResearch = useMemo<DebateCardResearch>(() => {
    return {
      fakta: research.fakta
        .filter((f) => Boolean(f.teks.trim() || f.sumber.trim()))
        .map((f) => {
          const { nama, tahun } = extractSourceNameAndYear(f.sumber.trim(), f.tahun?.trim());
          return {
            teks: f.teks.trim(),
            sumber: nama,
            tahun,
            url: sanitizeSafeHttpUrl(f.url),
          };
        }),
      pemicuTerkini: research.pemicuTerkini.trim(),
      argumenPerOpsi: research.argumenPerOpsi.map((a) => ({
        optionId: a.optionId,
        teamName: a.teamName.trim(),
        alasan: a.alasan.map((x) => x.trim()).filter(Boolean),
      })),
      takeaway: research.takeaway.map((t) => t.trim()).filter(Boolean),
      researchedAt: research.researchedAt ?? null,
    };
  }, [research]);

  const sourcedFactsCount = useMemo(
    () => cleanedResearch.fakta.filter((f) => Boolean(f.teks && f.sumber)).length,
    [cleanedResearch.fakta]
  );

  // Keep Slide 1 heading synced with title if slides exist
  const syncedSlides = useMemo(() => {
    if (!slides.length) return [];
    return slides.map((s, idx) =>
      idx === 0 && s.type === 'cover' ? { ...s, heading: title.trim() } : s
    );
  }, [slides, title]);

  const isNewPublish = !editingCard || editingCard.status !== 'published';

  const sourceAudit = useMemo(
    () =>
      auditCardFactualSources({
        title,
        narrative,
        context: narrative,
        coverImageUrl,
        slides: syncedSlides,
        research: cleanedResearch,
      }),
    [cleanedResearch, coverImageUrl, narrative, syncedSlides, title]
  );

  // Strict real-time publish validation (Blockers + Warnings)
  const publishValidation = useMemo(
    () =>
      validateDebateCard({
        title,
        context: narrative,
        narrative,
        question,
        options,
        slides: syncedSlides,
        research: cleanedResearch,
        coverImageUrl,
        jenisKartu,
        tujuanInsight,
        pertanyaanPerilakuTerkait: behaviorPayload,
        factCheckApproved,
        isNewPublish,
        targetStatus: 'published',
      }),
    [
      behaviorPayload,
      cleanedResearch,
      coverImageUrl,
      factCheckApproved,
      isNewPublish,
      jenisKartu,
      narrative,
      options,
      question,
      syncedSlides,
      title,
      tujuanInsight,
    ]
  );

  const draftValidation = useMemo(
    () =>
      validateDebateCard({
        title,
        context: narrative,
        narrative,
        question,
        options,
        slides: syncedSlides,
        research: cleanedResearch,
        coverImageUrl,
        jenisKartu,
        tujuanInsight,
        pertanyaanPerilakuTerkait: behaviorPayload,
        targetStatus: 'draft',
      }),
    [
      behaviorPayload,
      cleanedResearch,
      coverImageUrl,
      jenisKartu,
      narrative,
      options,
      question,
      syncedSlides,
      title,
      tujuanInsight,
    ]
  );

  const validFilledOptions = useMemo(
    () => options.filter((o) => o.label.trim().length > 0),
    [options]
  );

  const canRenderLivePreview = Boolean(
    title.trim() && question.trim() && validFilledOptions.length >= 2
  );

  // Live 390px Mobile Preview Card (NO fake template fallback text!)
  const previewCard = useMemo<PublicDebateFeedCard | null>(() => {
    if (!canRenderLivePreview) return null;
    const sources = cleanedResearch.fakta
      .filter((f) => Boolean(f.teks && f.sumber))
      .map((f) => {
        const { nama, tahun } = extractSourceNameAndYear(f.sumber, f.tahun);
        return {
          teks: f.teks,
          sumber: tahun ? `${nama}, ${tahun}` : nama,
          nama,
          tahun,
          url: f.url,
        };
      });
    const firstTakeaway =
      cleanedResearch.takeaway[0] ||
      syncedSlides.find((s) => s.type === 'takeaway' || s.type === 'often_forgotten')?.points?.[0] ||
      null;

    return {
      id: editingCard?.id || 'preview',
      slug: 'preview',
      category,
      title: title.trim(),
      context: narrative.trim(),
      narrative: narrative.trim(),
      question: question.trim(),
      options: validFilledOptions,
      isScale,
      coverImageUrl,
      coverNeedsPhoto: !coverImageUrl,
      coverIsAiGenerated,
      slides: syncedSlides,
      takeawayOneLiner: firstTakeaway,
      sources,
      isSponsored: Boolean(isSponsored && sponsorName.trim()),
      sponsorName: isSponsored ? sponsorName.trim() : null,
      isSensitive,
      commentCount: 0,
      isPollOfTheDay: Boolean(editingCard?.isPollOfTheDay),
      totalVotes: editingCard?.totalVotes ?? 0,
      publishedAt: new Date().toISOString(),
      voteSummary: {
        totalVotes: editingCard?.totalVotes ?? 0,
        showPercentages: false,
        isProvisionalResult: true,
        underTenMessage: null,
        optionCounts: {},
        optionPercentages: {},
        topOptionIds: [],
        isTie: false,
        isClosed: false,
        userChoice: null,
        votedAt: null,
        undoUsed: false,
        locked: false,
        segmentHighlight: null,
        behaviorFollowUp: null,
        userBehaviorChoice: null,
      },
    };
  }, [
    canRenderLivePreview,
    category,
    cleanedResearch.fakta,
    cleanedResearch.takeaway,
    coverImageUrl,
    coverIsAiGenerated,
    editingCard?.id,
    editingCard?.isPollOfTheDay,
    editingCard?.totalVotes,
    isScale,
    isSensitive,
    isSponsored,
    narrative,
    question,
    sponsorName,
    syncedSlides,
    title,
    validFilledOptions,
  ]);

  const handleRebuildSlidesFromResearch = () => {
    const built = buildSlidesFromResearch({
      title: title.trim(),
      narrative: narrative.trim(),
      research: cleanedResearch,
      options: validFilledOptions,
    });
    setSlides(built);
    setStatusMessage({
      type: 'ok',
      text: `${built.length} slide carousel berhasil disinkronkan dari hasil riset.`,
    });
  };

  const handleBantuAi = async () => {
    const seedTopic = title.trim() || question.trim();
    if (!seedTopic) {
      setStatusMessage({
        type: 'err',
        text: 'Tulis minimal judul topik atau pertanyaan singkat sebelum klik "Bantu AI".',
      });
      return;
    }
    setAiLoading(true);
    setStatusMessage(null);
    setGenerationError(null);
    try {
      const filledOpts = options.filter((o) => o.label.trim());
      const res = await adminApi.generateDebateAiDraft({
        topic: seedTopic,
        category,
        jenisKartu,
        kategoriIndustri,
        tujuanInsight,
        existingContext: narrative.trim() || undefined,
        existingQuestion: question.trim() || undefined,
        existingOptions: filledOpts.length >= 2 ? filledOpts : undefined,
        generateCover: true,
        photoCount: 2,
      });

      const d = res.draft;
      setTitle(d.title || title);
      if (d.category) setCategory(d.category);
      setNarrative(d.narrative || d.context || narrative);
      if (!isLocked) {
        setQuestion(d.question || question);
        if (d.options?.length >= 2) setOptions(d.options);
      }
      setIsScale(Boolean(d.isScale));
      setResearch(d.research);
      setSlides(d.slides);
      if (d.kategoriIndustri) setKategoriIndustri(d.kategoriIndustri);
      if (d.tujuanInsight && !tujuanInsight) setTujuanInsight(d.tujuanInsight);
      if (d.behaviorFollowUp && jenisKartu === 'INSIGHT') {
        setEnableBehavior(true);
        setBehaviorQuestion(d.behaviorFollowUp.question);
        setBehaviorOptions(d.behaviorFollowUp.options);
        setBehaviorTiming(d.behaviorFollowUp.timing);
      }

      if (res.coverVariations && res.coverVariations.length > 0) {
        setPhotoVariations(res.coverVariations);
        setCoverImageUrl(res.coverVariations[0].url);
        setCoverImagePrompt(res.coverVariations[0].prompt);
        setCoverIsAiGenerated(true);
        setCoverPhotoStatus('ready');
        setCoverPhotoError(null);
      } else {
        setCoverPhotoStatus(res.coverPhotoStatus || 'failed');
        setCoverPhotoError(res.coverError || 'Foto cover gagal dibuat.');
      }

      const factNum = d.research?.fakta?.length ?? 0;
      setStatusMessage({
        type: res.coverError ? 'err' : 'ok',
        text: res.coverError
          ? `Riset selesai (${factNum} fakta, ${d.slides.length} slide), tetapi foto AI gagal: ${res.coverError}`
          : `Riset Google Search selesai (${factNum} fakta bersumber, ${d.slides.length} slide carousel, & ${res.coverVariations.length} variasi foto AI). Silakan review sebelum terbit.`,
      });
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'AI gagal menyusun konten. Silakan coba lagi beberapa saat lagi.';
      setGenerationError(msg);
      setStatusMessage({ type: 'err', text: msg });
    } finally {
      setAiLoading(false);
    }
  };

  const handleGeneratePhotos = async () => {
    const seedTopic = title.trim() || question.trim();
    if (!seedTopic) {
      setStatusMessage({ type: 'err', text: 'Isi judul topik dulu sebelum generate foto.' });
      return;
    }
    setPhotoLoading(true);
    setStatusMessage(null);
    try {
      const res = await adminApi.generateDebateCoverPhoto({
        topic: seedTopic,
        category,
        adminNote: photoAdminNote.trim() || undefined,
        count: 2,
      });
      if (res.status === 'ready' && res.variations.length > 0) {
        setPhotoVariations(res.variations);
        setCoverImageUrl(res.variations[0].url);
        setCoverImagePrompt(res.variations[0].prompt);
        setCoverIsAiGenerated(true);
        setCoverPhotoStatus('ready');
        setCoverPhotoError(null);
        setStatusMessage({
          type: 'ok',
          text: `${res.variations.length} variasi foto AI selesai dibuat (WebP 1080×1080). Pilih yang paling pas!`,
        });
      } else {
        setCoverPhotoStatus('failed');
        setCoverPhotoError(res.error || 'Foto cover gagal dibuat.');
        setStatusMessage({
          type: 'err',
          text: res.error || 'Foto cover gagal dibuat. Coba klik "Generate ulang" lagi.',
        });
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal generate foto AI.';
      setCoverPhotoStatus('failed');
      setCoverPhotoError(msg);
      setStatusMessage({ type: 'err', text: msg });
    } finally {
      setPhotoLoading(false);
    }
  };

  const handleUploadPhoto = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      setStatusMessage({ type: 'err', text: 'Ukuran foto maksimal 5 MB.' });
      return;
    }
    const reader = new FileReader();
    reader.onload = async () => {
      if (typeof reader.result !== 'string') return;
      setPhotoLoading(true);
      try {
        const res = await adminApi.uploadDebateCoverPhoto(reader.result, title || 'upload');
        setCoverImageUrl(res.url);
        setCoverIsAiGenerated(false);
        setCoverPhotoStatus('ready');
        setCoverPhotoError(null);
        setStatusMessage({
          type: 'ok',
          text: 'Foto berlisensi berhasil diunggah & dikompresi WebP.',
        });
      } catch (err) {
        setStatusMessage({
          type: 'err',
          text: err instanceof Error ? err.message : 'Gagal mengunggah foto.',
        });
      } finally {
        setPhotoLoading(false);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSave = async (targetStatus: DebateCardStatus) => {
    if (targetStatus === 'published' || targetStatus === 'scheduled') {
      if (publishValidation.blockers.length > 0) {
        setStatusMessage({ type: 'err', text: publishValidation.blockers[0].message });
        return;
      }
      if (targetStatus === 'scheduled' && !scheduledAt) {
        setStatusMessage({
          type: 'err',
          text: 'Pilih tanggal & jam jadwal terbit terlebih dahulu.',
        });
        return;
      }
    } else if (targetStatus === 'draft' && draftValidation.blockers.length > 0) {
      setStatusMessage({ type: 'err', text: draftValidation.blockers[0].message });
      return;
    }

    setSaving(true);
    setStatusMessage(null);
    try {
      const payload = {
        title: title.trim(),
        category,
        context: narrative.trim(),
        narrative: narrative.trim(),
        question: question.trim(),
        options: options.filter((o) => o.label.trim()),
        isScale,
        research: cleanedResearch,
        generationError: targetStatus === 'failed' ? generationError || 'Gagal dibuat oleh AI.' : null,
        coverImageUrl,
        coverImagePrompt: coverImagePrompt || null,
        coverPhotoStatus: coverImageUrl ? 'ready' : coverPhotoStatus,
        coverPhotoError: coverImageUrl ? null : coverPhotoError,
        coverIsAiGenerated,
        slides: syncedSlides,
        isSponsored,
        sponsorName: isSponsored ? sponsorName.trim() : null,
        isSensitive,
        factCheckApproved,
        status: targetStatus,
        scheduledAt:
          targetStatus === 'scheduled' ? new Date(scheduledAt).toISOString() : null,
        tujuanInsight: tujuanInsight.trim(),
        jenisKartu,
        kategoriIndustri,
        pairedCardId: pairedCardId || null,
        pertanyaanPerilakuTerkait: behaviorPayload,
      };

      if (editingCard) {
        await adminApi.updateDebateCard(editingCard.id, payload);
      } else {
        await adminApi.createDebateCard(payload);
      }
      await onSaved();
    } catch (err) {
      setStatusMessage({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal menyimpan kartu.',
      });
    } finally {
      setSaving(false);
    }
  };

  const updateSlideField = (idx: number, patch: Partial<DebateCarouselSlide>) => {
    setSlides((prev) => prev.map((s, i) => (i === idx ? { ...s, ...patch } : s)));
  };

  const updateFact = (idx: number, patch: Partial<ResearchFactItem>) => {
    setResearch((prev) => ({
      ...prev,
      fakta: prev.fakta.map((f, i) => (i === idx ? { ...f, ...patch } : f)),
    }));
  };

  const addFact = () => {
    setResearch((prev) => ({
      ...prev,
      fakta: [...prev.fakta, { teks: '', sumber: '', tahun: '', url: '' }],
    }));
  };

  const removeFact = (idx: number) => {
    setResearch((prev) => ({
      ...prev,
      fakta: prev.fakta.filter((_, i) => i !== idx),
    }));
  };

  const updateArgumen = (idx: number, patch: Partial<OptionArgumentItem>) => {
    setResearch((prev) => ({
      ...prev,
      argumenPerOpsi: prev.argumenPerOpsi.map((a, i) => (i === idx ? { ...a, ...patch } : a)),
    }));
  };

  const syncArgumenOptions = () => {
    setResearch((prev) => {
      const existingMap = new Map(prev.argumenPerOpsi.map((a) => [a.optionId, a]));
      return {
        ...prev,
        argumenPerOpsi: options
          .filter((o) => o.label.trim())
          .map(
            (o) =>
              existingMap.get(o.id) || {
                optionId: o.id,
                teamName: '',
                alasan: ['', ''],
              }
          ),
      };
    });
  };

  const narrativeWords = countWords(narrative);

  return (
    <div className="space-y-5">
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onCancel}
            className="p-2 rounded-xl border border-stone-200 dark:border-slate-700 hover:bg-stone-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div>
            <h1 className="text-xl font-bold text-stone-950 dark:text-white">
              {editingCard ? `Review & Edit Kartu: ${editingCard.title}` : 'Buat Kartu Polling Baru'}
            </h1>
            <p className="text-xs text-stone-500 dark:text-slate-400">
              Riset Google Search 1x per kartu · Zero template · Pratinjau langsung HP (390px).
            </p>
          </div>
        </div>

        <button
          type="button"
          disabled={aiLoading}
          onClick={() => void handleBantuAi()}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#FFC83B] hover:brightness-95 text-[#1A1226] text-xs font-bold shadow-xs cursor-pointer min-h-[42px] disabled:opacity-60"
        >
          {aiLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
          <span>
            {aiLoading
              ? 'AI sedang riset Google Search & membuat foto...'
              : 'Bantu AI (Riset Google Search + Slide + Foto)'}
          </span>
        </button>
      </div>

      {isLocked && (
        <div className="rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-300 dark:border-amber-800 px-4 py-3 text-xs font-semibold text-amber-900 dark:text-amber-200 flex items-center gap-2">
          <Lock className="w-4 h-4 shrink-0" />
          <span>
            Kartu ini sudah memiliki {editingCard?.totalVotes} suara. Pertanyaan &amp; opsi jawaban
            dikunci otomatis demi konsistensi data.
          </span>
        </div>
      )}

      {/* Generation Error Banner with explicit Coba Lagi + Simpan Gagal Dibuat (Bagian A) */}
      {generationError && (
        <div className="rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-300 dark:border-rose-800 px-4 py-3.5 space-y-2.5">
          <div className="flex items-start gap-2 text-xs font-bold text-rose-800 dark:text-rose-200">
            <Ban className="w-4 h-4 shrink-0 mt-0.5" />
            <div>
              <p>AI gagal menghasilkan konten. Kartu tidak akan diterbitkan otomatis.</p>
              <p className="font-normal mt-0.5 text-rose-700 dark:text-rose-300">{generationError}</p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 pl-6">
            <button
              type="button"
              disabled={aiLoading}
              onClick={() => void handleBantuAi()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Coba lagi</span>
            </button>
            {title.trim() && (
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleSave('failed')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-rose-300 dark:border-rose-700 text-rose-800 dark:text-rose-200 text-xs font-semibold hover:bg-rose-100 dark:hover:bg-rose-900/40 cursor-pointer"
              >
                <span>Simpan sebagai &ldquo;Gagal dibuat&rdquo;</span>
              </button>
            )}
          </div>
        </div>
      )}

      {statusMessage && !generationError && (
        <div
          className={`rounded-xl px-4 py-3 text-xs font-semibold border ${
            statusMessage.type === 'ok'
              ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
              : 'bg-rose-50 dark:bg-rose-950/30 border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200'
          }`}
        >
          {statusMessage.text}
        </div>
      )}

      {/* Split Layout: Form Left + Live 390px Mobile Preview Right */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <div className="xl:col-span-7 space-y-5">
          {/* Real-Time Anti-Template & Publish Validation Panel */}
          {(publishValidation.blockers.length > 0 || publishValidation.warnings.length > 0) && (
            <div className="rounded-2xl bg-white dark:bg-[#121721] border border-stone-200 dark:border-slate-800 p-4 space-y-2">
              <p className="text-[11px] font-bold uppercase tracking-wider text-stone-500">
                Pemeriksaan Kualitas Sebelum Terbit
              </p>
              {publishValidation.blockers.map((b, idx) => (
                <div
                  key={`b-${idx}`}
                  className="flex items-start gap-2 text-xs font-bold text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/40 px-3 py-2 rounded-xl"
                >
                  <Ban className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>BLOKIR: {b.message}</span>
                </div>
              ))}
              {publishValidation.warnings.map((w, idx) => (
                <div
                  key={`w-${idx}`}
                  className="flex items-start gap-2 text-xs font-medium text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/30 px-3 py-2 rounded-xl"
                >
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>Peringatan: {w.message}</span>
                </div>
              ))}
            </div>
          )}

          {/* 1. Core Card Fields + Narasi Singkat di Kartu */}
          <div className="rounded-2xl bg-white dark:bg-[#121721] border border-stone-200 dark:border-slate-800 p-5 space-y-4">
            <h2 className="text-sm font-bold text-stone-950 dark:text-white">
              1. Konten Utama &amp; Narasi Kartu
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold mb-1">
                  Judul Topik (maks. 8 kata)
                </label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Misal: Kenaikan tarif parkir bandara"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-stone-200 dark:border-slate-700 bg-stone-50 dark:bg-slate-900 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">Kategori</label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-stone-200 dark:border-slate-700 bg-stone-50 dark:bg-slate-900 text-sm"
                >
                  {catOptions.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-semibold">
                  Narasi singkat di kartu (2–3 kalimat, maks. 45 kata, tampil langsung tanpa geser)
                </label>
                <span
                  className={`text-[11px] font-bold tabular-nums ${
                    narrativeWords > 45 ? 'text-rose-600' : 'text-stone-400'
                  }`}
                >
                  {narrativeWords} / 45 kata
                </span>
              </div>
              <textarea
                rows={3}
                value={narrative}
                onChange={(e) => setNarrative(e.target.value)}
                placeholder="Gabungkan konteks pertanyaan dengan pemicu terkini atau fakta paling menarik agar pembaca langsung paham sebelum menggeser carousel..."
                className="w-full px-3.5 py-2.5 rounded-xl border border-stone-200 dark:border-slate-700 bg-stone-50 dark:bg-slate-900 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">
                Pertanyaan Polling (maks. 15 kata) {isLocked && '(Terkunci)'}
              </label>
              <input
                type="text"
                disabled={isLocked}
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                placeholder="Tulis pertanyaan netral tanpa mengarahkan jawaban..."
                className="w-full px-3.5 py-2.5 rounded-xl border border-stone-200 dark:border-slate-700 bg-stone-50 dark:bg-slate-900 text-sm disabled:opacity-60"
              />
            </div>

            {/* 2–4 Options */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-xs font-semibold">
                  Opsi Jawaban (2–4 opsi, maks. 40 karakter) {isLocked && '(Terkunci)'}
                </label>
                {!isLocked && options.length < 4 && (
                  <button
                    type="button"
                    onClick={() =>
                      setOptions((prev) => [
                        ...prev,
                        { id: OPTION_LETTERS[prev.length] || `O${prev.length + 1}`, label: '' },
                      ])
                    }
                    className="inline-flex items-center gap-1 text-xs font-bold text-[#5B45C4] dark:text-[#C8B6FF] cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Tambah opsi</span>
                  </button>
                )}
              </div>

              {options.map((opt, idx) => (
                <div key={opt.id} className="flex items-center gap-2">
                  <span className="w-7 h-7 rounded-lg bg-stone-200 dark:bg-slate-800 flex items-center justify-center text-xs font-bold shrink-0">
                    {opt.id}
                  </span>
                  <input
                    type="text"
                    disabled={isLocked}
                    maxLength={45}
                    value={opt.label}
                    onChange={(e) =>
                      setOptions((prev) =>
                        prev.map((o, i) => (i === idx ? { ...o, label: e.target.value } : o))
                      )
                    }
                    placeholder={`Pilihan jawaban ${opt.id} (maks. 40 karakter)`}
                    className="flex-1 px-3 py-2 rounded-xl border border-stone-200 dark:border-slate-700 bg-stone-50 dark:bg-slate-900 text-xs disabled:opacity-60"
                  />
                  <span className="text-[10px] tabular-nums text-stone-400 w-9 text-right">
                    {opt.label.length}/40
                  </span>
                  {!isLocked && options.length > 2 && (
                    <button
                      type="button"
                      onClick={() => setOptions((prev) => prev.filter((_, i) => i !== idx))}
                      className="p-1.5 text-rose-500 hover:bg-rose-50 rounded-lg cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              ))}

              <label className="inline-flex items-center gap-2 text-xs text-stone-600 dark:text-slate-300 pt-1 cursor-pointer">
                <input
                  type="checkbox"
                  checked={isScale}
                  onChange={(e) => setIsScale(e.target.checked)}
                />
                <span>
                  Urutan skala/rentang (jangan diacak per user, misal usia, nominal, persentase)
                </span>
              </label>
            </div>
          </div>

          {/* 2. Bagian B & G: Review & Edit Hasil Riset Google Search */}
          <div className="rounded-2xl bg-white dark:bg-[#121721] border border-stone-200 dark:border-slate-800 p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <BookOpen className="w-4 h-4 text-[#5B45C4] dark:text-[#C8B6FF]" />
                <h2 className="text-sm font-bold text-stone-950 dark:text-white">
                  2. Hasil Riset &amp; Sumber (Dapat Diedit Sebelum Terbit)
                </h2>
              </div>

              {sourcedFactsCount === 0 ? (
                <span
                  className={`px-2.5 py-1 rounded-full text-[11px] font-bold ${
                    jenisKartu === 'INSIGHT'
                      ? 'bg-rose-100 text-rose-800 dark:bg-rose-900/40 dark:text-rose-300'
                      : 'bg-stone-100 text-stone-700 dark:bg-slate-800 dark:text-slate-300'
                  }`}
                >
                  Tanpa data {jenisKartu === 'INSIGHT' ? '(Wajib ≥1 untuk INSIGHT)' : '(Boleh untuk RINGAN)'}
                </span>
              ) : (
                <span className="px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300 text-[11px] font-bold">
                  {sourcedFactsCount} fakta bersumber
                </span>
              )}
            </div>

            {/* Pemicu Terkini */}
            <div>
              <label className="block text-xs font-semibold mb-1">
                Pemicu terkini (1 kalimat kenapa ramai sekarang, boleh kosong untuk topik evergreen)
              </label>
              <input
                type="text"
                value={research.pemicuTerkini}
                onChange={(e) =>
                  setResearch((prev) => ({ ...prev, pemicuTerkini: e.target.value }))
                }
                placeholder="Misal: Beberapa bandara besar menyesuaikan tarif parkir inap awal tahun ini..."
                className="w-full px-3.5 py-2 rounded-xl border border-stone-200 dark:border-slate-700 bg-stone-50 dark:bg-slate-900 text-xs"
              />
            </div>

            {/* Fakta & Sumber */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <label className="text-xs font-semibold">
                  Fakta / Data Bersumber (2–4 poin, angka wajib punya sumber kredibel)
                </label>
                <button
                  type="button"
                  onClick={addFact}
                  className="inline-flex items-center gap-1 text-xs font-bold text-[#5B45C4] dark:text-[#C8B6FF] cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Tambah fakta</span>
                </button>
              </div>

              {research.fakta.length === 0 && (
                <p className="text-xs text-stone-500 dark:text-slate-400 italic bg-stone-50 dark:bg-slate-900/50 rounded-xl px-3.5 py-2.5">
                  Belum ada fakta riset. Klik <strong>Bantu AI</strong> di atas untuk riset otomatis lewat Google Search, atau tambah sumber manual.
                </p>
              )}

              {research.fakta.map((fact, idx) => (
                <div
                  key={idx}
                  className="rounded-xl border border-stone-200 dark:border-slate-700 p-3 space-y-2 bg-stone-50/70 dark:bg-slate-900/50"
                >
                  <div className="flex items-start gap-2">
                    <textarea
                      rows={2}
                      value={fact.teks}
                      onChange={(e) => updateFact(idx, { teks: e.target.value })}
                      placeholder="Ringkasan fakta/data spesifik dari sumber..."
                      className="flex-1 px-3 py-1.5 rounded-lg border border-stone-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => removeFact(idx)}
                      className="p-1.5 text-rose-500 hover:bg-rose-50 rounded-lg cursor-pointer"
                      title="Hapus fakta"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                    <input
                      type="text"
                      value={fact.sumber}
                      onChange={(e) => updateFact(idx, { sumber: e.target.value })}
                      placeholder='Nama lembaga/media (mis. "BPS", "Snapcart")'
                      className="sm:col-span-5 px-3 py-1.5 rounded-lg border border-stone-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                    />
                    <input
                      type="text"
                      value={fact.tahun || ''}
                      onChange={(e) => updateFact(idx, { tahun: e.target.value.slice(0, 10) })}
                      placeholder="Tahun (2025)"
                      className="sm:col-span-2 px-3 py-1.5 rounded-lg border border-stone-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                    />
                      <div className="sm:col-span-5 flex items-center gap-1.5">
                        <input
                          type="url"
                          value={fact.url}
                          onChange={(e) => updateFact(idx, { url: e.target.value })}
                          placeholder="https://... (tautan artikel/laporan spesifik)"
                          className={`flex-1 px-3 py-1.5 rounded-lg border bg-white dark:bg-slate-900 text-xs ${
                            isPlaceholderUrl(fact.url) || isHomepageOnlyUrl(fact.url)
                              ? 'border-amber-400 dark:border-amber-600'
                              : 'border-stone-200 dark:border-slate-700'
                          }`}
                        />
                        {sanitizeSafeHttpUrl(fact.url) && (
                          <a
                            href={sanitizeSafeHttpUrl(fact.url)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="p-1.5 rounded-lg text-[#5B45C4] dark:text-[#C8B6FF] hover:bg-stone-200/60 dark:hover:bg-slate-800"
                            title="Buka tautan sumber"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                          </a>
                        )}
                      </div>
                    </div>
                    {isPlaceholderUrl(fact.url) && (
                      <p className="text-[11px] font-semibold text-rose-600 dark:text-rose-400">
                        Tautan contoh tidak boleh dipakai. Ganti dengan halaman sumber asli.
                      </p>
                    )}
                    {!isPlaceholderUrl(fact.url) && isHomepageOnlyUrl(fact.url) && (
                      <p className="text-[11px] font-semibold text-amber-700 dark:text-amber-300">
                        Tautan masih menuju halaman depan situs. Gunakan URL artikel atau laporan spesifik.
                      </p>
                    )}
                  </div>
                ))}

              {sourceAudit.hasFactualClaims && (
                <div className="rounded-xl border border-violet-200 dark:border-violet-800/70 bg-violet-50/70 dark:bg-violet-950/25 p-3 space-y-1.5">
                  <label className="inline-flex items-start gap-2.5 text-xs font-semibold text-stone-900 dark:text-slate-100 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={factCheckApproved}
                      onChange={(e) => setFactCheckApproved(e.target.checked)}
                      className="mt-0.5"
                    />
                    <span>
                      Fakta dan tautan sumber sudah diverifikasi oleh editor (wajib dicentang untuk kartu baru yang memuat klaim fakta atau angka)
                    </span>
                  </label>
                  <p className="text-[11px] text-stone-500 dark:text-slate-400 pl-6">
                    Pastikan setiap tautan mengarah ke halaman laporan/artikel yang tepat, bukan sekadar halaman depan situs.
                  </p>
                </div>
              )}
            </div>

            {/* Argumen Nyata per Opsi */}
            <div className="space-y-2.5 pt-2 border-t border-stone-100 dark:border-slate-800">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="text-xs font-semibold">
                  Argumen Nyata per Opsi (Nama tim deskriptif &ldquo;Tim ...&rdquo; + 2–3 alasan nyata)
                </label>
                <button
                  type="button"
                  onClick={syncArgumenOptions}
                  className="text-[11px] font-bold text-[#5B45C4] dark:text-[#C8B6FF] hover:underline cursor-pointer"
                >
                  Sesuaikan jumlah opsi
                </button>
              </div>

              {research.argumenPerOpsi.map((arg, idx) => {
                const matchingOpt = options.find((o) => o.id === arg.optionId);
                return (
                  <div
                    key={`${arg.optionId}-${idx}`}
                    className="rounded-xl border border-stone-200 dark:border-slate-700 p-3 space-y-2 bg-stone-50/70 dark:bg-slate-900/50"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[11px] font-bold text-stone-600 dark:text-slate-300">
                        Untuk pilihan {arg.optionId}
                        {matchingOpt?.label ? `: ${matchingOpt.label}` : ''}
                      </span>
                    </div>
                    <input
                      type="text"
                      value={arg.teamName}
                      onChange={(e) => updateArgumen(idx, { teamName: e.target.value })}
                      placeholder='Nama tim deskriptif (mis. "Tim setia merek", bukan "Sudut pandang A")'
                      className="w-full px-3 py-1.5 rounded-lg border border-stone-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold"
                    />
                    <textarea
                      rows={3}
                      value={arg.alasan.join('\n')}
                      onChange={(e) =>
                        updateArgumen(idx, {
                          alasan: e.target.value.split('\n').slice(0, 3),
                        })
                      }
                      placeholder="Tulis 2–3 alasan nyata & spesifik (1 baris = 1 alasan, tanpa mengulang kalimat generik)"
                      className="w-full px-3 py-1.5 rounded-lg border border-stone-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                    />
                  </div>
                );
              })}
            </div>

            {/* Takeaway ("Yang Perlu Kamu Tahu") */}
            <div className="space-y-2 pt-2 border-t border-stone-100 dark:border-slate-800">
              <label className="block text-xs font-semibold">
                Takeaway Praktis / &ldquo;Yang Perlu Kamu Tahu&rdquo; (1–3 baris; baris pertama tampil di &ldquo;Tahukah kamu:&rdquo; setelah vote)
              </label>
              <textarea
                rows={3}
                value={research.takeaway.join('\n')}
                onChange={(e) =>
                  setResearch((prev) => ({
                    ...prev,
                    takeaway: e.target.value.split('\n').slice(0, 3),
                  }))
                }
                placeholder="Tips praktis, cara cek, atau hal yang sering salah kaprah terlepas dari pilihan pembaca..."
                className="w-full px-3.5 py-2 rounded-xl border border-stone-200 dark:border-slate-700 bg-stone-50 dark:bg-slate-900 text-xs"
              />

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={handleRebuildSlidesFromResearch}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#231535] dark:bg-[#FFC83B] text-white dark:text-[#1A1226] text-xs font-bold cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Terapkan Riset ke Slide Carousel</span>
                </button>
              </div>
            </div>
          </div>

          {/* 3. Foto Cover AI (Bagian E: explicit status + Generate ulang) */}
          <div className="rounded-2xl bg-white dark:bg-[#121721] border border-stone-200 dark:border-slate-800 p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-sm font-bold text-stone-950 dark:text-white">
                    3. Foto Cover Realistis 4:3 (AI atau Upload Berlisensi)
                  </h2>
                  {coverPhotoStatus === 'ready' && coverImageUrl ? (
                    <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300 text-[10px] font-bold">
                      Foto siap
                    </span>
                  ) : coverPhotoStatus === 'failed' ? (
                    <span className="px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 dark:bg-rose-900/40 dark:text-rose-300 text-[10px] font-bold">
                      Foto gagal
                    </span>
                  ) : (
                    <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300 text-[10px] font-bold">
                      Perlu foto
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-stone-500">
                  WebP 1200×900 (rasio 4:3) dengan label &ldquo;Foto ilustrasi AI&rdquo;. Wajib ada foto sebelum kartu bisa diterbitkan.
                </p>
              </div>
              <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-stone-200 dark:border-slate-700 text-xs font-semibold hover:bg-stone-50 dark:hover:bg-slate-800 cursor-pointer">
                <Upload className="w-3.5 h-3.5" />
                <span>Upload foto sendiri</span>
                <input type="file" accept="image/*" onChange={handleUploadPhoto} className="hidden" />
              </label>
            </div>

            {coverPhotoStatus === 'failed' && coverPhotoError && (
              <div className="rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 px-3.5 py-2.5 text-xs text-rose-700 dark:text-rose-300 flex items-start gap-2">
                <ImageOff className="w-4 h-4 shrink-0 mt-0.5" />
                <span>
                  <strong>Foto gagal dibuat:</strong> {coverPhotoError}
                </span>
              </div>
            )}

            <div className="flex flex-wrap gap-2">
              <input
                type="text"
                value={photoAdminNote}
                onChange={(e) => setPhotoAdminNote(e.target.value)}
                placeholder='Catatan opsional untuk AI (mis. "lebih terang", "fokus ke produk lokal")'
                className="flex-1 min-w-[200px] px-3 py-2 rounded-xl border border-stone-200 dark:border-slate-700 bg-stone-50 dark:bg-slate-900 text-xs"
              />
              <button
                type="button"
                disabled={photoLoading}
                onClick={() => void handleGeneratePhotos()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#231535] dark:bg-[#FFC83B] text-white dark:text-[#1A1226] text-xs font-bold cursor-pointer disabled:opacity-60"
              >
                {photoLoading ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Camera className="w-3.5 h-3.5" />
                )}
                <span>
                  {coverImageUrl || coverPhotoStatus === 'failed'
                    ? 'Generate ulang (2 variasi)'
                    : 'Generate 2 Variasi Foto AI'}
                </span>
              </button>
            </div>

            {photoVariations.length > 0 && (
              <div className="grid grid-cols-2 gap-3">
                {photoVariations.map((v, idx) => {
                  const active = coverImageUrl === v.url;
                  return (
                    <button
                      key={v.url}
                      type="button"
                      onClick={() => {
                        setCoverImageUrl(v.url);
                        setCoverImagePrompt(v.prompt);
                        setCoverIsAiGenerated(true);
                        setCoverPhotoStatus('ready');
                        setCoverPhotoError(null);
                      }}
                      className={`relative rounded-xl overflow-hidden border-2 transition-all cursor-pointer ${
                        active ? 'border-[#FFC83B] ring-2 ring-[#FFC83B]/40' : 'border-transparent'
                      }`}
                    >
                      <img
                        src={v.url}
                        alt={`Variasi ${idx + 1}`}
                        className="w-full aspect-square object-cover"
                      />
                      <span className="absolute top-2 left-2 px-2 py-0.5 rounded-full bg-black/65 text-white text-[10px] font-bold">
                        Variasi {idx + 1} {active && '✓'}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* 4. Slide Carousel 2–6 Editor */}
          <div className="rounded-2xl bg-white dark:bg-[#121721] border border-stone-200 dark:border-slate-800 p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold text-stone-950 dark:text-white">
                  4. Slide Carousel Opini (Rasio 4:3 · Maks. {MAX_SLIDE_CHARS} kar &amp; {MAX_SLIDE_POINTS} poin)
                </h2>
                <p className="text-[11px] text-stone-500">
                  Urutan slide Tim wajib sama persis dengan urutan opsi poll. Semua teks wajib muat di rasio 4:3 layar 360px tanpa scroll.
                </p>
              </div>
              {slides.length > 1 &&
                !checkTeamSlideOrderMatchesOptions(syncedSlides, validFilledOptions).matches && (
                  <button
                    type="button"
                    onClick={() => {
                      setSlides((prev) =>
                        alignTeamSlidesToOptionOrder(prev, validFilledOptions, options)
                      );
                      setStatusMessage({
                        type: 'ok',
                        text: 'Urutan slide Tim sudah disesuaikan dengan urutan opsi poll.',
                      });
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-100 dark:bg-amber-900/40 text-amber-900 dark:text-amber-200 text-xs font-bold cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Urutkan Slide Tim Sesuai Opsi</span>
                  </button>
                )}
            </div>

            {slides.length <= 1 ? (
              <p className="text-xs text-stone-500 dark:text-slate-400 italic bg-stone-50 dark:bg-slate-900/50 rounded-xl px-3.5 py-3">
                Belum ada slide carousel. Klik <strong>Bantu AI</strong> di atas atau lengkapi bagian Riset lalu klik{' '}
                <strong>Terapkan Riset ke Slide Carousel</strong>.
              </p>
            ) : (
              <div className="space-y-3">
                {slides.slice(1).map((sl, offset) => {
                  const idx = offset + 1;
                  const fit = checkSlideFits4x3At360px(sl);
                  const isTeam = isTeamSlideType(sl.type);
                  const linkedOptId = sl.linkedOptionIds?.[0] || '';
                  return (
                    <div
                      key={sl.id || idx}
                      className={`rounded-xl border p-3.5 space-y-2 bg-stone-50/70 dark:bg-slate-900/50 ${
                        !fit.fits
                          ? 'border-rose-300 dark:border-rose-800'
                          : 'border-stone-200 dark:border-slate-700'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-[12px] font-semibold text-[#5B45C4] dark:text-[#C8B6FF]">
                            Slide {idx + 1}: {sl.label}
                          </span>
                          <span
                            className={`text-[10.5px] font-bold tabular-nums px-1.5 py-0.5 rounded ${
                              !fit.fits
                                ? 'bg-rose-100 text-rose-800 dark:bg-rose-900/40 dark:text-rose-300'
                                : 'bg-stone-200/70 text-stone-600 dark:bg-slate-800 dark:text-slate-400'
                            }`}
                          >
                            {fit.charCount}/{MAX_SLIDE_CHARS} kar · {fit.pointCount}/{MAX_SLIDE_POINTS} poin
                          </span>
                          {isTeam && (
                            <select
                              value={linkedOptId}
                              onChange={(e) =>
                                updateSlideField(idx, {
                                  linkedOptionIds: e.target.value ? [e.target.value] : [],
                                })
                              }
                              aria-label={`Opsi terkait untuk ${sl.label}`}
                              className="px-2 py-0.5 rounded-md border border-stone-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px] font-semibold"
                            >
                              <option value="">-- Pilih Opsi --</option>
                              {validFilledOptions.map((o) => (
                                <option key={o.id} value={o.id}>
                                  Opsi {o.id}: {o.label.slice(0, 22)}
                                </option>
                              ))}
                            </select>
                          )}
                        </div>
                        {slides.length > 4 && (
                          <button
                            type="button"
                            onClick={() => setSlides((prev) => prev.filter((_, i) => i !== idx))}
                            className="text-xs text-rose-600 hover:underline cursor-pointer"
                          >
                            Hapus slide
                          </button>
                        )}
                      </div>

                      {!fit.fits && fit.reason && (
                        <p className="text-[11px] font-semibold text-rose-700 dark:text-rose-300">
                          {fit.reason}
                        </p>
                      )}

                      {sl.type === 'why_debated' ? (
                        <>
                          <textarea
                            rows={2}
                            value={sl.body || ''}
                            onChange={(e) => updateSlideField(idx, { body: e.target.value })}
                            placeholder="Pemicu terkini / kenapa topik ini ramai dibahas (ringkas <= 135 kar jika ada sumber)..."
                            className="w-full px-3 py-2 rounded-lg border border-stone-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                          />
                          <textarea
                            rows={2}
                            value={(sl.points || []).join('\n')}
                            onChange={(e) =>
                              updateSlideField(idx, {
                                points: e.target.value.split('\n').slice(0, MAX_SLIDE_POINTS),
                              })
                            }
                            placeholder="1–2 fakta singkat bersumber (1 baris = 1 fakta, opsional)"
                            className="w-full px-3 py-2 rounded-lg border border-stone-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                          />
                          <input
                            type="text"
                            value={sl.source || ''}
                            onChange={(e) => updateSlideField(idx, { source: e.target.value })}
                            placeholder='Atribusi sumber kecil (mis. "BPS, 2025")'
                            className="w-full px-3 py-1.5 rounded-lg border border-stone-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                          />
                        </>
                      ) : (
                        <>
                          <input
                            type="text"
                            value={sl.campName || sl.label || ''}
                            onChange={(e) => {
                              const val = e.target.value;
                              updateSlideField(idx, {
                                label: val,
                                ...(isTeam ? { campName: val } : {}),
                              });
                            }}
                            placeholder="Label slide (sentence case, mis. Tim Tebal / Yang perlu kamu tahu)"
                            className="w-full px-3 py-1.5 rounded-lg border border-stone-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold"
                          />
                          <textarea
                            rows={3}
                            value={(sl.points || []).join('\n')}
                            onChange={(e) =>
                              updateSlideField(idx, {
                                points: e.target.value.split('\n').slice(0, MAX_SLIDE_POINTS),
                              })
                            }
                            placeholder={`Tulis 2–3 poin nyata (1 baris = 1 poin, total <= ${MAX_SLIDE_CHARS} karakter)`}
                            className="w-full px-3 py-2 rounded-lg border border-stone-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                          />
                        </>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* 5. Field INTERNAL (Tidak Pernah Tampil ke User!) + Sponsor + Perilaku */}
          <div className="rounded-2xl bg-white dark:bg-[#121721] border border-purple-200 dark:border-purple-900/60 p-5 space-y-4">
            <div>
              <h2 className="text-sm font-bold text-purple-900 dark:text-purple-200">
                5. Pengaturan Internal, Insight &amp; Sponsor (Tersembunyi dari User)
              </h2>
              <p className="text-[11px] text-stone-500">
                Tujuan insight, jenis kartu, dan kategori industri tidak pernah dikirim ke HTML/API publik.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold mb-1">Jenis Kartu</label>
                <select
                  value={jenisKartu}
                  onChange={(e) => setJenisKartu(e.target.value as 'RINGAN' | 'INSIGHT')}
                  className="w-full px-3 py-2 rounded-xl border border-stone-200 dark:border-slate-700 bg-stone-50 dark:bg-slate-900 text-xs font-semibold"
                >
                  <option value="RINGAN">RINGAN (hiburan &amp; opini sehari-hari)</option>
                  <option value="INSIGHT">INSIGHT (wajib ≥1 fakta bersumber)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Kategori Industri</label>
                <select
                  value={kategoriIndustri}
                  onChange={(e) => setKategoriIndustri(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-stone-200 dark:border-slate-700 bg-stone-50 dark:bg-slate-900 text-xs font-semibold"
                >
                  {INDUSTRY_CATEGORIES.map((ind) => (
                    <option key={ind} value={ind}>
                      {ind}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">
                Tujuan Insight (Internal)
              </label>
              <input
                type="text"
                value={tujuanInsight}
                onChange={(e) => setTujuanInsight(e.target.value)}
                placeholder='Contoh: "Mengukur sensitivitas harga & willingness to pay"'
                className="w-full px-3.5 py-2 rounded-xl border border-stone-200 dark:border-slate-700 bg-stone-50 dark:bg-slate-900 text-xs"
              />
            </div>

            {/* Sponsor */}
            <div className="pt-2 border-t border-stone-100 dark:border-slate-800 space-y-2">
              <label className="inline-flex items-center gap-2 text-xs font-semibold cursor-pointer">
                <input
                  type="checkbox"
                  checked={isSponsored}
                  onChange={(e) => setIsSponsored(e.target.checked)}
                />
                <span>Kartu Sponsored (tampilkan label &ldquo;Disponsori oleh [Brand]&rdquo;)</span>
              </label>
              {isSponsored && (
                <input
                  type="text"
                  value={sponsorName}
                  onChange={(e) => setSponsorName(e.target.value)}
                  placeholder="Nama Brand Sponsor"
                  className="w-full px-3.5 py-2 rounded-xl border border-stone-200 dark:border-slate-700 bg-stone-50 dark:bg-slate-900 text-xs"
                />
              )}
            </div>

            {/* Kartu Sensitif (Matikan Komentar) */}
            <div className="pt-2 border-t border-stone-100 dark:border-slate-800 space-y-1">
              <label className="inline-flex items-center gap-2 text-xs font-semibold cursor-pointer">
                <input
                  type="checkbox"
                  checked={isSensitive}
                  onChange={(e) => setIsSensitive(e.target.checked)}
                />
                <span>Kartu sensitif: matikan kolom komentar untuk kartu ini</span>
              </label>
              <p className="text-[11px] text-stone-500 pl-5">
                Jika dicentang, tombol komentar &amp; obrolan tidak akan muncul pada kartu ini.
              </p>
            </div>

            {/* Pasangan Kartu Sikap–Perilaku (pasangan_kartu) */}
            <div className="pt-2 border-t border-stone-100 dark:border-slate-800 space-y-1.5">
              <label
                htmlFor="paired-card-select"
                className="block text-xs font-semibold text-stone-800 dark:text-slate-200"
              >
                Pasangan kartu (sikap–perilaku)
              </label>
              <select
                id="paired-card-select"
                value={pairedCardId}
                onChange={(e) => setPairedCardId(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-stone-200 dark:border-slate-700 bg-stone-50 dark:bg-slate-900 text-xs font-medium"
              >
                <option value="">Tidak dipasangkan</option>
                {allCards
                  .filter((c) => c.id !== editingCard?.id)
                  .map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.title} ({c.category})
                    </option>
                  ))}
              </select>
              <p className="text-[11px] text-stone-500">
                Kartu pasangan sikap &amp; perilaku otomatis diberi jarak minimal 5 kartu di feed (tidak tampil berdekatan).
              </p>
            </div>

            {/* Pertanyaan Perilaku Terkait */}
            <div className="pt-2 border-t border-stone-100 dark:border-slate-800 space-y-2.5">
              <label className="inline-flex items-center gap-2 text-xs font-semibold cursor-pointer">
                <input
                  type="checkbox"
                  checked={enableBehavior}
                  onChange={(e) => setEnableBehavior(e.target.checked)}
                />
                <span>
                  Pasangkan Pertanyaan Perilaku (Validasi Silang &ldquo;Ucapan vs Perilaku&rdquo;)
                </span>
              </label>

              {enableBehavior && (
                <div className="space-y-2.5 pl-4 border-l-2 border-purple-300 dark:border-purple-700">
                  <input
                    type="text"
                    value={behaviorQuestion}
                    onChange={(e) => setBehaviorQuestion(e.target.value)}
                    placeholder="Contoh: Dalam 3 bulan terakhir, kamu beneran beli yang ramah lingkungan?"
                    className="w-full px-3 py-2 rounded-xl border border-stone-200 dark:border-slate-700 bg-stone-50 dark:bg-slate-900 text-xs"
                  />
                  <select
                    value={behaviorTiming}
                    onChange={(e) =>
                      setBehaviorTiming(e.target.value as 'immediate' | 'different_day')
                    }
                    className="px-3 py-1.5 rounded-lg border border-stone-200 dark:border-slate-700 bg-stone-50 dark:bg-slate-900 text-xs"
                  >
                    <option value="immediate">Tampil langsung setelah user vote kartu ini</option>
                    <option value="different_day">Tampil di hari berbeda (&ge; 24 jam kemudian)</option>
                  </select>
                  {behaviorOptions.map((bo, idx) => (
                    <div key={bo.id} className="flex items-center gap-2">
                      <span className="text-xs font-bold w-5">{bo.id}.</span>
                      <input
                        type="text"
                        value={bo.label}
                        onChange={(e) =>
                          setBehaviorOptions((prev) =>
                            prev.map((o, i) => (i === idx ? { ...o, label: e.target.value } : o))
                          )
                        }
                        placeholder={`Pilihan perilaku ${bo.id}`}
                        className="flex-1 px-3 py-1.5 rounded-lg border border-stone-200 dark:border-slate-700 bg-stone-50 dark:bg-slate-900 text-xs"
                      />
                    </div>
                  ))}
                  {behaviorOptions.length < 3 && (
                    <button
                      type="button"
                      onClick={() =>
                        setBehaviorOptions((prev) => [
                          ...prev,
                          { id: OPTION_LETTERS[prev.length], label: '' },
                        ])
                      }
                      className="text-xs font-semibold text-purple-600 cursor-pointer"
                    >
                      + Tambah opsi perilaku
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Save / Schedule / Publish Bar */}
          <div className="rounded-2xl bg-white dark:bg-[#121721] border border-stone-200 dark:border-slate-800 p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <input
                type="datetime-local"
                value={scheduledAt}
                onChange={(e) => setScheduledAt(e.target.value)}
                className="px-3 py-2 rounded-xl border border-stone-200 dark:border-slate-700 bg-stone-50 dark:bg-slate-900 text-xs"
              />
              <button
                type="button"
                disabled={saving || publishValidation.blockers.length > 0}
                onClick={() => void handleSave('scheduled')}
                className="px-3.5 py-2 rounded-xl bg-amber-100 dark:bg-amber-900/40 text-amber-900 dark:text-amber-200 text-xs font-bold cursor-pointer disabled:opacity-50"
              >
                Jadwalkan
              </button>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={saving || draftValidation.blockers.length > 0}
                onClick={() => void handleSave('draft')}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-stone-200 dark:border-slate-700 text-xs font-bold hover:bg-stone-50 dark:hover:bg-slate-800 cursor-pointer disabled:opacity-50"
              >
                <Save className="w-3.5 h-3.5" />
                <span>Simpan Draft</span>
              </button>
              <button
                type="button"
                disabled={saving || publishValidation.blockers.length > 0}
                onClick={() => void handleSave('published')}
                className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-[#231535] dark:bg-[#FFC83B] text-white dark:text-[#1A1226] text-xs font-bold hover:opacity-95 cursor-pointer disabled:opacity-50"
              >
                {saving ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Send className="w-3.5 h-3.5" />
                )}
                <span>Terbitkan Sekarang</span>
              </button>
            </div>
          </div>
        </div>

        {/* RIGHT: LIVE 390px MOBILE PREVIEW */}
        <div className="xl:col-span-5 xl:sticky xl:top-20 flex flex-col items-center">
          <p className="text-xs font-bold uppercase tracking-wider text-stone-500 mb-3">
            Pratinjau langsung HP (390px) · Geser carousel untuk cek slide
          </p>
          <div className="w-full max-w-[390px] rounded-[36px] p-3 bg-[#E6E9FB] dark:bg-[#120D1B] border-4 border-stone-800 dark:border-slate-700 shadow-xl">
            {previewCard ? (
              <DebatePollCard
                card={previewCard}
                anonymousId="preview-admin"
                isSaved={false}
                previewMode
                onVote={async () => {}}
                onShare={() => {}}
                onToggleSave={() => {}}
              />
            ) : (
              <div className="rounded-[24px] bg-white dark:bg-[#191324] p-6 text-center space-y-2 border border-[#231535]/10 dark:border-white/10">
                <Sparkles className="w-7 h-7 mx-auto text-[#7C5CFF]" />
                <p className="text-sm font-bold text-[#1A1226] dark:text-white">
                  Pratinjau Kartu Belum Terisi
                </p>
                <p className="text-xs text-[#5E5673] dark:text-[#AFA8C7] leading-relaxed">
                  Tulis topik singkat lalu klik <strong>Bantu AI (Riset Google Search + Slide + Foto)</strong> atau lengkapi judul, pertanyaan, dan minimal 2 pilihan untuk melihat pratinjau langsung.
                </p>
              </div>
            )}
          </div>
          <div className="mt-3 text-[11px] text-stone-500 flex items-center gap-1.5">
            <Check className="w-3.5 h-3.5 text-emerald-600" />
            <span>
              Field internal ({jenisKartu} · {kategoriIndustri}) tersembunyi dari pembaca.
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
