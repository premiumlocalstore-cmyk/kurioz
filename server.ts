import 'dotenv/config';
import crypto from 'crypto';
import fs from 'fs';
import http from 'http';
import path from 'path';
import express from 'express';
import { WebSocket, WebSocketServer } from 'ws';
import { createServer as createViteServer } from 'vite';
import { optionalAuth, requireAuth, type AuthRequest } from './src/middleware/auth.ts';
import {
  addComment,
  createArticle,
  deleteComment,
  getArticleById,
  getUserProfile,
  listArticles,
  listBreakingAlerts,
  listComments,
  recordArticleRead,
  toggleArticleVote,
  toggleBookmark,
  updateUserPreferences,
  upsertUser,
} from './src/db/repository.ts';
import {
  askAboutIndonesianArticle,
  generateArticleSimpleExplainer,
  generatePlainLanguageArticle,
  simplifyIndonesianArticle,
} from './src/lib/gemini.ts';
import { NEWS_CATEGORIES, type RealtimeEvent } from './src/types/news.ts';
import { createAdminRouter, createPublicFeedRouter } from './src/admin-server/routes.ts';
import {
  runAutoContentEngineCycle,
  selectOrCreatePollOfTheDay,
  stopAutoContentScheduler,
} from './src/admin-server/autoContentEngine.ts';
import {
  ensureBagian0BaselineExportAndPurge,
  ensureBatchK21ToK40DraftPollsSeeded,
  ensureInitialK01ToK20PollsSeeded,
  ensureP0DataCleanupMigration,
  ensureVoteEligibilityBackfilled,
  ensureVoteParticipantCountsBackfilled,
  getDebateCardBySlugOrId,
  listAllDebateCards,
  runUatRevisionsMigrationV5,
  runUatRevisionsMigrationV6,
  runUatRevisionsMigrationV7,
  runUatRevisionsMigrationV8,
  runUatRevisionsMigrationV9,
  startDebateCardScheduler,
  stopDebateCardScheduler,
} from './src/admin-server/debatePollStore.ts';
import { rotateLegacyAdminPasswordMigrationV1 } from './src/admin-server/auth.ts';
import { ensureDemoSigningKeyHydrated } from './src/admin-server/demoReaderAuth.ts';
import { hydrateDemoAccountFromDb } from './src/admin-server/readerStore.ts';
import { ensureAllWargaAssetsGenerated } from './src/admin-server/wargaKuriozAssets.ts';
import {
  DEFAULT_DEBATE_CATEGORIES,
  stripLeakedInternalTitleSuffix,
} from './src/lib/pollDebateTypes.ts';
import {
  INFO_FOOTER_LINKS,
  resolveInfoPageFromPath,
  type InfoPageMeta,
} from './src/lib/infoPages.ts';
import { categoryToSlug, slugToCategory } from './src/lib/searchAndCategories.ts';
import { stopScheduledPublisher } from './src/admin-server/queue.ts';
import { createPool } from './src/db/index.ts';
import { getMediaAsset, listAdminArticles } from './src/admin-server/db.ts';
import {
  findArticleBySlug,
  formatRelativeTimeId,
  getArticleSlug,
  getShortSourceName,
} from './src/lib/articleMeta.ts';

const CATEGORY_FALLBACK_IMAGES: Record<string, string> = {
  Climate: '/src/assets/images/hero_clean_grid_1795447996226.jpg',
  Science: '/src/assets/images/story_ocean_coral_1795447995996.jpg',
  World: '/src/assets/images/story_city_rail_1795447998635.jpg',
  Health: '/src/assets/images/story_health_clinic_1795447997929.jpg',
  Economy: '/src/assets/images/story_urban_farm_1795447997821.jpg',
  Technology: '/src/assets/images/hero_clean_grid_1795447996226.jpg',
};

