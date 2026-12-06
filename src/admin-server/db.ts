import crypto from 'crypto';
import { createPool } from '../db/index.ts';
import type {
  AdminArticleRecord,
  AdminBudgetSettings,
  AdminUserRecord,
  ArticleStatsRecord,
  AuditLogRecord,
  CoreCategoryId,
  MediaSourceRule,
} from './types.ts';

interface MemoryStore {
  users: Map<string, AdminUserRecord>;
  articles: Map<string, AdminArticleRecord>;
  sources: Map<string, MediaSourceRule>;
  auditLogs: AuditLogRecord[];
  stats: Map<string, ArticleStatsRecord>;
  budget: AdminBudgetSettings;
}

const DEFAULT_MEDIA_SOURCES: MediaSourceRule[] = [
  {
    domain: 'kompas.com',
    name: 'Kompas.com',
    listType: 'whitelist',
    hasImageLicense: false,
    autoPublish: false,
    notes: 'Sumber berita nasional tepercaya. Wajib ilustrasi AI/upload sendiri.',
    updatedAt: new Date().toISOString(),
    updatedBy: 'system',
  },
  {
    domain: 'katadata.co.id',
    name: 'Katadata',
    listType: 'whitelist',
    hasImageLicense: false,
    autoPublish: false,
    notes: 'Riset data & ekonomi Indonesia.',
    updatedAt: new Date().toISOString(),
    updatedBy: 'system',
  },
  {
    domain: 'tirto.id',
    name: 'Tirto.id',
    listType: 'whitelist',
    hasImageLicense: false,
    autoPublish: false,
    notes: 'Jurnalisme data & liputan mendalam.',
    updatedAt: new Date().toISOString(),
    updatedBy: 'system',
  },
  {
    domain: 'kontan.co.id',
    name: 'Kontan',
    listType: 'whitelist',
    hasImageLicense: false,
    autoPublish: false,
    notes: 'Ekonomi, pasar modal, dan keuangan harian.',
    updatedAt: new Date().toISOString(),
    updatedBy: 'system',
  },
  {
    domain: 'tempo.co',
    name: 'Tempo.co',
    listType: 'whitelist',
    hasImageLicense: false,
    autoPublish: false,
    notes: 'Investigasi & berita nasional.',
    updatedAt: new Date().toISOString(),
    updatedBy: 'system',
  },
  {
    domain: 'antaranews.com',
    name: 'ANTARA News',
    listType: 'whitelist',
    hasImageLicense: true,
    autoPublish: false,
    notes: 'Kantor berita nasional dengan izin distribusi gambar resmi.',
    updatedAt: new Date().toISOString(),
    updatedBy: 'system',
  },
  {
    domain: 'clickbait-hoax.example',
    name: 'Contoh Situs Hoaks',
    listType: 'blacklist',
    hasImageLicense: false,
    autoPublish: false,
    notes: 'Diblokir otomatis karena menyebarkan clickbait dan informasi tidak terverifikasi.',
    updatedAt: new Date().toISOString(),
    updatedBy: 'system',
  },
];

const DEFAULT_BUDGET: AdminBudgetSettings = {
  dailyUsdLimit: 5.0,
  usdToIdrRate: 16200,
};

function createSeedStats(): Map<string, ArticleStatsRecord> {
  return new Map<string, ArticleStatsRecord>();
}

const memoryStore: MemoryStore = {
  users: new Map(),
  articles: new Map(),
  sources: new Map(DEFAULT_MEDIA_SOURCES.map((s) => [s.domain, s])),
  auditLogs: [],
  stats: createSeedStats(),
  budget: { ...DEFAULT_BUDGET },
};

let dbReady = false;
let dbInitPromise: Promise<void> | null = null;
let usePostgres = Boolean(process.env.SQL_HOST);

