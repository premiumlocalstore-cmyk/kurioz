import crypto from 'crypto';
import {
  appendAuditLog,
  getAdminArticleById,
  getBudgetSettings,
  getMediaSourceByDomain,
  listAdminArticles,
  saveAdminArticle,
  upsertArticleStats,
} from './db.ts';
import { extractArticleFromUrl, parseAndNormalizeUrl, verifySourceUrlReachable } from './extractor.ts';
import {
  classifyGeminiError,
  generateBrandIllustration,
  mergeTokenUsage,
  runAiRewriteAndFactGuard,
} from './aiPipeline.ts';
import type {
  AdminArticleRecord,
  AdminPublicUser,
  CoreCategoryId,
  ImageSelectionMode,
  PipelineLogEntry,
  PipelineStage,
} from './types.ts';
import { buildArticleCarouselSlides, isPoliticsArticle } from '../lib/carouselSlides.ts';

interface QueuedJob {
  articleId: string;
  preferredCategory?: CoreCategoryId;
  imageMode: ImageSelectionMode;
  uploadedImageUrl?: string;
  manualSourceText?: string;
  actor: AdminPublicUser;
}

const jobQueue: QueuedJob[] = [];
const publishOnCompleteArticleIds = new Set<string>();
let workerRunning = false;
let schedulerStarted = false;

export function markArticlePublishOnComplete(articleId: string): void {
  publishOnCompleteArticleIds.add(articleId);
}

const MAX_AUTO_RETRIES = 2;

function makeLog(stage: PipelineStage, level: PipelineLogEntry['level'], message: string): PipelineLogEntry {
  return {
    timestamp: new Date().toISOString(),
    stage,
    level,
    message,
  };
}