async function startServer() {
  const app = express();
  app.disable('x-powered-by');

  const isProd = process.env.NODE_ENV === 'production';
  const cspScriptSrc = isProd
    ? "script-src 'self' 'unsafe-inline' https://apis.google.com https://accounts.google.com https://www.gstatic.com https://*.firebaseapp.com"
    : "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://apis.google.com https://accounts.google.com https://www.gstatic.com https://*.firebaseapp.com";
  const cspPolicy = [
    "default-src 'self'",
    cspScriptSrc,
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' data: https://fonts.gstatic.com",
    "img-src 'self' data: blob: https:",
    "connect-src 'self' ws: wss: https://*.googleapis.com https://*.firebaseio.com https://*.firebaseapp.com https://identitytoolkit.googleapis.com https://securetoken.googleapis.com https://accounts.google.com",
    "frame-src 'self' https://accounts.google.com https://*.firebaseapp.com https://apis.google.com",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
  ].join('; ');

  app.use((_req, res, next) => {
    res.setHeader('Content-Security-Policy', cspPolicy);
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    next();
  });

  const httpServer = http.createServer(app);
  const wss = new WebSocketServer({ noServer: true });

  httpServer.on('upgrade', (request, socket, head) => {
    const reqUrl = new URL(request.url || '/', `http://${request.headers.host || 'localhost'}`);
    if (reqUrl.pathname === '/ws') {
      wss.handleUpgrade(request, socket, head, (ws) => {
        wss.emit('connection', ws, request);
      });
    }
  });

  app.use(express.json({ limit: '1mb' }));

  const broadcast = (event: RealtimeEvent) => {
    const serialized = JSON.stringify(event);
    wss.clients.forEach((client) => {
      if (client.readyState === WebSocket.OPEN) {
        client.send(serialized);
      }
    });
  };

  const broadcastPresence = () => {
    let activeReaders = 0;
    wss.clients.forEach((client) => {
      if (client.readyState === WebSocket.OPEN) activeReaders += 1;
    });
    broadcast({ type: 'presence:count', payload: { activeReaders } });
  };

  wss.on('connection', (socket) => {
    socket.send(
      JSON.stringify({
        type: 'connected',
        payload: { activeReaders: wss.clients.size },
      } satisfies RealtimeEvent)
    );
    broadcastPresence();

    socket.on('close', () => {
      broadcastPresence();
    });
  });

  // Sync authenticated Firebase user into PostgreSQL and return full profile + badges + streak
  app.post('/api/auth/sync', requireAuth, async (req: AuthRequest, res) => {
    try {
      const tokenUser = req.user!;
      const email = tokenUser.email || 'pembaca@kurioz.id';
      const displayName =
        (typeof req.body?.displayName === 'string' && req.body.displayName.trim()) ||
        tokenUser.name ||
        email.split('@')[0];
      const photoUrl =
        (typeof req.body?.photoUrl === 'string' && req.body.photoUrl) ||
        tokenUser.picture ||
        null;

      await upsertUser({
        uid: tokenUser.uid,
        email,
        displayName,
        photoUrl,
      });

      const profile = await getUserProfile(tokenUser.uid);
      res.json({ profile });
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Failed to sync account.';
      res.status(500).json({ error: msg });
    }
  });

  app.get('/api/me', requireAuth, async (req: AuthRequest, res) => {
    try {
      const tokenUser = req.user!;
      await upsertUser({
        uid: tokenUser.uid,
        email: tokenUser.email || 'pembaca@kurioz.id',
        displayName: tokenUser.name || (tokenUser.email || 'Reader').split('@')[0],
        photoUrl: tokenUser.picture || null,
      });
      const profile = await getUserProfile(tokenUser.uid);
      res.json({ profile });
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Failed to load profile.';
      res.status(500).json({ error: msg });
    }
  });

  app.put('/api/me/preferences', requireAuth, async (req: AuthRequest, res) => {
    try {
      const rawCats = req.body?.preferredCategories;
      const preferredCategories = Array.isArray(rawCats)
        ? rawCats.filter((c): c is string =>
            typeof c === 'string' && (NEWS_CATEGORIES as readonly string[]).includes(c)
          )
        : undefined;
      const breakingAlertsEnabled =
        typeof req.body?.breakingAlertsEnabled === 'boolean'
          ? req.body.breakingAlertsEnabled
          : undefined;

      await updateUserPreferences(req.user!.uid, {
        preferredCategories,
        breakingAlertsEnabled,
      });
      const profile = await getUserProfile(req.user!.uid);
      res.json({ profile });
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Failed to update preferences.';
      res.status(500).json({ error: msg });
    }
  });

  // Public & personalized news feed with search + filters
  app.get('/api/articles', optionalAuth, async (req: AuthRequest, res) => {
    try {
      const search = typeof req.query.search === 'string' ? req.query.search : undefined;
      const category = typeof req.query.category === 'string' ? req.query.category : undefined;
      const categoriesParam =
        typeof req.query.categories === 'string' && req.query.categories.trim().length > 0
          ? req.query.categories
              .split(',')
              .map((c) => c.trim())
              .filter(Boolean)
          : undefined;
      const breakingOnly = req.query.breaking === 'true';
      const bookmarkedOnly = req.query.bookmarked === 'true';
      const dateRange =
        req.query.dateRange === 'today' || req.query.dateRange === 'week'
          ? req.query.dateRange
          : 'all';
      const sort =
        req.query.sort === 'votes' ||
        req.query.sort === 'discussed' ||
        req.query.sort === 'quickest'
          ? req.query.sort
          : 'latest';

      const items = await listArticles({
        search,
        category,
        categories: categoriesParam,
        breakingOnly,
        dateRange,
        sort,
        bookmarkedOnly,
        userUid: req.user?.uid,
      });

      res.json({ articles: items });
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Unable to fetch articles.';
      res.status(500).json({ error: msg });
    }
  });

  app.get('/api/articles/:id', optionalAuth, async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({ error: 'Invalid article ID.' });
      }
      const article = await getArticleById(id, req.user?.uid);
      if (!article) {
        return res.status(404).json({ error: 'Story not found.' });
      }
      res.json({ article });
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Unable to load story.';
      res.status(500).json({ error: msg });
    }
  });

  app.post('/api/articles/:id/vote', requireAuth, async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({ error: 'Invalid article ID.' });
      }
      const tokenUser = req.user!;
      await upsertUser({
        uid: tokenUser.uid,
        email: tokenUser.email || 'reader@clearline.news',
        displayName: tokenUser.name || 'Reader',
        photoUrl: tokenUser.picture || null,
      });
      const result = await toggleArticleVote(id, tokenUser.uid);
      broadcast({
        type: 'article:voted',
        payload: { articleId: result.articleId, votesCount: result.votesCount },
      });
      const profile = await getUserProfile(tokenUser.uid);
      res.json({ ...result, profile });
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Unable to vote.';
      res.status(500).json({ error: msg });
    }
  });

  app.post('/api/articles/:id/bookmark', requireAuth, async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({ error: 'Invalid article ID.' });
      }
      const tokenUser = req.user!;
      await upsertUser({
        uid: tokenUser.uid,
        email: tokenUser.email || 'reader@clearline.news',
        displayName: tokenUser.name || 'Reader',
        photoUrl: tokenUser.picture || null,
      });
      const result = await toggleBookmark(id, tokenUser.uid);
      const profile = await getUserProfile(tokenUser.uid);
      res.json({ ...result, profile });
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Unable to save story.';
      res.status(500).json({ error: msg });
    }
  });

  app.post('/api/articles/:id/read', requireAuth, async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({ error: 'Invalid article ID.' });
      }
      const tokenUser = req.user!;
      await upsertUser({
        uid: tokenUser.uid,
        email: tokenUser.email || 'reader@clearline.news',
        displayName: tokenUser.name || 'Reader',
        photoUrl: tokenUser.picture || null,
      });
      const result = await recordArticleRead(id, tokenUser.uid);
      res.json(result);
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Unable to track read progress.';
      res.status(500).json({ error: msg });
    }
  });

  app.get('/api/articles/:id/comments', async (req, res) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({ error: 'Invalid article ID.' });
      }
      const items = await listComments(id);
      res.json({ comments: items });
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Unable to load comments.';
      res.status(500).json({ error: msg });
    }
  });

  app.post('/api/articles/:id/comments', requireAuth, async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      const content = typeof req.body?.content === 'string' ? req.body.content.trim() : '';
      if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({ error: 'Invalid article ID.' });
      }
      if (content.length < 2 || content.length > 1000) {
        return res.status(400).json({ error: 'Comments must be between 2 and 1,000 characters.' });
      }

      const tokenUser = req.user!;
      const userRecord = await upsertUser({
        uid: tokenUser.uid,
        email: tokenUser.email || 'reader@clearline.news',
        displayName: tokenUser.name || (tokenUser.email || 'Reader').split('@')[0],
        photoUrl: tokenUser.picture || null,
      });

      const result = await addComment({
        articleId: id,
        userUid: tokenUser.uid,
        authorName: userRecord.displayName,
        authorPhoto: userRecord.photoUrl,
        content,
      });

      broadcast({
        type: 'comment:created',
        payload: {
          articleId: id,
          comment: result.comment,
          commentsCount: result.commentsCount,
        },
      });

      const profile = await getUserProfile(tokenUser.uid);
      res.status(201).json({ ...result, profile });
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Unable to post comment.';
      res.status(500).json({ error: msg });
    }
  });

  app.delete('/api/comments/:id', requireAuth, async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({ error: 'Invalid comment ID.' });
      }
      const deleted = await deleteComment(id, req.user!.uid);
      if (!deleted) {
        return res.status(404).json({ error: 'Comment not found or not authorized.' });
      }
      broadcast({
        type: 'comment:deleted',
        payload: deleted,
      });
      res.json(deleted);
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Unable to delete comment.';
      res.status(500).json({ error: msg });
    }
  });

  // On-demand Gemini plain-language explainer for any article
  app.post('/api/articles/:id/explain', async (req, res) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({ error: 'Invalid article ID.' });
      }
      const article = await getArticleById(id);
      if (!article) {
        return res.status(404).json({ error: 'Story not found.' });
      }
      const focusQuestion =
        typeof req.body?.question === 'string' && req.body.question.trim().length > 0
          ? req.body.question.trim().slice(0, 240)
          : undefined;

      const explanation = await generateArticleSimpleExplainer({
        title: article.title,
        body: article.body,
        focusQuestion,
      });
      res.json({ explanation });
    } catch (error: unknown) {
      console.error('Gemini explainer error:', error);
      const msg = error instanceof Error ? error.message : 'AI explainer is temporarily unavailable.';
      res.status(500).json({ error: msg });
    }
  });

  // Reader-facing AI features ("Sederhanakan" & "Tanya AI") temporarily disabled by default to save Gemini quota.
  // Set ENABLE_READER_AI_FEATURES=true in server environment when ready to re-enable.
  const READER_AI_FEATURES_ENABLED = process.env.ENABLE_READER_AI_FEATURES === 'true';

  // Indonesian ultra-simple explainer for Paham ("Jelaskan lebih sederhana")
  app.post('/api/simplify', async (req, res) => {
    if (!READER_AI_FEATURES_ENABLED) {
      return res.status(503).json({
        error: 'Fitur Sederhanakan AI sedang dinonaktifkan sementara untuk menghemat kuota.',
        code: 'FEATURE_DISABLED',
      });
    }
    try {
      const title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
      const category = typeof req.body?.category === 'string' ? req.body.category.trim() : 'Umum';
      const bodyParagraphs = Array.isArray(req.body?.paragraphs)
        ? req.body.paragraphs.filter((p: unknown): p is string => typeof p === 'string')
        : [];

      if (!title || bodyParagraphs.length === 0) {
        return res.status(400).json({ error: 'Konten artikel tidak lengkap untuk diringkas.' });
      }

      const result = await simplifyIndonesianArticle({
        title,
        bodyParagraphs,
        category,
      });
      res.json({ result });
    } catch (error: unknown) {
      console.error('Indonesian simplifier error:', error);
      const msg =
        error instanceof Error ? error.message : 'Layanan ringkasan AI sedang sibuk. Coba lagi sebentar.';
      res.status(500).json({ error: msg });
    }
  });

  // Grounded Q&A strictly based on the selected article ("Tanya AI tentang artikel ini")
  const aiDailyAskTracker = new Map<string, { date: string; count: number }>();

  app.post('/api/ask-article', async (req, res) => {
    if (!READER_AI_FEATURES_ENABLED) {
      return res.status(503).json({
        error: 'Fitur Tanya AI sedang dinonaktifkan sementara untuk menghemat kuota.',
        code: 'FEATURE_DISABLED',
      });
    }
    try {
      const title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
      const category = typeof req.body?.category === 'string' ? req.body.category.trim() : 'Umum';
      const sourceName =
        typeof req.body?.sourceName === 'string' ? req.body.sourceName.trim().slice(0, 80) : undefined;
      const question = typeof req.body?.question === 'string' ? req.body.question.trim() : '';
      const deviceId =
        typeof req.body?.deviceId === 'string' && req.body.deviceId.trim().length > 0
          ? req.body.deviceId.trim().slice(0, 64)
          : req.ip || 'anon';
      const intinya = Array.isArray(req.body?.intinya)
        ? req.body.intinya.filter((p: unknown): p is string => typeof p === 'string')
        : [];
      const bodyParagraphs = Array.isArray(req.body?.paragraphs)
        ? req.body.paragraphs.filter((p: unknown): p is string => typeof p === 'string')
        : [];

      if (!title || bodyParagraphs.length === 0) {
        return res.status(400).json({ error: 'Artikel tidak lengkap.' });
      }
      if (question.length < 3 || question.length > 260) {
        return res.status(400).json({ error: 'Tulis pertanyaan singkat antara 3 sampai 260 karakter.' });
      }

      const todayKey = new Date().toISOString().slice(0, 10);
      const quotaKey = `${deviceId}:${req.ip || 'local'}`;
      const existingQuota = aiDailyAskTracker.get(quotaKey);
      const usedToday = existingQuota?.date === todayKey ? existingQuota.count : 0;
      if (usedToday >= 10) {
        return res.status(429).json({
          error: 'Batas 10 pertanyaan AI per hari sudah tercapai. Kembali lagi besok ya!',
          code: 'DAILY_QUOTA_REACHED',
        });
      }

      const result = await askAboutIndonesianArticle({
        title,
        category,
        sourceName,
        intinya,
        bodyParagraphs,
        question,
      });

      aiDailyAskTracker.set(quotaKey, { date: todayKey, count: usedToday + 1 });
      res.json({ result, remainingToday: Math.max(0, 10 - (usedToday + 1)) });
    } catch (error: unknown) {
      console.error('Ask article error:', error);
      const msg =
        error instanceof Error ? error.message : 'Layanan Tanya AI sedang sibuk. Coba sebentar lagi.';
      res.status(500).json({ error: msg });
    }
  });

  // Live AI Newsroom Publisher: rewrites any complex draft into easy-to-understand wording + AI summary & broadcasts live
  app.post('/api/articles/publish', requireAuth, async (req: AuthRequest, res) => {
    try {
      const rawNotes = typeof req.body?.rawNotes === 'string' ? req.body.rawNotes.trim() : '';
      const headlineHint =
        typeof req.body?.headlineHint === 'string' ? req.body.headlineHint.trim() : undefined;
      const category =
        typeof req.body?.category === 'string' &&
        (NEWS_CATEGORIES as readonly string[]).includes(req.body.category)
          ? req.body.category
          : 'World';
      const isBreaking = Boolean(req.body?.isBreaking);

      if (rawNotes.length < 30) {
        return res.status(400).json({
          error: 'Please enter at least 30 characters of news notes or draft text so our AI editor can rewrite it clearly.',
        });
      }

      const tokenUser = req.user!;
      const userRecord = await upsertUser({
        uid: tokenUser.uid,
        email: tokenUser.email || 'reader@clearline.news',
        displayName: tokenUser.name || 'Newsroom Contributor',
        photoUrl: tokenUser.picture || null,
      });

      const rewritten = await generatePlainLanguageArticle({
        rawNotes,
        category,
        headlineHint,
      });

      const { article, alert } = await createArticle({
        title: rewritten.title,
        deck: rewritten.deck,
        body: rewritten.body,
        aiSummary: rewritten.aiSummary,
        aiTakeaways: rewritten.aiTakeaways,
        aiWhyItMatters: rewritten.aiWhyItMatters,
        readingLevel: rewritten.readingLevel,
        category,
        authorName: userRecord.displayName,
        authorRole: 'Clearline Contributor',
        imageUrl: CATEGORY_FALLBACK_IMAGES[category] ?? CATEGORY_FALLBACK_IMAGES.World,
        imageCaption: `Editorial briefing desk · ${category} coverage`,
        readMinutes: rewritten.readMinutes,
        isBreaking,
      });

      broadcast({
        type: 'article:published',
        payload: { article },
      });

      if (alert) {
        broadcast({
          type: 'alert:breaking',
          payload: { alert },
        });
      }

      res.status(201).json({ article, alert });
    } catch (error: unknown) {
      console.error('Publish article error:', error);
      const msg = error instanceof Error ? error.message : 'Unable to publish story.';
      res.status(500).json({ error: msg });
    }
  });

  app.get('/api/alerts', async (_req, res) => {
    try {
      const alerts = await listBreakingAlerts();
      res.json({ alerts });
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Unable to load breaking alerts.';
      res.status(500).json({ error: msg });
    }
  });

  // Admin Dashboard API & Public Published Feed / Metrics
  app.use('/uploads', express.static(path.resolve(process.cwd(), 'public', 'uploads')));
  // R2: Persistent PostgreSQL fallback for runtime uploads + strict 404 (never fall through to SPA HTML)
  app.use('/uploads', async (req, res) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      return res.status(404).set({ 'Content-Type': 'text/plain; charset=utf-8' }).send('Not Found');
    }
    const cleanSubPath = String(req.path || '').replace(/\\/g, '/');
    const asset = await getMediaAsset(`/uploads${cleanSubPath}`);
    if (asset) {
      res.set({
        'Content-Type': asset.mimeType,
        'Cache-Control': 'public, max-age=31536000, immutable',
      });
      if (req.method === 'HEAD') {
        return res.status(200).end();
      }
      return res.status(200).send(asset.buffer);
    }
    return res
      .status(404)
      .set({ 'Content-Type': 'text/plain; charset=utf-8' })
      .send('File not found');
  });
  app.use(
    '/warga-kurioz',
    express.static(path.resolve(process.cwd(), 'public', 'warga-kurioz'), {
      maxAge: '365d',
      immutable: true,
    })
  );
  app.use(
    '/stickers',
    express.static(path.resolve(process.cwd(), 'public', 'stickers'), {
      maxAge: '365d',
      immutable: true,
    })
  );
  app.use('/api/admin', createAdminRouter());
  app.use('/api/public', createPublicFeedRouter());

  // Bagian 2 & 6: Cloud Scheduler endpoint pukul 06.00 WIB untuk memilih/membuat Poll Hari Ini
  app.post('/api/cron/poll-of-the-day', async (req, res) => {
    const expectedSecret = process.env.CLOUD_SCHEDULER_SECRET?.trim();
    if (!expectedSecret) {
      return res.status(503).json({
        error: 'CLOUD_SCHEDULER_SECRET belum dikonfigurasi di server.',
      });
    }
    const headerSecret =
      (typeof req.headers['x-cloud-scheduler-secret'] === 'string'
        ? req.headers['x-cloud-scheduler-secret'].trim()
        : '') ||
      (typeof req.headers.authorization === 'string' &&
      req.headers.authorization.startsWith('Bearer ')
        ? req.headers.authorization.slice(7).trim()
        : '');

    const expectedBuf = Buffer.from(expectedSecret);
    const providedBuf = Buffer.from(headerSecret);
    if (
      expectedBuf.length !== providedBuf.length ||
      !crypto.timingSafeEqual(expectedBuf, providedBuf)
    ) {
      return res.status(401).json({ error: 'Token Cloud Scheduler tidak valid.' });
    }

    try {
      const pollOfTheDay = await selectOrCreatePollOfTheDay(
        'auto_06wib',
        'cloud-scheduler@kurioz.id'
      );
      res.json({ ok: true, pollOfTheDay });
    } catch (err) {
      res.status(500).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Gagal memilih Poll Hari Ini.',
      });
    }
  });

  // D2: Cloud Scheduler endpoint (setiap jam, menit ke-05 WIB) untuk Mesin Konten Otomatis
  app.post('/api/cron/auto-content-engine', async (req, res) => {
    const expectedSecret = process.env.CLOUD_SCHEDULER_SECRET?.trim();
    if (!expectedSecret) {
      return res.status(503).json({
        error: 'CLOUD_SCHEDULER_SECRET belum dikonfigurasi di server.',
      });
    }
    const headerSecret =
      (typeof req.headers['x-cloud-scheduler-secret'] === 'string'
        ? req.headers['x-cloud-scheduler-secret'].trim()
        : '') ||
      (typeof req.headers.authorization === 'string' &&
      req.headers.authorization.startsWith('Bearer ')
        ? req.headers.authorization.slice(7).trim()
        : '');

    const expectedBuf = Buffer.from(expectedSecret);
    const providedBuf = Buffer.from(headerSecret);
    if (
      expectedBuf.length !== providedBuf.length ||
      !crypto.timingSafeEqual(expectedBuf, providedBuf)
    ) {
      return res.status(401).json({ error: 'Token Cloud Scheduler tidak valid.' });
    }

    try {
      const runLog = await runAutoContentEngineCycle(
        'cloud_scheduler',
        'cloud-scheduler@kurioz.id'
      );
      res.json({ ok: true, run: runLog });
    } catch (err) {
      res.status(409).json({
        ok: false,
        error:
          err instanceof Error
            ? err.message
            : 'Gagal menjalankan Mesin Konten Otomatis.',
      });
    }
  });

  // Return JSON 404 for unmatched /api/* endpoints instead of falling through to SPA HTML
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'Endpoint tidak ditemukan.' });
  });

  // Server-side HTML pre-render & per-article OG metadata for /berita/:slug (WhatsApp, X, Facebook, SEO)
  const escapeHtml = (value: string): string =>
    value
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');

  const resolvePublicArticleForSsr = async (slugParam: string) => {
    try {
      const adminArticles = await listAdminArticles();
      const published = adminArticles
        .filter((a) => a.status === 'published')
        .map((a) => ({
          id: a.id,
          slug: getArticleSlug({ id: a.id, title: a.title }),
          title: a.title,
          category: a.category,
          summary: a.whyImportant || a.intinya?.[0] || a.paragraphs?.[0] || '',
          intinya: a.intinya || [],
          paragraphs: a.paragraphs || [],
          imageUrl: a.imageSlide?.imageUrl || a.imageUrl || '/assets/kurioz-logo-primary.svg',
          sourceName: a.sourceName,
          shortName: getShortSourceName(a.sourceName, undefined, a.sourceUrl),
          sourceUrl: a.sourceUrl,
          readMinutes: a.readMinutes || 2,
          publishedAt: a.publishedAt || a.updatedAt,
          publishedLabel: formatRelativeTimeId(a.publishedAt || a.updatedAt, 'Baru saja'),
        }));
      return findArticleBySlug(published, slugParam) ?? null;
    } catch {
      return null;
    }
  };

  const injectArticleSsrHtml = (
    templateHtml: string,
    article: NonNullable<Awaited<ReturnType<typeof resolvePublicArticleForSsr>>>,
    req: express.Request
  ): string => {
    const forwardedProto =
      typeof req.headers['x-forwarded-proto'] === 'string'
        ? req.headers['x-forwarded-proto'].split(',')[0].trim()
        : req.protocol || 'https';
    const host = req.get('host') || 'kurioz.id';
    const origin = `${forwardedProto}://${host}`;
    const canonicalUrl = `${origin}/berita/${encodeURIComponent(article.slug)}`;
    const absoluteImage = /^https?:\/\//i.test(article.imageUrl)
      ? article.imageUrl
      : `${origin}${article.imageUrl.startsWith('/') ? '' : '/'}${article.imageUrl}`;

    const safeTitle = escapeHtml(`${article.title} | Kurioz`);
    const safeHeadline = escapeHtml(article.title);
    const safeDesc = escapeHtml(
      (article.summary || 'Ringkasan singkat berita harian di Kurioz.').slice(0, 180)
    );
    const safeImg = escapeHtml(absoluteImage);
    const safeUrl = escapeHtml(canonicalUrl);
    const safeSource = escapeHtml(article.shortName || article.sourceName);
    const safeSourceUrl = escapeHtml(article.sourceUrl);

    const jsonLd = JSON.stringify({
      '@context': 'https://schema.org',
      '@type': 'NewsArticle',
      headline: article.title,
      description: article.summary,
      image: [absoluteImage],
      datePublished: article.publishedAt,
      articleSection: article.category,
      mainEntityOfPage: canonicalUrl,
      publisher: {
        '@type': 'Organization',
        name: 'Kurioz',
        logo: { '@type': 'ImageObject', url: `${origin}/icon.svg` },
      },
    }).replace(/</g, '\\u003c');

    const headInjection = `
    <link rel="canonical" href="${safeUrl}" />
    <meta property="og:url" content="${safeUrl}" />
    <meta property="og:image" content="${safeImg}" />
    <meta name="twitter:image" content="${safeImg}" />
    <script type="application/ld+json">${jsonLd}</script>`;

    let html = templateHtml
      .replace(/<title>[\s\S]*?<\/title>/i, `<title>${safeTitle}</title>`)
      .replace(
        /<meta\s+name="description"\s+content="[^"]*"\s*\/?>/i,
        `<meta name="description" content="${safeDesc}" />`
      )
      .replace(
        /<meta\s+property="og:type"\s+content="[^"]*"\s*\/?>/i,
        `<meta property="og:type" content="article" />`
      )
      .replace(
        /<meta\s+property="og:title"\s+content="[^"]*"\s*\/?>/i,
        `<meta property="og:title" content="${safeHeadline}" />`
      )
      .replace(
        /<meta\s+property="og:description"\s+content="[^"]*"\s*\/?>/i,
        `<meta property="og:description" content="${safeDesc}" />`
      )
      .replace(/<meta\s+property="og:image"\s+content="[^"]*"\s*\/?>/gi, '')
      .replace(/<meta\s+property="og:url"\s+content="[^"]*"\s*\/?>/gi, '')
      .replace(/<meta\s+name="twitter:image"\s+content="[^"]*"\s*\/?>/gi, '')
      .replace(
        /<meta\s+name="twitter:title"\s+content="[^"]*"\s*\/?>/i,
        `<meta name="twitter:title" content="${safeHeadline}" />`
      )
      .replace(
        /<meta\s+name="twitter:description"\s+content="[^"]*"\s*\/?>/i,
        `<meta name="twitter:description" content="${safeDesc}" />`
      )
      .replace('</head>', `${headInjection}\n  </head>`);

    const prerenderedBody = `
      <article data-ssr-article="${escapeHtml(article.id)}" style="max-width:720px;margin:0 auto;padding:24px 16px;font-family:'Open Sans',Arial,sans-serif;color:#231535">
        <p style="font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:0.06em;margin-bottom:8px">${escapeHtml(article.category)} · ${article.readMinutes} mnt baca · ${safeSource} · ${escapeHtml(article.publishedLabel)}</p>
        <h1 style="font-size:26px;line-height:1.25;margin:0 0 12px">${safeHeadline}</h1>
        <img src="${safeImg}" alt="${safeHeadline}" style="width:100%;aspect-ratio:16/9;object-fit:cover;border-radius:16px;margin-bottom:16px" />
        ${article.intinya.length > 0 ? `<section><h2>Intinya</h2><ul>${article.intinya.map((b) => `<li>${escapeHtml(b)}</li>`).join('')}</ul></section>` : ''}
        ${article.paragraphs.map((p) => `<p style="line-height:1.7;margin:12px 0">${escapeHtml(p)}</p>`).join('')}
        <p style="margin-top:20px;font-size:13px">Sumber asli: <a href="${safeSourceUrl}" rel="noopener noreferrer">${safeSource}</a></p>
      </article>`;

    html = html.replace('<div id="root"></div>', `<div id="root">${prerenderedBody}</div>`);
    return html;
  };

  const injectPollSsrHtml = (
    templateHtml: string,
    card: NonNullable<Awaited<ReturnType<typeof getDebateCardBySlugOrId>>>,
    req: express.Request
  ): string => {
    const forwardedProto =
      typeof req.headers['x-forwarded-proto'] === 'string'
        ? req.headers['x-forwarded-proto'].split(',')[0].trim()
        : req.protocol || 'https';
    const host = req.get('host') || 'kurioz.id';
    const origin = `${forwardedProto}://${host}`;
    const canonicalUrl = `${origin}/poll/${encodeURIComponent(card.slug)}`;
    const rawImg = card.coverImageUrl || '/assets/kurioz-logo-primary.svg';
    const absoluteImage = /^https?:\/\//i.test(rawImg)
      ? rawImg
      : `${origin}${rawImg.startsWith('/') ? '' : '/'}${rawImg}`;

    const cleanPollTitle = stripLeakedInternalTitleSuffix(card.title);
    const safeTitle = escapeHtml(`${cleanPollTitle} | Kurioz`);
    const safeHeadline = escapeHtml(cleanPollTitle);
    const positioningSentence =
      'Kurioz adalah tempat berbagi pendapat soal hal sehari-hari dan melihat pilihan orang lain, tanpa perlu daftar.';
    const safeDesc = escapeHtml(
      `${card.question} ${positioningSentence}`.slice(0, 220)
    );
    const safeImg = escapeHtml(absoluteImage);
    const safeUrl = escapeHtml(canonicalUrl);

    const headInjection = `
    <link rel="canonical" href="${safeUrl}" />
    <meta property="og:url" content="${safeUrl}" />
    <meta property="og:image" content="${safeImg}" />
    <meta name="twitter:image" content="${safeImg}" />`;

    return templateHtml
      .replace(/<title>[\s\S]*?<\/title>/i, `<title>${safeTitle}</title>`)
      .replace(
        /<meta\s+name="description"\s+content="[^"]*"\s*\/?>/i,
        `<meta name="description" content="${safeDesc}" />`
      )
      .replace(
        /<meta\s+property="og:title"\s+content="[^"]*"\s*\/?>/i,
        `<meta property="og:title" content="${safeHeadline}" />`
      )
      .replace(
        /<meta\s+property="og:description"\s+content="[^"]*"\s*\/?>/i,
        `<meta property="og:description" content="${safeDesc}" />`
      )
      .replace(/<meta\s+property="og:image"\s+content="[^"]*"\s*\/?>/gi, '')
      .replace(/<meta\s+property="og:url"\s+content="[^"]*"\s*\/?>/gi, '')
      .replace(/<meta\s+name="twitter:image"\s+content="[^"]*"\s*\/?>/gi, '')
      .replace(
        /<meta\s+name="twitter:title"\s+content="[^"]*"\s*\/?>/i,
        `<meta name="twitter:title" content="${safeHeadline}" />`
      )
      .replace(
        /<meta\s+name="twitter:description"\s+content="[^"]*"\s*\/?>/i,
        `<meta name="twitter:description" content="${safeDesc}" />`
      )
      .replace('</head>', `${headInjection}\n  </head>`);
  };

  const injectInfoPageSsrHtml = (
    templateHtml: string,
    page: InfoPageMeta,
    req: express.Request
  ): string => {
    const forwardedProto =
      typeof req.headers['x-forwarded-proto'] === 'string'
        ? req.headers['x-forwarded-proto'].split(',')[0].trim()
        : req.protocol || 'https';
    const host = req.get('host') || 'kurioz.id';
    const origin = `${forwardedProto}://${host}`;
    const canonicalUrl = `${origin}${page.path}`;

    const safeTitle = escapeHtml(page.title);
    const safeDesc = escapeHtml(page.description);
    const safeUrl = escapeHtml(canonicalUrl);

    const headInjection = `
    <link rel="canonical" href="${safeUrl}" />
    <meta property="og:url" content="${safeUrl}" />`;

    return templateHtml
      .replace(/<title>[\s\S]*?<\/title>/i, `<title>${safeTitle}</title>`)
      .replace(
        /<meta\s+name="description"\s+content="[^"]*"\s*\/?>/i,
        `<meta name="description" content="${safeDesc}" />`
      )
      .replace(
        /<meta\s+property="og:title"\s+content="[^"]*"\s*\/?>/i,
        `<meta property="og:title" content="${safeTitle}" />`
      )
      .replace(
        /<meta\s+property="og:description"\s+content="[^"]*"\s*\/?>/i,
        `<meta property="og:description" content="${safeDesc}" />`
      )
      .replace(/<meta\s+property="og:url"\s+content="[^"]*"\s*\/?>/gi, '')
      .replace(
        /<meta\s+name="twitter:title"\s+content="[^"]*"\s*\/?>/i,
        `<meta name="twitter:title" content="${safeTitle}" />`
      )
      .replace(
        /<meta\s+name="twitter:description"\s+content="[^"]*"\s*\/?>/i,
        `<meta name="twitter:description" content="${safeDesc}" />`
      )
      .replace('</head>', `${headInjection}\n  </head>`);
  };

  // R7: Serve plain-text robots.txt
  app.get('/robots.txt', (_req, res) => {
    const robotsTxt = [
      'User-agent: *',
      'Allow: /',
      'Disallow: /admin',
      'Disallow: /api/',
      'Sitemap: https://kurioz.ai.studio/sitemap.xml',
    ].join('\n') + '\n';
    res.status(200).set({ 'Content-Type': 'text/plain; charset=utf-8' }).send(robotsTxt);
  });

  // R10: Permanent 301 redirects for legacy/merged category slugs
  const LEGACY_CATEGORY_SLUG_REDIRECTS: Record<string, string> = {
    uang: 'keuangan',
    'uang-etika-sosial': 'keuangan',
    'keuangan-proteksi': 'keuangan',
    brand: 'gaya-hidup',
    'nilai-brand': 'gaya-hidup',
    'makanan-kebiasaan': 'makanan',
    'kota-kerja': 'kerja',
    'harga-belanja': 'belanja',
    'mobilitas-gaya-hidup': 'mobilitas',
    'budaya-internet-hiburan': 'hiburan',
    'pendidikan-keluarga': 'keluarga',
    'teknologi-layanan': 'teknologi',
  };

  app.get('/kategori/:slug', (req, res, next) => {
    const rawSlug = String(req.params.slug || '').trim().toLowerCase();
    const targetSlug = LEGACY_CATEGORY_SLUG_REDIRECTS[rawSlug];
    if (targetSlug && targetSlug !== rawSlug) {
      return res.redirect(301, `/kategori/${targetSlug}`);
    }
    return next();
  });

  // Dynamic XML sitemap including home, 8 public info pages, categories, and active published polls (R14: real lastmod)
  app.get('/sitemap.xml', async (req, res) => {
    try {
      const forwardedProto =
        typeof req.headers['x-forwarded-proto'] === 'string'
          ? req.headers['x-forwarded-proto'].split(',')[0].trim()
          : req.protocol || 'https';
      const host = req.get('host') || 'kurioz.id';
      const origin = `${forwardedProto}://${host}`;
      const fallbackStaticDate = '2026-12-05';

      const toYmd = (iso: string | null | undefined): string => {
        const s = String(iso || '').trim();
        return /^\d{4}-\d{2}-\d{2}/.test(s) ? s.slice(0, 10) : '';
      };

      let publishedPolls: Array<{
        slug: string;
        category: string;
        updatedAt?: string | null;
        publishedAt?: string | null;
      }> = [];

      try {
        const allCards = await listAllDebateCards();
        publishedPolls = allCards.filter(
          (c) => !c.isTest && c.status === 'published' && Boolean(c.coverImageUrl?.trim())
        );
      } catch {
        publishedPolls = [];
      }

      let maxPollDate = '';
      const categoryMaxDate = new Map<string, string>();
      for (const poll of publishedPolls) {
        const d = toYmd(poll.updatedAt) || toYmd(poll.publishedAt) || fallbackStaticDate;
        if (!maxPollDate || d > maxPollDate) {
          maxPollDate = d;
        }
        const catSlug = categoryToSlug(poll.category);
        const prevCatDate = categoryMaxDate.get(catSlug) || '';
        if (!prevCatDate || d > prevCatDate) {
          categoryMaxDate.set(catSlug, d);
        }
      }
      const homeLastmod = maxPollDate || fallbackStaticDate;

      const urlEntries: Array<{ loc: string; lastmod?: string; priority?: string }> = [
        { loc: `${origin}/`, lastmod: homeLastmod, priority: '1.0' },
        ...INFO_FOOTER_LINKS.map((page) => ({
          loc: `${origin}${page.path}`,
          lastmod: page.lastModified || fallbackStaticDate,
          priority: '0.6',
        })),
        ...DEFAULT_DEBATE_CATEGORIES.map((cat) => {
          const catSlug = categoryToSlug(cat);
          return {
            loc: `${origin}/kategori/${encodeURIComponent(catSlug)}`,
            lastmod: categoryMaxDate.get(catSlug) || homeLastmod,
            priority: '0.7',
          };
        }),
        ...publishedPolls.map((poll) => ({
          loc: `${origin}/poll/${encodeURIComponent(poll.slug)}`,
          lastmod: toYmd(poll.updatedAt) || toYmd(poll.publishedAt) || homeLastmod,
          priority: '0.8',
        })),
      ];

      const xml = [
        '<?xml version="1.0" encoding="UTF-8"?>',
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
        ...urlEntries.map(
          (u) =>
            `  <url><loc>${escapeHtml(u.loc)}</loc>${u.lastmod ? `<lastmod>${escapeHtml(u.lastmod)}</lastmod>` : ''}${u.priority ? `<priority>${u.priority}</priority>` : ''}</url>`
        ),
        '</urlset>',
      ].join('\n');

      res.status(200).set({ 'Content-Type': 'application/xml; charset=utf-8' }).send(xml);
    } catch {
      res.status(500).set({ 'Content-Type': 'text/plain; charset=utf-8' }).send('Sitemap unavailable');
    }
  });

  const infoPagePaths = INFO_FOOTER_LINKS.map((p) => p.path);
  const VALID_STATIC_APP_PATHS = new Set<string>([
    '/',
    '/jelajah',
    '/trending',
    '/tersimpan',
    '/profil',
    '/admin',
    ...infoPagePaths,
  ]);

  const isValidFrontendRoutePath = (rawPath: string): boolean => {
    const clean = (rawPath || '/').replace(/\/+$/, '') || '/';
    const lower = clean.toLowerCase();
    if (VALID_STATIC_APP_PATHS.has(lower)) return true;
    if (lower.startsWith('/admin/')) return true;
    if (lower.startsWith('/poll/') && lower.length > '/poll/'.length) return true;
    if (lower.startsWith('/berita/') && lower.length > '/berita/'.length) return true;
    if (lower.startsWith('/kategori/')) {
      const slug = decodeURIComponent(clean.slice('/kategori/'.length)).split('/')[0] || '';
      return Boolean(slugToCategory(slug));
    }
    return false;
  };

  // Mount Vite in dev or serve production dist bundle
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR !== 'true',
        ws: { server: httpServer },
      },
      appType: 'spa',
    });

    app.get(infoPagePaths, async (req, res, next) => {
      try {
        const page = resolveInfoPageFromPath(req.path);
        const rawTemplate = fs.readFileSync(path.resolve(process.cwd(), 'index.html'), 'utf-8');
        const prepared = page ? injectInfoPageSsrHtml(rawTemplate, page, req) : rawTemplate;
        const transformed = await vite.transformIndexHtml(req.originalUrl, prepared);
        res.status(200).set({ 'Content-Type': 'text/html; charset=utf-8' }).end(transformed);
      } catch (err) {
        next(err);
      }
    });

    app.get('/poll/:slug', async (req, res, next) => {
      try {
        const slug = String(req.params.slug || '').trim();
        const rawTemplate = fs.readFileSync(path.resolve(process.cwd(), 'index.html'), 'utf-8');
        const card = await getDebateCardBySlugOrId(slug);
        const prepared = card ? injectPollSsrHtml(rawTemplate, card, req) : rawTemplate;
        const transformed = await vite.transformIndexHtml(req.originalUrl, prepared);
        res.status(card ? 200 : 404).set({ 'Content-Type': 'text/html; charset=utf-8' }).end(transformed);
      } catch (err) {
        next(err);
      }
    });

    app.get('/berita/:slug', async (req, res, next) => {
      try {
        const slug = String(req.params.slug || '').trim();
        const templatePath = path.resolve(process.cwd(), 'index.html');
        const rawTemplate = fs.readFileSync(templatePath, 'utf-8');
        const article = await resolvePublicArticleForSsr(slug);
        const prepared = article
          ? injectArticleSsrHtml(rawTemplate, article, req)
          : rawTemplate;
        const transformed = await vite.transformIndexHtml(req.originalUrl, prepared);
        res.status(article ? 200 : 404).set({ 'Content-Type': 'text/html; charset=utf-8' }).end(transformed);
      } catch (err) {
        next(err);
      }
    });

    // R6: Return HTTP 404 for unknown HTML routes in dev instead of soft-404 200
    app.use(async (req, res, next) => {
      if (req.method !== 'GET') return next();
      const reqPath = req.path || '/';
      if (
        reqPath.startsWith('/@') ||
        reqPath.startsWith('/src/') ||
        reqPath.startsWith('/node_modules/') ||
        reqPath.startsWith('/assets/') ||
        reqPath.startsWith('/api/') ||
        reqPath.startsWith('/uploads/') ||
        reqPath.startsWith('/warga-kurioz/') ||
        reqPath.startsWith('/stickers/') ||
        /\.[a-z0-9]{1,8}$/i.test(reqPath)
      ) {
        return next();
      }
      const accept = String(req.headers.accept || '');
      if (accept && !accept.includes('text/html') && !accept.includes('*/*')) {
        return next();
      }
      if (!isValidFrontendRoutePath(reqPath)) {
        try {
          const rawTemplate = fs.readFileSync(path.resolve(process.cwd(), 'index.html'), 'utf-8');
          const transformed = await vite.transformIndexHtml(req.originalUrl, rawTemplate);
          return res.status(404).set({ 'Content-Type': 'text/html; charset=utf-8' }).end(transformed);
        } catch (err) {
          return next(err);
        }
      }
      return next();
    });

    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');

    app.get(infoPagePaths, (req, res) => {
      try {
        const page = resolveInfoPageFromPath(req.path);
        const rawTemplate = fs.readFileSync(path.join(distPath, 'index.html'), 'utf-8');
        const html = page ? injectInfoPageSsrHtml(rawTemplate, page, req) : rawTemplate;
        res.status(200).set({ 'Content-Type': 'text/html; charset=utf-8' }).end(html);
      } catch {
        res.sendFile(path.join(distPath, 'index.html'));
      }
    });

    app.get('/poll/:slug', async (req, res) => {
      try {
        const slug = String(req.params.slug || '').trim();
        const rawTemplate = fs.readFileSync(path.join(distPath, 'index.html'), 'utf-8');
        const card = await getDebateCardBySlugOrId(slug);
        const html = card ? injectPollSsrHtml(rawTemplate, card, req) : rawTemplate;
        res.status(card ? 200 : 404).set({ 'Content-Type': 'text/html; charset=utf-8' }).end(html);
      } catch {
        res.sendFile(path.join(distPath, 'index.html'));
      }
    });

    app.get('/berita/:slug', async (req, res) => {
      try {
        const slug = String(req.params.slug || '').trim();
        const rawTemplate = fs.readFileSync(path.join(distPath, 'index.html'), 'utf-8');
        const article = await resolvePublicArticleForSsr(slug);
        const html = article ? injectArticleSsrHtml(rawTemplate, article, req) : rawTemplate;
        res.status(article ? 200 : 404).set({ 'Content-Type': 'text/html; charset=utf-8' }).end(html);
      } catch {
        res.sendFile(path.join(distPath, 'index.html'));
      }
    });

    app.use(express.static(distPath));
    // R6: Return HTTP 404 for unknown routes instead of soft-404 200
    app.get('*', (req, res) => {
      const statusCode = isValidFrontendRoutePath(req.path) ? 200 : 404;
      res.status(statusCode).sendFile(path.join(distPath, 'index.html'));
    });
  }

  await ensureDemoSigningKeyHydrated().catch((err) => {
    console.warn('[DemoAuth] Signing key hydration error:', err);
  });
  await hydrateDemoAccountFromDb().catch((err) => {
    console.warn('[ReaderStore] Demo account hydration error:', err);
  });
  await rotateLegacyAdminPasswordMigrationV1().catch((err) => {
    console.warn('[AdminAuth] Legacy admin password rotation error:', err);
  });

  const PORT = Number(process.env.PORT) || 3000;
  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Kurioz server running on http://0.0.0.0:${PORT}`);
    // Bagian 0: Export baseline CSV & purge old news content once; then seed K01–K20 & run P0 cleanup migration
    void ensureBagian0BaselineExportAndPurge()
      .catch((err) => {
        console.warn('[Bagian 0] Baseline export/purge error:', err);
      })
      .then(() =>
        ensureInitialK01ToK20PollsSeeded().catch((err) => {
          console.warn('[DebatePollSeed] Seed error:', err);
        })
      )
      .then(() =>
        ensureP0DataCleanupMigration().catch((err) => {
          console.warn('[P0Cleanup] Migration error:', err);
        })
      )
      .then(() =>
        ensureBatchK21ToK40DraftPollsSeeded().catch((err) => {
          console.warn('[DebatePollSeed] Batch 2 draft seed error:', err);
        })
      )
      .then(() =>
        ensureAllWargaAssetsGenerated(false).catch((err) => {
          console.warn('[WargaKurioz] Asset startup check error:', err);
        })
      )
      .then(() =>
        ensureVoteEligibilityBackfilled().catch((err) => {
          console.warn('[Koleksi V2] Eligibility backfill error:', err);
        })
      )
      .then(() =>
        ensureVoteParticipantCountsBackfilled().catch((err) => {
          console.warn('[Koleksi] Vote participant count backfill error:', err);
        })
      )
      .then(() =>
        runUatRevisionsMigrationV5().catch((err) => {
          console.warn('[UAT Revisions V5] Migration error:', err);
        })
      )
      .then(() =>
        runUatRevisionsMigrationV6().catch((err) => {
          console.warn('[UAT Revisions V6] Migration error:', err);
        })
      )
      .then(() =>
        runUatRevisionsMigrationV7().catch((err) => {
          console.warn('[UAT Revisions V7] Migration error:', err);
        })
      )
      .then(() =>
        runUatRevisionsMigrationV8().catch((err) => {
          console.warn('[UAT Revisions V8] Migration error:', err);
        })
      )
      .then(() =>
        runUatRevisionsMigrationV9().catch((err) => {
          console.warn('[UAT Revisions V9] Migration error:', err);
        })
      );
    startDebateCardScheduler();
  });

  let shuttingDown = false;
  const handleShutdown = (signal: string) => {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log(`[Kurioz] Received ${signal}, shutting down gracefully...`);
    stopAutoContentScheduler();
    stopScheduledPublisher();
    stopDebateCardScheduler();
    wss.close();
    httpServer.close(() => {
      void createPool()
        .end()
        .catch(() => {})
        .finally(() => process.exit(0));
    });
    setTimeout(() => process.exit(0), 5_000).unref();
  };

  process.once('SIGTERM', () => handleShutdown('SIGTERM'));
  process.once('SIGINT', () => handleShutdown('SIGINT'));
}

startServer().catch((err) => {
  console.error('Fatal server startup error:', err);
  process.exit(1);
});