async function ensureDbInitialized(): Promise<void> {
  if (dbReady) return;
  if (dbInitPromise) return dbInitPromise;

  dbInitPromise = (async () => {
    if (!usePostgres) {
      dbReady = true;
      return;
    }

    try {
      const pool = createPool();
      // Tables are managed via Drizzle schema migrations (src/db/schema.ts).
      // Avoid runtime CREATE TABLE DDL so standard DML DB users never hit "permission denied for schema public".
      await pool.query('SELECT 1 FROM paham_admin_articles LIMIT 1');

      // Seed media sources if empty
      const { rows: srcCountRows } = await pool.query('SELECT COUNT(*)::int AS cnt FROM paham_media_sources');
      if ((srcCountRows[0]?.cnt ?? 0) === 0) {
        for (const src of DEFAULT_MEDIA_SOURCES) {
          await pool.query(
            'INSERT INTO paham_media_sources (domain, data) VALUES ($1, $2::jsonb) ON CONFLICT (domain) DO NOTHING',
            [src.domain, JSON.stringify(src)]
          );
        }
      }

      // Seed curated stats if empty
      const { rows: statCountRows } = await pool.query('SELECT COUNT(*)::int AS cnt FROM paham_article_stats');
      if ((statCountRows[0]?.cnt ?? 0) === 0) {
        for (const stat of memoryStore.stats.values()) {
          await pool.query(
            'INSERT INTO paham_article_stats (article_id, data) VALUES ($1, $2::jsonb) ON CONFLICT (article_id) DO NOTHING',
            [stat.articleId, JSON.stringify(stat)]
          );
        }
      }

      dbReady = true;
    } catch (err) {
      console.warn('[AdminDB] PostgreSQL unavailable, using in-memory store fallback:', err instanceof Error ? err.message : err);
      usePostgres = false;
      dbReady = true;
    }
  })();

  return dbInitPromise;
}

// ================= ADMIN USERS =================

export async function listAdminUsers(): Promise<AdminUserRecord[]> {
  await ensureDbInitialized();
  if (!usePostgres) {
    return Array.from(memoryStore.users.values()).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  }
  const pool = createPool();
  const { rows } = await pool.query(
    'SELECT id, email, name, role, password_hash, created_at FROM paham_admin_users ORDER BY created_at ASC'
  );
  return rows.map((r) => ({
    id: r.id,
    email: r.email,
    name: r.name,
    role: r.role,
    passwordHash: r.password_hash,
    createdAt: new Date(r.created_at).toISOString(),
  }));
}

export async function getAdminUserByEmail(email: string): Promise<AdminUserRecord | null> {
  await ensureDbInitialized();
  const norm = email.trim().toLowerCase();
  if (!usePostgres) {
    for (const u of memoryStore.users.values()) {
      if (u.email.toLowerCase() === norm) return u;
    }
    return null;
  }
  const pool = createPool();
  const { rows } = await pool.query(
    'SELECT id, email, name, role, password_hash, created_at FROM paham_admin_users WHERE LOWER(email) = $1 LIMIT 1',
    [norm]
  );
  if (rows.length === 0) return null;
  const r = rows[0];
  return {
    id: r.id,
    email: r.email,
    name: r.name,
    role: r.role,
    passwordHash: r.password_hash,
    createdAt: new Date(r.created_at).toISOString(),
  };
}

export async function saveAdminUser(user: AdminUserRecord): Promise<AdminUserRecord> {
  await ensureDbInitialized();
  const normalized: AdminUserRecord = { ...user, email: user.email.trim().toLowerCase() };
  if (!usePostgres) {
    memoryStore.users.set(normalized.id, normalized);
    return normalized;
  }
  const pool = createPool();
  await pool.query(
    `INSERT INTO paham_admin_users (id, email, name, role, password_hash, created_at)
     VALUES ($1, $2, $3, $4, $5, $6)
     ON CONFLICT (email) DO UPDATE SET name = EXCLUDED.name, role = EXCLUDED.role, password_hash = EXCLUDED.password_hash`,
    [normalized.id, normalized.email, normalized.name, normalized.role, normalized.passwordHash, normalized.createdAt]
  );
  return normalized;
}

export async function deleteAdminUser(id: string): Promise<boolean> {
  await ensureDbInitialized();
  if (!usePostgres) {
    return memoryStore.users.delete(id);
  }
  const pool = createPool();
  const res = await pool.query('DELETE FROM paham_admin_users WHERE id = $1', [id]);
  return (res.rowCount ?? 0) > 0;
}

// ================= ADMIN ARTICLES =================