export async function createAndEnqueueArticleJob(input: {
  sourceUrl: string;
  preferredCategory?: CoreCategoryId;
  imageMode: ImageSelectionMode;
  uploadedImageUrl?: string;
  manualSourceText?: string;
  actor: AdminPublicUser;
}): Promise<AdminArticleRecord> {
  const parsed = parseAndNormalizeUrl(input.sourceUrl);
  if (!parsed.valid || !parsed.cleanUrl || !parsed.normalizedUrl || !parsed.domain) {
    throw new Error(parsed.error || 'URL tidak valid.');
  }

  const now = new Date().toISOString();
  const id = `adm-art-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;

  const draftRecord: AdminArticleRecord = {
    id,
    sourceUrl: parsed.cleanUrl,
    normalizedUrl: parsed.normalizedUrl,
    sourceDomain: parsed.domain,
    sourceName: parsed.domain,
    sourceAuthor: 'Memproses...',
    sourcePublishedAt: now.slice(0, 10),
    originalTitle: 'Sedang mengekstrak judul artikel...',
    originalContent: '',
    sourceImageUrl: null,

    status: 'processing',
    pipelineStage: 'queued',
    pipelineProgress: 8,
    retryCount: 0,
    errorMessage: null,
    pipelineLogs: [makeLog('queued', 'info', `Link masuk antrean proses: ${parsed.cleanUrl}`)],

    title: 'Memproses artikel...',
    category: input.preferredCategory || 'Teknologi',
    tags: [],
    readMinutes: 2,
    intinya: ['', '', ''],
    whyImportant: '',
    paragraphs: [],
    carouselSlides: [],
    imageSlide: {
      imageUrl: input.uploadedImageUrl || '',
      imageAlt: '',
      promptHint: '',
      mode: input.imageMode,
      aspectRatio: '4:5',
    },
    contentKind: 'berita',
    curationLabel: 'Diringkas AI',

    imageMode: input.imageMode,
    imageUrl: input.uploadedImageUrl || '',
    imageAlt: '',
    imagePromptHint: '',

    poll: null,
    quiz: null,
    factGuard: [],

    isSensitive: false,
    aiDetectedSensitive: false,

    includeInStories: false,
    scheduledAt: null,
    publishedAt: null,
    rejectionReason: null,

    aiUsage: {
      promptTokens: 0,
      outputTokens: 0,
      totalTokens: 0,
      estimatedUsd: 0,
      estimatedIdr: 0,
      callsCount: 0,
    },
    createdBy: input.actor.email,
    updatedBy: input.actor.email,
    createdAt: now,
    updatedAt: now,
  };

  await saveAdminArticle(draftRecord);
  await appendAuditLog({
    articleId: draftRecord.id,
    articleTitle: parsed.cleanUrl,
    actorEmail: input.actor.email,
    actorRole: input.actor.role,
    action: 'SUBMIT_LINK',
    summary: `Mengirim link baru ke antrean pipeline (${parsed.domain})`,
  });

  jobQueue.push({
    articleId: draftRecord.id,
    preferredCategory: input.preferredCategory,
    imageMode: input.imageMode,
    uploadedImageUrl: input.uploadedImageUrl,
    manualSourceText: input.manualSourceText,
    actor: input.actor,
  });

  void kickQueueWorker();
  return draftRecord;
}

export async function retryArticleJob(articleId: string, actor: AdminPublicUser): Promise<AdminArticleRecord> {
  const existing = await getAdminArticleById(articleId);
  if (!existing) {
    throw new Error('Artikel tidak ditemukan.');
  }

  existing.status = 'processing';
  existing.pipelineStage = 'queued';
  existing.pipelineProgress = 10;
  existing.errorMessage = null;
  existing.retryCount = 0;
  existing.pipelineLogs.push(makeLog('queued', 'info', `Proses ulang diminta secara manual oleh ${actor.email}.`));
  existing.updatedBy = actor.email;
  await saveAdminArticle(existing);

  jobQueue.push({
    articleId: existing.id,
    preferredCategory: existing.category,
    imageMode: existing.imageMode,
    uploadedImageUrl: existing.imageMode === 'uploaded' ? existing.imageUrl : undefined,
    actor,
  });

  void kickQueueWorker();
  return existing;
}

async function kickQueueWorker(): Promise<void> {
  if (workerRunning) return;
  workerRunning = true;

  try {
    while (jobQueue.length > 0) {
      const job = jobQueue.shift()!;
      await executeJobWithAutoRetry(job);
    }
  } finally {
    workerRunning = false;
  }
}

async function executeJobWithAutoRetry(job: QueuedJob): Promise<void> {
  let attempt = 0;

  while (attempt <= MAX_AUTO_RETRIES) {
    const article = await getAdminArticleById(job.articleId);
    if (!article) return;

    try {
      const budget = await getBudgetSettings();

      // Step 1: Ekstraksi Readability
      article.pipelineStage = 'extracting';
      article.pipelineProgress = 22;
      article.pipelineLogs.push(
        makeLog(
          'extracting',
          'info',
          attempt === 0
            ? 'Mengekstrak judul, isi, media, penulis, dan tanggal dari link sumber...'
            : `Percobaan ulang #${attempt}: mengekstrak ulang konten sumber...`
        )
      );
      await saveAdminArticle(article);

      const extracted = await extractArticleFromUrl(article.sourceUrl, job.manualSourceText);
      article.originalTitle = extracted.originalTitle;
      article.originalContent = extracted.originalContent;
      article.sourceName = extracted.mediaName;
      article.sourceAuthor = extracted.author;
      article.sourcePublishedAt = extracted.publishedAt;
      article.sourceDomain = extracted.domain;
      article.sourceImageUrl = extracted.sourceImageUrl;
      article.pipelineLogs.push(
        makeLog(
          'extracting',
          'info',
          `Ekstraksi berhasil dari ${extracted.mediaName} (${extracted.originalContent.length} karakter).`
        )
      );

      // Step 2: Penulisan ulang AI + Fact Guard
      article.pipelineStage = 'rewriting';
      article.pipelineProgress = 52;
      article.pipelineLogs.push(
        makeLog('rewriting', 'info', 'Menulis ulang artikel ke bahasa sederhana Kurioz (transformatif) + menyusun Intinya & Poll/Quiz...')
      );
      await saveAdminArticle(article);

      const aiResult = await runAiRewriteAndFactGuard({
        originalTitle: extracted.originalTitle,
        originalContent: extracted.originalContent,
        mediaName: extracted.mediaName,
        preferredCategory: job.preferredCategory,
        usdToIdr: budget.usdToIdrRate,
      });

      article.title = aiResult.title;
      article.category = aiResult.category;
      article.tags = aiResult.tags;
      article.readMinutes = aiResult.readMinutes;
      article.intinya = aiResult.intinya;
      article.whyImportant = aiResult.whyImportant;
      article.paragraphs = aiResult.paragraphs;
      article.carouselSlides = aiResult.carouselSlides;
      article.contentKind = aiResult.contentKind;
      article.isSensitive = aiResult.isSensitive;
      article.aiDetectedSensitive = aiResult.isSensitive;
      article.poll = aiResult.poll;
      article.quiz = aiResult.quiz;
      article.factGuard = aiResult.factGuard;
      article.imagePromptHint = aiResult.imagePromptHint;
      article.imageAlt = aiResult.imageAlt;
      article.aiUsage = mergeTokenUsage(article.aiUsage, aiResult.usage);

      // Step 3: Fact Guard log
      article.pipelineStage = 'fact_guard';
      article.pipelineProgress = 74;
      article.pipelineLogs.push(
        makeLog(
          'fact_guard',
          'info',
          `Fact Guard menandai ${aiResult.factGuard.length} item untuk cek manual.${aiResult.isSensitive ? ' AI mendeteksi topik SENSITIF (poll otomatis diubah ke mode netral/bantu).' : ''}`
        )
      );
      await saveAdminArticle(article);

      // Step 4: Gambar (A: AI 4:5 Illustration default, B: Uploaded, C: Licensed source ONLY if permitted)
      article.pipelineStage = 'imaging';
      article.pipelineProgress = 88;
      const sourceRule = await getMediaSourceByDomain(article.sourceDomain);

      if (job.imageMode === 'uploaded' && job.uploadedImageUrl) {
        article.imageMode = 'uploaded';
        article.imageUrl = job.uploadedImageUrl;
        article.pipelineLogs.push(makeLog('imaging', 'info', 'Menggunakan gambar unggahan / berlisensi milik redaksi.'));
      } else if (
        job.imageMode === 'licensed_source' &&
        sourceRule?.hasImageLicense &&
        article.sourceImageUrl
      ) {
        article.imageMode = 'licensed_source';
        article.imageUrl = article.sourceImageUrl;
        article.pipelineLogs.push(
          makeLog('imaging', 'info', `Menggunakan gambar sumber asli (izin kerja sama aktif untuk ${sourceRule.domain}).`)
        );
      } else {
        if (job.imageMode === 'licensed_source' && !sourceRule?.hasImageLicense) {
          article.pipelineLogs.push(
            makeLog(
              'imaging',
              'warn',
              `Domain ${article.sourceDomain} belum memiliki izin penggunaan gambar asli. Otomatis beralih ke ilustrasi AI 4:5 Kurioz.`
            )
          );
        }
        article.imageMode = 'ai_illustration';
        const illus = await generateBrandIllustration({
          title: article.title,
          category: article.category,
          promptHint: article.imagePromptHint,
          usdToIdr: budget.usdToIdrRate,
        });
        article.imageUrl = illus.imageUrl;
        article.imageAlt = illus.imageAlt;
        article.aiUsage = mergeTokenUsage(article.aiUsage, illus.usage);
        article.pipelineLogs.push(
          makeLog('imaging', 'info', 'Ilustrasi editorial AI (rasio 4:5, tanpa wajah tokoh nyata) berhasil dibuat.')
        );
      }

      // Populate dedicated 4:5 carousel cover slide (imageSlide) and sync Slide 1 of carouselSlides
      article.imageSlide = {
        imageUrl: article.imageUrl,
        imageAlt: article.imageAlt,
        promptHint: article.imagePromptHint,
        mode: article.imageMode,
        aspectRatio: '4:5',
      };

      article.carouselSlides = buildArticleCarouselSlides({
        title: article.title,
        imageUrl: article.imageSlide.imageUrl,
        category: article.category,
        tags: article.tags,
        sourceName: article.sourceName,
        whyImportant: article.whyImportant,
        intinya: article.intinya,
        paragraphs: article.paragraphs,
        isSensitive: Boolean(article.isSensitive),
        carouselSlides: article.carouselSlides,
      });

      // Step 5: Status akhir -> Menunggu Review
      // Auto-publish HANYA untuk berita non-sensitif & non-politik dari sumber bobot 5 (jika diaktifkan di Auto Sourcing)
      // atau sumber media whitelisted dengan autoPublish === true & non-sensitif & non-politik.
      // Berita politik WAJIB review manual admin.
      const isPolitics = isPoliticsArticle({
        category: article.category,
        tags: article.tags,
        title: article.title,
      });
      if (isPolitics) {
        article.pipelineLogs.push(
          makeLog('completed', 'info', 'Topik Politik/Kebijakan terdeteksi: wajib review manual admin sebelum terbit.')
        );
      }
      const isAutoPublishEligible = !article.isSensitive && !isPolitics;
      const canAutoPublishFromSourceRule = Boolean(
        sourceRule &&
          sourceRule.listType === 'whitelist' &&
          sourceRule.autoPublish &&
          isAutoPublishEligible
      );
      const approvedByAdmin = publishOnCompleteArticleIds.has(article.id);
      if (approvedByAdmin) {
        publishOnCompleteArticleIds.delete(article.id);
      }

      const canAutoPublish = approvedByAdmin || canAutoPublishFromSourceRule;

      article.pipelineStage = 'completed';
      article.pipelineProgress = 100;
      article.errorMessage = null;

      if (canAutoPublish) {
        const urlCheck = await verifySourceUrlReachable(article.sourceUrl);
        article.urlVerifiedAt = new Date().toISOString();
        article.urlVerifyStatus = urlCheck.statusCode;
        if (!urlCheck.ok) {
          article.status = 'needs_check';
          article.publishedAt = null;
          article.errorMessage =
            urlCheck.error || 'URL sumber tidak merespons HTTP 200. Masuk antrean Perlu dicek.';
          article.pipelineLogs.push(
            makeLog(
              'completed',
              'warn',
              `Batal terbit otomatis — URL sumber gagal verifikasi HTTP 200 (${article.errorMessage}). Status: Perlu dicek.`
            )
          );
          await saveAdminArticle(article);
          await appendAuditLog({
            articleId: article.id,
            articleTitle: article.title,
            actorEmail: approvedByAdmin ? job.actor.email : 'auto-publish',
            actorRole: approvedByAdmin ? job.actor.role : 'super_admin',
            action: 'NEEDS_CHECK_URL',
            summary: `Gagal verifikasi HTTP 200 untuk ${article.sourceUrl}: ${article.errorMessage}`,
          });
          return;
        }

        article.status = 'published';
        article.publishedAt = new Date().toISOString();
        article.errorMessage = null;
        if (approvedByAdmin) {
          article.curationLabel = 'Dikurasi redaksi';
          article.adminReviewed = true;
          article.adminReviewedBy = job.actor.email;
          article.adminReviewedAt = new Date().toISOString();
        }
        article.pipelineLogs.push(
          makeLog(
            'completed',
            'info',
            approvedByAdmin
              ? 'Disetujui redaksi & URL sumber terverifikasi HTTP 200. Berita langsung diterbitkan ke feed depan.'
              : `Auto-publish aktif untuk sumber tepercaya ${sourceRule!.name} (URL HTTP 200). Berita langsung tayang di feed.`
          )
        );
        await saveAdminArticle(article);
        await ensureStatsEntry(article);
        await appendAuditLog({
          articleId: article.id,
          articleTitle: article.title,
          actorEmail: approvedByAdmin ? job.actor.email : 'auto-publish',
          actorRole: approvedByAdmin ? job.actor.role : 'super_admin',
          action: approvedByAdmin ? 'STATUS_PUBLISH' : 'AUTO_PUBLISH',
          summary: approvedByAdmin
            ? `Diterbitkan ke feed depan setelah disetujui redaksi (${article.sourceDomain})`
            : `Diterbitkan otomatis dari sumber tepercaya ${sourceRule!.domain}`,
        });
      } else {
        article.status = 'pending_review';
        article.pipelineLogs.push(
          makeLog(
            'completed',
            'info',
            `Pipeline selesai (${article.aiUsage.totalTokens} token · ~Rp${article.aiUsage.estimatedIdr.toLocaleString('id-ID')}). Status: Menunggu Review.`
          )
        );
        await saveAdminArticle(article);
      }

      return;
    } catch (err) {
      const errInfo = classifyGeminiError(err);
      const rawMsg = err instanceof Error ? err.message : 'Terjadi kesalahan saat memproses link.';
      const msg = errInfo.isQuota || errInfo.isTransient ? errInfo.friendlyMessage : rawMsg;
      const isNonRetryable =
        errInfo.isQuota ||
        rawMsg.includes('paywall') ||
        rawMsg.includes('diblokir') ||
        rawMsg.includes('Anti-Bot') ||
        rawMsg.includes('tidak valid') ||
        rawMsg.includes('GEMINI_API_KEY');

      attempt += 1;
      article.retryCount = attempt;

      if (!isNonRetryable && attempt <= MAX_AUTO_RETRIES) {
        article.pipelineLogs.push(
          makeLog('extracting', 'warn', `Gagal sementara (${msg}). Mencoba ulang otomatis (${attempt}/${MAX_AUTO_RETRIES})...`)
        );
        await saveAdminArticle(article);
        await new Promise((r) => setTimeout(r, 1500 * attempt));
        continue;
      }

      article.status = 'failed';
      article.pipelineStage = 'failed';
      article.pipelineProgress = 100;
      article.errorMessage = msg;
      article.pipelineLogs.push(makeLog('failed', 'error', msg));
      await saveAdminArticle(article);
      return;
    }
  }
}

