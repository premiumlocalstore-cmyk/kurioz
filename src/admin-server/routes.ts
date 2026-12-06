import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import express, { Router } from 'express';
import {
  authenticateAdminByGoogleEmail,
  authenticateAdminCredentials,
  checkBruteForceLockout,
  claimFirstSuperAdmin,
  clearAdminSessionCookie,
  clearFailedLogin,
  createAdminSession,
  getClientIndustriesMap,
  hashPassword,
  isFirstRunSetupRequired,
  recordFailedLogin,
  removeClientIndustriesForUser,
  requireAdminAuth,
  requireSuperAdmin,
  revokeAdminSession,
  setAdminSessionCookie,
  setClientIndustriesForUser,
  type AdminRequest,
} from './auth.ts';
import {
  checkDemoAuthRateLimit,
  claimDemoUserAccount,
  clearDemoAuthFailures,
  clearDemoSessionCookie,
  ensureDemoSigningKeyHydrated,
  extractDemoCookieToken,
  getDemoUserStatus,
  issueDemoReaderToken,
  recordDemoAuthFailure,
  revokeDemoReaderToken,
  setDemoSessionCookie,
  setDemoUserCredentialsByAdmin,
  verifyDemoReaderToken,
  verifyDemoUserCredentials,
} from './demoReaderAuth.ts';
import {
  deleteDebateCommentsForReader,
  deleteDebateVotesForReader,
  getDebateVotesForReader,
  registerDebateAdminRoutes,
  registerDebatePublicRoutes,
} from './debateRoutes.ts';
import {
  appendAuditLog,
  deleteAdminArticle,
  deleteAdminUser,
  deleteMediaSource,
  findAdminArticleByNormalizedUrl,
  getAdminArticleById,
  getAdminKvSetting,
  getBudgetSettings,
  getMediaSourceByDomain,
  listAdminArticles,
  listAdminUsers,
  listArticleStats,
  listAuditLogs,
  listMediaSources,
  purgeAllNewsContent,
  recordArticleMetricEvent,
  saveAdminArticle,
  saveAdminUser,
  saveBudgetSettings,
  saveMediaAsset,
  upsertMediaSource,
} from './db.ts';
import { parseAndNormalizeUrl, verifySourceUrlReachable } from './extractor.ts';
import {
  detectCopiedPhrasesOver5Words,
  generateBrandIllustration,
  generateHeadlineVisualSlide,
  isGeminiQuotaError,
  mergeTokenUsage,
  processInstagramCarouselWithAi,
  regenerateArticleSummary,
  regenerateArticleTitle,
  regenerateSingleCarouselSlide,
  runProgrammaticFactCheck,
} from './aiPipeline.ts';
import { createAndEnqueueArticleJob, ensureStatsEntry, retryArticleJob, startScheduledPublisher } from './queue.ts';
import {
  buildArticleCarouselSlides,
  SLIDE_BANK,
  VALID_BANK_CODES,
  type SlideBankTypeCode,
} from '../lib/carouselSlides.ts';
import {
  deriveMediaNameFromUrl,
  isOfficialMediaCheckRequired,
  isValidEditorialCategory,
  mapEditorialCategoryToCoreCategory,
  normalizeInstagramHandle,
  normalizeOfficialMediaName,
  resolveEditorialCategory,
  sanitizeExternalHttpUrl,
  stripHtmlAndRawUrls,
  type EditorialCategory,
} from '../lib/categoryIllustrations.ts';
import {
  findArticleBySlug,
  formatRelativeTimeId,
  getArticleSlug,
  getShortSourceName,
} from '../lib/articleMeta.ts';
import {
  getPublicPollEngineSnapshot,
  listAdminPollsForModeration,
  resetPollModerationMemory,
  setAdminFeaturedPoll,
  setAdminPollStatus,
  submitIntegrityPollVote,
} from './pollStore.ts';
import {
  clearAllPollVotesAndArticleRefs,
  deleteAllDataForReader,
  ensureMonthlyFreeShieldForJuruDebat,
  exportVotesToCsv,
  findReaderProfile,
  getOrCreateReaderProfile,
  getPollAgeSegmentStats,
  getPublicVoteCountsByPoll,
  getVotesForReader,
  hydrateDemoAccountFromDb,
  isDemoAccountHydrated,
  issueNewDeviceIdentity,
  mergeAnonymousIntoAuthenticatedUser,
  recordPollShareLinkOpen,
  recordReaderIpHash,
  sanitizeAgeRange,
  sanitizeAnonymousId,
  sanitizeProfession,
  sanitizeShareCode,
  saveKenalanAnswer,
  saveKenalanProfessionAnswer,
  toPublicReaderProfile,
  syncReaderActivitySnapshot,
} from './readerStore.ts';
import {
  computeServerIpUaHash,
  getClientIpFromRequest,
  resolveOrIssueServerVisitorCookie,
  resolveReaderAuth,
} from './readerAuth.ts';
import { hashClientIp } from './membershipStore.ts';
import {
  addManualEducationTopic,
  deleteEducationTopic,
  generateWeeklyEducationTopics,
  getAutoContentEngineOverview,
  getPollOfTheDay,
  runAutoContentEngineCycle,
  selectOrCreatePollOfTheDay,
  startAutoContentScheduler,
  updateAutoContentEngineConfig,
} from './autoContentEngine.ts';
import { adminAuth } from '../lib/firebase-admin.ts';
import type {
  AdminAnalyticsContentRow,
  AdminAnalyticsGroupSummary,
  AdminAnalyticsOverviewResponse,
  AdminArticleRecord,
  AdminRole,
  ArticleCoverConfig,
  ArticleCoverType,
  BaselineCsvSnapshot,
  CoreCategoryId,
  ImageSelectionMode,
  InstagramAccountStatRecord,
  PollTypeCode,
} from './types.ts';

const VALID_CATEGORIES = new Set<CoreCategoryId>([
  'Teknologi',
  'Keuangan',
  'Kesehatan',
  'Sains',
  'Gaya Hidup',
]);

const UPLOAD_DIR = path.resolve(process.cwd(), 'public', 'uploads');

function detectImageExtensionFromBuffer(buf: Buffer): 'png' | 'jpg' | 'webp' | null {
  if (buf.length < 12) return null;
  // PNG: 89 50 4E 47
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return 'png';
  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'jpg';
  // WEBP: RIFF....WEBP
  if (
    buf[0] === 0x52 &&
    buf[1] === 0x49 &&
    buf[2] === 0x46 &&
    buf[3] === 0x46 &&
    buf[8] === 0x57 &&
    buf[9] === 0x45 &&
    buf[10] === 0x42 &&
    buf[11] === 0x50
  ) {
    return 'webp';
  }
  return null;
}

