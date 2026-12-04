import type { Request, Response, Router } from 'express';
import {
  isRequestFromAdminSession,
  requireAdminAuth,
  requireEditorialAdmin,
  type AdminRequest,
} from './auth.ts';
import { appendAuditLog, listAdminUsers } from './db.ts';
import {
  archiveDebateCard,
  buildAggregateInsightsCsv,
  buildPublicLagiRamaiData,
  buildPublicVoteSummaryForCard,
  bulkCreateDebateCards,
  composePublicDebateFeed,
  computeDebateInsights,
  createDebateCard,
  deleteDebateVotesForReader,
  deleteTestDebateCard,
  duplicateDebateCard,
  getAdminKoleksiPreviewByShareCode,
  getBaselineCsvSnapshot,
  getDebateAdminSettings,
  getDebateCardById,
  getDebateCardBySlugOrId,
  getDebateVotesForReader,
  getReaderKoleksi,
  getReaderVoteChoiceForCard,
  getTomorrowPollTeaserCard,
  getVoterMetricsForCommentAnalytics,
  listAdminWargaCardsOverview,
  listAllDebateCards,
  markReaderKoleksiSeen,
  recordAiImageGenerationCost,
  recordDebateCardEvent,
  regenerateAdminWargaCardAsset,
  searchPublicDebateCards,
  setPollOfTheDayCard,
  submitBehaviorFollowUpVote,
  submitDebatePollVote,
  syncLegacyLocalVotes,
  updateDebateAdminSettings,
  updateDebateCard,
  type SaveDebateCardInput,
} from './debatePollStore.ts';
import { isValidWargaCardId } from '../lib/wargaKuriozCatalog.ts';
import {
  adminModerateDebateComment,
  adminSetUserCommentBan,
  createDebateComment,
  deleteDebateCommentsForReader,
  deleteOwnDebateComment,
  getAdminCommentsOverview,
  getApprovedCommentCountForCard,
  getCommentUserProfile,
  listCommentsForCard,
  recordCommentAnalyticsEvent,
  reportDebateComment,
  toggleDebateCommentLike,
  updateCommentUserProfile,
} from './debateCommentStore.ts';
import {
  isValidAnalyticsEventName,
  recordDebateAnalyticsEvent,
} from './debateAnalyticsStore.ts';
import {
  formatFriendlyGeminiError,
  generateCoverPhotoVariations,
  generateDebateDraftWithAi,
  moderateAndPolishTopicSuggestionWithGemini,
  saveUploadedCoverPhoto,
} from './debateAiService.ts';
import {
  awardCardCompletionPoints,
  ensureMonthlyFreeShieldForJuruDebat,
  equipProfileItemServer,
  exportReaderPersonalData,
  getOrCreateReaderProfile,
  getReaderInterestProfile,
  recordKenalanConsent,
  recordPollOfDayParticipation,
  recordReaderIpHash,
  recordReaderSearchQuery,
  redeemShopItemServer,
  removeReaderLearnedInterest,
  sanitizeShareCode,
  saveKenalanFieldAnswer,
  setPanelKuriozOptIn,
  setPublicLeaderboardOptIn,
  toPublicReaderProfile,
  updateReaderInterestSignal,
  updateReaderSelectedTopics,
} from './readerStore.ts';
import { getClientIpFromRequest, resolveReaderAuth } from './readerAuth.ts';
import {
  createTopicSuggestion,
  getPublishedSuggestionNotificationsForUser,
  getTopicSuggestionById,
  getUserTopicSuggestionQuota,
  getWeeklyPollCandidatesView,
  hashClientIp,
  listActiveTopicSuggestionsForDuplicateCheck,
  listTopicSuggestionsForAdmin,
  markSuggestionNotificationsRead,
  updateTopicSuggestionStatus,
  updateWeeklyPollCandidatesAdmin,
  voteWeeklyPollCandidate,
} from './membershipStore.ts';
import {
  parseBulkDebateText,
  toPublicDebatePollCard,
  validateDebateCard,
  type FeedSourceType,
} from '../lib/pollDebateTypes.ts';
import { extractFirstNameOnly } from '../lib/debateCommentTypes.ts';
import { getLevelInfo, isAtLeastLevel } from '../lib/pointsSystem.ts';
import { adminAuth } from '../lib/firebase-admin.ts';
import {
  checkBriefRateLimit,
  checkWaitlistRateLimit,
  createBrandBrief,
  createBrandWaitlistEntry,
  getBrandBriefById,
  listBrandBriefs,
  listBrandWaitlistEntries,
  normalizeBriefStatus,
  updateBrandBrief,
} from './brandBriefStore.ts';

interface VerifiedFirebaseIdentity {
  uid: string;
  name: string | null;
  email: string | null;
}

async function extractOptionalFirebaseIdentity(
  req: Request
): Promise<VerifiedFirebaseIdentity | null> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  const token = authHeader.slice(7).trim();
  if (!token) return null;
  try {
    const decoded = await adminAuth.verifyIdToken(token);
    return {
      uid: decoded.uid,
      name: typeof decoded.name === 'string' ? decoded.name : null,
      email: typeof decoded.email === 'string' ? decoded.email : null,
    };
  } catch {
    return null;
  }
}

async function extractOptionalFirebaseUid(req: Request): Promise<string | null> {
  const id = await extractOptionalFirebaseIdentity(req);
  return id?.uid ?? null;
}

async function isVerifiedEditorialAdminEmail(email?: string | null): Promise<boolean> {
  if (!email) return false;
  const norm = email.trim().toLowerCase();
  if (!norm) return false;
  try {
    const admins = await listAdminUsers();
    return admins.some(
      (a) =>
        a.email.trim().toLowerCase() === norm &&
        (a.role === 'super_admin' || a.role === 'editor')
    );
  } catch {
    return false;
  }
}

function getClientIp(req: Request): string {
  const fwd = req.headers['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.length > 0) {
    return fwd.split(',')[0].trim();
  }
  return req.ip || req.socket.remoteAddress || 'local';
}

// ============================================================
// ADMIN ROUTES (/api/admin/...)
// ============================================================