export async function ensureStatsEntry(article: AdminArticleRecord): Promise<void> {
  const pollVotes: Record<string, number> = {};
  if (article.poll) {
    for (const opt of article.poll.options) {
      pollVotes[opt.id] = opt.initialVotes;
    }
  }
  await upsertArticleStats({
    articleId: article.id,
    title: article.title,
    category: article.category,
    sourceName: article.sourceName,
    publishedAt: article.publishedAt,
    views: 1,
    totalReadSeconds: article.readMinutes * 40,
    readSessions: 1,
    likes: 0,
    saves: 0,
    shares: 0,
    pollVotes,
  });
}

let scheduledPublisherTimer: NodeJS.Timeout | null = null;

export function stopScheduledPublisher(): void {
  if (scheduledPublisherTimer) {
    clearInterval(scheduledPublisherTimer);
    scheduledPublisherTimer = null;
  }
  schedulerStarted = false;
}

export function startScheduledPublisher(): void {
  if (schedulerStarted) return;
  schedulerStarted = true;

  scheduledPublisherTimer = setInterval(async () => {
    try {
      const articles = await listAdminArticles();
      const nowMs = Date.now();
      for (const art of articles) {
        if (art.status === 'scheduled' && art.scheduledAt) {
          const dueMs = new Date(art.scheduledAt).getTime();
          if (!Number.isNaN(dueMs) && dueMs <= nowMs) {
            const urlCheck = await verifySourceUrlReachable(art.sourceUrl);
            art.urlVerifiedAt = new Date().toISOString();
            art.urlVerifyStatus = urlCheck.statusCode;
            if (!urlCheck.ok) {
              art.status = 'needs_check';
              art.scheduledAt = null;
              art.errorMessage =
                urlCheck.error || 'URL sumber tidak merespons HTTP 200 saat jadwal terbit.';
              art.pipelineLogs.push(
                makeLog(
                  'completed',
                  'warn',
                  `Gagal terbit terjadwal karena URL sumber bukan HTTP 200 (${art.errorMessage}). Dipindahkan ke Perlu dicek.`
                )
              );
              await saveAdminArticle(art);
              continue;
            }
            art.status = 'published';
            art.publishedAt = new Date().toISOString();
            art.errorMessage = null;
            art.pipelineLogs.push(
              makeLog('completed', 'info', 'Diterbitkan otomatis sesuai jadwal publikasi (URL sumber HTTP 200).')
            );
            await saveAdminArticle(art);
            await ensureStatsEntry(art);
            await appendAuditLog({
              articleId: art.id,
              articleTitle: art.title,
              actorEmail: 'scheduler',
              actorRole: 'super_admin',
              action: 'SCHEDULED_PUBLISH',
              summary: 'Diterbitkan otomatis sesuai jadwal yang ditetapkan editor.',
            });
          }
        }
      }
    } catch {
      // ignore transient poll errors
    }
  }, 60_000);
  scheduledPublisherTimer.unref();
}