export function createAdminRouter(): Router {
  // Bagian 0: Mesin konten berita otomatis dinonaktifkan (kode tetap disimpan, tidak dijalankan otomatis)
  const router = Router();
  router.use(express.json({ limit: '35mb' }));
  registerDebateAdminRoutes(router);

  // ================= AUTH ROUTES =================

  router.get('/auth/status', async (_req, res) => {
    try {
      const needsSetup = await isFirstRunSetupRequired();
      res.json({ needsSetup });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Gagal cek status admin.' });
    }
  });

  router.post('/auth/setup', async (req, res) => {
    try {
      const email = typeof req.body?.email === 'string' ? req.body.email : '';
      const name = typeof req.body?.name === 'string' ? req.body.name : 'Super Admin';
      const password = typeof req.body?.password === 'string' ? req.body.password : '';

      const user = await claimFirstSuperAdmin({ email, name, password });
      const publicUser = {
        id: user.id,
        email: user.email,
        name: user.name,
        role: user.role,
        createdAt: user.createdAt,
      };
      const session = createAdminSession(publicUser);
      setAdminSessionCookie(res, session.token);

      await appendAuditLog({
        articleId: null,
        articleTitle: null,
        actorEmail: user.email,
        actorRole: user.role,
        action: 'ADMIN_SETUP',
        summary: 'Inisialisasi akun Super Admin pertama berhasil.',
      });

      res.status(201).json({ user: publicUser, idleExpiresAt: session.idleExpiresAt });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Gagal membuat akun Super Admin.' });
    }
  });

  // Super Admin: inspect & update reader demo account credentials in Cloud SQL (never logs plaintext password)
  router.get(
    '/demo-account/status',
    requireAdminAuth,
    requireSuperAdmin,
    (_req: AdminRequest, res) => {
      const status = getDemoUserStatus();
      res.json({ ok: true, ...status });
    }
  );

  router.post(
    '/demo-account/credentials',
    requireAdminAuth,
    requireSuperAdmin,
    async (req: AdminRequest, res) => {
      try {
        const password = typeof req.body?.password === 'string' ? req.body.password : '';
        const username = typeof req.body?.username === 'string' ? req.body.username : undefined;
        const email = typeof req.body?.email === 'string' ? req.body.email : undefined;
        const displayName =
          typeof req.body?.displayName === 'string' ? req.body.displayName : undefined;

        const updated = await setDemoUserCredentialsByAdmin({
          password,
          username,
          email,
          displayName,
        });
        if (!updated.ok) {
          return res.status(updated.statusCode).json({ error: updated.error });
        }

        await appendAuditLog({
          articleId: null,
          articleTitle: null,
          actorEmail: req.adminUser!.email,
          actorRole: req.adminUser!.role,
          action: 'DEMO_ACCOUNT_UPDATED',
          summary: `Kredensial akun demo pembaca (${updated.user.username}) diperbarui.`,
        });

        res.json({ ok: true, user: updated.user });
      } catch (err) {
        res.status(500).json({
          error: err instanceof Error ? err.message : 'Gagal memperbarui kredensial akun demo.',
        });
      }
    }
  );

  router.post('/auth/google', async (req, res) => {
    try {
      const idToken = typeof req.body?.idToken === 'string' ? req.body.idToken.trim() : '';
      if (!idToken) {
        return res.status(400).json({ error: 'Token Google tidak ditemukan.' });
      }

      const decoded = await adminAuth.verifyIdToken(idToken);
      const email = typeof decoded.email === 'string' ? decoded.email.trim().toLowerCase() : '';
      if (!email || !decoded.email_verified) {
        return res.status(403).json({
          error: 'Akun Google harus memiliki alamat email yang terverifikasi.',
        });
      }

      const user = await authenticateAdminByGoogleEmail({
        email,
        name: typeof decoded.name === 'string' ? decoded.name : null,
      });
      if (!user) {
        return res.status(403).json({
          error: 'Email Google ini tidak terdaftar sebagai admin Kurioz.',
        });
      }

      const session = createAdminSession(user);
      setAdminSessionCookie(res, session.token);

      await appendAuditLog({
        articleId: null,
        articleTitle: null,
        actorEmail: user.email,
        actorRole: user.role,
        action: 'ADMIN_LOGIN_GOOGLE',
        summary: `Login admin via Google berhasil (${user.role}).`,
      });

      res.json({ user, idleExpiresAt: session.idleExpiresAt });
    } catch {
      res.status(401).json({
        error: 'Verifikasi login Google gagal. Silakan coba masuk kembali.',
      });
    }
  });

  router.post('/auth/login', async (req, res) => {
    try {
      const rawIdentifier =
        typeof req.body?.email === 'string' && req.body.email.trim()
          ? req.body.email
          : typeof req.body?.username === 'string'
            ? req.body.username
            : '';
      const email = rawIdentifier.trim();
      const password = typeof req.body?.password === 'string' ? req.body.password : '';

      if (!email || !password) {
        return res.status(400).json({ error: 'Username atau email dan kata sandi wajib diisi.' });
      }

      const lockCheck = checkBruteForceLockout(req, email);
      if (lockCheck.locked) {
        const mins = Math.ceil(lockCheck.retryAfterSeconds / 60);
        return res.status(429).json({
          error: `Terlalu banyak percobaan login gagal. Coba lagi dalam ${mins} menit.`,
          retryAfterSeconds: lockCheck.retryAfterSeconds,
          code: 'BRUTE_FORCE_LOCKED',
        });
      }

      const user = await authenticateAdminCredentials(email, password);
      if (!user) {
        const nextStatus = recordFailedLogin(req, email);
        if (nextStatus.locked) {
          return res.status(429).json({
            error: 'Batas 5 kali percobaan login tercapai. Akses ditunda selama 15 menit.',
            retryAfterSeconds: nextStatus.retryAfterSeconds,
            code: 'BRUTE_FORCE_LOCKED',
          });
        }
        return res.status(401).json({
          error: `Username/email atau kata sandi salah. Sisa percobaan: ${nextStatus.remainingAttempts} kali.`,
          remainingAttempts: nextStatus.remainingAttempts,
        });
      }

      clearFailedLogin(req, email);
      const session = createAdminSession(user);
      setAdminSessionCookie(res, session.token);

      res.json({ user, idleExpiresAt: session.idleExpiresAt });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Gagal memproses login.' });
    }
  });

  router.get('/auth/me', requireAdminAuth, (req: AdminRequest, res) => {
    res.json({
      user: {
        id: req.adminUser!.id,
        email: req.adminUser!.email,
        name: req.adminUser!.name,
        role: req.adminUser!.role,
        createdAt: req.adminUser!.createdAt,
      },
      idleExpiresAt: req.adminUser!.idleExpiresAt,
    });
  });

  router.post('/auth/logout', requireAdminAuth, (req: AdminRequest, res) => {
    if (req.adminUser?.jti) {
      revokeAdminSession(req.adminUser.jti);
    }
    clearAdminSessionCookie(res);
    res.json({ ok: true });
  });

  // ================= TEAM MANAGEMENT (Super Admin Only) =================

  router.get('/users', requireAdminAuth, requireSuperAdmin, async (_req, res) => {
    const [users, indMap] = await Promise.all([listAdminUsers(), getClientIndustriesMap()]);
    res.json({
      users: users.map((u) => ({
        id: u.id,
        email: u.email,
        name: u.name,
        role: u.role,
        assignedIndustries: u.role === 'klien' ? indMap[u.id] ?? [] : undefined,
        createdAt: u.createdAt,
      })),
    });
  });

  router.post('/users', requireAdminAuth, requireSuperAdmin, async (req: AdminRequest, res) => {
    try {
      const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
      const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
      const password = typeof req.body?.password === 'string' ? req.body.password : '';
      const role: AdminRole =
        req.body?.role === 'super_admin'
          ? 'super_admin'
          : req.body?.role === 'klien'
            ? 'klien'
            : 'editor';
      const assignedIndustries: string[] = Array.isArray(req.body?.assignedIndustries)
        ? req.body.assignedIndustries.filter((x: unknown): x is string => typeof x === 'string' && x.trim().length > 0)
        : [];

      if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return res.status(400).json({ error: 'Format email tidak valid.' });
      }
      if (!name) {
        return res.status(400).json({ error: 'Nama wajib diisi.' });
      }
      if (password.length < 8) {
        return res.status(400).json({ error: 'Kata sandi minimal 8 karakter.' });
      }
      if (role === 'klien' && assignedIndustries.length === 0) {
        return res.status(400).json({ error: 'Pilih minimal 1 kategori industri untuk akun Klien.' });
      }

      const saved = await saveAdminUser({
        id: `adm-${crypto.randomUUID()}`,
        email,
        name,
        role,
        passwordHash: hashPassword(password),
        createdAt: new Date().toISOString(),
      });

      if (role === 'klien') {
        await setClientIndustriesForUser(saved.id, assignedIndustries);
      }

      await appendAuditLog({
        articleId: null,
        articleTitle: null,
        actorEmail: req.adminUser!.email,
        actorRole: req.adminUser!.role,
        action: 'ADD_TEAM_USER',
        summary: `Menambahkan akun ${role === 'super_admin' ? 'Super Admin' : role === 'klien' ? 'Klien' : 'Editor'}: ${saved.email}`,
      });

      res.status(201).json({
        user: {
          id: saved.id,
          email: saved.email,
          name: saved.name,
          role: saved.role,
          assignedIndustries: role === 'klien' ? assignedIndustries : undefined,
          createdAt: saved.createdAt,
        },
      });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Gagal menambah anggota tim.' });
    }
  });

  router.put('/users/:id/industries', requireAdminAuth, requireSuperAdmin, async (req: AdminRequest, res) => {
    try {
      const id = String(req.params.id || '');
      const industries: string[] = Array.isArray(req.body?.assignedIndustries)
        ? req.body.assignedIndustries.filter((x: unknown): x is string => typeof x === 'string' && x.trim().length > 0)
        : [];
      await setClientIndustriesForUser(id, industries);
      res.json({ ok: true, assignedIndustries: industries });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Gagal memperbarui industri klien.' });
    }
  });

  router.delete('/users/:id', requireAdminAuth, requireSuperAdmin, async (req: AdminRequest, res) => {
    const id = String(req.params.id || '');
    if (id === req.adminUser!.id) {
      return res.status(400).json({ error: 'Tidak dapat menghapus akun yang sedang digunakan.' });
    }
    const ok = await deleteAdminUser(id);
    if (!ok) return res.status(404).json({ error: 'Akun tidak ditemukan.' });
    await removeClientIndustriesForUser(id);

    await appendAuditLog({
      articleId: null,
      articleTitle: null,
      actorEmail: req.adminUser!.email,
      actorRole: req.adminUser!.role,
      action: 'DELETE_TEAM_USER',
      summary: `Menghapus akun admin (${id})`,
    });
    res.json({ ok: true });
  });

  // ================= IMAGE UPLOAD (Option B) =================

  router.post('/upload-image', requireAdminAuth, async (req: AdminRequest, res) => {
    try {
      const dataUrl = typeof req.body?.dataUrl === 'string' ? req.body.dataUrl : '';
      const match = /^data:image\/(png|jpeg|jpg|webp);base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl);
      if (!match) {
        return res.status(400).json({
          error: 'Format gambar tidak didukung. Unggah file PNG, JPG, atau WebP.',
        });
      }

      const buf = Buffer.from(match[2], 'base64');
      if (buf.length > 5 * 1024 * 1024) {
        return res.status(400).json({ error: 'Ukuran gambar maksimal 5 MB.' });
      }

      const detectedExt = detectImageExtensionFromBuffer(buf);
      if (!detectedExt) {
        return res.status(400).json({ error: 'File tidak valid atau bukan gambar PNG/JPG/WebP asli.' });
      }

      fs.mkdirSync(UPLOAD_DIR, { recursive: true });
      const filename = `upload-${Date.now()}-${crypto.randomBytes(4).toString('hex')}.${detectedExt}`;
      const targetPath = path.resolve(UPLOAD_DIR, filename);
      if (!targetPath.startsWith(UPLOAD_DIR + path.sep)) {
        return res.status(400).json({ error: 'Lokasi simpan tidak valid.' });
      }

      fs.writeFileSync(targetPath, buf);
      const imageUrl = `/uploads/${filename}`;
      const mimeType =
        detectedExt === 'png' ? 'image/png' : detectedExt === 'webp' ? 'image/webp' : 'image/jpeg';
      await saveMediaAsset(imageUrl, mimeType, buf);
      res.status(201).json({ imageUrl });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Gagal mengunggah gambar.' });
    }
  });

  // ================= LINK INGESTION & QUEUE =================

  router.post('/articles/ingest', requireAdminAuth, async (req: AdminRequest, res) => {
    try {
      const rawUrls: string[] = Array.isArray(req.body?.urls)
        ? req.body.urls.filter((u: unknown): u is string => typeof u === 'string')
        : typeof req.body?.url === 'string'
          ? [req.body.url]
          : [];

      const cleanedInputs = rawUrls.map((u) => u.trim()).filter(Boolean).slice(0, 20);
      if (cleanedInputs.length === 0) {
        return res.status(400).json({ error: 'Masukkan minimal 1 URL artikel yang valid.' });
      }

      const preferredCategory =
        typeof req.body?.category === 'string' && VALID_CATEGORIES.has(req.body.category as CoreCategoryId)
          ? (req.body.category as CoreCategoryId)
          : undefined;

      const imageMode: ImageSelectionMode =
        req.body?.imageMode === 'uploaded' || req.body?.imageMode === 'licensed_source'
          ? req.body.imageMode
          : 'ai_illustration';

      const uploadedImageUrl =
        typeof req.body?.uploadedImageUrl === 'string' && req.body.uploadedImageUrl.startsWith('/uploads/')
          ? req.body.uploadedImageUrl
          : undefined;

      const manualSourceText =
        typeof req.body?.manualSourceText === 'string' && cleanedInputs.length === 1
          ? req.body.manualSourceText.trim()
          : undefined;

      const accepted: AdminArticleRecord[] = [];
      const rejected: Array<{ url: string; reason: string; existingArticleId?: string }> = [];
      const seenInBatch = new Set<string>();

      for (const rawUrl of cleanedInputs) {
        const check = parseAndNormalizeUrl(rawUrl);
        if (!check.valid || !check.normalizedUrl || !check.domain) {
          rejected.push({ url: rawUrl, reason: check.error || 'URL tidak valid.' });
          continue;
        }

        if (seenInBatch.has(check.normalizedUrl)) {
          rejected.push({ url: rawUrl, reason: 'Duplikat dalam daftar link yang sama.' });
          continue;
        }
        seenInBatch.add(check.normalizedUrl);

        const sourceRule = await getMediaSourceByDomain(check.domain);
        if (sourceRule?.listType === 'blacklist') {
          rejected.push({
            url: rawUrl,
            reason: `Domain ${check.domain} masuk daftar blacklist redaksi (${sourceRule.notes || 'diblokir'}).`,
          });
          continue;
        }

        const existing = await findAdminArticleByNormalizedUrl(check.normalizedUrl);
        if (existing) {
          rejected.push({
            url: rawUrl,
            reason: `Link ini sudah pernah diproses sebelumnya ("${existing.title}", status: ${existing.status}).`,
            existingArticleId: existing.id,
          });
          continue;
        }

        const created = await createAndEnqueueArticleJob({
          sourceUrl: rawUrl,
          preferredCategory,
          imageMode,
          uploadedImageUrl,
          manualSourceText,
          actor: req.adminUser!,
        });
        accepted.push(created);
      }

      res.status(accepted.length > 0 ? 202 : 400).json({ accepted, rejected });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Gagal memproses link.' });
    }
  });

  // ================= ARTICLES CRUD & WORKFLOW =================

  router.get('/articles', requireAdminAuth, async (req, res) => {
    try {
      let items = await listAdminArticles();
      const status = typeof req.query.status === 'string' ? req.query.status : '';
      const category = typeof req.query.category === 'string' ? req.query.category : '';
      const source = typeof req.query.source === 'string' ? req.query.source.toLowerCase() : '';
      const search = typeof req.query.search === 'string' ? req.query.search.toLowerCase().trim() : '';
      const dateRange = typeof req.query.dateRange === 'string' ? req.query.dateRange : 'all';

      if (status && status !== 'all') {
        items = items.filter((a) => a.status === status);
      }
      if (category && category !== 'all') {
        items = items.filter((a) => a.category === category);
      }
      if (source && source !== 'all') {
        items = items.filter(
          (a) => a.sourceDomain.toLowerCase().includes(source) || a.sourceName.toLowerCase().includes(source)
        );
      }
      if (search) {
        items = items.filter(
          (a) =>
            a.title.toLowerCase().includes(search) ||
            a.originalTitle.toLowerCase().includes(search) ||
            a.sourceName.toLowerCase().includes(search) ||
            a.tags.some((t) => t.toLowerCase().includes(search))
        );
      }
      if (dateRange === 'today') {
        const today = new Date().toISOString().slice(0, 10);
        items = items.filter((a) => a.createdAt.startsWith(today));
      } else if (dateRange === '7d') {
        const cutoff = Date.now() - 7 * 86400 * 1000;
        items = items.filter((a) => new Date(a.createdAt).getTime() >= cutoff);
      } else if (dateRange === '30d') {
        const cutoff = Date.now() - 30 * 86400 * 1000;
        items = items.filter((a) => new Date(a.createdAt).getTime() >= cutoff);
      }

      res.json({ articles: items });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Gagal memuat daftar berita.' });
    }
  });

  router.get('/articles/:id', requireAdminAuth, async (req, res) => {
    const article = await getAdminArticleById(String(req.params.id));
    if (!article) return res.status(404).json({ error: 'Berita tidak ditemukan.' });
    const sourceRule = await getMediaSourceByDomain(article.sourceDomain);
    res.json({ article, sourceRule });
  });

  router.patch('/articles/:id', requireAdminAuth, async (req: AdminRequest, res) => {
    try {
      const article = await getAdminArticleById(String(req.params.id));
      if (!article) return res.status(404).json({ error: 'Berita tidak ditemukan.' });

      const body = req.body ?? {};
      const changedFields: string[] = [];

      if (typeof body.title === 'string' && body.title.trim() !== article.title) {
        article.title = body.title.trim();
        changedFields.push('judul');
      }
      if (typeof body.category === 'string' && VALID_CATEGORIES.has(body.category as CoreCategoryId)) {
        if (body.category !== article.category) changedFields.push('kategori');
        article.category = body.category as CoreCategoryId;
      }
      if (Array.isArray(body.tags)) {
        article.tags = body.tags.map((t: unknown) => String(t).trim().toLowerCase()).filter(Boolean).slice(0, 8);
        changedFields.push('tag');
      }
      if (typeof body.readMinutes === 'number' && body.readMinutes >= 1 && body.readMinutes <= 15) {
        article.readMinutes = Math.round(body.readMinutes);
      }
      if (Array.isArray(body.intinya) && body.intinya.length === 3) {
        article.intinya = [String(body.intinya[0]), String(body.intinya[1]), String(body.intinya[2])];
        changedFields.push('Intinya');
      }
      if (typeof body.whyImportant === 'string') {
        article.whyImportant = body.whyImportant.trim();
        changedFields.push('Kenapa penting');
      }
      if (Array.isArray(body.paragraphs)) {
        article.paragraphs = body.paragraphs.map((p: unknown) => String(p).trim()).filter(Boolean);
        changedFields.push('isi artikel');
      }
      if (body.contentKind === 'berita' || body.contentKind === 'explainer') {
        article.contentKind = body.contentKind;
      }
      if (body.curationLabel === 'Diringkas AI' || body.curationLabel === 'Dikurasi redaksi') {
        article.curationLabel = body.curationLabel;
      }
      if (typeof body.includeInStories === 'boolean') {
        article.includeInStories = body.includeInStories;
        changedFields.push('Stories');
      }
      if (typeof body.editorialCategory === 'string' && isValidEditorialCategory(body.editorialCategory)) {
        const nextEdCat = body.editorialCategory as EditorialCategory;
        if (nextEdCat !== article.editorialCategory) {
          article.editorialCategory = nextEdCat;
          article.category = mapEditorialCategoryToCoreCategory(nextEdCat);
          changedFields.push('kategori');
        }
      }
      if (body.cover && typeof body.cover === 'object') {
        const rawCover = body.cover as Partial<ArticleCoverConfig>;
        const nextType: ArticleCoverType =
          rawCover.type === 'angka' || rawCover.type === 'ilustrasi' || rawCover.type === 'pertanyaan'
            ? rawCover.type
            : article.cover?.type || 'pertanyaan';
        article.cover = {
          ...(article.cover ?? { type: nextType }),
          ...rawCover,
          type: nextType,
          statValue: rawCover.statValue !== undefined ? stripHtmlAndRawUrls(String(rawCover.statValue)).slice(0, 28) : article.cover?.statValue,
          statContext: rawCover.statContext !== undefined ? stripHtmlAndRawUrls(String(rawCover.statContext)).slice(0, 90) : article.cover?.statContext,
          hookTitle: rawCover.hookTitle !== undefined ? stripHtmlAndRawUrls(String(rawCover.hookTitle)).slice(0, 90) : article.cover?.hookTitle,
          questionText: rawCover.questionText !== undefined ? stripHtmlAndRawUrls(String(rawCover.questionText)).slice(0, 140) : article.cover?.questionText,
        };
        if (nextType === 'ilustrasi' && article.cover.illustrationUrl) {
          article.imageUrl = article.cover.illustrationUrl;
        } else if (nextType !== 'ilustrasi') {
          article.imageUrl = '';
        }
        changedFields.push('cover');
      }
      if (typeof body.instagramHandle === 'string' && body.instagramHandle.trim()) {
        const normHandle = normalizeInstagramHandle(body.instagramHandle);
        if (normHandle && normHandle !== article.instagramHandle) {
          article.instagramHandle = normHandle;
          article.sourceName = normHandle;
          changedFields.push('akun sumber IG');
        }
      }
      if (typeof body.instagramPostUrl === 'string' && body.instagramPostUrl.trim()) {
        const safeIg = sanitizeExternalHttpUrl(body.instagramPostUrl);
        if (safeIg) {
          article.instagramPostUrl = safeIg;
          article.sourceUrl = safeIg;
          changedFields.push('link post IG');
        }
      }
      if (body.factCheckUrl !== undefined) {
        if (!body.factCheckUrl) {
          article.factCheckUrl = null;
          article.factCheckMediaName = null;
          changedFields.push('link cek fakta');
        } else if (typeof body.factCheckUrl === 'string') {
          const safeFc = sanitizeExternalHttpUrl(body.factCheckUrl);
          if (safeFc) {
            article.factCheckUrl = safeFc;
            article.factCheckMediaName =
              typeof body.factCheckMediaName === 'string' && body.factCheckMediaName.trim()
                ? body.factCheckMediaName.trim().slice(0, 60)
                : deriveMediaNameFromUrl(safeFc);
            changedFields.push('link cek fakta');
          }
        }
      }
      if (typeof body.officialMediaChecked === 'boolean') {
        if (body.officialMediaChecked !== Boolean(article.officialMediaChecked)) {
          article.officialMediaChecked = body.officialMediaChecked;
          changedFields.push('cek media resmi');
        }
      }
      if (typeof body.isSensitive === 'boolean' && body.isSensitive !== Boolean(article.isSensitive)) {
        article.isSensitive = body.isSensitive;
        changedFields.push('berita sensitif');
      }
      const isAllowedImageUrl = (candidate: string) =>
        candidate.startsWith('/uploads/') ||
        candidate.startsWith('/src/assets/') ||
        candidate.startsWith('https://');

      if (typeof body.imageUrl === 'string' && body.imageUrl.trim() && article.sourceKind !== 'instagram') {
        const candidate = body.imageUrl.trim();
        if (isAllowedImageUrl(candidate)) {
          article.imageUrl = candidate;
          if (body.imageMode === 'ai_illustration' || body.imageMode === 'uploaded' || body.imageMode === 'licensed_source') {
            article.imageMode = body.imageMode;
          }
          changedFields.push('gambar');
        }
      }
      if (typeof body.imageAlt === 'string') {
        article.imageAlt = body.imageAlt.trim();
      }
      if (typeof body.imagePromptHint === 'string') {
        article.imagePromptHint = body.imagePromptHint.trim();
      }
      if (body.imageSlide && typeof body.imageSlide === 'object') {
        const rawSlide = body.imageSlide as Record<string, unknown>;
        const rawUrl = typeof rawSlide.imageUrl === 'string' ? rawSlide.imageUrl.trim() : '';
        const validUrl = rawUrl && isAllowedImageUrl(rawUrl) ? rawUrl : article.imageSlide?.imageUrl || article.imageUrl;
        const validMode =
          rawSlide.mode === 'ai_illustration' ||
          rawSlide.mode === 'uploaded' ||
          rawSlide.mode === 'licensed_source'
            ? rawSlide.mode
            : article.imageSlide?.mode || article.imageMode;
        const nextAlt =
          typeof rawSlide.imageAlt === 'string'
            ? rawSlide.imageAlt.trim().slice(0, 220)
            : article.imageSlide?.imageAlt || article.imageAlt;
        const nextPrompt =
          typeof rawSlide.promptHint === 'string'
            ? rawSlide.promptHint.trim().slice(0, 320)
            : article.imageSlide?.promptHint || article.imagePromptHint;

        const preserveVisualLayout =
          validMode === 'ai_illustration' &&
          article.imageSlide?.visualLayout &&
          validUrl === article.imageSlide.imageUrl
            ? article.imageSlide.visualLayout
            : undefined;

        article.imageSlide = {
          imageUrl: validUrl,
          imageAlt: nextAlt,
          promptHint: nextPrompt,
          mode: validMode,
          aspectRatio: '4:5',
          ...(preserveVisualLayout ? { visualLayout: preserveVisualLayout } : {}),
        };
        if (validUrl) {
          article.imageUrl = validUrl;
        }
        article.imageMode = validMode;
        article.imageAlt = nextAlt;
        article.imagePromptHint = nextPrompt;
        if (!changedFields.includes('gambar')) {
          changedFields.push('cover slide 4:5 (imageSlide)');
        }
      } else if (changedFields.includes('gambar')) {
        article.imageSlide = {
          imageUrl: article.imageUrl,
          imageAlt: article.imageAlt,
          promptHint: article.imagePromptHint,
          mode: article.imageMode,
          aspectRatio: '4:5',
        };
      }
      if (body.poll && typeof body.poll === 'object') {
        article.poll = body.poll;
        if (body.poll.pollType) {
          article.pollType = body.poll.pollType as PollTypeCode;
        }
        if (article.cover?.type === 'pertanyaan' && article.poll) {
          article.cover.questionText = article.poll.question;
          article.cover.optionChips = article.poll.options.map((o) => o.label);
        }
        changedFields.push('poll');
      }
      if (body.quiz && typeof body.quiz === 'object') {
        article.quiz = body.quiz;
        changedFields.push('kuis');
      }
      if (Array.isArray(body.factGuard)) {
        article.factGuard = body.factGuard;
      }
      const coverUrl =
        article.cover?.type === 'ilustrasi'
          ? article.cover.illustrationUrl || article.imageUrl
          : article.cover
            ? ''
            : article.imageSlide?.imageUrl || article.imageUrl;
      const shortSource = getShortSourceName(article.sourceName, undefined, article.sourceUrl);
      if (Array.isArray(body.carouselSlides)) {
        const sanitizedSlides = body.carouselSlides
          .filter((s: unknown) => Boolean(s && typeof s === 'object'))
          .map((s: Record<string, unknown>, idx: number) => {
            const rawRole = s.role === 'cover' || s.role === 'content' ? s.role : undefined;
            const rawSlideType =
              typeof s.slideType === 'string' && VALID_BANK_CODES.has(s.slideType as SlideBankTypeCode)
                ? (s.slideType as SlideBankTypeCode)
                : undefined;
            const rawBullets = Array.isArray(s.bullets)
              ? s.bullets.map((b: unknown) => String(b ?? '').trim().slice(0, 120)).filter(Boolean).slice(0, 3)
              : undefined;
            return {
              ...(rawRole ? { role: rawRole } : {}),
              ...(rawSlideType ? { slideType: rawSlideType } : {}),
              badge: String(s.badge ?? (idx === 0 ? article.editorialCategory || article.category : '')).trim().slice(0, 64),
              heading: String(s.heading ?? '').trim().slice(0, 140),
              caption: String(s.caption ?? '').trim().slice(0, 320),
              ...(typeof s.creditLabel === 'string' && s.creditLabel.trim()
                ? { creditLabel: s.creditLabel.trim().slice(0, 80) }
                : {}),
              ...(rawBullets && rawBullets.length > 0 ? { bullets: rawBullets } : {}),
              ...(idx === 0 || rawRole === 'cover' ? { imageUrl: coverUrl } : {}),
              ...(typeof s.sourceName === 'string' && s.sourceName.trim()
                ? { sourceName: s.sourceName.trim().slice(0, 80) }
                : {}),
            };
          })
          .slice(0, 3);

        if (sanitizedSlides.length >= 2) {
          article.carouselSlides = buildArticleCarouselSlides({
            title: article.title,
            imageUrl: coverUrl,
            category: article.category,
            editorialCategory: article.editorialCategory,
            tags: article.tags,
            sourceName: article.sourceName,
            shortName: shortSource,
            sourceUrl: article.sourceUrl,
            whyImportant: article.whyImportant,
            intinya: article.intinya,
            paragraphs: article.paragraphs,
            isSensitive: Boolean(article.isSensitive),
            carouselSlides: sanitizedSlides,
          });
          changedFields.push('slide Carousel');
        }
      } else if (
        (changedFields.includes('gambar') ||
          changedFields.includes('kategori') ||
          changedFields.includes('cover') ||
          changedFields.includes('cover slide 4:5 (imageSlide)') ||
          changedFields.includes('berita sensitif')) &&
        Array.isArray(article.carouselSlides) &&
        article.carouselSlides.length > 0
      ) {
        article.carouselSlides = buildArticleCarouselSlides({
          title: article.title,
          imageUrl: coverUrl,
          category: article.category,
          editorialCategory: article.editorialCategory,
          tags: article.tags,
          sourceName: article.sourceName,
          shortName: shortSource,
          sourceUrl: article.sourceUrl,
          whyImportant: article.whyImportant,
          intinya: article.intinya,
          paragraphs: article.paragraphs,
          isSensitive: Boolean(article.isSensitive),
          carouselSlides: article.carouselSlides.map((s, idx) =>
            idx === 0 ? { ...s, imageUrl: coverUrl } : s
          ),
        });
      }

      // Re-run programmatic fact-check & >5-word copy check on Instagram articles after edits
      if (article.instagramMeta?.extractedText) {
        article.instagramMeta.autoFactCheck = runProgrammaticFactCheck(
          article.instagramMeta.extractedText,
          {
            title: article.title,
            intinya: article.intinya.filter(Boolean),
            carouselSlides: article.carouselSlides ?? [],
            paragraphs: article.paragraphs,
            whyImportant: article.whyImportant,
            poll: article.poll,
          }
        );
        const genText = [
          article.title,
          ...article.intinya,
          ...(article.carouselSlides ?? []).flatMap((s) => [s.heading, s.caption, ...(s.bullets ?? [])]),
          ...article.paragraphs,
          article.whyImportant,
          article.poll?.question || '',
        ]
          .filter(Boolean)
          .join(' ');
        article.instagramMeta.copiedPhrasesOver5Words = detectCopiedPhrasesOver5Words(
          article.instagramMeta.extractedText,
          genText
        );
        const missing: string[] = [];
        if (!article.title.trim()) missing.push('title');
        if (!article.intinya[0]?.trim() || !article.intinya[1]?.trim()) missing.push('intinya');
        if (article.carouselSlides?.[1]?.needsAdminInput) missing.push('slide2');
        if (article.carouselSlides?.[2]?.needsAdminInput) missing.push('slide3');
        if (!article.whyImportant.trim()) missing.push('whyImportant');
        if (article.paragraphs.length === 0) missing.push('paragraphs');
        if (!article.poll?.question?.trim() || (article.poll?.options?.length ?? 0) < 2) {
          missing.push('poll');
        }
        article.instagramMeta.missingFields = missing;
      }

      article.updatedBy = req.adminUser!.email;
      const saved = await saveAdminArticle(article);

      await appendAuditLog({
        articleId: saved.id,
        articleTitle: saved.title,
        actorEmail: req.adminUser!.email,
        actorRole: req.adminUser!.role,
        action: 'EDIT_ARTICLE',
        summary:
          changedFields.length > 0
            ? `Memperbarui ${changedFields.join(', ')}`
            : 'Menyimpan perubahan review artikel',
      });

      res.json({ article: saved });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Gagal menyimpan artikel.' });
    }
  });

  // Bagian 9: Swap active poll with one of the 3 AI-scored poll candidates during review
  router.post('/articles/:id/select-poll-candidate', requireAdminAuth, async (req: AdminRequest, res) => {
    try {
      const article = await getAdminArticleById(String(req.params.id));
      if (!article) return res.status(404).json({ error: 'Berita tidak ditemukan.' });

      const candidateId = String(req.body?.candidateId || '').trim();
      const candidates = Array.isArray(article.pollCandidates) ? article.pollCandidates : [];
      const chosen = candidates.find((c) => c.id === candidateId);
      if (!chosen) {
        return res.status(404).json({ error: 'Calon poll tidak ditemukan.' });
      }

      article.pollCandidates = candidates.map((c) => ({
        ...c,
        selected: c.id === chosen.id,
      }));
      article.pollType = chosen.pollType;
      article.pollScore = chosen.scores.rataRata;
      article.poll = {
        question: chosen.question,
        format: 'chips',
        kind: chosen.pollType === 'MITOS_FAKTA' ? 'fact-quiz' : 'opinion',
        pollType: chosen.pollType,
        ...(chosen.correctOptionId ? { correctOptionId: chosen.correctOptionId } : {}),
        ...(chosen.explanation ? { explanation: chosen.explanation } : {}),
        options: chosen.options.map((o) => ({
          id: o.id,
          label: o.label,
          initialVotes: 0,
        })),
      };
      if (article.cover?.type === 'pertanyaan') {
        article.cover = {
          ...article.cover,
          questionText: chosen.question,
          optionChips: chosen.options.map((o) => o.label),
        };
      }
      article.updatedBy = req.adminUser!.email;
      const saved = await saveAdminArticle(article);

      await appendAuditLog({
        articleId: saved.id,
        articleTitle: saved.title,
        actorEmail: req.adminUser!.email,
        actorRole: req.adminUser!.role,
        action: 'SWAP_POLL_CANDIDATE',
        summary: `Mengganti poll aktif ke kandidat ${chosen.pollType} (skor ${chosen.scores.rataRata.toFixed(2)}): "${chosen.question}"`,
      });

      res.json({ article: saved });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Gagal mengganti calon poll.' });
    }
  });

  // Per-section AI Regeneration: title | summary | image
  router.post('/articles/:id/regenerate', requireAdminAuth, async (req: AdminRequest, res) => {
    try {
      const article = await getAdminArticleById(String(req.params.id));
      if (!article) return res.status(404).json({ error: 'Berita tidak ditemukan.' });

      const section = req.body?.section;
      const budget = await getBudgetSettings();

      if (section === 'title') {
        const result = await regenerateArticleTitle({
          originalTitle: article.originalTitle,
          currentTitle: article.title,
          paragraphs: article.paragraphs,
          usdToIdr: budget.usdToIdrRate,
        });
        article.title = result.title;
        article.aiUsage = mergeTokenUsage(article.aiUsage, result.usage);
      } else if (section === 'summary') {
        const result = await regenerateArticleSummary({
          title: article.title,
          paragraphs: article.paragraphs,
          usdToIdr: budget.usdToIdrRate,
        });
        article.intinya = result.intinya;
        article.whyImportant = result.whyImportant;
        article.aiUsage = mergeTokenUsage(article.aiUsage, result.usage);
      } else if (section === 'image') {
        const customHint =
          typeof req.body?.promptHint === 'string' && req.body.promptHint.trim()
            ? req.body.promptHint.trim()
            : article.imageSlide?.promptHint || article.imagePromptHint || article.title;
        const result = await generateBrandIllustration({
          title: article.title,
          category: article.category,
          promptHint: customHint,
          usdToIdr: budget.usdToIdrRate,
        });
        article.imageMode = 'ai_illustration';
        article.imageUrl = result.imageUrl;
        article.imageAlt = result.imageAlt;
        article.imagePromptHint = customHint;
        article.imageSlide = {
          imageUrl: result.imageUrl,
          imageAlt: result.imageAlt,
          promptHint: customHint,
          mode: 'ai_illustration',
          aspectRatio: '4:5',
        };
        article.aiUsage = mergeTokenUsage(article.aiUsage, result.usage);
      } else if (section === 'imageSlide') {
        const customHint =
          typeof req.body?.promptHint === 'string' && req.body.promptHint.trim()
            ? req.body.promptHint.trim()
            : article.imageSlide?.promptHint || article.imagePromptHint || '';
        const result = await generateHeadlineVisualSlide({
          title: article.title,
          category: article.category,
          sourceName: article.sourceName,
          paragraphs: article.paragraphs,
          intinya: article.intinya,
          whyImportant: article.whyImportant,
          promptHint: customHint,
          usdToIdr: budget.usdToIdrRate,
        });
        article.imageMode = 'ai_illustration';
        article.imageUrl = result.imageUrl;
        article.imageAlt = result.imageAlt;
        article.imagePromptHint = customHint || article.imagePromptHint;
        article.imageSlide = {
          imageUrl: result.imageUrl,
          imageAlt: result.imageAlt,
          promptHint: customHint || article.imagePromptHint,
          mode: 'ai_illustration',
          aspectRatio: '4:5',
          visualLayout: result.layout,
        };
        article.aiUsage = mergeTokenUsage(article.aiUsage, result.usage);
      } else {
        return res.status(400).json({ error: 'Bagian regenerasi tidak dikenali (pilih title, summary, image, atau imageSlide).' });
      }

      if (section === 'image' || section === 'imageSlide' || section === 'title') {
        const coverUrl = article.imageSlide?.imageUrl || article.imageUrl;
        const shortSource = getShortSourceName(article.sourceName, undefined, article.sourceUrl);
        article.carouselSlides = buildArticleCarouselSlides({
          title: article.title,
          imageUrl: coverUrl,
          category: article.category,
          tags: article.tags,
          sourceName: article.sourceName,
          shortName: shortSource,
          whyImportant: article.whyImportant,
          intinya: article.intinya,
          paragraphs: article.paragraphs,
          isSensitive: Boolean(article.isSensitive),
          carouselSlides: Array.isArray(article.carouselSlides)
            ? article.carouselSlides.map((s, idx) =>
                idx === 0 ? { ...s, imageUrl: coverUrl } : s
              )
            : undefined,
        });
      }

      article.updatedBy = req.adminUser!.email;
      const saved = await saveAdminArticle(article);

      await appendAuditLog({
        articleId: saved.id,
        articleTitle: saved.title,
        actorEmail: req.adminUser!.email,
        actorRole: req.adminUser!.role,
        action: `REGENERATE_${String(section).toUpperCase()}`,
        summary: `Generate ulang bagian ${section} menggunakan AI`,
      });

      res.json({ article: saved });
    } catch (err) {
      const quota = isGeminiQuotaError(err);
      if (quota.isQuota) {
        return res.status(429).json({ error: quota.friendlyMessage });
      }
      res.status(500).json({ error: err instanceof Error ? err.message : 'Gagal generate ulang dengan AI.' });
    }
  });

  // Dedicated high-impact 4:5 visual text slide generator for imageSlide via Gemini API
  router.post('/articles/:id/generate-slide', requireAdminAuth, async (req: AdminRequest, res) => {
    try {
      const article = await getAdminArticleById(String(req.params.id));
      if (!article) return res.status(404).json({ error: 'Berita tidak ditemukan.' });

      const body = req.body ?? {};
      const budget = await getBudgetSettings();

      const headline =
        typeof body.title === 'string' && body.title.trim() ? body.title.trim() : article.title;
      const paragraphs = Array.isArray(body.paragraphs)
        ? body.paragraphs.map((p: unknown) => String(p).trim()).filter(Boolean)
        : article.paragraphs;
      const intinya = Array.isArray(body.intinya)
        ? body.intinya.map((p: unknown) => String(p).trim()).filter(Boolean)
        : article.intinya;
      const whyImportant =
        typeof body.whyImportant === 'string' ? body.whyImportant.trim() : article.whyImportant;
      const category: CoreCategoryId =
        typeof body.category === 'string' && VALID_CATEGORIES.has(body.category as CoreCategoryId)
          ? (body.category as CoreCategoryId)
          : article.category;
      const promptHint =
        typeof body.promptHint === 'string'
          ? body.promptHint.trim()
          : article.imageSlide?.promptHint || article.imagePromptHint || '';

      const result = await generateHeadlineVisualSlide({
        title: headline,
        category,
        sourceName: article.sourceName,
        paragraphs,
        intinya,
        whyImportant,
        promptHint,
        usdToIdr: budget.usdToIdrRate,
      });

      article.title = headline;
      article.category = category;
      if (paragraphs.length > 0) article.paragraphs = paragraphs;
      article.whyImportant = whyImportant;
      article.imageMode = 'ai_illustration';
      article.imageUrl = result.imageUrl;
      article.imageAlt = result.imageAlt;
      article.imagePromptHint = promptHint;
      article.imageSlide = {
        imageUrl: result.imageUrl,
        imageAlt: result.imageAlt,
        promptHint,
        mode: 'ai_illustration',
        aspectRatio: '4:5',
        visualLayout: result.layout,
      };
      const shortSource = getShortSourceName(article.sourceName, undefined, article.sourceUrl);
      article.carouselSlides = buildArticleCarouselSlides({
        title: article.title,
        imageUrl: result.imageUrl,
        category: article.category,
        tags: article.tags,
        sourceName: article.sourceName,
        shortName: shortSource,
        whyImportant: article.whyImportant,
        intinya: article.intinya,
        paragraphs: article.paragraphs,
        isSensitive: Boolean(article.isSensitive),
        carouselSlides: Array.isArray(article.carouselSlides)
          ? article.carouselSlides.map((s, idx) =>
              idx === 0 ? { ...s, imageUrl: result.imageUrl } : s
            )
          : undefined,
      });
      article.aiUsage = mergeTokenUsage(article.aiUsage, result.usage);
      article.updatedBy = req.adminUser!.email;

      const saved = await saveAdminArticle(article);
      await appendAuditLog({
        articleId: saved.id,
        articleTitle: saved.title,
        actorEmail: req.adminUser!.email,
        actorRole: req.adminUser!.role,
        action: 'GENERATE_SLIDE',
        summary: `Generate slide cover visual 4:5 via Gemini (${result.layout.layoutVariant} · ${result.layout.themeTone})`,
      });

      res.json({ article: saved, layout: result.layout });
    } catch (err) {
      const quota = isGeminiQuotaError(err);
      if (quota.isQuota) {
        return res.status(429).json({ error: quota.friendlyMessage });
      }
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Gagal membuat slide visual dengan Gemini API.',
      });
    }
  });

  // Per-slide regeneration for Carousel content slides (Slides 2–4, or Slide 2 for sensitive)
  router.post('/articles/:id/carousel-slide/regenerate', requireAdminAuth, async (req: AdminRequest, res) => {
    try {
      const article = await getAdminArticleById(String(req.params.id));
      if (!article) return res.status(404).json({ error: 'Berita tidak ditemukan.' });

      const body = req.body ?? {};
      const isSensitive = Boolean(article.isSensitive);
      const maxContentSlot = isSensitive ? 1 : 3;
      const slideIndex = Number(body.slideIndex);
      if (!Number.isInteger(slideIndex) || slideIndex < 1 || slideIndex > maxContentSlot) {
        return res.status(400).json({
          error: `Indeks slide isi harus di antara 1 sampai ${maxContentSlot}.`,
        });
      }

      const requestedType =
        typeof body.slideType === 'string' && VALID_BANK_CODES.has(body.slideType as SlideBankTypeCode)
          ? (body.slideType as SlideBankTypeCode)
          : isSensitive
            ? 'SENSITIVE_FACT'
            : 'A';

      const coverUrl = article.imageSlide?.imageUrl || article.imageUrl;
      const shortSource = getShortSourceName(article.sourceName, undefined, article.sourceUrl);
      const baseSlides = buildArticleCarouselSlides({
        title: article.title,
        imageUrl: coverUrl,
        category: article.category,
        tags: article.tags,
        sourceName: article.sourceName,
        shortName: shortSource,
        whyImportant: article.whyImportant,
        intinya: article.intinya,
        paragraphs: article.paragraphs,
        isSensitive,
        carouselSlides: Array.isArray(body.currentSlides) ? body.currentSlides : article.carouselSlides,
      });

      const otherSlidesSummary = baseSlides
        .map((s, idx) => ({ s, idx }))
        .filter(({ s, idx }) => s.role === 'content' && idx !== slideIndex)
        .map(({ s }) => `[${s.badge}] ${s.heading}: ${s.bullets?.join('; ') || s.caption}`);

      const budget = await getBudgetSettings();
      const regenerated = await regenerateSingleCarouselSlide({
        title: article.title,
        category: article.category,
        tags: article.tags,
        sourceName: shortSource,
        originalContent: article.originalContent,
        paragraphs: article.paragraphs,
        intinya: article.intinya,
        isSensitive,
        slideType: requestedType,
        otherSlidesSummary,
        usdToIdr: budget.usdToIdrRate,
      });

      const updatedSlides = baseSlides.map((s, idx) => (idx === slideIndex ? regenerated.slide : s));
      article.carouselSlides = buildArticleCarouselSlides({
        title: article.title,
        imageUrl: coverUrl,
        category: article.category,
        tags: article.tags,
        sourceName: article.sourceName,
        shortName: shortSource,
        whyImportant: article.whyImportant,
        intinya: article.intinya,
        paragraphs: article.paragraphs,
        isSensitive,
        carouselSlides: updatedSlides,
      });
      article.aiUsage = mergeTokenUsage(article.aiUsage, regenerated.usage);
      article.updatedBy = req.adminUser!.email;

      const saved = await saveAdminArticle(article);
      const bankLabel = SLIDE_BANK[regenerated.slide.slideType || requestedType]?.label || requestedType;
      await appendAuditLog({
        articleId: saved.id,
        articleTitle: saved.title,
        actorEmail: req.adminUser!.email,
        actorRole: req.adminUser!.role,
        action: 'REGENERATE_CAROUSEL_SLIDE',
        summary: `Generate ulang Slide ${slideIndex + 1} (${bankLabel}) via AI`,
      });

      res.json({ article: saved, regeneratedSlide: regenerated.slide });
    } catch (err) {
      const quota = isGeminiQuotaError(err);
      if (quota.isQuota) {
        return res.status(429).json({ error: quota.friendlyMessage });
      }
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Gagal generate ulang slide carousel.',
      });
    }
  });

  // Status Transitions: publish | schedule | draft | reject | unpublish
  router.post('/articles/:id/action', requireAdminAuth, async (req: AdminRequest, res) => {
    try {
      const article = await getAdminArticleById(String(req.params.id));
      if (!article) return res.status(404).json({ error: 'Berita tidak ditemukan.' });

      const action = String(req.body?.action || '');

      if (action === 'unpublish' && req.adminUser!.role !== 'super_admin') {
        return res.status(403).json({ error: 'Hanya Super Admin yang dapat menarik (unpublish) berita yang sudah terbit.' });
      }

      let auditSummary = '';

      switch (action) {
        case 'ready_to_publish': {
          article.status = 'ready_to_publish';
          article.scheduledAt = null;
          article.rejectionReason = null;
          auditSummary = 'Menandai berita sebagai Siap Terbit (menunggu publikasi final)';
          break;
        }
        case 'publish': {
          // Mandatory official media check for Politik & Kebijakan, Hukum & Kriminal, and sensitive news
          const mustCheckOfficial = isOfficialMediaCheckRequired({
            editorialCategory: article.editorialCategory,
            category: article.category,
            isSensitive: Boolean(article.isSensitive),
          });
          if (mustCheckOfficial && !article.officialMediaChecked && !req.body?.confirmReviewed) {
            return res.status(422).json({
              error:
                'Wajib mencentang "Sudah dicek ke media resmi" untuk kategori Politik & Kebijakan, Hukum & Kriminal, atau berita sensitif sebelum diterbitkan.',
            });
          }

          const isEduWithoutSource = article.contentType === 'edukasi' && !article.sourceUrl;
          if (!isEduWithoutSource && article.sourceUrl) {
            const urlCheck = await verifySourceUrlReachable(article.sourceUrl);
            article.urlVerifiedAt = new Date().toISOString();
            article.urlVerifyStatus = urlCheck.statusCode;
            if (!urlCheck.ok) {
              article.status = 'needs_check';
              article.publishedAt = null;
              article.scheduledAt = null;
              article.errorMessage =
                urlCheck.error || 'URL sumber tidak merespons HTTP 200. Perlu dicek sebelum terbit.';
              article.updatedBy = req.adminUser!.email;
              article.pipelineLogs.push({
                timestamp: new Date().toISOString(),
                stage: 'completed',
                level: 'warn',
                message: `Gagal terbit: ${article.errorMessage}. Status dipindah ke "Perlu dicek".`,
              });
              const flagged = await saveAdminArticle(article);
              await appendAuditLog({
                articleId: flagged.id,
                articleTitle: flagged.title,
                actorEmail: req.adminUser!.email,
                actorRole: req.adminUser!.role,
                action: 'NEEDS_CHECK_URL',
                summary: `Publikasi diblokir karena URL sumber bukan HTTP 200 (${article.errorMessage})`,
              });
              return res.status(422).json({
                error: `Artikel tidak dapat diterbitkan karena URL sumber gagal verifikasi HTTP 200 (${article.errorMessage}). Artikel dipindahkan ke antrean "Perlu dicek".`,
                article: flagged,
              });
            }
          }

          const nowIso = new Date().toISOString();
          article.status = 'published';
          article.publishedAt = nowIso;
          article.scheduledAt = null;
          article.rejectionReason = null;
          article.errorMessage = null;
          article.curationLabel = 'Dikurasi redaksi';
          article.adminReviewed = true;
          article.adminReviewedBy = req.adminUser!.email;
          article.adminReviewedAt = nowIso;
          if (req.body?.confirmReviewed) {
            article.officialMediaChecked = true;
          }
          auditSummary = `Mempublikasikan konten setelah dicek redaksi${isEduWithoutSource ? ' (Edukasi)' : ' (URL sumber terverifikasi HTTP 200)'}${article.includeInStories ? ' (+ Stories Hari Ini)' : ''}`;
          await ensureStatsEntry(article);
          break;
        }
        case 'schedule': {
          const scheduledAt = typeof req.body?.scheduledAt === 'string' ? req.body.scheduledAt : '';
          const parsedDate = new Date(scheduledAt);
          if (!scheduledAt || Number.isNaN(parsedDate.getTime())) {
            return res.status(400).json({ error: 'Pilih tanggal dan jam jadwal publikasi yang valid.' });
          }
          article.status = 'scheduled';
          article.scheduledAt = parsedDate.toISOString();
          article.rejectionReason = null;
          auditSummary = `Menjadwalkan publikasi untuk ${parsedDate.toLocaleString('id-ID')}`;
          break;
        }
        case 'draft': {
          article.status = 'draft';
          article.scheduledAt = null;
          auditSummary = 'Menyimpan berita sebagai draft';
          break;
        }
        case 'reject': {
          article.status = 'rejected';
          article.scheduledAt = null;
          article.rejectionReason =
            typeof req.body?.reason === 'string' && req.body.reason.trim()
              ? req.body.reason.trim()
              : 'Tidak memenuhi standar redaksi';
          auditSummary = `Menolak berita: ${article.rejectionReason}`;
          break;
        }
        case 'unpublish': {
          article.status = 'draft';
          article.publishedAt = null;
          article.includeInStories = false;
          auditSummary = 'Menarik berita dari feed publik (unpublish) ke draft';
          break;
        }
        default:
          return res.status(400).json({ error: 'Aksi status tidak valid.' });
      }

      article.updatedBy = req.adminUser!.email;
      const saved = await saveAdminArticle(article);

      await appendAuditLog({
        articleId: saved.id,
        articleTitle: saved.title,
        actorEmail: req.adminUser!.email,
        actorRole: req.adminUser!.role,
        action: `STATUS_${action.toUpperCase()}`,
        summary: auditSummary,
      });

      res.json({ article: saved });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Gagal memperbarui status berita.' });
    }
  });

  router.post('/articles/:id/retry', requireAdminAuth, async (req: AdminRequest, res) => {
    try {
      const updated = await retryArticleJob(String(req.params.id), req.adminUser!);
      res.json({ article: updated });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Gagal memproses ulang artikel.' });
    }
  });

  router.delete('/articles/:id', requireAdminAuth, requireSuperAdmin, async (req: AdminRequest, res) => {
    const id = String(req.params.id);
    const existing = await getAdminArticleById(id);
    if (!existing) return res.status(404).json({ error: 'Berita tidak ditemukan.' });

    await deleteAdminArticle(id);
    await appendAuditLog({
      articleId: id,
      articleTitle: existing.title,
      actorEmail: req.adminUser!.email,
      actorRole: req.adminUser!.role,
      action: 'DELETE_ARTICLE',
      summary: `Menghapus berita secara permanen (${existing.sourceDomain})`,
    });
    res.json({ ok: true });
  });

  // ================= MEDIA SOURCES (Whitelist / Blacklist / Auto-publish) =================

  router.get('/sources', requireAdminAuth, async (_req, res) => {
    const sources = await listMediaSources();
    res.json({ sources });
  });

  router.post('/sources', requireAdminAuth, requireSuperAdmin, async (req: AdminRequest, res) => {
    try {
      const rawDomain = typeof req.body?.domain === 'string' ? req.body.domain.trim().toLowerCase() : '';
      const domain = rawDomain.replace(/^https?:\/\//, '').replace(/^www\./, '').split('/')[0];
      if (!domain || !domain.includes('.')) {
        return res.status(400).json({ error: 'Masukkan domain media yang valid (contoh: kompas.com).' });
      }
      const name = typeof req.body?.name === 'string' && req.body.name.trim() ? req.body.name.trim() : domain;
      const listType = req.body?.listType === 'blacklist' ? 'blacklist' : 'whitelist';
      const hasImageLicense = listType === 'whitelist' && Boolean(req.body?.hasImageLicense);
      const autoPublish = listType === 'whitelist' && Boolean(req.body?.autoPublish);
      const notes = typeof req.body?.notes === 'string' ? req.body.notes.trim().slice(0, 240) : '';

      const saved = await upsertMediaSource({
        domain,
        name,
        listType,
        hasImageLicense,
        autoPublish,
        notes,
        updatedAt: new Date().toISOString(),
        updatedBy: req.adminUser!.email,
      });

      await appendAuditLog({
        articleId: null,
        articleTitle: null,
        actorEmail: req.adminUser!.email,
        actorRole: req.adminUser!.role,
        action: 'UPDATE_MEDIA_SOURCE',
        summary: `Aturan sumber ${saved.domain}: ${saved.listType}, izin gambar=${saved.hasImageLicense ? 'YA' : 'TIDAK'}, auto-publish=${saved.autoPublish ? 'ON' : 'OFF'}`,
      });

      res.json({ source: saved });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Gagal menyimpan sumber media.' });
    }
  });

  router.delete('/sources/:domain', requireAdminAuth, requireSuperAdmin, async (req: AdminRequest, res) => {
    const domain = decodeURIComponent(String(req.params.domain || ''));
    const ok = await deleteMediaSource(domain);
    if (!ok) return res.status(404).json({ error: 'Sumber tidak ditemukan.' });

    await appendAuditLog({
      articleId: null,
      articleTitle: null,
      actorEmail: req.adminUser!.email,
      actorRole: req.adminUser!.role,
      action: 'DELETE_MEDIA_SOURCE',
      summary: `Menghapus domain ${domain} dari daftar sumber media`,
    });
    res.json({ ok: true });
  });

  // ================= AUDIT LOGS & STATS & AI BUDGET =================

  router.get('/audit-logs', requireAdminAuth, async (req, res) => {
    const limit = Number(req.query.limit) || 100;
    const logs = await listAuditLogs(limit);
    res.json({ logs });
  });

  router.get('/stats', requireAdminAuth, async (_req, res) => {
    const [articles, stats, budget] = await Promise.all([
      listAdminArticles(),
      listArticleStats(),
      getBudgetSettings(),
    ]);

    const todayKey = new Date().toISOString().slice(0, 10);
    const publishedToday = articles.filter(
      (a) => a.status === 'published' && a.publishedAt?.startsWith(todayKey)
    ).length;

    const totalAiTokens = articles.reduce((sum, a) => sum + (a.aiUsage?.totalTokens ?? 0), 0);
    const totalAiUsd = Number(
      articles.reduce((sum, a) => sum + (a.aiUsage?.estimatedUsd ?? 0), 0).toFixed(6)
    );
    const todayAiUsd = Number(
      articles
        .filter((a) => a.updatedAt.startsWith(todayKey))
        .reduce((sum, a) => sum + (a.aiUsage?.estimatedUsd ?? 0), 0)
        .toFixed(6)
    );

    const topArticle = stats[0] ?? null;
    const categoryViews = new Map<CoreCategoryId, number>();
    for (const s of stats) {
      categoryViews.set(s.category, (categoryViews.get(s.category) ?? 0) + s.views);
    }
    const sortedCats = Array.from(categoryViews.entries()).sort((a, b) => b[1] - a[1]);
    const topCategory = sortedCats[0]?.[0] ?? 'Teknologi';

    const statusCounts = articles.reduce<Record<string, number>>((acc, a) => {
      acc[a.status] = (acc[a.status] ?? 0) + 1;
      return acc;
    }, {});

    const usageByArticle = new Map(articles.map((a) => [a.id, a.aiUsage]));

    res.json({
      summary: {
        publishedToday,
        totalPublishedAdmin: statusCounts.published ?? 0,
        pendingReviewCount: statusCounts.pending_review ?? 0,
        needsCheckCount: statusCounts.needs_check ?? 0,
        processingCount: statusCounts.processing ?? 0,
        failedCount: statusCounts.failed ?? 0,
        totalViews: stats.reduce((sum, s) => sum + s.views, 0),
        topArticle,
        topCategory,
        totalAiTokens,
        totalAiUsd,
        totalAiIdr: Math.round(totalAiUsd * budget.usdToIdrRate),
        todayAiUsd,
        todayAiIdr: Math.round(todayAiUsd * budget.usdToIdrRate),
        budget,
      },
      perArticle: stats.map((s) => ({
        ...s,
        avgReadSeconds: s.readSessions > 0 ? Math.round(s.totalReadSeconds / s.readSessions) : 0,
        aiUsage: usageByArticle.get(s.articleId) ?? null,
      })),
    });
  });

  router.put('/settings/budget', requireAdminAuth, requireSuperAdmin, async (req: AdminRequest, res) => {
    const saved = await saveBudgetSettings({
      dailyUsdLimit: Number(req.body?.dailyUsdLimit) || 5,
      usdToIdrRate: Number(req.body?.usdToIdrRate) || 16200,
    });
    await appendAuditLog({
      articleId: null,
      articleTitle: null,
      actorEmail: req.adminUser!.email,
      actorRole: req.adminUser!.role,
      action: 'UPDATE_AI_BUDGET',
      summary: `Mengubah batas biaya AI harian menjadi $${saved.dailyUsdLimit.toFixed(2)}`,
    });
    res.json({ budget: saved });
  });

  // ================= POLL MODERATION & SUARA PEMBACA FEATURED =================

  router.get('/polls', requireAdminAuth, async (_req, res) => {
    try {
      const data = await listAdminPollsForModeration();
      res.json(data);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Gagal memuat daftar poll.' });
    }
  });

  // C7: Export Vote (CSV) dengan filter tanggal — struktur C2 tanpa email/nama
  router.get('/polls/export.csv', requireAdminAuth, async (req: AdminRequest, res) => {
    try {
      const fromDate = typeof req.query.from === 'string' ? req.query.from.trim() : null;
      const toDate = typeof req.query.to === 'string' ? req.query.to.trim() : null;
      const { csv, rowCount } = exportVotesToCsv({ fromDate, toDate });

      await appendAuditLog({
        articleId: null,
        articleTitle: null,
        actorEmail: req.adminUser!.email,
        actorRole: req.adminUser!.role,
        action: 'EXPORT_VOTES_CSV',
        summary: `Export CSV vote (${rowCount} baris${fromDate || toDate ? `, filter ${fromDate || '...'} s/d ${toDate || '...'}` : ''})`,
      });

      const dateTag = new Date().toISOString().slice(0, 10);
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="kurioz-votes-${dateTag}.csv"`
      );
      res.status(200).send(`\uFEFF${csv}`);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Gagal mengekspor CSV vote.' });
    }
  });

  router.post('/polls/:articleId/status', requireAdminAuth, async (req: AdminRequest, res) => {
    try {
      const articleId = String(req.params.articleId || '').slice(0, 80);
      const rawStatus = String(req.body?.status || '').trim().toLowerCase();
      let status: 'active' | 'completed' | 'suspended';
      if (rawStatus === 'active' || rawStatus === 'open') {
        status = 'active';
      } else if (rawStatus === 'completed' || rawStatus === 'closed') {
        status = 'completed';
      } else if (rawStatus === 'suspended') {
        status = 'suspended';
      } else {
        return res.status(400).json({ error: 'Status poll tidak valid. Pilih active, completed, atau suspended.' });
      }
      if (!articleId) {
        return res.status(400).json({ error: 'ID artikel poll tidak valid.' });
      }
      const meta = setAdminPollStatus({
        articleId,
        status,
        actorEmail: req.adminUser!.email,
      });
      const actionMap = {
        active: 'ACTIVATE_POLL',
        completed: 'COMPLETE_POLL',
        suspended: 'SUSPEND_POLL',
      } as const;
      const summaryMap = {
        active: `Mengaktifkan kembali poll pada artikel ${articleId}`,
        completed: `Menandai poll pada artikel ${articleId} sebagai Selesai`,
        suspended: `Menangguhkan poll pada artikel ${articleId}`,
      } as const;
      await appendAuditLog({
        articleId,
        articleTitle: null,
        actorEmail: req.adminUser!.email,
        actorRole: req.adminUser!.role,
        action: actionMap[status],
        summary: summaryMap[status],
      });
      res.json({ ok: true, status: meta.status });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Gagal mengubah status poll.' });
    }
  });

  router.post('/polls/featured', requireAdminAuth, async (req: AdminRequest, res) => {
    try {
      const articleId =
        typeof req.body?.articleId === 'string' && req.body.articleId.trim()
          ? req.body.articleId.trim().slice(0, 80)
          : null;
      const featured = setAdminFeaturedPoll(articleId);
      await appendAuditLog({
        articleId: featured,
        articleTitle: null,
        actorEmail: req.adminUser!.email,
        actorRole: req.adminUser!.role,
        action: 'SET_FEATURED_POLL',
        summary: featured
          ? `Memilih poll (${featured}) untuk kartu "Suara Pembaca"`
          : 'Mengembalikan pilihan kartu "Suara Pembaca" ke otomatis',
      });
      res.json({ ok: true, featuredPollArticleId: featured });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Gagal memilih poll unggulan.' });
    }
  });

  // ================= BAGIAN 0 & 9: ANALYTICS & BASELINE CSV =================

  router.get('/analytics/baseline-csv', requireAdminAuth, async (req: AdminRequest, res) => {
    try {
      const snapshot = await getAdminKvSetting<BaselineCsvSnapshot | null>(
        'baseline_csv_snapshot_v1',
        null
      );
      if (!snapshot || !snapshot.csvContent) {
        return res.status(404).json({
          error: 'Data baseline CSV belum tersedia.',
        });
      }
      await appendAuditLog({
        articleId: null,
        articleTitle: null,
        actorEmail: req.adminUser!.email,
        actorRole: req.adminUser!.role,
        action: 'DOWNLOAD_BASELINE_CSV',
        summary: `Mengunduh baseline CSV Bagian 0 (${snapshot.totalArticles} konten, captured ${snapshot.capturedAt.slice(0, 10)})`,
      });
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="kurioz-baseline-${snapshot.capturedAt.slice(0, 10)}.csv"`
      );
      res.status(200).send(`\uFEFF${snapshot.csvContent}`);
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Gagal mengunduh baseline CSV.',
      });
    }
  });

  router.get('/analytics/overview', requireAdminAuth, async (_req, res) => {
    try {
      const [articles, stats, baseline, pollOfDay] = await Promise.all([
        listAdminArticles(),
        listArticleStats(),
        getAdminKvSetting<BaselineCsvSnapshot | null>('baseline_csv_snapshot_v1', null),
        getPollOfTheDay(),
      ]);

      const statsMap = new Map(stats.map((s) => [s.articleId, s]));
      const voteTallies = getPublicVoteCountsByPoll();
      const published = articles
        .filter((a) => a.status === 'published')
        .sort((a, b) => Date.parse(b.publishedAt || b.createdAt) - Date.parse(a.publishedAt || a.createdAt));

      const perContent: AdminAnalyticsContentRow[] = published.map((a) => {
        const st = statsMap.get(a.id);
        const impressions = Math.max(0, st?.views ?? 0);
        const liveVotes = Object.values(voteTallies[a.id] ?? {}).reduce((s, n) => s + n, 0);
        const statVotes = Object.values(st?.pollVotes ?? {}).reduce((s, n) => s + n, 0);
        const votes = Math.max(liveVotes, statVotes);
        const voteRatePct =
          impressions > 0 ? Number(((votes / impressions) * 100).toFixed(2)) : 0;

        return {
          articleId: a.id,
          title: a.title,
          editorialCategory: resolveEditorialCategory(a.editorialCategory, a.category),
          contentType: a.contentType ?? (a.contentKind === 'explainer' ? 'edukasi' : 'berita'),
          pollType: a.pollType ?? a.poll?.pollType ?? 'UNKNOWN',
          coverType: a.cover?.type ?? 'pertanyaan',
          pollScore: typeof a.pollScore === 'number' ? a.pollScore : null,
          publishedAt: a.publishedAt,
          adminReviewed: Boolean(a.adminReviewed),
          isPollOfTheDay: Boolean(a.isPollOfTheDay || pollOfDay?.articleId === a.id),
          impressions,
          votes,
          voteRatePct,
          shares: st?.shares ?? 0,
          likes: st?.likes ?? 0,
          saves: st?.saves ?? 0,
        };
      });

      const totalImpressions = perContent.reduce((s, r) => s + r.impressions, 0);
      const totalVotes = perContent.reduce((s, r) => s + r.votes, 0);
      const totalShares = perContent.reduce((s, r) => s + r.shares, 0);
      const avgVoteRatePct =
        totalImpressions > 0 ? Number(((totalVotes / totalImpressions) * 100).toFixed(2)) : 0;

      const buildGroupSummary = (
        rows: AdminAnalyticsContentRow[],
        keyFn: (r: AdminAnalyticsContentRow) => string
      ): AdminAnalyticsGroupSummary[] => {
        const map = new Map<string, { count: number; impressions: number; votes: number }>();
        for (const r of rows) {
          const k = keyFn(r);
          const cur = map.get(k) ?? { count: 0, impressions: 0, votes: 0 };
          cur.count += 1;
          cur.impressions += r.impressions;
          cur.votes += r.votes;
          map.set(k, cur);
        }
        return Array.from(map.entries())
          .map(([key, v]) => ({
            key,
            label: key,
            count: v.count,
            impressions: v.impressions,
            votes: v.votes,
            avgVoteRatePct:
              v.impressions > 0 ? Number(((v.votes / v.impressions) * 100).toFixed(2)) : 0,
          }))
          .sort((a, b) => b.avgVoteRatePct - a.avgVoteRatePct || b.votes - a.votes);
      };

      const baselineAvgRate = baseline ? Number(baseline.avgVoteRatePct || 0) : 0;
      const response: AdminAnalyticsOverviewResponse = {
        generatedAt: new Date().toISOString(),
        currentTotals: {
          totalPublished: perContent.length,
          totalImpressions,
          totalVotes,
          avgVoteRatePct,
          totalShares,
        },
        baseline: {
          available: Boolean(baseline),
          capturedAt: baseline?.capturedAt ?? null,
          totalArticles: baseline?.totalArticles ?? 0,
          totalImpressions: baseline?.totalImpressions ?? 0,
          totalVotes: baseline?.totalVotes ?? 0,
          avgVoteRatePct: baselineAvgRate,
          deltaVoteRatePct: baseline ? Number((avgVoteRatePct - baselineAvgRate).toFixed(2)) : null,
        },
        byPollType: buildGroupSummary(perContent, (r) => r.pollType),
        byCategory: buildGroupSummary(perContent, (r) => r.editorialCategory),
        perContent,
      };

      res.json(response);
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Gagal memuat data Analytics.',
      });
    }
  });

  // ================= BUAT DARI INSTAGRAM (DINONAKTIFKAN) =================

  const IG_UPLOAD_DIR = path.resolve(UPLOAD_DIR, 'ig-sources');

  function isInstagramHostUrl(rawUrl: string): boolean {
    try {
      const parsed = new URL(rawUrl);
      const host = parsed.hostname.toLowerCase();
      return (
        host === 'instagram.com' ||
        host.endsWith('.instagram.com') ||
        host === 'instagr.am'
      );
    } catch {
      return false;
    }
  }

  function decodeAndSaveInstagramScreenshots(
    dataUrls: unknown[]
  ): {
    savedUrls: string[];
    inlineParts: Array<{ mimeType: string; base64: string }>;
  } {
    const savedUrls: string[] = [];
    const inlineParts: Array<{ mimeType: string; base64: string }> = [];
    if (!Array.isArray(dataUrls) || dataUrls.length === 0) {
      return { savedUrls, inlineParts };
    }

    fs.mkdirSync(IG_UPLOAD_DIR, { recursive: true });
    const slice = dataUrls.slice(0, 10);

    for (let idx = 0; idx < slice.length; idx += 1) {
      const raw = slice[idx];
      if (typeof raw !== 'string') continue;
      const match = raw.match(/^data:(image\/(?:png|jpeg|jpg|webp));base64,([A-Za-z0-9+/=\s]+)$/i);
      if (!match) {
        throw new Error(`Screenshot #${idx + 1} tidak valid. Gunakan format PNG, JPG, atau WEBP.`);
      }
      const b64 = match[2].replace(/\s+/g, '');
      const buf = Buffer.from(b64, 'base64');
      if (buf.length > 4 * 1024 * 1024) {
        throw new Error(`Screenshot #${idx + 1} melebihi batas ukuran 4MB.`);
      }
      const ext = detectImageExtensionFromBuffer(buf);
      if (!ext) {
        throw new Error(`Isi file screenshot #${idx + 1} bukan gambar PNG/JPG/WEBP yang valid.`);
      }
      const mimeType = ext === 'png' ? 'image/png' : ext === 'webp' ? 'image/webp' : 'image/jpeg';
      const filename = `ig-${Date.now()}-${idx + 1}-${crypto.randomBytes(4).toString('hex')}.${ext}`;
      const targetPath = path.resolve(IG_UPLOAD_DIR, filename);
      if (!targetPath.startsWith(IG_UPLOAD_DIR + path.sep)) {
        throw new Error('Jalur penyimpanan screenshot tidak valid.');
      }
      fs.writeFileSync(targetPath, buf);
      const igUrl = `/uploads/ig-sources/${filename}`;
      void saveMediaAsset(igUrl, mimeType, buf);
      savedUrls.push(igUrl);
      inlineParts.push({ mimeType, base64: buf.toString('base64') });
    }

    return { savedUrls, inlineParts };
  }

  function loadStoredInstagramScreenshots(
    urls: string[]
  ): Array<{ mimeType: string; base64: string }> {
    const result: Array<{ mimeType: string; base64: string }> = [];
    for (const url of urls.slice(0, 10)) {
      if (typeof url !== 'string' || !url.startsWith('/uploads/ig-sources/')) continue;
      const filename = path.basename(url);
      const resolved = path.resolve(IG_UPLOAD_DIR, filename);
      if (!resolved.startsWith(IG_UPLOAD_DIR + path.sep)) continue;
      if (!fs.existsSync(resolved)) continue;
      const buf = fs.readFileSync(resolved);
      const ext = detectImageExtensionFromBuffer(buf);
      if (!ext) continue;
      const mimeType = ext === 'png' ? 'image/png' : ext === 'webp' ? 'image/webp' : 'image/jpeg';
      result.push({ mimeType, base64: buf.toString('base64') });
    }
    return result;
  }

  const INSTAGRAM_PIPELINE_ENABLED = false;

  router.post('/instagram/create', requireAdminAuth, async (req: AdminRequest, res) => {
    // D1: Pipeline input Instagram dinonaktifkan & disembunyikan dari admin (kode tetap disimpan).
    if (!INSTAGRAM_PIPELINE_ENABLED) {
      return res.status(410).json({
        error: 'Pipeline input Instagram telah dinonaktifkan. Gunakan Mesin Konten Otomatis.',
      });
    }
    try {
      const body = req.body ?? {};
      const safePostUrl = sanitizeExternalHttpUrl(body.postUrl);
      if (!safePostUrl || !isInstagramHostUrl(safePostUrl)) {
        return res.status(400).json({
          error: 'Link post Instagram wajib diisi dan harus berupa tautan instagram.com yang valid.',
        });
      }

      const handle = normalizeInstagramHandle(String(body.accountHandle || ''));
      if (!handle) {
        return res.status(400).json({
          error: 'Nama akun sumber wajib diisi (contoh: @namaakun).',
        });
      }

      const rawCategory = String(body.editorialCategory || '').trim();
      if (!isValidEditorialCategory(rawCategory)) {
        return res.status(400).json({
          error: 'Pilih salah satu kategori editorial yang valid.',
        });
      }
      const editorialCategory = rawCategory as EditorialCategory;
      const caption = typeof body.caption === 'string' ? body.caption.trim().slice(0, 8000) : '';

      let factCheckUrl: string | null = null;
      let factCheckMediaName: string | null = null;
      if (typeof body.factCheckUrl === 'string' && body.factCheckUrl.trim()) {
        factCheckUrl = sanitizeExternalHttpUrl(body.factCheckUrl);
        if (!factCheckUrl) {
          return res.status(400).json({
            error: 'Link berita media resmi untuk cek fakta harus berupa URL http/https yang valid.',
          });
        }
        factCheckMediaName = deriveMediaNameFromUrl(factCheckUrl);
      }

      const screenshotsInput = Array.isArray(body.screenshots) ? body.screenshots : [];
      if (screenshotsInput.length === 0 && !caption) {
        return res.status(400).json({
          error: 'Unggah minimal 1 screenshot slide carousel Instagram atau tempel caption post.',
        });
      }

      const { savedUrls, inlineParts } = decodeAndSaveInstagramScreenshots(screenshotsInput);
      const budget = await getBudgetSettings();

      const aiResult = await processInstagramCarouselWithAi({
        screenshots: inlineParts,
        caption,
        accountHandle: handle,
        postUrl: safePostUrl,
        selectedCategory: editorialCategory,
        factCheckUrl,
        usdToIdr: budget.usdToIdrRate,
      });

      const now = new Date().toISOString();
      const articleId = `ig-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;

      const record: AdminArticleRecord = {
        id: articleId,
        sourceUrl: safePostUrl,
        normalizedUrl: safePostUrl.split('?')[0].replace(/\/+$/, ''),
        sourceDomain: 'instagram.com',
        sourceName: handle,
        sourceAuthor: handle,
        sourcePublishedAt: now,
        sourceKind: 'instagram',
        editorialCategory,
        instagramHandle: handle,
        instagramPostUrl: safePostUrl,
        factCheckUrl,
        factCheckMediaName,
        officialMediaChecked: false,
        status: 'draft', // Wajib melewati review manual: Draft -> Siap terbit -> Terbit
        pipelineStage: 'completed',
        pipelineProgress: 100,
        retryCount: 0,
        createdAt: now,
        updatedAt: now,
        publishedAt: null,
        scheduledAt: null,
        createdBy: req.adminUser!.email,
        updatedBy: req.adminUser!.email,
        rejectionReason: null,
        errorMessage: null,
        originalTitle: aiResult.title || `Post Instagram ${handle}`,
        originalContent: aiResult.extractedText,
        sourceImageUrl: null,
        title: aiResult.title,
        category: aiResult.coreCategory,
        tags: aiResult.tags,
        readMinutes: aiResult.readMinutes,
        intinya: aiResult.intinya,
        whyImportant: aiResult.whyImportant,
        paragraphs: aiResult.paragraphs,
        contentKind: 'berita',
        curationLabel: 'Dikurasi redaksi',
        includeInStories: false,
        isSensitive: aiResult.isSensitive,
        imageMode: 'ai_illustration',
        imageUrl: '',
        imageAlt: editorialCategory,
        imagePromptHint: '',
        imageSlide: {
          imageUrl: '',
          imageAlt: editorialCategory,
          promptHint: '',
          mode: 'ai_illustration',
          aspectRatio: '4:5',
        },
        carouselSlides: aiResult.carouselSlides,
        poll: aiResult.poll,
        quiz: null,
        factGuard: [],
        instagramMeta: {
          postUrl: safePostUrl,
          accountHandle: handle,
          factCheckUrl: factCheckUrl || null,
          factCheckMediaName: factCheckMediaName || null,
          screenshotUrls: savedUrls,
          caption,
          extractedSlides: aiResult.extractedSlides,
          extractedText: aiResult.extractedText,
          extractedFacts: aiResult.extractedFacts,
          suggestedCategory: aiResult.suggestedCategory,
          autoFactCheck: aiResult.autoFactCheck,
          copiedPhrasesOver5Words: aiResult.copiedPhrasesOver5Words,
          missingFields: aiResult.missingFields,
        },
        aiUsage: aiResult.usage,
        pipelineLogs: [
          {
            timestamp: now,
            stage: 'completed',
            level: 'info',
            message: `Draft dibuat dari Instagram ${handle} (${savedUrls.length} screenshot). Saran kategori AI: ${aiResult.suggestedCategory}.`,
          },
        ],
      };

      const saved = await saveAdminArticle(record);
      await appendAuditLog({
        articleId: saved.id,
        articleTitle: saved.title || saved.originalTitle,
        actorEmail: req.adminUser!.email,
        actorRole: req.adminUser!.role,
        action: 'CREATE_FROM_INSTAGRAM',
        summary: `Membuat draft dari Instagram ${handle} (${editorialCategory}, ${savedUrls.length} screenshot)`,
      });

      res.status(201).json({ article: saved });
    } catch (err) {
      const quota = isGeminiQuotaError(err);
      if (quota.isQuota) {
        return res.status(429).json({ error: quota.friendlyMessage });
      }
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Gagal memproses post Instagram dengan AI.',
      });
    }
  });

  router.post('/instagram/:id/regenerate-all', requireAdminAuth, async (req: AdminRequest, res) => {
    // D1: Pipeline input Instagram dinonaktifkan.
    if (!INSTAGRAM_PIPELINE_ENABLED) {
      return res.status(410).json({
        error: 'Pipeline input Instagram telah dinonaktifkan. Gunakan Mesin Konten Otomatis.',
      });
    }
    try {
      const article = await getAdminArticleById(String(req.params.id));
      if (!article) return res.status(404).json({ error: 'Berita tidak ditemukan.' });

      const meta = article.instagramMeta;
      const editorialCategory = resolveEditorialCategory(
        typeof req.body?.editorialCategory === 'string'
          ? req.body.editorialCategory
          : article.editorialCategory,
        article.category
      );
      const handle = article.instagramHandle || normalizeInstagramHandle(article.sourceName) || '@sumber';
      const postUrl = article.instagramPostUrl || article.sourceUrl;
      const screenshots = meta?.screenshotUrls
        ? loadStoredInstagramScreenshots(meta.screenshotUrls)
        : [];
      const budget = await getBudgetSettings();

      const aiResult = await processInstagramCarouselWithAi({
        screenshots,
        caption: meta?.caption || '',
        accountHandle: handle,
        postUrl,
        selectedCategory: editorialCategory,
        factCheckUrl: article.factCheckUrl,
        existingExtractedText: meta?.extractedText || article.originalContent,
        usdToIdr: budget.usdToIdrRate,
      });

      article.editorialCategory = editorialCategory;
      article.category = aiResult.coreCategory;
      article.title = aiResult.title;
      article.tags = aiResult.tags;
      article.readMinutes = aiResult.readMinutes;
      article.intinya = aiResult.intinya;
      article.whyImportant = aiResult.whyImportant;
      article.paragraphs = aiResult.paragraphs;
      article.carouselSlides = aiResult.carouselSlides;
      article.poll = aiResult.poll;
      article.isSensitive = aiResult.isSensitive;
      article.imageUrl = '';
      article.imageAlt = editorialCategory;
      article.imageSlide = {
        imageUrl: '',
        imageAlt: editorialCategory,
        promptHint: '',
        mode: 'ai_illustration',
        aspectRatio: '4:5',
      };
      article.instagramMeta = {
        postUrl,
        accountHandle: handle,
        factCheckUrl: article.factCheckUrl || null,
        factCheckMediaName: article.factCheckMediaName || null,
        screenshotUrls: meta?.screenshotUrls ?? [],
        caption: meta?.caption ?? '',
        extractedSlides:
          aiResult.extractedSlides.length > 0
            ? aiResult.extractedSlides
            : meta?.extractedSlides ?? [],
        extractedText: aiResult.extractedText,
        extractedFacts: aiResult.extractedFacts,
        suggestedCategory: aiResult.suggestedCategory,
        autoFactCheck: aiResult.autoFactCheck,
        copiedPhrasesOver5Words: aiResult.copiedPhrasesOver5Words,
        missingFields: aiResult.missingFields,
      };
      article.aiUsage = mergeTokenUsage(article.aiUsage, aiResult.usage);
      article.updatedBy = req.adminUser!.email;

      const saved = await saveAdminArticle(article);
      await appendAuditLog({
        articleId: saved.id,
        articleTitle: saved.title,
        actorEmail: req.adminUser!.email,
        actorRole: req.adminUser!.role,
        action: 'REGENERATE_INSTAGRAM_ALL',
        summary: `Generate ulang seluruh hasil AI untuk konten Instagram ${handle}`,
      });

      res.json({ article: saved });
    } catch (err) {
      const quota = isGeminiQuotaError(err);
      if (quota.isQuota) {
        return res.status(429).json({ error: quota.friendlyMessage });
      }
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Gagal generate ulang konten dengan AI.',
      });
    }
  });

  // Track Instagram source accounts & >30% weekly concentration warning
  router.get('/instagram-sources', requireAdminAuth, async (_req, res) => {
    try {
      const all = await listAdminArticles();
      const igArticles = all.filter(
        (a) =>
          (a.sourceKind === 'instagram' || Boolean(a.instagramHandle)) &&
          a.status !== 'rejected'
      );

      const sevenDaysAgoMs = Date.now() - 7 * 24 * 60 * 60 * 1000;
      const weeklyArticles = igArticles.filter((a) => {
        const ts = Date.parse(a.publishedAt || a.createdAt);
        return Number.isFinite(ts) && ts >= sevenDaysAgoMs;
      });
      const weeklyTotal = weeklyArticles.length;

      const map = new Map<
        string,
        {
          handle: string;
          totalCount: number;
          weeklyCount: number;
          lastUsedAt: string;
          samplePostUrl: string;
        }
      >();

      for (const a of igArticles) {
        const handle = normalizeInstagramHandle(a.instagramHandle || a.sourceName || '');
        if (!handle) continue;
        const ts = Date.parse(a.publishedAt || a.createdAt);
        const isWeekly = Number.isFinite(ts) && ts >= sevenDaysAgoMs;
        const existing = map.get(handle);
        if (!existing) {
          map.set(handle, {
            handle,
            totalCount: 1,
            weeklyCount: isWeekly ? 1 : 0,
            lastUsedAt: a.createdAt,
            samplePostUrl: a.instagramPostUrl || a.sourceUrl,
          });
        } else {
          existing.totalCount += 1;
          if (isWeekly) existing.weeklyCount += 1;
          if (a.createdAt > existing.lastUsedAt) {
            existing.lastUsedAt = a.createdAt;
            existing.samplePostUrl = a.instagramPostUrl || a.sourceUrl;
          }
        }
      }

      const accounts: InstagramAccountStatRecord[] = Array.from(map.values())
        .map((item) => {
          const weeklySharePct =
            weeklyTotal > 0 ? Number(((item.weeklyCount / weeklyTotal) * 100).toFixed(1)) : 0;
          return {
            ...item,
            weeklySharePct,
            exceedsWeeklyLimit: weeklyTotal > 0 && weeklySharePct > 30,
          };
        })
        .sort((a, b) => b.weeklyCount - a.weeklyCount || b.totalCount - a.totalCount);

      const warnings = accounts
        .filter((acc) => acc.exceedsWeeklyLimit)
        .map(
          (acc) =>
            `Akun ${acc.handle} menyumbang ${acc.weeklySharePct}% (${acc.weeklyCount}/${weeklyTotal}) konten minggu ini — melebihi batas 30%. Variasikan sumber akun lain!`
        );

      res.json({
        accounts,
        weeklyTotal,
        totalInstagramArticles: igArticles.length,
        warnings,
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Gagal memuat statistik akun Instagram.',
      });
    }
  });

  // Super Admin utility: purge all existing articles, slides, polls, votes
  router.post('/purge-all-content', requireAdminAuth, requireSuperAdmin, async (req: AdminRequest, res) => {
    try {
      const dbResult = await purgeAllNewsContent();
      const readerResult = clearAllPollVotesAndArticleRefs();
      resetPollModerationMemory();

      await appendAuditLog({
        articleId: null,
        articleTitle: null,
        actorEmail: req.adminUser!.email,
        actorRole: req.adminUser!.role,
        action: 'PURGE_ALL_CONTENT',
        summary: `Menghapus ${dbResult.deletedAdminArticles} artikel & ${readerResult.deletedVotesCount} vote`,
      });

      res.json({
        ok: true,
        deletedArticles: dbResult.deletedAdminArticles,
        deletedVotes: readerResult.deletedVotesCount,
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Gagal membersihkan konten.',
      });
    }
  });

  // ================= MESIN KONTEN POLL-FIRST (BAGIAN 2, 3, 6, 9) =================

  router.get('/content-engine/overview', requireAdminAuth, async (_req, res) => {
    try {
      const overview = await getAutoContentEngineOverview();
      res.json(overview);
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Gagal memuat status Mesin Konten Otomatis.',
      });
    }
  });

  router.put('/content-engine/config', requireAdminAuth, async (req: AdminRequest, res) => {
    try {
      const body = req.body ?? {};
      const updated = await updateAutoContentEngineConfig({
        paused: typeof body.paused === 'boolean' ? body.paused : undefined,
        totalPerHour: typeof body.totalPerHour === 'number' ? body.totalPerHour : undefined,
        newsRatioPct: typeof body.newsRatioPct === 'number' ? body.newsRatioPct : undefined,
        daytimeStartWib:
          typeof body.daytimeStartWib === 'number' ? body.daytimeStartWib : undefined,
        daytimeEndWib: typeof body.daytimeEndWib === 'number' ? body.daytimeEndWib : undefined,
        pollOfDayHourWib:
          typeof body.pollOfDayHourWib === 'number' ? body.pollOfDayHourWib : undefined,
        monthlyBudgetWarnIdr:
          typeof body.monthlyBudgetWarnIdr === 'number' ? body.monthlyBudgetWarnIdr : undefined,
      });

      await appendAuditLog({
        articleId: null,
        articleTitle: null,
        actorEmail: req.adminUser!.email,
        actorRole: req.adminUser!.role,
        action: 'UPDATE_AUTO_CONTENT_CONFIG',
        summary: `Atur Mesin Konten: ${updated.paused ? 'DIJEDA' : 'AKTIF'}, ${updated.totalPerHour}/run (${updated.daytimeStartWib}.00–${updated.daytimeEndWib}.00 WIB, rasio berita ${updated.newsRatioPct}%)`,
      });

      res.json({ config: updated });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Gagal memperbarui pengaturan Mesin Konten.',
      });
    }
  });

  router.post('/content-engine/run', requireAdminAuth, async (req: AdminRequest, res) => {
    try {
      const run = await runAutoContentEngineCycle('manual', req.adminUser!.email);
      res.json({ ok: true, run });
    } catch (err) {
      res.status(409).json({
        error: err instanceof Error ? err.message : 'Gagal menjalankan Mesin Konten Otomatis.',
      });
    }
  });

  router.post('/content-engine/select-poll-of-day', requireAdminAuth, async (req: AdminRequest, res) => {
    try {
      const pollOfTheDay = await selectOrCreatePollOfTheDay('manual_admin', req.adminUser!.email);
      if (!pollOfTheDay) {
        return res.status(404).json({
          error: 'Belum ada konten terbit yang bisa dipilih sebagai Poll Hari Ini.',
        });
      }
      res.json({ ok: true, pollOfTheDay });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Gagal memilih Poll Hari Ini.',
      });
    }
  });

  router.post('/content-engine/topics', requireAdminAuth, async (req: AdminRequest, res) => {
    try {
      const topic = await addManualEducationTopic({
        category: String(req.body?.category || ''),
        title: String(req.body?.title || ''),
        angleHint: typeof req.body?.angleHint === 'string' ? req.body.angleHint : '',
        targetAgeRanges: Array.isArray(req.body?.targetAgeRanges)
          ? req.body.targetAgeRanges.map(String)
          : undefined,
        targetProfessions: Array.isArray(req.body?.targetProfessions)
          ? req.body.targetProfessions.map(String)
          : undefined,
        needsLiveFacts: Boolean(req.body?.needsLiveFacts),
      });
      res.status(201).json({ topic });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Gagal menambah topik edukasi.',
      });
    }
  });

  router.post(
    '/content-engine/topics/generate-weekly',
    requireAdminAuth,
    async (req: AdminRequest, res) => {
      try {
        const count =
          typeof req.body?.count === 'number' ? req.body.count : 50;
        const result = await generateWeeklyEducationTopics(count);
        await appendAuditLog({
          articleId: null,
          articleTitle: null,
          actorEmail: req.adminUser!.email,
          actorRole: req.adminUser!.role,
          action: 'GENERATE_EDU_TOPICS',
          summary: `AI mengusulkan ${result.addedCount} topik edukasi baru ke Bank Topik`,
        });
        res.json({ ok: true, ...result });
      } catch (err) {
        res.status(500).json({
          error: err instanceof Error ? err.message : 'Gagal mengusulkan topik edukasi AI.',
        });
      }
    }
  );

  router.delete('/content-engine/topics/:id', requireAdminAuth, async (req: AdminRequest, res) => {
    const id = String(req.params.id || '').slice(0, 80);
    const ok = await deleteEducationTopic(id);
    if (!ok) return res.status(404).json({ error: 'Topik edukasi tidak ditemukan.' });
    res.json({ ok: true });
  });

  return router;
}

export function createPublicFeedRouter(): Router {
  const router = Router();
  router.use(express.json({ limit: '64kb' }));

  const mapPublishedAdminArticle = (
    a: AdminArticleRecord,
    context?: {
      pollOfTheDayId?: string | null;
      impressions?: number;
      voteCount?: number;
    }
  ) => {
    const editorialCategory = resolveEditorialCategory(a.editorialCategory, a.category);
    const officialSource = normalizeOfficialMediaName(a.sourceName, a.sourceUrl);
    const publishedIso = a.publishedAt || a.updatedAt;
    const safeSourceUrl = sanitizeExternalHttpUrl(a.sourceUrl) || '';
    const safeFactCheckUrl = sanitizeExternalHttpUrl(a.factCheckUrl);

    const coverImageUrl =
      a.cover?.type === 'ilustrasi'
        ? a.cover.illustrationUrl || a.imageUrl || ''
        : a.cover
          ? ''
          : a.imageUrl && !a.imageUrl.startsWith('/assets/category-illustrations/')
            ? a.imageUrl
            : '';

    const cover: ArticleCoverConfig = a.cover ?? {
      type: coverImageUrl ? 'ilustrasi' : 'pertanyaan',
      ...(coverImageUrl ? { illustrationUrl: coverImageUrl, hookTitle: a.title } : {}),
      ...(a.poll
        ? {
            questionText: a.poll.question,
            optionChips: a.poll.options.map((o) => o.label),
          }
        : {}),
      sourceLabel:
        a.contentType === 'edukasi' ? 'Edukasi Kurioz' : `Sumber: ${officialSource}`,
    };

    const impressions = context?.impressions ?? 0;
    const voteCount = context?.voteCount ?? 0;
    const voteRate = impressions > 0 ? Number((voteCount / impressions).toFixed(4)) : 0;
    const isPollOfTheDay = Boolean(
      a.isPollOfTheDay || (context?.pollOfTheDayId && context.pollOfTheDayId === a.id)
    );

    return {
      id: a.id,
      slug: getArticleSlug({ id: a.id, title: a.title }),
      category: a.category,
      editorialCategory,
      title: a.title,
      readMinutes: a.readMinutes,
      publishedAt: publishedIso,
      publishedLabel: formatRelativeTimeId(publishedIso, 'Baru diterbitkan'),
      trendingScore: Math.round((a.pollScore ?? 4.2) * 20),
      imageUrl: coverImageUrl,
      imageAlt: a.imageAlt || a.title,
      sourceName: officialSource,
      shortName: officialSource,
      sourceUrl: safeSourceUrl,
      factCheckUrl: safeFactCheckUrl || null,
      factCheckMediaName: safeFactCheckUrl
        ? normalizeOfficialMediaName(a.factCheckMediaName || '', safeFactCheckUrl)
        : null,
      intinya: a.intinya,
      paragraphs: a.paragraphs,
      cover,
      pollType: a.pollType ?? a.poll?.pollType ?? undefined,
      pollScore: a.pollScore,
      adminReviewed: Boolean(a.adminReviewed),
      isPollOfTheDay,
      impressions,
      voteCount,
      voteRate,
      carouselSlides: buildArticleCarouselSlides({
        title: a.title,
        imageUrl: coverImageUrl,
        category: a.category,
        editorialCategory,
        tags: a.tags,
        sourceName: officialSource,
        shortName: officialSource,
        sourceUrl: safeSourceUrl,
        whyImportant: a.whyImportant,
        intinya: a.intinya,
        paragraphs: a.paragraphs,
        isSensitive: Boolean(a.isSensitive),
        carouselSlides: Array.isArray(a.carouselSlides)
          ? a.carouselSlides.map((s, idx) =>
              idx === 0 ? { ...s, imageUrl: coverImageUrl } : s
            )
          : undefined,
      }),
      whyImportant: a.whyImportant,
      tags: a.tags,
      contentKind: a.contentKind,
      contentType: a.contentType ?? (a.contentKind === 'explainer' ? 'edukasi' : 'berita'),
      targetUsia: a.targetUsia,
      targetProfesi: a.targetProfesi,
      tagMinat: a.tagMinat ?? a.tags,
      sources: (a.sources ?? []).map((s) => ({
        name: normalizeOfficialMediaName(s.name, s.url),
        url: s.url,
      })),
      curationLabel: a.adminReviewed ? 'Dikurasi redaksi' : 'Diringkas AI',
      isSensitive: Boolean(a.isSensitive),
      includeInStories: a.includeInStories,
      poll: a.poll ?? {
        question: 'Mana yang lebih cocok buat kondisimu sekarang?',
        format: 'chips',
        kind: 'opinion',
        pollType: 'PILIH_AB',
        options: [
          { id: 'opt-1', label: 'Pilihan A', initialVotes: 0 },
          { id: 'opt-2', label: 'Pilihan B', initialVotes: 0 },
        ],
      },
      quiz: a.quiz ?? undefined,
      offlineSimple: {
        ringkasan3Kalimat: a.intinya,
        kamusKecil: [],
        poinPraktis: a.whyImportant || a.intinya[0],
      },
      initialLikes: 0,
    };
  };

  // Public feed: strictly published articles + Poll Hari Ini metadata + vote rate metrics
  router.get('/feed', async (_req, res) => {
    try {
      const [all, stats, pollOfDay] = await Promise.all([
        listAdminArticles(),
        listArticleStats(),
        getPollOfTheDay(),
      ]);
      const statsMap = new Map(stats.map((s) => [s.articleId, s]));
      const voteTallies = getPublicVoteCountsByPoll();

      const published = all
        .filter((a) => a.status === 'published')
        .sort((a, b) => (b.publishedAt || b.updatedAt).localeCompare(a.publishedAt || a.updatedAt));

      const pollOfTheDayId =
        pollOfDay?.articleId && published.some((p) => p.id === pollOfDay.articleId)
          ? pollOfDay.articleId
          : published.find((p) => p.isPollOfTheDay)?.id ?? published[0]?.id ?? null;

      res.json({
        pollOfTheDayId,
        articles: published.map((a) => {
          const st = statsMap.get(a.id);
          const votes = Object.values(voteTallies[a.id] ?? {}).reduce((s, n) => s + n, 0);
          return mapPublishedAdminArticle(a, {
            pollOfTheDayId,
            impressions: st?.views ?? 0,
            voteCount: votes,
          });
        }),
      });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Gagal memuat feed publik.' });
    }
  });

  // Lookup single public article by slug (or id) for /berita/:slug deep-linking
  router.get('/articles/:slug', async (req, res) => {
    try {
      const rawSlug = String(req.params.slug || '').trim();
      if (!rawSlug) {
        return res.status(400).json({ error: 'Slug artikel tidak valid.' });
      }
      const [all, pollOfDay] = await Promise.all([listAdminArticles(), getPollOfTheDay()]);
      const published = all
        .filter((a) => a.status === 'published')
        .map((a) => mapPublishedAdminArticle(a, { pollOfTheDayId: pollOfDay?.articleId ?? null }));
      const match = findArticleBySlug(published, rawSlug);
      if (!match) {
        return res.status(404).json({ error: 'Artikel tidak ditemukan.' });
      }
      res.json({ article: match });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Gagal memuat artikel.' });
    }
  });

  // Lightweight live metric beacon from reader app into Admin Statistics
  router.post('/metrics', async (req, res) => {
    try {
      const articleId = typeof req.body?.articleId === 'string' ? req.body.articleId.slice(0, 80) : '';
      const metric = req.body?.metric;
      const validMetrics = new Set([
        'view',
        'like',
        'unlike',
        'save',
        'unsave',
        'share',
        'read_seconds',
        'poll_vote',
      ]);
      if (!articleId || !validMetrics.has(metric)) {
        return res.status(400).json({ error: 'Payload metrik tidak valid.' });
      }
      await recordArticleMetricEvent({
        articleId,
        title: typeof req.body?.title === 'string' ? req.body.title.slice(0, 180) : undefined,
        category: VALID_CATEGORIES.has(req.body?.category) ? req.body.category : undefined,
        sourceName: typeof req.body?.sourceName === 'string' ? req.body.sourceName.slice(0, 80) : undefined,
        metric,
        seconds: typeof req.body?.seconds === 'number' ? req.body.seconds : undefined,
        optionId: typeof req.body?.optionId === 'string' ? req.body.optionId.slice(0, 40) : undefined,
      });
      res.json({ ok: true });
    } catch {
      res.status(200).json({ ok: false });
    }
  });

  // Public poll engine state (featured "Suara Pembaca", closed polls, live tallies)
  router.get('/poll-engine', async (_req, res) => {
    try {
      const snapshot = await getPublicPollEngineSnapshot();
      res.json(snapshot);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Gagal memuat status poll.' });
    }
  });

  // Issue a new server-backed device identity (anonymousId + >=32-byte deviceSecret + public shareCode)
  router.post('/reader/device', (_req, res) => {
    try {
      const issued = issueNewDeviceIdentity();
      res.status(201).json({
        ok: true,
        anonymousId: issued.anonymousId,
        deviceSecret: issued.deviceSecret,
        shareCode: issued.shareCode,
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Gagal membuat identitas perangkat.',
      });
    }
  });

  // Demo end-user authentication: setup is blocked in production; login works when a demo account is configured
  const isProdDemoSetupBlocked = () => process.env.NODE_ENV === 'production';
  const ensureDemoHydrated = async () => {
    await ensureDemoSigningKeyHydrated();
    if (!isDemoAccountHydrated()) {
      await hydrateDemoAccountFromDb();
    }
  };
  const isDemoLoginAvailable = () =>
    process.env.NODE_ENV !== 'production' || getDemoUserStatus().configured;

  router.get('/auth/demo-status', async (_req, res) => {
    try {
      await ensureDemoHydrated();
      const status = getDemoUserStatus();
      if (process.env.NODE_ENV === 'production' && !status.configured) {
        return res.json({
          ok: true,
          enabled: false,
          configured: false,
          canClaim: false,
          username: '',
          email: '',
          displayName: '',
        });
      }
      res.json({
        ok: true,
        ...status,
        canClaim: process.env.NODE_ENV === 'production' ? false : status.canClaim,
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Gagal memeriksa status akun demo.',
      });
    }
  });

  // Restore active demo reader session across page refreshes from verified HttpOnly cookie
  router.get('/auth/demo-session', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    try {
      await ensureDemoHydrated();
      if (!isDemoLoginAvailable()) {
        return res.json({ ok: true, authenticated: false });
      }
      const cookieToken = extractDemoCookieToken(req.headers.cookie);
      if (!cookieToken) {
        return res.json({ ok: true, authenticated: false });
      }
      const verified = verifyDemoReaderToken(cookieToken);
      if (!verified) {
        clearDemoSessionCookie(res);
        return res.json({ ok: true, authenticated: false });
      }
      const status = getDemoUserStatus();
      return res.json({
        ok: true,
        authenticated: true,
        token: cookieToken,
        user: {
          uid: verified.uid,
          username: status.username || 'demo',
          email: verified.email,
          displayName: verified.name,
          isDemo: true,
        },
      });
    } catch {
      return res.json({ ok: true, authenticated: false });
    }
  });

  router.post('/auth/demo-setup', async (req, res) => {
    if (isProdDemoSetupBlocked()) {
      return res.status(404).json({ error: 'Not found.' });
    }
    try {
      await ensureDemoHydrated();
      const ip = getClientIpFromRequest(req);
      const limit = checkDemoAuthRateLimit(ip);
      if (!limit.allowed) {
        return res.status(429).json({
          error: `Terlalu banyak percobaan. Coba lagi dalam ${limit.retryAfterSec} detik.`,
        });
      }

      const password = typeof req.body?.password === 'string' ? req.body.password : '';
      const username = typeof req.body?.username === 'string' ? req.body.username : undefined;
      const email = typeof req.body?.email === 'string' ? req.body.email : undefined;
      const displayName = typeof req.body?.displayName === 'string' ? req.body.displayName : undefined;

      const claimed = claimDemoUserAccount({ password, username, email, displayName });
      if (!claimed.ok) {
        recordDemoAuthFailure(ip);
        return res.status(claimed.statusCode).json({ error: claimed.error });
      }

      clearDemoAuthFailures(ip);
      const token = issueDemoReaderToken(claimed.user);
      setDemoSessionCookie(res, token);
      getOrCreateReaderProfile(`uid_${claimed.user.uid}`, claimed.user.uid);

      res.status(201).json({
        ok: true,
        token,
        user: {
          uid: claimed.user.uid,
          username: claimed.user.username,
          email: claimed.user.email,
          displayName: claimed.user.displayName,
          isDemo: true,
        },
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Gagal mengaktifkan akun demo.',
      });
    }
  });

  router.post('/auth/demo-login', async (req, res) => {
    try {
      await ensureDemoHydrated();
      if (!isDemoLoginAvailable()) {
        return res.status(404).json({ error: 'Not found.' });
      }
      const ip = getClientIpFromRequest(req);
      const limit = checkDemoAuthRateLimit(ip);
      if (!limit.allowed) {
        return res.status(429).json({
          error: `Terlalu banyak percobaan masuk. Coba lagi dalam ${limit.retryAfterSec} detik.`,
        });
      }

      const username = typeof req.body?.username === 'string' ? req.body.username : '';
      const email = typeof req.body?.email === 'string' ? req.body.email : '';
      const password = typeof req.body?.password === 'string' ? req.body.password : '';

      const verified = verifyDemoUserCredentials({ username, email, password });
      if (!verified.ok) {
        recordDemoAuthFailure(ip);
        return res.status(verified.statusCode).json({ error: verified.error });
      }

      clearDemoAuthFailures(ip);
      const token = issueDemoReaderToken(verified.user);
      setDemoSessionCookie(res, token);
      getOrCreateReaderProfile(`uid_${verified.user.uid}`, verified.user.uid);

      res.json({
        ok: true,
        token,
        user: {
          uid: verified.user.uid,
          username: verified.user.username,
          email: verified.user.email,
          displayName: verified.user.displayName,
          isDemo: true,
        },
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Gagal masuk ke akun demo.',
      });
    }
  });

  router.post('/auth/demo-logout', async (req, res) => {
    await ensureDemoHydrated();
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      revokeDemoReaderToken(authHeader.slice(7).trim());
    }
    const cookieToken = extractDemoCookieToken(req.headers.cookie);
    if (cookieToken) {
      revokeDemoReaderToken(cookieToken);
    }
    clearDemoSessionCookie(res);
    res.json({ ok: true });
  });

  // C1 & C2: Hydrate authoritative reader state + server-recorded votes (REQUIRES deviceSecret header OR Firebase login)
  router.get('/reader/state', async (req, res) => {
    try {
      const auth = await resolveReaderAuth(req);
      if (!auth.isAuthenticated) {
        return res.status(401).json({ error: 'Autentikasi perangkat atau login diperlukan.' });
      }
      const profile =
        findReaderProfile(auth.verifiedAnonymousId, auth.userId) ??
        getOrCreateReaderProfile(auth.effectiveAnonymousId, auth.userId);
      if (profile) {
        ensureMonthlyFreeShieldForJuruDebat(profile);
        recordReaderIpHash(
          auth.verifiedAnonymousId,
          auth.userId,
          hashClientIp(getClientIpFromRequest(req))
        );
      }
      const publicProfile = profile ? toPublicReaderProfile(profile) : null;
      const legacyVotes = getVotesForReader(
        auth.verifiedAnonymousId,
        auth.userId
      );
      const debateVotes = await getDebateVotesForReader(
        auth.verifiedAnonymousId,
        auth.userId
      );
      const mergedVotedPolls = {
        ...legacyVotes.votedPolls,
        ...debateVotes.votedPolls,
      };
      const mergedVotedPollMeta = {
        ...legacyVotes.votedPollMeta,
        ...debateVotes.votedPollMeta,
      };
      res.json({
        profile: publicProfile,
        shareCode: publicProfile?.shareCode ?? null,
        votedPolls: mergedVotedPolls,
        votedPollMeta: mergedVotedPollMeta,
        serverVoteCount: Object.keys(mergedVotedPolls).length,
      });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Gagal memuat data pembaca.' });
    }
  });

  // C1 & C4: Sync anonymous_id / user_id activity (REQUIRES deviceSecret header OR Firebase login)
  router.post('/reader/sync', async (req, res) => {
    try {
      const auth = await resolveReaderAuth(req);
      if (!auth.isAuthenticated) {
        return res.status(401).json({ error: 'Autentikasi perangkat atau login diperlukan.' });
      }
      const snapshot =
        req.body?.snapshot && typeof req.body.snapshot === 'object' ? req.body.snapshot : {};
      const profile = syncReaderActivitySnapshot({
        anonymousId: auth.effectiveAnonymousId,
        userId: auth.userId,
        snapshot,
      });
      res.json({ ok: true, profile: toPublicReaderProfile(profile) });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Gagal menyinkronkan data.' });
    }
  });

  // C3: Save, update, or clear Kenalan age_range + consent log (REQUIRES deviceSecret header OR Firebase login)
  router.post('/reader/kenalan', async (req, res) => {
    try {
      const auth = await resolveReaderAuth(req);
      if (!auth.isAuthenticated) {
        return res.status(401).json({ error: 'Autentikasi perangkat atau login diperlukan.' });
      }

      const clearAnswer = req.body?.ageRange === null || req.body?.ageRange === '';
      const ageRange = clearAnswer ? null : sanitizeAgeRange(req.body?.ageRange);
      if (!clearAnswer && !ageRange) {
        return res.status(400).json({ error: 'Rentang usia tidak valid.' });
      }

      const consentVersion =
        typeof req.body?.consentVersion === 'string' ? req.body.consentVersion.slice(0, 40) : undefined;
      const { profile, pointsAwarded, leveledUpTo } = saveKenalanAnswer({
        anonymousId: auth.effectiveAnonymousId,
        userId: auth.userId,
        ageRange,
        consentVersion,
      });

      let segment: ReturnType<typeof getPollAgeSegmentStats> | null = null;
      const pollId = typeof req.body?.pollId === 'string' ? req.body.pollId.trim().slice(0, 80) : '';
      const choice = typeof req.body?.choice === 'string' ? req.body.choice.trim().slice(0, 40) : '';
      if (ageRange && pollId && choice) {
        segment = getPollAgeSegmentStats({ pollId, ageRange, choice });
      }

      res.json({
        ok: true,
        profile: toPublicReaderProfile(profile),
        pointsAwarded,
        leveledUpTo,
        segment,
      });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Gagal menyimpan jawaban Kenalan.' });
    }
  });

  // D9: Kartu Kenalan #2 — Save, update, or clear profession (REQUIRES deviceSecret header OR Firebase login)
  router.post('/reader/kenalan-profession', async (req, res) => {
    try {
      const auth = await resolveReaderAuth(req);
      if (!auth.isAuthenticated) {
        return res.status(401).json({ error: 'Autentikasi perangkat atau login diperlukan.' });
      }

      const clearAnswer = req.body?.profession === null || req.body?.profession === '';
      const profession = clearAnswer ? null : sanitizeProfession(req.body?.profession);
      if (!clearAnswer && !profession) {
        return res.status(400).json({ error: 'Pilihan kesibukan tidak valid.' });
      }

      const { profile, pointsAwarded, leveledUpTo } = saveKenalanProfessionAnswer({
        anonymousId: auth.effectiveAnonymousId,
        userId: auth.userId,
        profession,
      });

      res.json({
        ok: true,
        profile: toPublicReaderProfile(profile),
        pointsAwarded,
        leveledUpTo,
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Gagal menyimpan jawaban kesibukan.',
      });
    }
  });

  // C3: Query age-range segment statistics for a specific poll (only eligible when >= 30 respondents)
  router.get('/polls/:articleId/segment', async (req, res) => {
    try {
      const pollId = String(req.params.articleId || '').trim().slice(0, 80);
      const ageRange = sanitizeAgeRange(req.query.ageRange);
      const choice = typeof req.query.choice === 'string' ? req.query.choice.trim().slice(0, 40) : '';
      if (!pollId || !ageRange || !choice) {
        return res.status(400).json({ error: 'Parameter segmen tidak lengkap.' });
      }
      const stats = getPollAgeSegmentStats({ pollId, ageRange, choice });
      res.json(stats);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Gagal menghitung segmen.' });
    }
  });

  // C4 + Anti-Abuse: Credit +5 points to sharer via public shareCode + server-issued visitor cookie + IP/UA hash
  // NEVER trusts visitorAnonymousId from the client!
  router.post('/polls/share-open', async (req, res) => {
    try {
      const shareCode = sanitizeShareCode(req.body?.shareCode ?? req.body?.refPoll);
      const pollId = typeof req.body?.pollId === 'string' ? req.body.pollId.trim().slice(0, 80) : '';
      const serverVisitorCookieId = resolveOrIssueServerVisitorCookie(req, res);
      if (!shareCode || !pollId) {
        return res.json({ credited: false, pointsAwarded: 0 });
      }
      const auth = await resolveReaderAuth(req);
      const result = recordPollShareLinkOpen({
        shareCode,
        serverVisitorCookieId,
        visitorIpHash: hashClientIp(getClientIpFromRequest(req)),
        visitorIpUaHash: computeServerIpUaHash(req),
        verifiedVisitorAnonymousId: auth.verifiedAnonymousId,
        visitorUserId: auth.userId,
        pollId,
      });
      res.json(result);
    } catch {
      res.json({ credited: false, pointsAwarded: 0 });
    }
  });

  // C5: Merge verified anonymous device into authenticated Firebase Google account
  router.post('/reader/merge', async (req, res) => {
    try {
      const auth = await resolveReaderAuth(req);
      if (!auth.userId) {
        return res.status(401).json({ error: 'Token login Google tidak valid atau kedaluwarsa.' });
      }
      const requestedAnon = sanitizeAnonymousId(req.body?.anonymousId) || auth.presentedAnonymousId;
      // If caller requests merging a specific anonymousId, require a verified deviceSecret for it!
      if (requestedAnon && (!auth.deviceVerified || auth.verifiedAnonymousId !== requestedAnon)) {
        return res.status(401).json({
          error: 'Rahasia perangkat tidak valid untuk menggabungkan data anonim ini.',
        });
      }
      const clientSnapshot =
        req.body?.snapshot && typeof req.body.snapshot === 'object' ? req.body.snapshot : undefined;

      const merged = mergeAnonymousIntoAuthenticatedUser({
        anonymousId: auth.verifiedAnonymousId || '',
        userId: auth.userId,
        clientSnapshot,
      });

      const publicProfile = toPublicReaderProfile(merged.profile);
      const pollSnapshot = await getPublicPollEngineSnapshot();

      res.json({
        ok: true,
        ...merged,
        profile: publicProfile,
        shareCode: publicProfile?.shareCode ?? null,
        pollTallies: pollSnapshot.pollTallies,
      });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Gagal menggabungkan data akun.' });
    }
  });

  // C6: "Hapus semua data saya" — REQUIRES verified deviceSecret header OR Firebase login (NEVER query anonymousId!)
  router.delete('/reader/data', async (req, res) => {
    try {
      const auth = await resolveReaderAuth(req);
      if (!auth.isAuthenticated) {
        return res.status(401).json({ error: 'Autentikasi perangkat atau login diperlukan.' });
      }
      const result = deleteAllDataForReader({
        anonymousId: auth.verifiedAnonymousId,
        userId: auth.userId,
      });
      const deletedDebateVotes = deleteDebateVotesForReader({
        anonymousId: auth.verifiedAnonymousId,
        userId: auth.userId,
      });
      await deleteDebateCommentsForReader(auth.userId);
      res.json({
        ok: true,
        deletedVotesCount: result.deletedVotesCount + deletedDebateVotes,
      });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Gagal menghapus data.' });
    }
  });

  // Bagian 1–8: Register Debate Poll Public Routes (/api/public/poll-cards*, /reader/consent, /reader/kenalan-field, /reader/export)
  registerDebatePublicRoutes(router);

  // C2: Integrity-enforced poll vote endpoint (requires verified deviceSecret header OR Firebase login)
  router.post('/polls/:articleId/vote', async (req, res) => {
    try {
      const auth = await resolveReaderAuth(req);
      if (!auth.isAuthenticated) {
        return res.status(401).json({ error: 'Autentikasi perangkat atau login diperlukan.' });
      }
      const articleId = String(req.params.articleId || '').trim().slice(0, 80);
      const optionId = typeof req.body?.optionId === 'string' ? req.body.optionId.trim().slice(0, 40) : '';
      const elapsedSinceViewMs =
        typeof req.body?.elapsedSinceViewMs === 'number' && Number.isFinite(req.body.elapsedSinceViewMs)
          ? req.body.elapsedSinceViewMs
          : undefined;
      const isUndoChange = Boolean(req.body?.isUndoChange);

      if (!articleId || !optionId) {
        return res.status(400).json({ error: 'Data voting tidak lengkap.' });
      }

      const result = await submitIntegrityPollVote({
        articleId,
        optionId,
        anonymousId: auth.effectiveAnonymousId,
        userId: auth.userId,
        ip: getClientIpFromRequest(req),
        elapsedSinceViewMs,
        isUndoChange,
      });

      res.status(result.statusCode).json(result);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Gagal memproses suara.' });
    }
  });

  return router;
}