export function registerDebateAdminRoutes(router: Router): void {
  // Bagian 0: Download saved baseline CSV snapshot
  router.get(
    '/baseline-csv',
    requireAdminAuth,
    requireEditorialAdmin,
    async (_req: AdminRequest, res: Response) => {
      const snap = await getBaselineCsvSnapshot();
      if (!snap) {
        return res.status(404).json({ error: 'Belum ada data baseline CSV.' });
      }
      if (_req.query.format === 'json') {
        return res.json({
          exportedAt: snap.exportedAt,
          rowCount: snap.rowCount,
          purgedArticlesCount: snap.purgedArticlesCount,
          purgedVotesCount: snap.purgedVotesCount,
        });
      }
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="kurioz-baseline-lama.csv"');
      res.send(snap.csv);
    }
  );

  // Bagian 3c: List all debate poll cards (including internal fields for editorial admins)
  router.get(
    '/poll-cards',
    requireAdminAuth,
    requireEditorialAdmin,
    async (_req: AdminRequest, res: Response) => {
      try {
        const [cards, settings, baseline] = await Promise.all([
          listAllDebateCards(),
          getDebateAdminSettings(),
          getBaselineCsvSnapshot(),
        ]);
        res.json({
          cards,
          settings,
          baseline: baseline
            ? {
                exportedAt: baseline.exportedAt,
                rowCount: baseline.rowCount,
                purgedArticlesCount: baseline.purgedArticlesCount,
                purgedVotesCount: baseline.purgedVotesCount,
              }
            : null,
        });
      } catch (err) {
        res.status(500).json({ error: err instanceof Error ? err.message : 'Gagal memuat daftar kartu.' });
      }
    }
  );

  // Get single card (for editing)
  router.get(
    '/poll-cards/:id',
    requireAdminAuth,
    requireEditorialAdmin,
    async (req: AdminRequest, res: Response) => {
      try {
        const all = await listAllDebateCards();
        const found = all.find((c) => c.id === req.params.id);
        if (!found) return res.status(404).json({ error: 'Kartu tidak ditemukan.' });
        res.json({ card: found });
      } catch (err) {
        res.status(500).json({ error: err instanceof Error ? err.message : 'Gagal memuat kartu.' });
      }
    }
  );

  // Bagian 3a: Create debate card
  router.post(
    '/poll-cards',
    requireAdminAuth,
    requireEditorialAdmin,
    async (req: AdminRequest, res: Response) => {
      try {
        const payload = req.body as SaveDebateCardInput;
        const card = await createDebateCard(payload, req.adminUser!.email);
        await appendAuditLog({
          articleId: card.id,
          articleTitle: card.title,
          actorEmail: req.adminUser!.email,
          actorRole: req.adminUser!.role,
          action: 'CREATE_DEBATE_CARD',
          summary: `Membuat kartu polling "${card.title}" (${card.status})`,
        });
        res.status(201).json({ card });
      } catch (err) {
        res.status(400).json({ error: err instanceof Error ? err.message : 'Gagal membuat kartu.' });
      }
    }
  );

  // Bagian 3a/3c: Update debate card (locks question & options if votes > 0)
  router.put(
    '/poll-cards/:id',
    requireAdminAuth,
    requireEditorialAdmin,
    async (req: AdminRequest, res: Response) => {
      try {
        const { card, lockedQuestionAndOptions } = await updateDebateCard(
          String(req.params.id),
          req.body as Partial<SaveDebateCardInput>
        );
        await appendAuditLog({
          articleId: card.id,
          articleTitle: card.title,
          actorEmail: req.adminUser!.email,
          actorRole: req.adminUser!.role,
          action: 'UPDATE_DEBATE_CARD',
          summary: `Memperbarui kartu polling "${card.title}" (${card.status})`,
        });
        res.json({ card, lockedQuestionAndOptions });
      } catch (err) {
        res.status(400).json({ error: err instanceof Error ? err.message : 'Gagal memperbarui kartu.' });
      }
    }
  );

  // Duplicate card
  router.post(
    '/poll-cards/:id/duplicate',
    requireAdminAuth,
    requireEditorialAdmin,
    async (req: AdminRequest, res: Response) => {
      try {
        const card = await duplicateDebateCard(String(req.params.id), req.adminUser!.email);
        res.status(201).json({ card });
      } catch (err) {
        res.status(400).json({ error: err instanceof Error ? err.message : 'Gagal menduplikat kartu.' });
      }
    }
  );

  // Archive card
  router.post(
    '/poll-cards/:id/archive',
    requireAdminAuth,
    requireEditorialAdmin,
    async (req: AdminRequest, res: Response) => {
      try {
        const card = await archiveDebateCard(String(req.params.id));
        res.json({ card });
      } catch (err) {
        res.status(400).json({ error: err instanceof Error ? err.message : 'Gagal mengarsipkan kartu.' });
      }
    }
  );

  // Permanently delete isolated test cards (STRICTLY restricted to isTest === true)
  router.delete(
    '/poll-cards/:id',
    requireAdminAuth,
    requireEditorialAdmin,
    async (req: AdminRequest, res: Response) => {
      try {
        const result = await deleteTestDebateCard(String(req.params.id));
        if (!result.ok) {
          return res.status(result.statusCode).json({ error: result.error });
        }
        res.json(result);
      } catch (err) {
        res.status(500).json({ error: err instanceof Error ? err.message : 'Gagal menghapus kartu uji.' });
      }
    }
  );

  // Set as Poll Hari Ini
  router.post(
    '/poll-cards/:id/poll-of-day',
    requireAdminAuth,
    requireEditorialAdmin,
    async (req: AdminRequest, res: Response) => {
      try {
        const card = await setPollOfTheDayCard(String(req.params.id));
        res.json({ card });
      } catch (err) {
        res.status(400).json({ error: err instanceof Error ? err.message : 'Gagal menjadikan Poll Hari Ini.' });
      }
    }
  );

  // Bagian B, D, E: "Bantu AI" — 1x Gemini + Google Search per card + cover photo
  router.post(
    '/poll-cards/ai-draft',
    requireAdminAuth,
    requireEditorialAdmin,
    async (req: AdminRequest, res: Response) => {
      try {
        const topic = typeof req.body?.topic === 'string' ? req.body.topic.trim() : '';
        if (!topic) {
          return res.status(400).json({ error: 'Topik atau judul wajib diisi.' });
        }
        const settings = await getDebateAdminSettings();
        const draft = await generateDebateDraftWithAi({
          topic,
          category: typeof req.body?.category === 'string' ? req.body.category : undefined,
          jenisKartu: req.body?.jenisKartu === 'INSIGHT' ? 'INSIGHT' : 'RINGAN',
          kategoriIndustri:
            typeof req.body?.kategoriIndustri === 'string' ? req.body.kategoriIndustri : undefined,
          tujuanInsight:
            typeof req.body?.tujuanInsight === 'string' ? req.body.tujuanInsight : undefined,
          existingContext:
            typeof req.body?.existingContext === 'string' ? req.body.existingContext : undefined,
          existingQuestion:
            typeof req.body?.existingQuestion === 'string' ? req.body.existingQuestion : undefined,
          existingOptions: Array.isArray(req.body?.existingOptions)
            ? req.body.existingOptions
            : undefined,
          availableCategories: settings.categories,
        });

        let coverVariations: Array<{ url: string; prompt: string }> = [];
        let coverError: string | null = null;
        let coverPhotoStatus: 'ready' | 'failed' | 'missing' = 'missing';
        if (req.body?.generateCover !== false) {
          const photoRes = await generateCoverPhotoVariations({
            topic: draft.title || topic,
            category: draft.category,
            sceneHint: draft.coverSceneHint,
            count: req.body?.photoCount === 2 ? 2 : 1,
          });
          coverVariations = photoRes.variations;
          coverError = photoRes.error ?? null;
          coverPhotoStatus = photoRes.status;
          if (coverVariations.length > 0) {
            await recordAiImageGenerationCost(coverVariations.length);
          }
        }

        const validation = validateDebateCard({
          title: draft.title,
          context: draft.context,
          narrative: draft.narrative,
          question: draft.question,
          options: draft.options,
          research: draft.research,
          slides: draft.slides,
          jenisKartu: req.body?.jenisKartu === 'INSIGHT' ? 'INSIGHT' : 'RINGAN',
          tujuanInsight: draft.tujuanInsight,
          pertanyaanPerilakuTerkait: draft.behaviorFollowUp,
          targetStatus: 'published',
        });

        res.json({
          draft,
          coverVariations,
          coverPhotoStatus,
          coverError,
          validation,
        });
      } catch (err) {
        const msg = formatFriendlyGeminiError(err);
        res.status(503).json({
          error: msg,
        });
      }
    }
  );

  // Bagian A: Retry a failed card ("Coba lagi") — runs Google Search research + photo & moves to Draft
  router.post(
    '/poll-cards/:id/retry',
    requireAdminAuth,
    requireEditorialAdmin,
    async (req: AdminRequest, res: Response) => {
      try {
        const card = await getDebateCardById(String(req.params.id));
        if (!card) return res.status(404).json({ error: 'Kartu tidak ditemukan.' });

        const settings = await getDebateAdminSettings();
        try {
          const draft = await generateDebateDraftWithAi({
            topic: card.title,
            category: card.category,
            jenisKartu: card.jenisKartu,
            kategoriIndustri: card.kategoriIndustri,
            tujuanInsight: card.tujuanInsight || undefined,
            existingContext: card.context || undefined,
            existingQuestion: card.question || undefined,
            existingOptions: card.options.length >= 2 ? card.options : undefined,
            availableCategories: settings.categories,
          });

          const photoRes = await generateCoverPhotoVariations({
            topic: draft.title || card.title,
            category: draft.category,
            sceneHint: draft.coverSceneHint,
            count: 1,
          });
          if (photoRes.variations.length > 0) {
            await recordAiImageGenerationCost(photoRes.variations.length);
          }

          const firstPhoto = photoRes.variations[0] ?? null;
          const { card: updated } = await updateDebateCard(card.id, {
            title: draft.title,
            category: draft.category,
            context: draft.context,
            narrative: draft.narrative,
            question: draft.question,
            options: draft.options,
            isScale: draft.isScale,
            research: draft.research,
            slides: draft.slides,
            tujuanInsight: draft.tujuanInsight || card.tujuanInsight,
            kategoriIndustri: draft.kategoriIndustri || card.kategoriIndustri,
            pertanyaanPerilakuTerkait: draft.behaviorFollowUp ?? card.pertanyaanPerilakuTerkait,
            coverImageUrl: firstPhoto?.url ?? card.coverImageUrl,
            coverImagePrompt: firstPhoto?.prompt ?? card.coverImagePrompt,
            coverPhotoStatus: firstPhoto ? 'ready' : photoRes.status,
            coverPhotoError: firstPhoto ? null : photoRes.error ?? 'Gagal membuat foto AI.',
            coverIsAiGenerated: firstPhoto ? true : card.coverIsAiGenerated,
            status: 'draft',
            generationError: null,
          });

          return res.json({
            card: updated,
            coverError: firstPhoto ? null : photoRes.error ?? null,
          });
        } catch (aiErr) {
          const friendly = formatFriendlyGeminiError(aiErr);
          const { card: failedCard } = await updateDebateCard(card.id, {
            status: 'failed',
            generationError: friendly,
          });
          return res.status(503).json({
            error: friendly,
            card: failedCard,
          });
        }
      } catch (err) {
        res.status(500).json({
          error: err instanceof Error ? err.message : 'Gagal mencoba ulang pembuatan kartu.',
        });
      }
    }
  );

  // Bagian E: Regenerate cover photo directly for an existing card ("Generate ulang")
  router.post(
    '/poll-cards/:id/regenerate-photo',
    requireAdminAuth,
    requireEditorialAdmin,
    async (req: AdminRequest, res: Response) => {
      try {
        const card = await getDebateCardById(String(req.params.id));
        if (!card) return res.status(404).json({ error: 'Kartu tidak ditemukan.' });

        const photoRes = await generateCoverPhotoVariations({
          topic: card.title,
          category: card.category,
          adminNote: typeof req.body?.adminNote === 'string' ? req.body.adminNote : undefined,
          count: 1,
        });

        if (photoRes.variations.length > 0) {
          await recordAiImageGenerationCost(photoRes.variations.length);
          const chosen = photoRes.variations[0];
          const { card: updated } = await updateDebateCard(card.id, {
            coverImageUrl: chosen.url,
            coverImagePrompt: chosen.prompt,
            coverPhotoStatus: 'ready',
            coverPhotoError: null,
            coverIsAiGenerated: true,
          });
          return res.json({ card: updated, variations: photoRes.variations, status: 'ready' });
        }

        const errMsg = photoRes.error || 'Gagal membuat foto AI.';
        const { card: updated } = await updateDebateCard(card.id, {
          coverPhotoStatus: 'failed',
          coverPhotoError: errMsg,
        });
        return res.status(503).json({
          error: errMsg,
          card: updated,
          variations: [],
          status: 'failed',
        });
      } catch (err) {
        res.status(500).json({
          error: formatFriendlyGeminiError(err),
        });
      }
    }
  );

  // Bagian 1c: Generate 1–2 cover photo variations with optional admin note
  router.post(
    '/poll-cards/generate-photo',
    requireAdminAuth,
    requireEditorialAdmin,
    async (req: AdminRequest, res: Response) => {
      try {
        const topic = typeof req.body?.topic === 'string' ? req.body.topic.trim() : '';
        if (!topic) return res.status(400).json({ error: 'Topik wajib diisi untuk membuat foto.' });

        const count = req.body?.count === 1 ? 1 : 2;
        const result = await generateCoverPhotoVariations({
          topic,
          category: typeof req.body?.category === 'string' ? req.body.category : 'Makanan & Kebiasaan',
          sceneHint: typeof req.body?.sceneHint === 'string' ? req.body.sceneHint : undefined,
          adminNote: typeof req.body?.adminNote === 'string' ? req.body.adminNote : undefined,
          count,
        });

        if (result.variations.length > 0) {
          await recordAiImageGenerationCost(result.variations.length);
        }

        res.json(result);
      } catch (err) {
        res.status(500).json({
          error: err instanceof Error ? err.message : 'Gagal membuat foto AI.',
        });
      }
    }
  );

  // Bagian 1c: Upload licensed own photo (converted to 1080x1080 WebP)
  router.post(
    '/poll-cards/upload-photo',
    requireAdminAuth,
    requireEditorialAdmin,
    async (req: AdminRequest, res: Response) => {
      try {
        const dataUrl = typeof req.body?.dataUrl === 'string' ? req.body.dataUrl : '';
        const slugHint = typeof req.body?.title === 'string' ? req.body.title : 'upload';
        const saved = await saveUploadedCoverPhoto(dataUrl, slugHint);
        res.json({ url: saved.url, isAiGenerated: false });
      } catch (err) {
        res.status(400).json({
          error: err instanceof Error ? err.message : 'Gagal mengunggah foto.',
        });
      }
    }
  );

  // Bagian 3b: Parse bulk pasted text (supports exact attachment format)
  router.post(
    '/poll-cards/bulk-parse',
    requireAdminAuth,
    requireEditorialAdmin,
    async (req: AdminRequest, res: Response) => {
      try {
        const rawText = typeof req.body?.text === 'string' ? req.body.text : '';
        if (!rawText.trim()) {
          return res.status(400).json({ error: 'Tempel daftar topik terlebih dahulu.' });
        }
        const parsed = parseBulkDebateText(rawText);
        res.json({ items: parsed });
      } catch (err) {
        res.status(400).json({
          error: err instanceof Error ? err.message : 'Gagal memproses teks import.',
        });
      }
    }
  );

  // Bagian 3b: Save bulk cards (Draft, Auto-schedule, or Publish Now)
  router.post(
    '/poll-cards/bulk-save',
    requireAdminAuth,
    requireEditorialAdmin,
    async (req: AdminRequest, res: Response) => {
      try {
        const items = Array.isArray(req.body?.items) ? (req.body.items as SaveDebateCardInput[]) : [];
        if (items.length === 0) {
          return res.status(400).json({ error: 'Tidak ada kartu untuk disimpan.' });
        }
        const mode =
          req.body?.mode === 'auto_schedule' || req.body?.mode === 'publish_now'
            ? req.body.mode
            : 'draft';
        const perDay = typeof req.body?.perDay === 'number' ? req.body.perDay : undefined;
        const wibHours = Array.isArray(req.body?.wibHours) ? req.body.wibHours : undefined;

        const result = await bulkCreateDebateCards({
          items,
          mode,
          perDay,
          wibHours,
          actorEmail: req.adminUser!.email,
        });

        await appendAuditLog({
          articleId: null,
          articleTitle: null,
          actorEmail: req.adminUser!.email,
          actorRole: req.adminUser!.role,
          action: 'BULK_IMPORT_DEBATE_CARDS',
          summary: `Import massal ${result.created.length} kartu (${mode}), dilewati ${result.skipped.length}`,
        });

        res.status(201).json(result);
      } catch (err) {
        res.status(400).json({
          error: err instanceof Error ? err.message : 'Gagal menyimpan import massal.',
        });
      }
    }
  );

  // Bagian 2 & 3 & 1c: Poll settings & AI image cost dashboard
  router.get(
    '/poll-settings',
    requireAdminAuth,
    requireEditorialAdmin,
    async (_req: AdminRequest, res: Response) => {
      try {
        const settings = await getDebateAdminSettings();
        res.json({ settings });
      } catch (err) {
        res.status(500).json({ error: err instanceof Error ? err.message : 'Gagal memuat pengaturan.' });
      }
    }
  );

  router.put(
    '/poll-settings',
    requireAdminAuth,
    requireEditorialAdmin,
    async (req: AdminRequest, res: Response) => {
      try {
        const settings = await updateDebateAdminSettings(req.body || {});
        res.json({ settings });
      } catch (err) {
        res.status(400).json({ error: err instanceof Error ? err.message : 'Gagal menyimpan pengaturan.' });
      }
    }
  );

  // Bagian 6 & 7: Insights dashboard (allows super_admin, editor, AND klien scoped to assignedIndustries)
  router.get('/insights', requireAdminAuth, async (req: AdminRequest, res: Response) => {
    try {
      const user = req.adminUser!;
      const allowedIndustries =
        user.role === 'klien' ? user.assignedIndustries ?? [] : null;

      const payload = await computeDebateInsights({
        industry: typeof req.query.industry === 'string' ? req.query.industry : null,
        jenis: typeof req.query.jenis === 'string' ? req.query.jenis : null,
        fromDate: typeof req.query.fromDate === 'string' ? req.query.fromDate : null,
        toDate: typeof req.query.toDate === 'string' ? req.query.toDate : null,
        excludeTooFast: req.query.excludeTooFast !== 'false',
        excludeAdminOrTest: req.query.excludeAdminOrTest !== 'false',
        excludeRefPoll: req.query.excludeRefPoll === 'true',
        sponsoredOnly: req.query.sponsoredOnly === 'true',
        allowedIndustries,
        includeMembershipAnalytics: user.role !== 'klien',
      });

      res.json(payload);
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Gagal memuat laporan Insight.',
      });
    }
  });

  // Bagian 6: Export Aggregate CSV (ZERO user IDs / ZERO per-person data)
  router.get('/insights/export-csv', requireAdminAuth, async (req: AdminRequest, res: Response) => {
    try {
      const user = req.adminUser!;
      const allowedIndustries =
        user.role === 'klien' ? user.assignedIndustries ?? [] : null;

      const payload = await computeDebateInsights({
        industry: typeof req.query.industry === 'string' ? req.query.industry : null,
        jenis: typeof req.query.jenis === 'string' ? req.query.jenis : null,
        fromDate: typeof req.query.fromDate === 'string' ? req.query.fromDate : null,
        toDate: typeof req.query.toDate === 'string' ? req.query.toDate : null,
        excludeTooFast: req.query.excludeTooFast !== 'false',
        excludeAdminOrTest: req.query.excludeAdminOrTest !== 'false',
        excludeRefPoll: req.query.excludeRefPoll === 'true',
        sponsoredOnly: req.query.sponsoredOnly === 'true',
        allowedIndustries,
      });

      const csv = buildAggregateInsightsCsv(payload);
      const dateStr = new Date().toISOString().slice(0, 10);
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="kurioz-insight-agregat-${dateStr}.csv"`
      );
      res.send(csv);
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Gagal mengekspor CSV Insight.',
      });
    }
  });

  // ============================================================
  // ADMIN COMMENT MODERATION & ANALYTICS (/api/admin/comments/...)
  // ============================================================

  router.get(
    '/comments/overview',
    requireAdminAuth,
    requireEditorialAdmin,
    async (_req: AdminRequest, res: Response) => {
      try {
        const metrics = await getVoterMetricsForCommentAnalytics();
        const overview = await getAdminCommentsOverview(metrics);
        res.json(overview);
      } catch (err) {
        res.status(500).json({
          error: err instanceof Error ? err.message : 'Gagal memuat moderasi komentar.',
        });
      }
    }
  );

  router.post(
    '/comments/:commentId/moderate',
    requireAdminAuth,
    requireEditorialAdmin,
    async (req: AdminRequest, res: Response) => {
      try {
        const action = req.body?.action;
        if (action !== 'approve' && action !== 'delete') {
          return res.status(400).json({ error: 'Aksi moderasi harus approve atau delete.' });
        }
        const commentId = String(req.params.commentId || '').trim().slice(0, 80);
        const result = await adminModerateDebateComment({ commentId, action });
        if (!result.ok) {
          return res.status(404).json({ error: result.error || 'Komentar tidak ditemukan.' });
        }
        await appendAuditLog({
          articleId: commentId,
          articleTitle: null,
          actorEmail: req.adminUser!.email,
          actorRole: req.adminUser!.role,
          action: action === 'approve' ? 'APPROVE_COMMENT' : 'DELETE_COMMENT',
          summary:
            action === 'approve'
              ? `Menampilkan kembali komentar ${commentId}`
              : `Menghapus komentar ${commentId}`,
        });
        res.json(result);
      } catch (err) {
        res.status(500).json({
          error: err instanceof Error ? err.message : 'Gagal memproses moderasi komentar.',
        });
      }
    }
  );

  router.post(
    '/comments/users/:userId/ban',
    requireAdminAuth,
    requireEditorialAdmin,
    async (req: AdminRequest, res: Response) => {
      try {
        const userId = String(req.params.userId || '').trim().slice(0, 128);
        if (!userId) {
          return res.status(400).json({ error: 'ID pengguna tidak valid.' });
        }
        const banned = Boolean(req.body?.banned);
        const reason = typeof req.body?.reason === 'string' ? req.body.reason : undefined;
        const result = await adminSetUserCommentBan({ userId, banned, reason });
        await appendAuditLog({
          articleId: null,
          articleTitle: null,
          actorEmail: req.adminUser!.email,
          actorRole: req.adminUser!.role,
          action: banned ? 'BAN_COMMENT_USER' : 'UNBAN_COMMENT_USER',
          summary: banned
            ? `Memblokir user ${userId} dari kolom komentar`
            : `Membuka blokir komentar untuk user ${userId}`,
        });
        res.json(result);
      } catch (err) {
        res.status(500).json({
          error: err instanceof Error ? err.message : 'Gagal memperbarui status blokir user.',
        });
      }
    }
  );

  router.post(
    '/comments/official-reply',
    requireAdminAuth,
    requireEditorialAdmin,
    async (req: AdminRequest, res: Response) => {
      try {
        const cardId = String(req.body?.cardId || '').trim().slice(0, 80);
        const parentId =
          typeof req.body?.parentId === 'string' && req.body.parentId.trim()
            ? req.body.parentId.trim().slice(0, 80)
            : null;
        const body = typeof req.body?.body === 'string' ? req.body.body : '';
        const card = await getDebateCardById(cardId);
        if (!card) {
          return res.status(404).json({ error: 'Kartu polling tidak ditemukan.' });
        }
        const result = await createDebateComment({
          card,
          parentId,
          body,
          userId: `admin:${req.adminUser!.id}`,
          userDisplayName: 'Kurioz',
          userVoteChoice: card.options[0]?.id || 'A',
          isAdmin: true,
        });
        res.status(result.statusCode).json(result);
      } catch (err) {
        res.status(500).json({
          error: err instanceof Error ? err.message : 'Gagal mengirim balasan resmi Kurioz.',
        });
      }
    }
  );

  // ============================================================
  // ADMIN TOPIC SUGGESTIONS ("Usulan Topik") & WEEKLY POLL CANDIDATES
  // ============================================================

  router.get(
    '/topic-suggestions',
    requireAdminAuth,
    requireEditorialAdmin,
    async (_req: AdminRequest, res: Response) => {
      try {
        const [suggestions, weeklyPoll] = await Promise.all([
          listTopicSuggestionsForAdmin(),
          getWeeklyPollCandidatesView(null),
        ]);
        const pendingCount = suggestions.filter((s) => s.status === 'pending').length;
        res.json({ suggestions, pendingCount, weeklyPoll });
      } catch (err) {
        res.status(500).json({
          error: err instanceof Error ? err.message : 'Gagal memuat antrean usulan topik.',
        });
      }
    }
  );

  router.post(
    '/topic-suggestions/:id/action',
    requireAdminAuth,
    requireEditorialAdmin,
    async (req: AdminRequest, res: Response) => {
      try {
        const id = String(req.params.id || '').trim().slice(0, 80);
        const action = req.body?.action;
        if (
          action !== 'accept' &&
          action !== 'edit_and_accept' &&
          action !== 'save' &&
          action !== 'reject'
        ) {
          return res
            .status(400)
            .json({ error: 'Aksi harus accept, edit_and_accept, save, atau reject.' });
        }
        const suggestion = await getTopicSuggestionById(id);
        if (!suggestion) {
          return res.status(404).json({ error: 'Usulan topik tidak ditemukan.' });
        }
        const adminNote =
          typeof req.body?.adminNote === 'string' ? req.body.adminNote.trim().slice(0, 200) : null;
        const rejectionReason =
          action === 'reject'
            ? (typeof req.body?.rejectionReason === 'string' && req.body.rejectionReason.trim()
                ? req.body.rejectionReason.trim().slice(0, 180)
                : 'Belum sesuai jadwal atau tema redaksi saat ini.')
            : undefined;

        const editedTitle =
          typeof req.body?.editedTitle === 'string' && req.body.editedTitle.trim()
            ? req.body.editedTitle.trim().slice(0, 80)
            : undefined;
        const editedOptions = Array.isArray(req.body?.editedOptions)
          ? (req.body.editedOptions as unknown[])
              .map((o) => String(o || '').trim().slice(0, 24))
              .filter(Boolean)
              .slice(0, 4)
          : undefined;
        const editedCategory =
          typeof req.body?.editedCategory === 'string' && req.body.editedCategory.trim()
            ? req.body.editedCategory.trim().slice(0, 60)
            : undefined;
        const editedReason =
          typeof req.body?.editedReason === 'string'
            ? req.body.editedReason.trim().slice(0, 200)
            : undefined;

        const effectiveTitle = editedTitle || suggestion.polishedTitle || suggestion.title;
        const effectiveOptions =
          editedOptions && editedOptions.length >= 2
            ? editedOptions
            : suggestion.polishedOptions && suggestion.polishedOptions.length >= 2
              ? suggestion.polishedOptions
              : suggestion.options;
        const effectiveCategory = editedCategory || suggestion.category || 'Makanan & Kebiasaan';
        const effectiveReason =
          editedReason !== undefined ? editedReason : suggestion.reason || '';

        const isAccepting = action === 'accept' || action === 'edit_and_accept';
        let createdCardId: string | null = suggestion.linkedCardId;
        let aiEnriched = false;
        let aiWarning: string | null = null;

        if (isAccepting && !createdCardId) {
          const letters = ['A', 'B', 'C', 'D'];
          const draftCard = await createDebateCard(
            {
              title: effectiveTitle,
              category: effectiveCategory,
              context:
                effectiveReason ||
                `Topik usulan warga Kurioz (${suggestion.authorNickname}): ${effectiveTitle}`,
              narrative:
                effectiveReason ||
                `Topik ini diusulkan oleh ${suggestion.authorNickname}. Silakan tinjau narasi dan slide sebelum terbit.`,
              question: `${effectiveTitle.replace(/\?*$/, '')}?`,
              options: effectiveOptions.map((label, idx) => ({
                id: letters[idx] || `O${idx + 1}`,
                label,
              })),
              tags: suggestion.suggestedTags || [],
              status: 'draft',
              jenisKartu: 'RINGAN',
              suggestedByNickname: suggestion.authorNickname,
              suggestionId: suggestion.id,
            },
            req.adminUser!.email
          );
          createdCardId = draftCard.id;

          // Run existing AI research + cover photo pipeline automatically when accepting (best-effort)
          if (req.body?.runAiPipeline !== false) {
            try {
              const settings = await getDebateAdminSettings();
              const aiDraft = await generateDebateDraftWithAi({
                topic: effectiveTitle,
                category: effectiveCategory,
                jenisKartu: 'RINGAN',
                existingContext: effectiveReason || undefined,
                existingQuestion: `${effectiveTitle.replace(/\?*$/, '')}?`,
                existingOptions: draftCard.options,
                availableCategories: settings.categories,
              });

              const photoRes = await generateCoverPhotoVariations({
                topic: aiDraft.title || effectiveTitle,
                category: aiDraft.category || effectiveCategory,
                sceneHint: aiDraft.coverSceneHint,
                count: 1,
              });
              if (photoRes.variations.length > 0) {
                await recordAiImageGenerationCost(photoRes.variations.length);
              }
              const firstPhoto = photoRes.variations[0] ?? null;

              await updateDebateCard(draftCard.id, {
                title: aiDraft.title || effectiveTitle,
                category: aiDraft.category || effectiveCategory,
                context: aiDraft.context,
                narrative: aiDraft.narrative,
                question: aiDraft.question,
                options: aiDraft.options,
                isScale: aiDraft.isScale,
                research: aiDraft.research,
                slides: aiDraft.slides,
                tujuanInsight: aiDraft.tujuanInsight,
                kategoriIndustri: aiDraft.kategoriIndustri,
                pertanyaanPerilakuTerkait: aiDraft.behaviorFollowUp ?? null,
                coverImageUrl: firstPhoto?.url ?? null,
                coverImagePrompt: firstPhoto?.prompt ?? null,
                coverPhotoStatus: firstPhoto ? 'ready' : photoRes.status,
                coverPhotoError: firstPhoto ? null : photoRes.error ?? null,
                coverIsAiGenerated: Boolean(firstPhoto),
                status: 'draft',
                generationError: null,
              });
              aiEnriched = true;
              if (!firstPhoto && photoRes.error) {
                aiWarning = `Riset AI selesai, tapi foto cover gagal: ${photoRes.error}`;
              }
            } catch (aiErr) {
              aiWarning = `Draft berhasil dibuat, tapi Bantu AI perlu dijalankan ulang di editor (${formatFriendlyGeminiError(aiErr)}).`;
            }
          }
        }

        const nextStatus = isAccepting
          ? 'accepted'
          : action === 'save'
            ? 'saved'
            : 'rejected';
        const updated = await updateTopicSuggestionStatus({
          id: suggestion.id,
          status: nextStatus,
          linkedCardId: createdCardId,
          adminNote,
          rejectionReason,
          editedTitle,
          editedOptions: editedOptions && editedOptions.length >= 2 ? editedOptions : undefined,
          editedCategory,
          editedReason,
        });

        await appendAuditLog({
          articleId: createdCardId,
          articleTitle: effectiveTitle,
          actorEmail: req.adminUser!.email,
          actorRole: req.adminUser!.role,
          action: `TOPIC_SUGGESTION_${action.toUpperCase()}`,
          summary: `${
            isAccepting ? 'Menerima' : action === 'save' ? 'Menyimpan' : 'Menolak'
          } usulan topik "${effectiveTitle}" dari ${suggestion.authorNickname}`,
        });

        res.json({ ok: true, suggestion: updated, createdCardId, aiEnriched, aiWarning });
      } catch (err) {
        res.status(400).json({
          error: err instanceof Error ? err.message : 'Gagal memproses usulan topik.',
        });
      }
    }
  );

  router.put(
    '/weekly-poll-candidates',
    requireAdminAuth,
    requireEditorialAdmin,
    async (req: AdminRequest, res: Response) => {
      try {
        const candidates = Array.isArray(req.body?.candidates) ? req.body.candidates : [];
        const view = await updateWeeklyPollCandidatesAdmin(candidates);
        res.json({ ok: true, weeklyPoll: view });
      } catch (err) {
        res.status(400).json({
          error: err instanceof Error ? err.message : 'Gagal menyimpan kandidat Poll Hari Ini.',
        });
      }
    }
  );

  // ================= BRIEF BRAND & DAFTAR TUNGGU TREN =================

  router.get(
    '/brand-briefs',
    requireAdminAuth,
    requireEditorialAdmin,
    async (_req: AdminRequest, res: Response) => {
      try {
        const [briefs, waitlist] = await Promise.all([
          listBrandBriefs(),
          listBrandWaitlistEntries(),
        ]);
        const newCount = briefs.filter((b) => b.status === 'Baru').length;
        res.json({ ok: true, briefs, waitlist, newCount });
      } catch (err) {
        res.status(500).json({
          error: err instanceof Error ? err.message : 'Gagal memuat daftar brief brand.',
        });
      }
    }
  );

  router.patch(
    '/brand-briefs/:id',
    requireAdminAuth,
    requireEditorialAdmin,
    async (req: AdminRequest, res: Response) => {
      try {
        const briefId = String(req.params.id || '').trim();
        const rawStatus = req.body?.status;
        const parsedStatus = rawStatus !== undefined ? normalizeBriefStatus(rawStatus) : undefined;
        if (rawStatus !== undefined && !parsedStatus) {
          return res.status(400).json({ error: 'Status brief tidak valid.' });
        }
        const internalNotes =
          typeof req.body?.internalNotes === 'string' ? req.body.internalNotes : undefined;

        const updated = await updateBrandBrief(briefId, {
          ...(parsedStatus ? { status: parsedStatus } : {}),
          ...(internalNotes !== undefined ? { internalNotes } : {}),
        });
        if (!updated) {
          return res.status(404).json({ error: 'Brief brand tidak ditemukan.' });
        }

        await appendAuditLog({
          articleId: updated.id,
          articleTitle: updated.brandName,
          actorEmail: req.adminUser!.email,
          actorRole: req.adminUser!.role,
          action: 'UPDATE_BRAND_BRIEF',
          summary: `Memperbarui brief "${updated.brandName}" (status: ${updated.status})`,
        });

        res.json({ ok: true, brief: updated });
      } catch (err) {
        res.status(400).json({
          error: err instanceof Error ? err.message : 'Gagal memperbarui brief brand.',
        });
      }
    }
  );

  router.post(
    '/brand-briefs/:id/create-poll',
    requireAdminAuth,
    requireEditorialAdmin,
    async (req: AdminRequest, res: Response) => {
      try {
        const briefId = String(req.params.id || '').trim();
        const brief = await getBrandBriefById(briefId);
        if (!brief) {
          return res.status(404).json({ error: 'Brief brand tidak ditemukan.' });
        }

        const cleanTitle = brief.inquiry.replace(/\s+/g, ' ').trim().slice(0, 80);
        const createdCard = await createDebateCard(
          {
            category: 'Brand',
            title: cleanTitle || `Polling bersponsor ${brief.brandName}`,
            context: brief.inquiry,
            narrative: brief.inquiry,
            question: cleanTitle.endsWith('?') ? cleanTitle : `${cleanTitle}?`,
            options: [
              { id: 'A', label: 'Pilihan pertama' },
              { id: 'B', label: 'Pilihan kedua' },
            ],
            isSponsored: true,
            sponsorName: brief.brandName,
            jenisKartu: 'INSIGHT',
            tujuanInsight: `Brief brand ${brief.brandName} (${brief.id}): ${brief.inquiry}`,
            kategoriIndustri: 'Lainnya',
            status: 'draft',
          },
          req.adminUser!.email
        );

        const updatedBrief = await updateBrandBrief(brief.id, {
          status: 'Draf',
          linkedCardId: createdCard.id,
        });

        await appendAuditLog({
          articleId: createdCard.id,
          articleTitle: createdCard.title,
          actorEmail: req.adminUser!.email,
          actorRole: req.adminUser!.role,
          action: 'CREATE_SPONSORED_POLL_FROM_BRIEF',
          summary: `Membuat draf polling bersponsor untuk "${brief.brandName}" dari brief ${brief.id}`,
        });

        res.status(201).json({
          ok: true,
          card: createdCard,
          brief: updatedBrief,
        });
      } catch (err) {
        res.status(400).json({
          error:
            err instanceof Error
              ? err.message
              : 'Gagal membuat draf polling bersponsor dari brief.',
        });
      }
    }
  );

  // ================= ADMIN WARGA KURIOZ & KOLEKSI V2 =================

  router.get(
    '/warga-cards',
    requireAdminAuth,
    requireEditorialAdmin,
    async (_req: AdminRequest, res: Response) => {
      try {
        const overview = await listAdminWargaCardsOverview();
        res.json(overview);
      } catch (err) {
        res.status(500).json({
          error: err instanceof Error ? err.message : 'Gagal memuat daftar kartu Warga Kurioz.',
        });
      }
    }
  );

  router.post(
    '/warga-cards/:cardId/regenerate',
    requireAdminAuth,
    requireEditorialAdmin,
    async (req: AdminRequest, res: Response) => {
      try {
        const rawId = String(req.params.cardId || '').trim();
        if (!isValidWargaCardId(rawId)) {
          return res.status(400).json({ error: 'ID kartu Warga Kurioz tidak valid.' });
        }
        const mode = req.body?.mode === 'vector' ? 'vector' : 'ai';
        const result = await regenerateAdminWargaCardAsset(rawId, mode);
        if (!result.ok) {
          return res
            .status(500)
            .json({ error: result.error || 'Gagal membuat ulang ilustrasi karakter.' });
        }
        await appendAuditLog({
          articleId: rawId,
          articleTitle: result.cardName ?? rawId,
          actorEmail: req.adminUser!.email,
          actorRole: req.adminUser!.role,
          action: 'REGENERATE_WARGA_CARD',
          summary: `Generate ulang ilustrasi Warga Kurioz "${result.cardName ?? rawId}" (mode: ${mode})`,
        });
        res.json(result);
      } catch (err) {
        res.status(500).json({
          error: err instanceof Error ? err.message : 'Gagal membuat ulang ilustrasi karakter.',
        });
      }
    }
  );

  router.get(
    '/koleksi-preview/:shareCode',
    requireAdminAuth,
    requireEditorialAdmin,
    async (req: AdminRequest, res: Response) => {
      try {
        const shareCode = sanitizeShareCode(req.params.shareCode);
        if (!shareCode) {
          return res.status(400).json({ error: 'Format share code tidak valid.' });
        }
        const preview = await getAdminKoleksiPreviewByShareCode(shareCode);
        if (!preview.ok) {
          return res
            .status(404)
            .json({ error: preview.error || 'Pengguna dengan share code tersebut tidak ditemukan.' });
        }
        res.json({ ok: true, preview });
      } catch (err) {
        res.status(500).json({
          error: err instanceof Error ? err.message : 'Gagal memuat pratinjau koleksi.',
        });
      }
    }
  );
}

// ============================================================
// PUBLIC ROUTES (/api/public/...)
// ============================================================

export function registerDebatePublicRoutes(router: Router): void {
  // Bagian 1 & 2: Public debate poll card feed (ZERO internal fields; identity from verified headers only)
  router.get('/poll-cards', async (req: Request, res: Response) => {
    try {
      const auth = await resolveReaderAuth(req);
      const rawMode = typeof req.query.mode === 'string' ? req.query.mode.trim().toLowerCase() : '';
      const mode =
        rawMode === 'populer'
          ? 'populer'
          : rawMode === 'category'
            ? 'category'
            : rawMode === 'untukmu'
              ? 'untukmu'
              : null;
      const category = typeof req.query.category === 'string' ? req.query.category : null;
      const search = typeof req.query.search === 'string' ? req.query.search : null;
      const excludeVoted =
        req.query.excludeVoted === '1' || req.query.excludeVoted === 'true';

      const feed = await composePublicDebateFeed({
        mode,
        category,
        search,
        anonymousId: auth.verifiedAnonymousId,
        userId: auth.userId,
        excludeVoted,
      });

      res.json(feed);
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Gagal memuat kartu polling.',
      });
    }
  });

  // Public site info (COMPANY_LEGAL_NAME, BRAND_CONTACT_EMAIL, PILOT_SLOTS_LEFT, pricing)
  router.get('/site-info', async (_req: Request, res: Response) => {
    try {
      const settings = await getDebateAdminSettings();
      const companyLegalName = (settings.companyLegalName || '').trim();
      const brandContactEmail = (settings.brandContactEmail || 'brand@kurioz.id').trim();
      const pilotSlotsLeft = Math.max(0, Math.round(settings.pilotSlotsLeft ?? 10));
      const pricePerResponseIdr = Math.max(100, Math.round(settings.pricePerResponseIdr ?? 1000));
      const minSponsoredPriceIdr = Math.max(
        50_000,
        Math.round(settings.minSponsoredPriceIdr ?? 500_000)
      );
      const customResearchStartPriceIdr = Math.max(
        100_000,
        Math.round(settings.customResearchStartPriceIdr ?? 3_500_000)
      );
      res.json({
        companyLegalName,
        COMPANY_LEGAL_NAME: companyLegalName,
        brandContactEmail,
        BRAND_CONTACT_EMAIL: brandContactEmail,
        pilotSlotsLeft,
        PILOT_SLOTS_LEFT: pilotSlotsLeft,
        pricePerResponseIdr,
        minSponsoredPriceIdr,
        customResearchStartPriceIdr,
      });
    } catch {
      res.json({
        companyLegalName: 'PT Digitalisasi Bisnis Indonesia',
        COMPANY_LEGAL_NAME: 'PT Digitalisasi Bisnis Indonesia',
        brandContactEmail: 'brand@kurioz.id',
        BRAND_CONTACT_EMAIL: 'brand@kurioz.id',
        pilotSlotsLeft: 10,
        PILOT_SLOTS_LEFT: 10,
        pricePerResponseIdr: 1000,
        minSponsoredPriceIdr: 500000,
        customResearchStartPriceIdr: 3500000,
      });
    }
  });

  // Public Brand Brief submission (anti-spam: 3/hour/IP + honeypot + consent validation)
  router.post('/brand-briefs', async (req: Request, res: Response) => {
    try {
      const honeypot = typeof req.body?.website === 'string' ? req.body.website.trim() : '';
      if (honeypot.length > 0) {
        // Silent accept for bots without storing or notifying
        return res.json({
          ok: true,
          message: 'Brief diterima. Kami membalas lewat email dalam 1 hari kerja.',
        });
      }

      const ipHash = hashClientIp(getClientIpFromRequest(req)) || 'guest';
      const limit = checkBriefRateLimit(ipHash);
      if (!limit.allowed) {
        res.setHeader('Retry-After', String(limit.retryAfterSeconds));
        return res.status(429).json({
          error:
            'Terlalu banyak kiriman dari jaringan ini. Coba lagi dalam beberapa menit atau hubungi kami lewat email.',
          retryAfterSeconds: limit.retryAfterSeconds,
        });
      }

      const settings = await getDebateAdminSettings();
      const brief = await createBrandBrief({
        name: String(req.body?.name ?? ''),
        brandName: String(req.body?.brandName ?? ''),
        workEmail: String(req.body?.workEmail ?? ''),
        whatsapp: typeof req.body?.whatsapp === 'string' ? req.body.whatsapp : '',
        inquiry: String(req.body?.inquiry ?? ''),
        targetResponses: req.body?.targetResponses,
        consentAccepted: req.body?.consentAccepted === true,
        notifyEmail: settings.brandContactEmail || 'brand@kurioz.id',
      });

      const isAdminOrTest = isRequestFromAdminSession(req);
      void recordDebateAnalyticsEvent({
        event: 'brand_brief_submit',
        actorKey: `guest:${ipHash}`,
        meta: {
          targetResponses: brief.targetResponses,
        },
        isAdminOrTest,
      }).catch(() => {});

      res.status(201).json({
        ok: true,
        briefId: brief.id,
        message: 'Brief diterima. Kami membalas lewat email dalam 1 hari kerja.',
      });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Gagal mengirim brief.',
      });
    }
  });

  // Public Monthly Trend Report waitlist submission (no purchase, waitlist only)
  router.post('/brand-waitlist', async (req: Request, res: Response) => {
    try {
      const honeypot = typeof req.body?.website === 'string' ? req.body.website.trim() : '';
      if (honeypot.length > 0) {
        return res.json({
          ok: true,
          message: 'Kamu sudah masuk daftar tunggu laporan tren bulanan.',
        });
      }

      const ipHash = hashClientIp(getClientIpFromRequest(req)) || 'guest';
      const limit = checkWaitlistRateLimit(ipHash);
      if (!limit.allowed) {
        res.setHeader('Retry-After', String(limit.retryAfterSeconds));
        return res.status(429).json({
          error: 'Terlalu banyak permintaan. Coba lagi beberapa saat lagi.',
          retryAfterSeconds: limit.retryAfterSeconds,
        });
      }

      const entry = await createBrandWaitlistEntry({
        name: String(req.body?.name ?? ''),
        email: String(req.body?.email ?? ''),
        category: String(req.body?.category ?? ''),
      });

      const isAdminOrTest = isRequestFromAdminSession(req);
      void recordDebateAnalyticsEvent({
        event: 'brand_waitlist_submit',
        actorKey: `guest:${ipHash}`,
        meta: { category: entry.category },
        isAdminOrTest,
      }).catch(() => {});

      res.status(201).json({
        ok: true,
        entryId: entry.id,
        message: 'Kamu sudah masuk daftar tunggu laporan tren bulanan.',
      });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Gagal mendaftar daftar tunggu.',
      });
    }
  });

  // Fast fuzzy + Indonesian synonym search endpoint (MUST be registered before /poll-cards/:slugOrId)
  router.get('/poll-cards/search', async (req: Request, res: Response) => {
    try {
      const auth = await resolveReaderAuth(req);
      const rawQuery = typeof req.query.q === 'string' ? req.query.q : '';
      const query = rawQuery.replace(/\s+/g, ' ').trim().slice(0, 80);

      const searchResult = await searchPublicDebateCards({
        query,
        anonymousId: auth.verifiedAnonymousId,
        userId: auth.userId,
      });

      let recentSearches: string[] = [];
      if (auth.isAuthenticated) {
        if (query.length >= 2) {
          recentSearches = recordReaderSearchQuery({
            anonymousId: auth.effectiveAnonymousId,
            userId: auth.userId,
            query,
          });
        } else {
          recentSearches = getReaderInterestProfile({
            anonymousId: auth.effectiveAnonymousId,
            userId: auth.userId,
          }).recentSearches;
        }
      }

      if (query.length >= 2) {
        const actorKey = auth.userId
          ? `uid:${auth.userId}`
          : auth.verifiedAnonymousId
            ? `anon:${auth.verifiedAnonymousId}`
            : `guest:${hashClientIp(getClientIpFromRequest(req)) || 'anon'}`;
        const isAdminOrTest =
          (await isVerifiedEditorialAdminEmail(auth.fbUser?.email)) || isRequestFromAdminSession(req);
        void recordDebateAnalyticsEvent({
          event: 'search_query',
          actorKey,
          action: query.toLowerCase(),
          meta: { query: query.toLowerCase(), resultCount: searchResult.results.length },
          isAdminOrTest,
        }).catch(() => {});
        if (searchResult.results.length === 0) {
          void recordDebateAnalyticsEvent({
            event: 'search_no_result',
            actorKey,
            action: query.toLowerCase(),
            meta: { query: query.toLowerCase() },
            isAdminOrTest,
          }).catch(() => {});
        }
      }

      res.json({
        ok: true,
        ...searchResult,
        recentSearches,
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Gagal mencari polling.',
      });
    }
  });

  // Single public card lookup by slug or id (for /poll/:slug sharing)
  router.get('/poll-cards/:slugOrId', async (req: Request, res: Response) => {
    try {
      const card = await getDebateCardBySlugOrId(String(req.params.slugOrId || ''));
      if (!card) {
        return res.status(404).json({ error: 'Kartu polling tidak ditemukan.' });
      }
      const auth = await resolveReaderAuth(req);
      const voteSummary = buildPublicVoteSummaryForCard({
        card,
        anonymousId: auth.verifiedAnonymousId,
        userId: auth.userId,
      });
      const commentCount = card.isSensitive ? 0 : await getApprovedCommentCountForCard(card.id);
      const publicCard = toPublicDebatePollCard(card, voteSummary.totalVotes, commentCount);
      res.json({ card: { ...publicCard, voteSummary } });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Gagal memuat kartu polling.',
      });
    }
  });

  // Bagian 1 & 8 + P1 #8: Submit debate poll vote (REQUIRES verified deviceSecret header OR Firebase login)
  router.post('/poll-cards/:id/vote', async (req: Request, res: Response) => {
    try {
      const auth = await resolveReaderAuth(req);
      if (!auth.isAuthenticated) {
        return res.status(401).json({ error: 'Autentikasi perangkat atau login diperlukan.' });
      }

      const cardId = String(req.params.id || '').trim().slice(0, 80);
      const choice = typeof req.body?.choice === 'string' ? req.body.choice.trim().slice(0, 12) : '';

      if (!cardId || !choice) {
        return res.status(400).json({ error: 'Data voting tidak lengkap.' });
      }

      const isEditorialFirebaseAdmin = await isVerifiedEditorialAdminEmail(auth.fbUser?.email);
      const isAdminOrTest =
        isEditorialFirebaseAdmin ||
        isRequestFromAdminSession(req) ||
        Boolean(req.body?.isTestVote);
      const refShareCode = sanitizeShareCode(req.body?.refPollSharer);
      const fromRefPoll = Boolean(req.body?.fromRefPoll || refShareCode);

      const voteMethod =
        req.body?.voteMethod === 'swipe' || req.body?.voteMethod === 'tap'
          ? (req.body.voteMethod as 'swipe' | 'tap')
          : null;
      const rawFeedSource = req.body?.feedSource;
      const feedSource: FeedSourceType | null =
        rawFeedSource === 'minat' ||
        rawFeedSource === 'ramai' ||
        rawFeedSource === 'eksplorasi' ||
        rawFeedSource === 'wajib'
          ? rawFeedSource
          : null;

      const entryPath =
        req.body?.entryPath === 'share_link' || fromRefPoll
          ? ('share_link' as const)
          : req.body?.entryPath === 'beranda'
            ? ('beranda' as const)
            : null;
      const entrySource =
        typeof req.body?.entrySource === 'string' && req.body.entrySource.trim()
          ? req.body.entrySource.trim().slice(0, 48)
          : null;
      const sessionId =
        typeof req.body?.sessionId === 'string' && req.body.sessionId.trim()
          ? req.body.sessionId.trim().slice(0, 64)
          : null;

      const result = await submitDebatePollVote({
        cardId,
        choice,
        anonymousId: auth.effectiveAnonymousId,
        userId: auth.userId,
        displayedOptionOrder: Array.isArray(req.body?.displayedOptionOrder)
          ? req.body.displayedOptionOrder
          : undefined,
        timeToVoteMs:
          typeof req.body?.timeToVoteMs === 'number' ? req.body.timeToVoteMs : null,
        voteMethod,
        feedSource,
        isUndoChange: Boolean(req.body?.isUndoChange),
        fromRefPoll,
        refPollSharer: refShareCode || null,
        entryPath,
        entrySource,
        sessionId,
        openedContextSlide: Boolean(req.body?.openedContextSlide),
        isAdminOrTest,
        ip: getClientIpFromRequest(req),
      });

      // Voting itself gives 0 points. If user voted on Poll Hari Ini, track 7-day consecutive weekly bonus!
      let weeklyBonusAwarded = 0;
      let pollOfDayConsecutiveDays = 0;
      let leveledUpTo: string | null = null;
      let updatedProfile = null;
      if (result.ok && !Boolean(req.body?.isUndoChange)) {
        const votedCard = await getDebateCardById(cardId);
        if (votedCard?.isPollOfTheDay) {
          const streakRes = recordPollOfDayParticipation({
            anonymousId: auth.effectiveAnonymousId,
            userId: auth.userId,
          });
          weeklyBonusAwarded = streakRes.weeklyBonusAwarded;
          pollOfDayConsecutiveDays = streakRes.consecutiveDays;
          leveledUpTo = streakRes.leveledUpTo;
          updatedProfile = toPublicReaderProfile(streakRes.profile);
        }
      }

      res.status(result.statusCode).json({
        ...result,
        ...(weeklyBonusAwarded > 0
          ? { weeklyBonusAwarded, pollOfDayConsecutiveDays, leveledUpTo, profile: updatedProfile }
          : pollOfDayConsecutiveDays > 0
            ? { pollOfDayConsecutiveDays }
            : {}),
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Gagal mengirim suara.',
      });
    }
  });

  // Bagian 4: Submit behavior follow-up answer ("Ucapan vs Perilaku")
  router.post('/poll-cards/:id/behavior-vote', async (req: Request, res: Response) => {
    try {
      const auth = await resolveReaderAuth(req);
      if (!auth.isAuthenticated) {
        return res.status(401).json({ error: 'Autentikasi perangkat atau login diperlukan.' });
      }
      const cardId = String(req.params.id || '').trim().slice(0, 80);
      const behaviorChoice =
        typeof req.body?.behaviorChoice === 'string' ? req.body.behaviorChoice.trim().slice(0, 12) : '';

      if (!cardId || !behaviorChoice) {
        return res.status(400).json({ error: 'Data jawaban lanjutan tidak lengkap.' });
      }

      const result = await submitBehaviorFollowUpVote({
        cardId,
        behaviorChoice,
        anonymousId: auth.effectiveAnonymousId,
        userId: auth.userId,
      });

      res.status(result.ok ? 200 : 400).json(result);
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Gagal menyimpan jawaban lanjutan.',
      });
    }
  });

  // Track card impression / share / save counters
  router.post('/poll-cards/:id/event', async (req: Request, res: Response) => {
    try {
      const cardId = String(req.params.id || '').trim().slice(0, 80);
      const event = req.body?.event;
      if (event !== 'impression' && event !== 'share' && event !== 'save' && event !== 'unsave') {
        return res.status(400).json({ error: 'Event tidak valid.' });
      }
      const auth = await resolveReaderAuth(req);
      const rawFeedSource = req.body?.feedSource;
      const feedSource: FeedSourceType | null =
        rawFeedSource === 'minat' ||
        rawFeedSource === 'ramai' ||
        rawFeedSource === 'eksplorasi' ||
        rawFeedSource === 'wajib'
          ? rawFeedSource
          : null;

      await recordDebateCardEvent(cardId, event, {
        anonymousId: auth.isAuthenticated ? auth.effectiveAnonymousId : null,
        userId: auth.userId,
        feedSource,
      });

      if (event === 'share' && auth.isAuthenticated) {
        recordReaderIpHash(
          auth.verifiedAnonymousId,
          auth.userId,
          hashClientIp(getClientIpFromRequest(req))
        );
      }
      const actorKey = auth.userId
        ? `uid:${auth.userId}`
        : auth.verifiedAnonymousId
          ? `anon:${auth.verifiedAnonymousId}`
          : '';
      if (actorKey && (event === 'impression' || event === 'share')) {
        const targetCard = await getDebateCardById(cardId);
        const isAdminOrTest =
          (await isVerifiedEditorialAdminEmail(auth.fbUser?.email)) ||
          isRequestFromAdminSession(req) ||
          Boolean(targetCard?.isTest);
        await recordDebateAnalyticsEvent({
          event: event === 'impression' ? 'card_impression' : 'share_completed',
          actorKey,
          cardId,
          meta: feedSource ? { feedSource } : undefined,
          isAdminOrTest,
        });
      }
      res.json({ ok: true });
    } catch {
      res.json({ ok: false });
    }
  });

  // P1 #8: Unified 9-event 60-day analytics tracker
  router.post('/analytics/event', async (req: Request, res: Response) => {
    try {
      const event = req.body?.event;
      if (!isValidAnalyticsEventName(event)) {
        return res.status(400).json({ error: 'Event analitik tidak valid.' });
      }
      const auth = await resolveReaderAuth(req);
      let actorKey = auth.userId
        ? `uid:${auth.userId}`
        : auth.verifiedAnonymousId
          ? `anon:${auth.verifiedAnonymousId}`
          : '';
      const isPublicUnauthAllowedEvent =
        event === 'brand_contact_click' ||
        event === 'brand_page_view' ||
        event === 'brand_cta_click' ||
        event === 'brand_brief_submit' ||
        event === 'brand_waitlist_submit' ||
        event === 'brand_sample_report_view' ||
        event === 'poll_viewed' ||
        event === 'share_visit' ||
        event === 'entry_src';
      if (!actorKey && isPublicUnauthAllowedEvent) {
        actorKey = `guest:${hashClientIp(getClientIpFromRequest(req)) || 'visitor'}`;
      }
      if (!actorKey) {
        return res.status(401).json({ error: 'Autentikasi perangkat atau login diperlukan.' });
      }
      const cardId =
        typeof req.body?.cardId === 'string' && req.body.cardId.trim()
          ? req.body.cardId.trim().slice(0, 80)
          : null;
      const slideNumber =
        typeof req.body?.slideNumber === 'number' && Number.isFinite(req.body.slideNumber)
          ? Math.round(req.body.slideNumber)
          : null;
      const targetCardForAnalytics = cardId ? await getDebateCardById(cardId) : null;
      const isAdminOrTest =
        (await isVerifiedEditorialAdminEmail(auth.fbUser?.email)) ||
        isRequestFromAdminSession(req) ||
        Boolean(req.body?.isTestEvent) ||
        Boolean(targetCardForAnalytics?.isTest);
      const fromRefPoll = Boolean(req.body?.fromRefPoll);
      const entryPath =
        req.body?.entryPath === 'share_link' || fromRefPoll || event === 'share_visit'
          ? ('share_link' as const)
          : req.body?.entryPath === 'beranda'
            ? ('beranda' as const)
            : null;
      const entrySource =
        typeof req.body?.entrySource === 'string' && req.body.entrySource.trim()
          ? req.body.entrySource.trim().slice(0, 48)
          : null;
      const sessionId =
        typeof req.body?.sessionId === 'string' && req.body.sessionId.trim()
          ? req.body.sessionId.trim().slice(0, 64)
          : null;
      const rawMeta = req.body?.meta;
      let cleanMeta: Record<string, string | number | boolean> | undefined;
      if (rawMeta && typeof rawMeta === 'object' && !Array.isArray(rawMeta)) {
        const sanitized: Record<string, string | number | boolean> = {};
        for (const [k, v] of Object.entries(rawMeta as Record<string, unknown>).slice(0, 10)) {
          const safeKey = String(k).slice(0, 40);
          if (typeof v === 'string') sanitized[safeKey] = v.slice(0, 64);
          else if (typeof v === 'number' && Number.isFinite(v)) sanitized[safeKey] = Math.round(v);
          else if (typeof v === 'boolean') sanitized[safeKey] = v;
        }
        if (Object.keys(sanitized).length > 0) cleanMeta = sanitized;
      }

      const recorded = await recordDebateAnalyticsEvent({
        event,
        actorKey,
        cardId,
        slideNumber,
        meta: cleanMeta,
        entryPath,
        entrySource,
        sessionId,
        isAdminOrTest,
        fromRefPoll,
      });

      res.json({ ok: true, recorded });
    } catch {
      res.json({ ok: false });
    }
  });

  // Koleksi stiker pribadi (REQUIRES verified deviceSecret header OR Firebase login)
  router.get('/koleksi', async (req: Request, res: Response) => {
    try {
      const auth = await resolveReaderAuth(req);
      if (!auth.isAuthenticated) {
        return res.status(401).json({ error: 'Autentikasi perangkat atau login diperlukan.' });
      }
      const payload = await getReaderKoleksi({
        anonymousId: auth.effectiveAnonymousId,
        userId: auth.userId,
      });
      res.json({ ok: true, ...payload });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Gagal memuat koleksi stiker.',
      });
    }
  });

  router.post('/koleksi/seen', async (req: Request, res: Response) => {
    try {
      const auth = await resolveReaderAuth(req);
      if (!auth.isAuthenticated) {
        return res.status(401).json({ error: 'Autentikasi perangkat atau login diperlukan.' });
      }
      const seenAt = await markReaderKoleksiSeen({
        anonymousId: auth.effectiveAnonymousId,
        userId: auth.userId,
      });
      res.json({ ok: true, seenAt });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Gagal menandai koleksi sudah dilihat.',
      });
    }
  });

  // Bagian 5: Explicit Kenalan consent before first question (REQUIRES verified deviceSecret OR Firebase login)
  router.post('/reader/consent', async (req: Request, res: Response) => {
    try {
      const auth = await resolveReaderAuth(req);
      if (!auth.isAuthenticated) {
        return res.status(401).json({ error: 'Autentikasi perangkat atau login diperlukan.' });
      }
      const accepted = Boolean(req.body?.accepted);
      const profile = recordKenalanConsent({
        anonymousId: auth.effectiveAnonymousId,
        userId: auth.userId,
        accepted,
        consentVersion:
          typeof req.body?.consentVersion === 'string' ? req.body.consentVersion : undefined,
      });
      res.json({ ok: true, profile: toPublicReaderProfile(profile) });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Gagal menyimpan persetujuan.',
      });
    }
  });

  // Bagian 5: Unified Kenalan demographic field endpoint (REQUIRES verified deviceSecret OR Firebase login)
  router.post('/reader/kenalan-field', async (req: Request, res: Response) => {
    try {
      const auth = await resolveReaderAuth(req);
      if (!auth.isAuthenticated) {
        return res.status(401).json({ error: 'Autentikasi perangkat atau login diperlukan.' });
      }
      const field = req.body?.field;
      if (field !== 'age' && field !== 'province' && field !== 'profession' && field !== 'gender') {
        return res.status(400).json({ error: 'Field profil tidak valid.' });
      }
      const value =
        req.body?.value === null || req.body?.value === ''
          ? null
          : typeof req.body?.value === 'string'
            ? req.body.value
            : null;

      const { profile, pointsAwarded, leveledUpTo } = saveKenalanFieldAnswer({
        anonymousId: auth.effectiveAnonymousId,
        userId: auth.userId,
        field,
        value,
      });
      res.json({
        ok: true,
        profile: toPublicReaderProfile(profile),
        pointsAwarded,
        leveledUpTo,
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Gagal menyimpan data profil.',
      });
    }
  });

  // Bagian 5: "Unduh data saya" — REQUIRES verified deviceSecret header OR Firebase login (NEVER query anonymousId!)
  router.get('/reader/export', async (req: Request, res: Response) => {
    try {
      const auth = await resolveReaderAuth(req);
      if (!auth.isAuthenticated) {
        return res.status(401).json({ error: 'Autentikasi perangkat atau login diperlukan.' });
      }
      const data = exportReaderPersonalData({
        anonymousId: auth.verifiedAnonymousId,
        userId: auth.userId,
      });
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="kurioz-data-saya.json"');
      res.send(JSON.stringify(data, null, 2));
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Gagal mengunduh data.',
      });
    }
  });

  // ============================================================
  // FITUR KOMENTAR DENGAN BADGE TIM (Vote-gated + Google Auth)
  // ============================================================

  // List comments for a card (STRICTLY requires user to have voted on this card first)
  router.get('/poll-cards/:id/comments', async (req: Request, res: Response) => {
    try {
      const cardId = String(req.params.id || '').trim().slice(0, 80);
      const card = await getDebateCardById(cardId);
      if (!card || (card.status !== 'published' && card.status !== 'archived')) {
        return res.status(404).json({ error: 'Kartu polling tidak ditemukan.' });
      }
      if (card.isSensitive) {
        return res.status(403).json({
          error: 'Kolom komentar dinonaktifkan untuk topik ini.',
          commentsDisabled: true,
        });
      }

      const auth = await resolveReaderAuth(req);
      const isAdmin = await isVerifiedEditorialAdminEmail(auth.fbUser?.email);
      const userVoteChoice = await getReaderVoteChoiceForCard({
        cardId: card.id,
        anonymousId: auth.verifiedAnonymousId,
        userId: auth.userId,
      });

      if (!userVoteChoice && !isAdmin) {
        return res.status(403).json({
          error: 'Vote dulu untuk lihat & ikut ngobrol.',
          requiresVote: true,
        });
      }

      const sort = req.query.sort === 'most_liked' ? 'most_liked' : 'newest';
      const payload = await listCommentsForCard({
        card,
        sort,
        viewerUserId: auth.userId,
        viewerDisplayName: auth.fbUser?.name ?? null,
        userVoteChoice,
      });

      res.json(payload);
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Gagal memuat komentar.',
      });
    }
  });

  // Post a new comment or 1-level reply (Google Login REQUIRED, 0 points awarded)
  router.post('/poll-cards/:id/comments', async (req: Request, res: Response) => {
    try {
      const auth = await resolveReaderAuth(req);
      if (!auth.fbUser) {
        return res.status(401).json({
          error: 'Masuk dengan Google terlebih dahulu untuk ikut ngobrol.',
          requiresAuth: true,
        });
      }

      const cardId = String(req.params.id || '').trim().slice(0, 80);
      const card = await getDebateCardById(cardId);
      if (!card || card.status !== 'published') {
        return res.status(404).json({ error: 'Kartu polling tidak ditemukan.' });
      }

      const isAdmin = await isVerifiedEditorialAdminEmail(auth.fbUser.email);
      const userVoteChoice = await getReaderVoteChoiceForCard({
        cardId: card.id,
        anonymousId: auth.verifiedAnonymousId,
        userId: auth.fbUser.uid,
      });

      const parentId =
        typeof req.body?.parentId === 'string' && req.body.parentId.trim()
          ? req.body.parentId.trim().slice(0, 80)
          : null;
      const body = typeof req.body?.body === 'string' ? req.body.body : '';

      const result = await createDebateComment({
        card,
        parentId,
        body,
        userId: auth.fbUser.uid,
        userDisplayName: auth.fbUser.name,
        anonymousId: auth.verifiedAnonymousId,
        userVoteChoice,
        isAdmin,
      });

      if (result.ok) {
        void recordDebateAnalyticsEvent({
          event: 'comment_posted',
          actorKey: `uid:${auth.fbUser.uid}`,
          cardId: card.id,
          isAdminOrTest: isAdmin || isRequestFromAdminSession(req) || Boolean(card.isTest),
        }).catch(() => {});
      }

      res.status(result.statusCode).json(result);
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Gagal mengirim komentar.',
      });
    }
  });

  // Toggle like on a comment (Google Login REQUIRED)
  router.post(
    '/poll-cards/:id/comments/:commentId/like',
    async (req: Request, res: Response) => {
      try {
        const auth = await resolveReaderAuth(req);
        if (!auth.fbUser) {
          return res.status(401).json({
            error: 'Masuk dengan Google dulu untuk menyukai komentar.',
            requiresAuth: true,
          });
        }
        const cardId = String(req.params.id || '').trim().slice(0, 80);
        const commentId = String(req.params.commentId || '').trim().slice(0, 80);
        const result = await toggleDebateCommentLike({
          cardId,
          commentId,
          userId: auth.fbUser.uid,
          anonymousId: auth.verifiedAnonymousId,
        });
        res.status(result.statusCode).json(result);
      } catch (err) {
        res.status(500).json({
          error: err instanceof Error ? err.message : 'Gagal menyukai komentar.',
        });
      }
    }
  );

  // Report a comment (Google Login REQUIRED, 4 allowlisted reasons, >=3 auto-hides)
  router.post(
    '/poll-cards/:id/comments/:commentId/report',
    async (req: Request, res: Response) => {
      try {
        const auth = await resolveReaderAuth(req);
        if (!auth.fbUser) {
          return res.status(401).json({
            error: 'Masuk dengan Google dulu untuk melaporkan komentar.',
            requiresAuth: true,
          });
        }
        const cardId = String(req.params.id || '').trim().slice(0, 80);
        const commentId = String(req.params.commentId || '').trim().slice(0, 80);
        const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim() : '';
        const result = await reportDebateComment({
          cardId,
          commentId,
          userId: auth.fbUser.uid,
          reason,
          anonymousId: auth.verifiedAnonymousId,
        });
        res.status(result.statusCode).json(result);
      } catch (err) {
        res.status(500).json({
          error: err instanceof Error ? err.message : 'Gagal mengirim laporan.',
        });
      }
    }
  );

  // Delete own comment (Google Login REQUIRED)
  router.delete(
    '/poll-cards/:id/comments/:commentId',
    async (req: Request, res: Response) => {
      try {
        const fbUser = await extractOptionalFirebaseIdentity(req);
        if (!fbUser) {
          return res.status(401).json({
            error: 'Masuk dengan Google terlebih dahulu.',
            requiresAuth: true,
          });
        }
        const cardId = String(req.params.id || '').trim().slice(0, 80);
        const commentId = String(req.params.commentId || '').trim().slice(0, 80);
        const isAdmin = await isVerifiedEditorialAdminEmail(fbUser.email);
        const result = await deleteOwnDebateComment({
          cardId,
          commentId,
          userId: fbUser.uid,
          isAdmin,
        });
        res.status(result.statusCode).json(result);
      } catch (err) {
        res.status(500).json({
          error: err instanceof Error ? err.message : 'Gagal menghapus komentar.',
        });
      }
    }
  );

  // Record comment_sheet_opened analytics event
  router.post('/poll-cards/:id/comments/event', async (req: Request, res: Response) => {
    try {
      const cardId = String(req.params.id || '').trim().slice(0, 80);
      const event = req.body?.event;
      if (event !== 'comment_sheet_opened') {
        return res.status(400).json({ error: 'Event komentar tidak valid.' });
      }
      const auth = await resolveReaderAuth(req);
      await recordCommentAnalyticsEvent({
        event,
        cardId,
        userId: auth.userId,
        anonymousId: auth.verifiedAnonymousId,
      });
      const actorKey = auth.userId
        ? `uid:${auth.userId}`
        : auth.verifiedAnonymousId
          ? `anon:${auth.verifiedAnonymousId}`
          : '';
      if (actorKey) {
        const targetCard = await getDebateCardById(cardId);
        const isAdminOrTest =
          (await isVerifiedEditorialAdminEmail(auth.fbUser?.email)) ||
          isRequestFromAdminSession(req) ||
          Boolean(targetCard?.isTest);
        await recordDebateAnalyticsEvent({
          event: 'comment_sheet_opened',
          actorKey,
          cardId,
          isAdminOrTest,
        });
      }
      res.json({ ok: true });
    } catch {
      res.json({ ok: false });
    }
  });

  // Get & update user's comment nickname / rules acceptance (Google Login REQUIRED)
  router.get('/reader/comment-profile', async (req: Request, res: Response) => {
    try {
      const fbUser = await extractOptionalFirebaseIdentity(req);
      if (!fbUser) {
        return res.status(401).json({ error: 'Masuk dengan Google terlebih dahulu.' });
      }
      const profile = await getCommentUserProfile(fbUser.uid, fbUser.name);
      res.json({ ok: true, profile });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Gagal memuat profil komentar.',
      });
    }
  });

  router.put('/reader/comment-profile', async (req: Request, res: Response) => {
    try {
      const fbUser = await extractOptionalFirebaseIdentity(req);
      if (!fbUser) {
        return res.status(401).json({ error: 'Masuk dengan Google terlebih dahulu.' });
      }
      const nickname = typeof req.body?.nickname === 'string' ? req.body.nickname : undefined;
      const rulesAccepted =
        typeof req.body?.rulesAccepted === 'boolean' ? req.body.rulesAccepted : undefined;
      const profile = await updateCommentUserProfile({
        userId: fbUser.uid,
        fallbackDisplayName: fbUser.name,
        nickname,
        rulesAccepted,
      });
      res.json({ ok: true, profile });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Gagal menyimpan nama panggilan.',
      });
    }
  });

  // ============================================================
  // SISTEM POIN, TOKO POIN & MEMBERSHIP KURIOZ
  // ============================================================

  // Server-authoritative: Card completed to last slide (+5 max 5/day, 1x/card + +10 daily streak; 50/day cap)
  router.post('/points/card-complete', async (req: Request, res: Response) => {
    try {
      const auth = await resolveReaderAuth(req);
      if (!auth.isAuthenticated) {
        return res.status(401).json({ error: 'Autentikasi perangkat atau login diperlukan.' });
      }
      const cardId = typeof req.body?.cardId === 'string' ? req.body.cardId.trim().slice(0, 120) : '';
      if (!cardId) {
        return res.status(400).json({ error: 'cardId wajib diisi.' });
      }
      recordReaderIpHash(
        auth.verifiedAnonymousId,
        auth.userId,
        hashClientIp(getClientIpFromRequest(req))
      );
      const result = awardCardCompletionPoints({
        anonymousId: auth.effectiveAnonymousId,
        userId: auth.userId,
        cardId,
      });
      const completedCard = await getDebateCardById(cardId);
      if (completedCard?.category) {
        updateReaderInterestSignal({
          anonymousId: auth.effectiveAnonymousId,
          userId: auth.userId,
          category: completedCard.category,
          signal: 'slide_complete',
          cardId,
        });
      }
      res.json({
        ok: true,
        ...result,
        profile: toPublicReaderProfile(result.profile),
        levelInfo: getLevelInfo(result.profile.lifetimePoints),
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Gagal mencatat penyelesaian kartu.',
      });
    }
  });

  // ============================================================
  // PERSONALISASI MINAT TOPIK ("UNTUKMU")
  // ============================================================

  router.get('/reader/interests', async (req: Request, res: Response) => {
    try {
      const auth = await resolveReaderAuth(req);
      if (!auth.isAuthenticated) {
        return res.status(401).json({ error: 'Autentikasi perangkat atau login diperlukan.' });
      }
      const profile = getReaderInterestProfile({
        anonymousId: auth.effectiveAnonymousId,
        userId: auth.userId,
      });
      res.json({ ok: true, ...profile });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Gagal memuat minat topik.',
      });
    }
  });

  router.post('/reader/interests/signal', async (req: Request, res: Response) => {
    try {
      const auth = await resolveReaderAuth(req);
      if (!auth.isAuthenticated) {
        return res.status(401).json({ error: 'Autentikasi perangkat atau login diperlukan.' });
      }

      const action = typeof req.body?.action === 'string' ? req.body.action : '';
      if (action === 'onboarding_topics') {
        const topics = Array.isArray(req.body?.topics) ? req.body.topics : [];
        const updated = updateReaderSelectedTopics({
          anonymousId: auth.effectiveAnonymousId,
          userId: auth.userId,
          topics,
          dismissOnboarding: true,
        });
        return res.json({ ok: true, ...updated });
      }
      if (action === 'dismiss_onboarding') {
        const current = getReaderInterestProfile({
          anonymousId: auth.effectiveAnonymousId,
          userId: auth.userId,
        });
        const updated = updateReaderSelectedTopics({
          anonymousId: auth.effectiveAnonymousId,
          userId: auth.userId,
          topics: current.selectedTopics,
          dismissOnboarding: true,
        });
        return res.json({ ok: true, ...updated });
      }

      const signal = req.body?.signal;
      if (signal !== 'more_like_this' && signal !== 'less_of_this' && signal !== 'fast_skip') {
        return res.status(400).json({ error: 'Jenis sinyal minat tidak valid.' });
      }
      const category = typeof req.body?.category === 'string' ? req.body.category.trim().slice(0, 60) : '';
      const cardId = typeof req.body?.cardId === 'string' ? req.body.cardId.trim().slice(0, 80) : null;
      if (!category) {
        return res.status(400).json({ error: 'Kategori wajib diisi.' });
      }
      const updated = updateReaderInterestSignal({
        anonymousId: auth.effectiveAnonymousId,
        userId: auth.userId,
        category,
        signal,
        cardId,
      });
      res.json({ ok: true, ...updated });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Gagal menyimpan preferensi topik.',
      });
    }
  });

  router.delete('/reader/interests/learned/:category', async (req: Request, res: Response) => {
    try {
      const auth = await resolveReaderAuth(req);
      if (!auth.isAuthenticated) {
        return res.status(401).json({ error: 'Autentikasi perangkat atau login diperlukan.' });
      }
      const category = decodeURIComponent(String(req.params.category || '')).trim().slice(0, 60);
      if (!category) {
        return res.status(400).json({ error: 'Kategori wajib diisi.' });
      }
      const result = removeReaderLearnedInterest({
        anonymousId: auth.effectiveAnonymousId,
        userId: auth.userId,
        category,
      });
      res.json({ ok: true, ...result });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Gagal menghapus minat otomatis.',
      });
    }
  });

  // Server-validated Point Shop redemption (REQUIRES verified deviceSecret header OR Firebase login)
  router.post('/shop/redeem', async (req: Request, res: Response) => {
    try {
      const auth = await resolveReaderAuth(req);
      if (!auth.isAuthenticated) {
        return res.status(401).json({ error: 'Autentikasi perangkat atau login diperlukan.' });
      }
      const itemType = req.body?.itemType;
      const itemId = typeof req.body?.itemId === 'string' ? req.body.itemId.trim().slice(0, 60) : '';
      if (
        itemType !== 'shield' &&
        itemType !== 'badge' &&
        itemType !== 'accessory' &&
        itemType !== 'theme'
      ) {
        return res.status(400).json({ error: 'Jenis item toko tidak valid.' });
      }
      const result = redeemShopItemServer({
        anonymousId: auth.effectiveAnonymousId,
        userId: auth.userId,
        itemType,
        itemId: itemType === 'shield' ? 'streak-shield' : itemId,
      });
      if (!result.ok) {
        return res.status(result.statusCode).json({ ok: false, error: result.error });
      }
      res.json({
        ok: true,
        profile: toPublicReaderProfile(result.profile),
        cost: result.cost,
        itemName: result.itemName,
        levelInfo: getLevelInfo(result.profile.lifetimePoints),
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Gagal menukar poin.',
      });
    }
  });

  // Equip/unequip owned badge, mascot accessory, or profile theme (REQUIRES verified deviceSecret OR login)
  router.post('/shop/equip', async (req: Request, res: Response) => {
    try {
      const auth = await resolveReaderAuth(req);
      if (!auth.isAuthenticated) {
        return res.status(401).json({ error: 'Autentikasi perangkat atau login diperlukan.' });
      }
      const itemType = req.body?.itemType;
      const itemId =
        req.body?.itemId === null || req.body?.itemId === ''
          ? null
          : typeof req.body?.itemId === 'string'
            ? req.body.itemId.trim().slice(0, 60)
            : null;
      if (itemType !== 'badge' && itemType !== 'accessory' && itemType !== 'theme') {
        return res.status(400).json({ error: 'Jenis item tidak valid.' });
      }
      const result = equipProfileItemServer({
        anonymousId: auth.effectiveAnonymousId,
        userId: auth.userId,
        itemType,
        itemId,
      });
      if (!result.ok) {
        return res.status(result.statusCode).json({ ok: false, error: result.error });
      }
      res.json({ ok: true, profile: toPublicReaderProfile(result.profile) });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Gagal memperbarui tampilan profil.',
      });
    }
  });

  // Panel Kurioz opt-in / opt-out (REQUIRES verified deviceSecret header OR Firebase login)
  router.post('/membership/panel-opt-in', async (req: Request, res: Response) => {
    try {
      const auth = await resolveReaderAuth(req);
      if (!auth.isAuthenticated) {
        return res.status(401).json({ error: 'Autentikasi perangkat atau login diperlukan.' });
      }
      const optIn = Boolean(req.body?.optIn);
      const result = setPanelKuriozOptIn({
        anonymousId: auth.effectiveAnonymousId,
        userId: auth.userId,
        optIn,
      });
      if (!result.ok) {
        return res.status(result.statusCode).json({ ok: false, error: result.error });
      }
      res.json({ ok: true, profile: toPublicReaderProfile(result.profile) });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Gagal memperbarui status Panel Kurioz.',
      });
    }
  });

  // Membership perks hub (REQUIRES verified deviceSecret header OR Firebase login)
  router.get('/membership/perks', async (req: Request, res: Response) => {
    try {
      const auth = await resolveReaderAuth(req);
      if (!auth.isAuthenticated) {
        return res.status(401).json({ error: 'Autentikasi perangkat atau login diperlukan.' });
      }

      const profile = getOrCreateReaderProfile(auth.effectiveAnonymousId, auth.userId);
      ensureMonthlyFreeShieldForJuruDebat(profile);
      const lifetimePoints = Math.max(profile.lifetimePoints || 0, profile.points || 0);
      const levelInfo = getLevelInfo(lifetimePoints);
      const actorKey = auth.userId ? `uid:${auth.userId}` : `anon:${auth.effectiveAnonymousId}`;

      const [quota, notifications, weeklyPoll, tomorrowTeaser] = await Promise.all([
        getUserTopicSuggestionQuota({
          actorKey,
          userId: auth.userId,
          anonymousId: auth.verifiedAnonymousId,
        }),
        getPublishedSuggestionNotificationsForUser({
          actorKey,
          userId: auth.userId,
          anonymousId: auth.verifiedAnonymousId,
        }),
        getWeeklyPollCandidatesView(actorKey),
        isAtLeastLevel(lifetimePoints, 'suara_kurioz')
          ? getTomorrowPollTeaserCard()
          : Promise.resolve(null),
      ]);

      res.json({
        ok: true,
        levelInfo,
        canSuggestTopic: Boolean(auth.userId),
        isPrioritySuggester: isAtLeastLevel(lifetimePoints, 'juru_debat'),
        canAccessSuaraKurioz: isAtLeastLevel(lifetimePoints, 'suara_kurioz'),
        monthlyFreeShieldClaimedMonth: profile.monthlyFreeShieldClaimedMonth ?? null,
        topicSuggestionQuota: quota,
        notifications,
        weeklyPoll,
        tomorrowTeaser,
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Gagal memuat fitur membership.',
      });
    }
  });

  // Shared handler: Submit a user poll suggestion (ALL logged-in users; max 3/week; Juru Debat+ gets priority queue)
  const handleSubmitTopicSuggestion = async (req: Request, res: Response) => {
    try {
      const auth = await resolveReaderAuth(req);
      if (!auth.userId) {
        return res.status(401).json({
          ok: false,
          requireLogin: true,
          error: 'Masuk untuk mengirim usulan',
        });
      }

      const profile = getOrCreateReaderProfile(auth.effectiveAnonymousId, auth.userId);
      const lifetimePoints = Math.max(profile.lifetimePoints || 0, profile.points || 0);
      const levelInfo = getLevelInfo(lifetimePoints);
      const isPriority = isAtLeastLevel(lifetimePoints, 'juru_debat');
      const actorKey = `uid:${auth.userId}`;

      // Check weekly quota before calling Gemini
      const quota = await getUserTopicSuggestionQuota({
        actorKey,
        userId: auth.userId,
        anonymousId: auth.verifiedAnonymousId,
      });
      if (quota.remainingThisWeek <= 0) {
        return res.status(429).json({
          ok: false,
          error: 'Kuota usulan mingguanmu sudah habis (maksimal 3 usulan per minggu).',
        });
      }

      const rawQuestion = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
      const rawOptions = Array.isArray(req.body?.options)
        ? (req.body.options as unknown[]).map((o) => String(o || '').trim()).filter(Boolean)
        : [];
      const rawCategory =
        typeof req.body?.category === 'string' && req.body.category.trim()
          ? req.body.category.trim().slice(0, 60)
          : 'Makanan & Kebiasaan';
      const rawReason = typeof req.body?.reason === 'string' ? req.body.reason.trim() : '';

      if (rawQuestion.length < 6) {
        return res.status(400).json({ ok: false, error: 'Pertanyaan polling minimal 6 karakter.' });
      }
      if (rawQuestion.length > 80) {
        return res.status(400).json({ ok: false, error: 'Pertanyaan polling maksimal 80 karakter.' });
      }
      if (rawOptions.length < 2 || rawOptions.length > 4) {
        return res.status(400).json({ ok: false, error: 'Sertakan 2 sampai 4 opsi jawaban.' });
      }

      // Server-side Gemini moderation, duplicate check, and Indonesian spelling polish
      const [allCards, activeSuggestions] = await Promise.all([
        listAllDebateCards(),
        listActiveTopicSuggestionsForDuplicateCheck(),
      ]);
      const publishedCards = allCards
        .filter((c) => !c.isTest && c.status === 'published')
        .map((c) => ({
          id: c.id,
          slug: c.slug,
          title: c.title,
          question: c.question,
          options: c.options,
        }));

      const moderation = await moderateAndPolishTopicSuggestionWithGemini({
        question: rawQuestion,
        options: rawOptions,
        category: rawCategory,
        reason: rawReason,
        existingCards: publishedCards,
        existingSuggestions: activeSuggestions,
      });

      if (moderation.status === 'rejected') {
        return res.status(422).json({
          ok: false,
          rejected: true,
          error:
            moderation.rejectionReason ||
            'Usulan belum memenuhi pedoman komunitas Kurioz.',
        });
      }

      if (moderation.status === 'duplicate' && moderation.duplicateCard) {
        return res.status(409).json({
          ok: false,
          duplicate: moderation.duplicateCard,
          error: `Mirip dengan: ${moderation.duplicateCard.title}`,
        });
      }

      let authorNickname =
        typeof req.body?.nickname === 'string' && req.body.nickname.trim()
          ? req.body.nickname.trim()
          : '';
      if (!authorNickname && auth.userId) {
        const commentProf = await getCommentUserProfile(auth.userId, auth.fbUser?.name);
        authorNickname = commentProf.nickname;
      }
      if (!authorNickname && auth.fbUser?.name) {
        authorNickname = extractFirstNameOnly(auth.fbUser.name);
      }

      const result = await createTopicSuggestion({
        actorKey,
        userId: auth.userId,
        anonymousId: auth.verifiedAnonymousId,
        authorNickname: authorNickname || 'Warga Kurioz',
        authorLevelId: levelInfo.current.id,
        isPriority,
        category: rawCategory,
        title: moderation.polishedTitle,
        options: moderation.polishedOptions,
        originalTitle: rawQuestion,
        originalOptions: rawOptions,
        polishedTitle: moderation.polishedTitle,
        polishedOptions: moderation.polishedOptions,
        suggestedTags: moderation.suggestedTags,
        reason: moderation.polishedReason,
      });

      if (!result.ok) {
        return res.status(result.statusCode).json(result);
      }
      res.status(201).json({
        ...result,
        isPriority,
      });
    } catch (err) {
      res.status(500).json({
        error: formatFriendlyGeminiError(err) || 'Gagal mengirim usulan topik.',
      });
    }
  };

  router.post('/membership/topic-suggestions', handleSubmitTopicSuggestion);
  router.post('/suggestions', handleSubmitTopicSuggestion);

  router.get('/suggestions/mine', async (req: Request, res: Response) => {
    try {
      const auth = await resolveReaderAuth(req);
      if (!auth.userId) {
        return res.status(401).json({
          ok: false,
          requireLogin: true,
          error: 'Masuk untuk melihat daftar usulanmu.',
        });
      }
      const profile = getOrCreateReaderProfile(auth.effectiveAnonymousId, auth.userId);
      const lifetimePoints = Math.max(profile.lifetimePoints || 0, profile.points || 0);
      const actorKey = `uid:${auth.userId}`;
      const quota = await getUserTopicSuggestionQuota({
        actorKey,
        userId: auth.userId,
        anonymousId: auth.verifiedAnonymousId,
      });
      res.json({
        ok: true,
        isPrioritySuggester: isAtLeastLevel(lifetimePoints, 'juru_debat'),
        ...quota,
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Gagal memuat usulanmu.',
      });
    }
  });

  // Suara Kurioz (>= 1500 lifetime points): Vote 1 of 3 candidates for next week's Poll Hari Ini
  router.post('/membership/weekly-poll-vote', async (req: Request, res: Response) => {
    try {
      const auth = await resolveReaderAuth(req);
      if (!auth.isAuthenticated) {
        return res.status(401).json({ error: 'Autentikasi perangkat atau login diperlukan.' });
      }
      const profile = getOrCreateReaderProfile(auth.effectiveAnonymousId, auth.userId);
      const lifetimePoints = Math.max(profile.lifetimePoints || 0, profile.points || 0);
      if (!isAtLeastLevel(lifetimePoints, 'suara_kurioz')) {
        return res.status(403).json({
          ok: false,
          error: 'Pemilihan kandidat Poll Hari Ini khusus level Suara Kurioz (1.500 total poin).',
        });
      }
      const candidateId =
        typeof req.body?.candidateId === 'string' ? req.body.candidateId.trim().slice(0, 40) : '';
      const actorKey = auth.userId ? `uid:${auth.userId}` : `anon:${auth.effectiveAnonymousId}`;
      const result = await voteWeeklyPollCandidate({ actorKey, candidateId });
      if (!result.ok) {
        return res.status(result.statusCode).json(result);
      }
      res.json(result);
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Gagal mengirim pilihan kandidat.',
      });
    }
  });

  // Mark published-suggestion notifications as read (REQUIRES verified deviceSecret OR login)
  router.post('/membership/notifications/read', async (req: Request, res: Response) => {
    try {
      const auth = await resolveReaderAuth(req);
      if (!auth.isAuthenticated) {
        return res.status(401).json({ error: 'Autentikasi perangkat atau login diperlukan.' });
      }
      const actorKey = auth.userId ? `uid:${auth.userId}` : `anon:${auth.effectiveAnonymousId}`;
      await markSuggestionNotificationsRead({
        actorKey,
        userId: auth.userId,
        anonymousId: auth.verifiedAnonymousId,
      });
      res.json({ ok: true });
    } catch {
      res.json({ ok: false });
    }
  });

  // Lagi Ramai: Public aggregated rankings (Top Polling, Menurut Usia >= 30 only, Top Poin opt-in)
  router.get('/lagi-ramai', async (req: Request, res: Response) => {
    try {
      const auth = await resolveReaderAuth(req);
      const payload = await buildPublicLagiRamaiData({
        anonymousId: auth.verifiedAnonymousId,
        userId: auth.userId,
      });
      res.json({ ok: true, data: payload });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Gagal memuat data Lagi Ramai.',
      });
    }
  });

  // Lagi Ramai Top Poin: Opt-in / opt-out (REQUIRES verified deviceSecret header OR Firebase login)
  router.post('/reader/leaderboard-opt-in', async (req: Request, res: Response) => {
    try {
      const auth = await resolveReaderAuth(req);
      if (!auth.isAuthenticated) {
        return res.status(401).json({ error: 'Autentikasi perangkat atau login diperlukan.' });
      }

      const optIn = Boolean(req.body?.optIn);
      let alias = typeof req.body?.alias === 'string' ? req.body.alias.trim() : '';
      if (!alias && auth.userId) {
        const commentProf = await getCommentUserProfile(auth.userId, auth.fbUser?.name);
        alias = commentProf.nickname;
      }
      if (!alias && auth.fbUser?.name) {
        alias = extractFirstNameOnly(auth.fbUser.name);
      }

      const result = setPublicLeaderboardOptIn({
        anonymousId: auth.effectiveAnonymousId,
        userId: auth.userId,
        optIn,
        alias: alias || undefined,
      });
      res.json({ ok: true, optIn: result.optIn, alias: result.alias });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Gagal memperbarui pengaturan peringkat publik.',
      });
    }
  });

  // Vote sync: migrate legacy local votes (pre-deviceSecret) to current verified server identity
  router.post('/reader/sync-votes', async (req: Request, res: Response) => {
    try {
      const auth = await resolveReaderAuth(req);
      if (!auth.isAuthenticated) {
        return res.status(401).json({ error: 'Autentikasi perangkat atau login diperlukan.' });
      }
      const rawVotes = req.body?.localVotes;
      const localVotes: Record<string, string> = {};
      if (rawVotes && typeof rawVotes === 'object' && !Array.isArray(rawVotes)) {
        for (const [k, v] of Object.entries(rawVotes as Record<string, unknown>).slice(0, 200)) {
          if (typeof k === 'string' && typeof v === 'string') {
            const cleanK = k.trim().slice(0, 80);
            const cleanV = v.trim().slice(0, 12);
            if (cleanK && cleanV) localVotes[cleanK] = cleanV;
          }
        }
      }

      const synced = await syncLegacyLocalVotes({
        anonymousId: auth.effectiveAnonymousId,
        userId: auth.userId,
        localVotes,
        ip: getClientIp(req),
      });

      res.json({
        ok: true,
        votedPolls: synced.votedPolls,
        votedPollMeta: synced.votedPollMeta,
        serverVoteCount: synced.serverVoteCount,
        migratedCount: synced.migratedCount,
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Gagal menyinkronkan suara lokal.',
      });
    }
  });
}

// Re-export for deletion & state hooks in routes.ts
export {
  deleteDebateVotesForReader,
  deleteDebateCommentsForReader,
  getDebateCardById,
  getDebateVotesForReader,
};