export async function listAdminArticles(): Promise<AdminArticleRecord[]> {
  await ensureDbInitialized();
  if (!usePostgres) {
    return Array.from(memoryStore.articles.values()).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }
  const pool = createPool();
  const { rows } = await pool.query('SELECT data FROM paham_admin_articles ORDER BY created_at DESC');
  return rows.map((r) => r.data as AdminArticleRecord);
}

export async function getAdminArticleById(id: string): Promise<AdminArticleRecord | null> {
  await ensureDbInitialized();
  if (!usePostgres) {
    return memoryStore.articles.get(id) ?? null;
  }
  const pool = createPool();
  const { rows } = await pool.query('SELECT data FROM paham_admin_articles WHERE id = $1 LIMIT 1', [id]);
  return rows.length > 0 ? (rows[0].data as AdminArticleRecord) : null;
}

export async function findAdminArticleByNormalizedUrl(normalizedUrl: string): Promise<AdminArticleRecord | null> {
  await ensureDbInitialized();
  if (!usePostgres) {
    for (const a of memoryStore.articles.values()) {
      if (a.normalizedUrl === normalizedUrl) return a;
    }
    return null;
  }
  const pool = createPool();
  const { rows } = await pool.query(
    'SELECT data FROM paham_admin_articles WHERE normalized_url = $1 ORDER BY created_at DESC LIMIT 1',
    [normalizedUrl]
  );
  return rows.length > 0 ? (rows[0].data as AdminArticleRecord) : null;
}

export async function saveAdminArticle(article: AdminArticleRecord): Promise<AdminArticleRecord> {
  await ensureDbInitialized();
  const updated: AdminArticleRecord = { ...article, updatedAt: new Date().toISOString() };
  if (!usePostgres) {
    memoryStore.articles.set(updated.id, updated);
    return updated;
  }
  const pool = createPool();
  await pool.query(
    `INSERT INTO paham_admin_articles (id, normalized_url, status, data, created_at, updated_at)
     VALUES ($1, $2, $3, $4::jsonb, $5, $6)
     ON CONFLICT (id) DO UPDATE SET
       normalized_url = EXCLUDED.normalized_url,
       status = EXCLUDED.status,
       data = EXCLUDED.data,
       updated_at = EXCLUDED.updated_at`,
    [updated.id, updated.normalizedUrl, updated.status, JSON.stringify(updated), updated.createdAt, updated.updatedAt]
  );
  return updated;
}

export async function deleteAdminArticle(id: string): Promise<boolean> {
  await ensureDbInitialized();
  if (!usePostgres) {
    memoryStore.stats.delete(id);
    return memoryStore.articles.delete(id);
  }
  const pool = createPool();
  await pool.query('DELETE FROM paham_article_stats WHERE article_id = $1', [id]);
  const res = await pool.query('DELETE FROM paham_admin_articles WHERE id = $1', [id]);
  return (res.rowCount ?? 0) > 0;
}

export async function purgeAllNewsContent(): Promise<{ deletedAdminArticles: number }> {
  await ensureDbInitialized();
  const memCount = memoryStore.articles.size;
  memoryStore.articles.clear();
  memoryStore.stats.clear();

  if (!usePostgres) {
    return { deletedAdminArticles: memCount };
  }

  const pool = createPool();
  const res = await pool.query('DELETE FROM paham_admin_articles');
  await pool.query('DELETE FROM paham_article_stats');

  // Clean legacy article/poll tables if present
  const legacyTables = [
    'article_votes',
    'comments',
    'bookmarks',
    'article_reads',
    'breaking_alerts',
    'articles',
  ];
  for (const tbl of legacyTables) {
    try {
      await pool.query(`DELETE FROM ${tbl}`);
    } catch {
      // Table may not exist or already empty; ignore cleanly
    }
  }

  return { deletedAdminArticles: res.rowCount ?? 0 };
}

// ================= MEDIA SOURCES =================

export async function listMediaSources(): Promise<MediaSourceRule[]> {
  await ensureDbInitialized();
  if (!usePostgres) {
    return Array.from(memoryStore.sources.values()).sort((a, b) => a.domain.localeCompare(b.domain));
  }
  const pool = createPool();
  const { rows } = await pool.query('SELECT data FROM paham_media_sources ORDER BY domain ASC');
  return rows.map((r) => r.data as MediaSourceRule);
}

export async function getMediaSourceByDomain(domain: string): Promise<MediaSourceRule | null> {
  const all = await listMediaSources();
  const clean = domain.trim().toLowerCase().replace(/^www\./, '');
  for (const rule of all) {
    const ruleDom = rule.domain.trim().toLowerCase().replace(/^www\./, '');
    if (clean === ruleDom || clean.endsWith(`.${ruleDom}`)) {
      return rule;
    }
  }
  return null;
}

export async function upsertMediaSource(rule: MediaSourceRule): Promise<MediaSourceRule> {
  await ensureDbInitialized();
  const cleanRule: MediaSourceRule = {
    ...rule,
    domain: rule.domain.trim().toLowerCase().replace(/^www\./, ''),
    updatedAt: new Date().toISOString(),
  };
  if (!usePostgres) {
    memoryStore.sources.set(cleanRule.domain, cleanRule);
    return cleanRule;
  }
  const pool = createPool();
  await pool.query(
    `INSERT INTO paham_media_sources (domain, data, updated_at)
     VALUES ($1, $2::jsonb, NOW())
     ON CONFLICT (domain) DO UPDATE SET data = EXCLUDED.data, updated_at = NOW()`,
    [cleanRule.domain, JSON.stringify(cleanRule)]
  );
  return cleanRule;
}

export async function deleteMediaSource(domain: string): Promise<boolean> {
  await ensureDbInitialized();
  const clean = domain.trim().toLowerCase().replace(/^www\./, '');
  if (!usePostgres) {
    return memoryStore.sources.delete(clean);
  }
  const pool = createPool();
  const res = await pool.query('DELETE FROM paham_media_sources WHERE domain = $1', [clean]);
  return (res.rowCount ?? 0) > 0;
}

// ================= AUDIT LOGS =================

export async function appendAuditLog(entry: Omit<AuditLogRecord, 'id' | 'createdAt'>): Promise<AuditLogRecord> {
  await ensureDbInitialized();
  const record: AuditLogRecord = {
    ...entry,
    id: `aud-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
    createdAt: new Date().toISOString(),
  };
  if (!usePostgres) {
    memoryStore.auditLogs.unshift(record);
    if (memoryStore.auditLogs.length > 300) memoryStore.auditLogs.length = 300;
    return record;
  }
  const pool = createPool();
  await pool.query(
    'INSERT INTO paham_audit_logs (id, data, created_at) VALUES ($1, $2::jsonb, $3)',
    [record.id, JSON.stringify(record), record.createdAt]
  );
  return record;
}

export async function listAuditLogs(limit = 120): Promise<AuditLogRecord[]> {
  await ensureDbInitialized();
  if (!usePostgres) {
    return memoryStore.auditLogs.slice(0, limit);
  }
  const pool = createPool();
  const { rows } = await pool.query(
    'SELECT data FROM paham_audit_logs ORDER BY created_at DESC LIMIT $1',
    [Math.max(1, Math.min(300, limit))]
  );
  return rows.map((r) => r.data as AuditLogRecord);
}

// ================= ARTICLE STATS =================

export async function listArticleStats(): Promise<ArticleStatsRecord[]> {
  await ensureDbInitialized();
  if (!usePostgres) {
    return Array.from(memoryStore.stats.values()).sort((a, b) => b.views - a.views);
  }
  const pool = createPool();
  const { rows } = await pool.query('SELECT data FROM paham_article_stats');
  return rows.map((r) => r.data as ArticleStatsRecord).sort((a, b) => b.views - a.views);
}

export async function upsertArticleStats(stat: ArticleStatsRecord): Promise<ArticleStatsRecord> {
  await ensureDbInitialized();
  if (!usePostgres) {
    memoryStore.stats.set(stat.articleId, stat);
    return stat;
  }
  const pool = createPool();
  await pool.query(
    `INSERT INTO paham_article_stats (article_id, data, updated_at)
     VALUES ($1, $2::jsonb, NOW())
     ON CONFLICT (article_id) DO UPDATE SET data = EXCLUDED.data, updated_at = NOW()`,
    [stat.articleId, JSON.stringify(stat)]
  );
  return stat;
}

export async function recordArticleMetricEvent(input: {
  articleId: string;
  title?: string;
  category?: CoreCategoryId;
  sourceName?: string;
  metric: 'view' | 'like' | 'unlike' | 'save' | 'unsave' | 'share' | 'read_seconds' | 'poll_vote';
  seconds?: number;
  optionId?: string;
}): Promise<void> {
  await ensureDbInitialized();
  let existing: ArticleStatsRecord | null = null;

  if (!usePostgres) {
    existing = memoryStore.stats.get(input.articleId) ?? null;
  } else {
    const pool = createPool();
    const { rows } = await pool.query(
      'SELECT data FROM paham_article_stats WHERE article_id = $1 LIMIT 1',
      [input.articleId]
    );
    existing = rows.length > 0 ? (rows[0].data as ArticleStatsRecord) : null;
  }

  if (!existing) {
    existing = {
      articleId: input.articleId,
      title: input.title || input.articleId,
      category: input.category || 'Teknologi',
      sourceName: input.sourceName || 'Kurioz',
      publishedAt: new Date().toISOString(),
      views: 0,
      totalReadSeconds: 0,
      readSessions: 0,
      likes: 0,
      saves: 0,
      shares: 0,
      pollVotes: {},
    };
  }

  const next: ArticleStatsRecord = {
    ...existing,
    pollVotes: { ...existing.pollVotes },
  };

  switch (input.metric) {
    case 'view':
      next.views += 1;
      break;
    case 'like':
      next.likes += 1;
      break;
    case 'unlike':
      next.likes = Math.max(0, next.likes - 1);
      break;
    case 'save':
      next.saves += 1;
      break;
    case 'unsave':
      next.saves = Math.max(0, next.saves - 1);
      break;
    case 'share':
      next.shares += 1;
      break;
    case 'read_seconds':
      if (typeof input.seconds === 'number' && input.seconds > 0 && input.seconds < 1800) {
        next.totalReadSeconds += Math.round(input.seconds);
        next.readSessions += 1;
      }
      break;
    case 'poll_vote':
      if (input.optionId) {
        next.pollVotes[input.optionId] = (next.pollVotes[input.optionId] ?? 0) + 1;
      }
      break;
  }

  await upsertArticleStats(next);
}

// ================= BUDGET SETTINGS =================

export async function getBudgetSettings(): Promise<AdminBudgetSettings> {
  await ensureDbInitialized();
  if (!usePostgres) {
    return memoryStore.budget;
  }
  const pool = createPool();
  const { rows } = await pool.query(
    'SELECT data FROM paham_admin_settings WHERE key = $1 LIMIT 1',
    ['ai_budget']
  );
  if (rows.length === 0) return { ...DEFAULT_BUDGET };
  return { ...DEFAULT_BUDGET, ...(rows[0].data as Partial<AdminBudgetSettings>) };
}

export async function saveBudgetSettings(settings: AdminBudgetSettings): Promise<AdminBudgetSettings> {
  await ensureDbInitialized();
  const clean: AdminBudgetSettings = {
    dailyUsdLimit: Math.max(0.5, Math.min(500, Number(settings.dailyUsdLimit) || 5)),
    usdToIdrRate: Math.max(10000, Math.min(30000, Number(settings.usdToIdrRate) || 16200)),
  };
  if (!usePostgres) {
    memoryStore.budget = clean;
    return clean;
  }
  const pool = createPool();
  await pool.query(
    `INSERT INTO paham_admin_settings (key, data, updated_at)
     VALUES ('ai_budget', $1::jsonb, NOW())
     ON CONFLICT (key) DO UPDATE SET data = EXCLUDED.data, updated_at = NOW()`,
    [JSON.stringify(clean)]
  );
  return clean;
}

// ================= GENERIC KV SETTINGS (USED BY AUTO NEWS SOURCING) =================

const memoryKvStore = new Map<string, unknown>();

export async function getAdminKvSetting<T>(key: string, fallback: T): Promise<T> {
  await ensureDbInitialized();
  if (!usePostgres) {
    return memoryKvStore.has(key) ? (memoryKvStore.get(key) as T) : fallback;
  }
  const pool = createPool();
  const { rows } = await pool.query(
    'SELECT data FROM paham_admin_settings WHERE key = $1 LIMIT 1',
    [key]
  );
  if (rows.length === 0) return fallback;
  return rows[0].data as T;
}

export async function saveAdminKvSetting<T>(key: string, value: T): Promise<void> {
  await ensureDbInitialized();
  if (!usePostgres) {
    memoryKvStore.set(key, value);
    return;
  }
  const pool = createPool();
  await pool.query(
    `INSERT INTO paham_admin_settings (key, data, updated_at)
     VALUES ($1, $2::jsonb, NOW())
     ON CONFLICT (key) DO UPDATE SET data = EXCLUDED.data, updated_at = NOW()`,
    [key, JSON.stringify(value)]
  );
}

// ================= PERSISTENT MEDIA ASSETS (SURVIVES REDEPLOYS) =================

interface StoredMediaAssetPayload {
  mimeType: string;
  base64: string;
  updatedAt: string;
}

const MEDIA_ASSET_KEY_PREFIX = 'media_asset:';
const memoryMediaAssets = new Map<string, { mimeType: string; buffer: Buffer }>();

function normalizeMediaAssetPath(urlPath: string): string {
  const clean = String(urlPath || '').trim().replace(/\\/g, '/');
  if (!clean.startsWith('/uploads/') || clean.includes('..') || clean.includes('\0')) {
    return '';
  }
  return clean.slice(0, 220);
}

export async function saveMediaAsset(
  urlPath: string,
  mimeType: string,
  buffer: Buffer
): Promise<boolean> {
  const normalizedPath = normalizeMediaAssetPath(urlPath);
  if (!normalizedPath || !buffer || buffer.length === 0) return false;
  const cleanMime = String(mimeType || 'application/octet-stream').trim().slice(0, 80);
  memoryMediaAssets.set(normalizedPath, { mimeType: cleanMime, buffer });
  try {
    await ensureDbInitialized();
    const payload: StoredMediaAssetPayload = {
      mimeType: cleanMime,
      base64: buffer.toString('base64'),
      updatedAt: new Date().toISOString(),
    };
    if (!usePostgres) {
      memoryKvStore.set(`${MEDIA_ASSET_KEY_PREFIX}${normalizedPath}`, payload);
      return true;
    }
    const pool = createPool();
    await pool.query(
      `INSERT INTO paham_admin_settings (key, data, updated_at)
       VALUES ($1, $2::jsonb, NOW())
       ON CONFLICT (key) DO UPDATE SET data = EXCLUDED.data, updated_at = NOW()`,
      [`${MEDIA_ASSET_KEY_PREFIX}${normalizedPath}`, JSON.stringify(payload)]
    );
    return true;
  } catch (err) {
    console.warn(
      '[AdminDB] Failed to persist media asset to PostgreSQL:',
      normalizedPath,
      err instanceof Error ? err.message : err
    );
    return false;
  }
}

export async function getMediaAsset(
  urlPath: string
): Promise<{ mimeType: string; buffer: Buffer } | null> {
  const normalizedPath = normalizeMediaAssetPath(urlPath);
  if (!normalizedPath) return null;
  const cached = memoryMediaAssets.get(normalizedPath);
  if (cached) return cached;
  try {
    await ensureDbInitialized();
    let payload: StoredMediaAssetPayload | null = null;
    if (!usePostgres) {
      payload =
        (memoryKvStore.get(`${MEDIA_ASSET_KEY_PREFIX}${normalizedPath}`) as
          | StoredMediaAssetPayload
          | undefined) ?? null;
    } else {
      const pool = createPool();
      const { rows } = await pool.query(
        'SELECT data FROM paham_admin_settings WHERE key = $1 LIMIT 1',
        [`${MEDIA_ASSET_KEY_PREFIX}${normalizedPath}`]
      );
      if (rows.length > 0 && rows[0].data) {
        payload = rows[0].data as StoredMediaAssetPayload;
      }
    }
    if (!payload || typeof payload.base64 !== 'string' || !payload.base64) return null;
    const buffer = Buffer.from(payload.base64, 'base64');
    if (buffer.length === 0) return null;
    const result = {
      mimeType: payload.mimeType || 'image/webp',
      buffer,
    };
    memoryMediaAssets.set(normalizedPath, result);
    return result;
  } catch (err) {
    console.warn(
      '[AdminDB] Failed to load media asset from PostgreSQL:',
      normalizedPath,
      err instanceof Error ? err.message : err
    );
    return null;
  }
}


