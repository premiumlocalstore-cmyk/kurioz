import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { getAdminKvSetting, saveAdminKvSetting } from './db.ts';
import { getWibDateKey, recordDebateAnalyticsEvent } from './debateAnalyticsStore.ts';
import {
  TOPIC_SUGGESTION_MAX_OPTION_CHARS,
  TOPIC_SUGGESTION_MAX_PER_WEEK,
  TOPIC_SUGGESTION_MAX_REASON_CHARS,
  TOPIC_SUGGESTION_MAX_TITLE_CHARS,
  type MembershipLevelId,
  type PublishedSuggestionNotification,
  type TopicSuggestionPublicItem,
  type TopicSuggestionStatus,
  type WeeklyPollCandidateItem,
} from '../lib/pointsSystem.ts';
import type { SuggestionWeeklyStatRow } from './debateAnalyticsStore.ts';

export interface TopicSuggestionRecord {
  id: string;
  userId: string | null;
  anonymousId: string | null;
  actorKey: string;
  authorNickname: string;
  authorLevelId?: MembershipLevelId;
  isPriority?: boolean;
  category?: string;
  title: string;
  options: string[];
  originalTitle?: string;
  originalOptions?: string[];
  polishedTitle?: string;
  polishedOptions?: string[];
  suggestedTags?: string[];
  reason: string;
  status: TopicSuggestionStatus;
  rejectionReason?: string | null;
  weekKey: string;
  createdAt: string;
  updatedAt: string;
  linkedCardId: string | null;
  publishedCardSlug: string | null;
  acceptedNotifiedAt?: string | null;
  acceptedReadAt?: string | null;
  publishedNotifiedAt?: string | null;
  notifiedAt: string | null;
  notificationReadAt: string | null;
  adminNote: string | null;
}

export interface WeeklyPollConfigRecord {
  weekKey: string;
  candidates: Array<{
    id: string;
    title: string;
    category: string;
    description: string;
  }>;
  votesByActor: Record<string, string>; // actorKey -> candidateId
  updatedAt: string;
}

export interface PointTransactionRecord {
  id: string;
  actorKey: string;
  userId: string | null;
  anonymousId: string | null;
  action: string;
  amount: number; // positive earn, negative spend
  balanceAfter: number;
  lifetimeAfter: number;
  dateKeyWib: string;
  timestamp: string;
  meta?: Record<string, string | number | boolean>;
}

export interface CommentLikeRewardRecord {
  likerUserId: string;
  authorUserId: string;
  commentId: string;
  dateKeyWib: string;
  timestamp: string;
}

export interface AbuseBlockRecord {
  id: string;
  type: 'reciprocal_comment_like' | 'same_ip_share_open' | 'same_device_share_open';
  actorKey: string;
  relatedActorKey: string | null;
  detail: string;
  timestamp: string;
}

interface PersistedMembershipDatabase {
  topicSuggestions: TopicSuggestionRecord[];
  weeklyPollConfig: WeeklyPollConfigRecord | null;
  pointTransactions: PointTransactionRecord[];
  commentLikeRewards: CommentLikeRewardRecord[];
  abuseBlocks: AbuseBlockRecord[];
}

const DATA_DIR = path.resolve(process.cwd(), '.data');
const DATA_FILE = path.join(DATA_DIR, 'kurioz-membership.json');
const KV_MEMBERSHIP_KEY = 'kurioz_membership_v1';
const WIB_OFFSET_MS = 7 * 60 * 60 * 1000;
const IP_HASH_SALT =
  process.env.KURIOZ_IP_HASH_SALT || process.env.ADMIN_SESSION_SECRET || 'kurioz-membership-salt-v1';

const DEFAULT_WEEKLY_CANDIDATES: WeeklyPollConfigRecord['candidates'] = [
  {
    id: 'cand-1',
    title: 'Makan di Luar: Pilih Tempat Viral atau Langganan Lama?',
    category: 'Makanan & Kebiasaan',
    description: 'Mencoba tempat baru yang lagi ramai atau balik ke warung yang sudah pasti cocok.',
  },
  {
    id: 'cand-2',
    title: 'Libur Panjang: Pergi Keluar Kota atau Istirahat di Rumah?',
    category: 'Mobilitas & Gaya Hidup',
    description: 'Menghabiskan long weekend dengan jalan-jalan meski macet, atau rebahan tenang di rumah.',
  },
  {
    id: 'cand-3',
    title: 'Notifikasi Grup Kerja Setelah Jam Kantor: Baca atau Mute?',
    category: 'Kota & Kerja',
    description: 'Langsung cek pesan grup kerja malam hari supaya tidak ketinggalan, atau tunggu besok pagi.',
  },
];

let loaded = false;
let loadPromise: Promise<void> | null = null;
let persistTimer: ReturnType<typeof setTimeout> | null = null;

const db: PersistedMembershipDatabase = {
  topicSuggestions: [],
  weeklyPollConfig: null,
  pointTransactions: [],
  commentLikeRewards: [],
  abuseBlocks: [],
};

export function hashClientIp(rawIp: string | null | undefined): string | null {
  const ip = String(rawIp || '')
    .split(',')[0]
    .trim();
  if (!ip) return null;
  return crypto.createHash('sha256').update(`${IP_HASH_SALT}:${ip}`).digest('hex').slice(0, 24);
}

/**
 * Computes ISO week key (YYYY-Www) in WIB (UTC+7).
 */
export function getIsoWeekKeyWib(ms = Date.now()): string {
  const wib = new Date(ms + WIB_OFFSET_MS);
  const d = new Date(Date.UTC(wib.getUTCFullYear(), wib.getUTCMonth(), wib.getUTCDate()));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil((((d.getTime() - yearStart.getTime()) / 86_400_000) + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
}

export function getWibMonthKey(ms = Date.now()): string {
  const wib = new Date(ms + WIB_OFFSET_MS);
  return `${wib.getUTCFullYear()}-${String(wib.getUTCMonth() + 1).padStart(2, '0')}`;
}

export function isEveningWib(ms = Date.now()): boolean {
  const wib = new Date(ms + WIB_OFFSET_MS);
  return wib.getUTCHours() >= 18;
}

export async function ensureMembershipDbLoaded(): Promise<void> {
  if (loaded) return;
  if (loadPromise) return loadPromise;

  loadPromise = (async () => {
    try {
      const fromKv = await getAdminKvSetting<Partial<PersistedMembershipDatabase> | null>(
        KV_MEMBERSHIP_KEY,
        null
      );
      if (fromKv && typeof fromKv === 'object') {
        db.topicSuggestions = Array.isArray(fromKv.topicSuggestions) ? fromKv.topicSuggestions : [];
        db.weeklyPollConfig =
          fromKv.weeklyPollConfig && typeof fromKv.weeklyPollConfig === 'object'
            ? fromKv.weeklyPollConfig
            : null;
        db.pointTransactions = Array.isArray(fromKv.pointTransactions)
          ? fromKv.pointTransactions
          : [];
        db.commentLikeRewards = Array.isArray(fromKv.commentLikeRewards)
          ? fromKv.commentLikeRewards
          : [];
        db.abuseBlocks = Array.isArray(fromKv.abuseBlocks) ? fromKv.abuseBlocks : [];
        loaded = true;
        return;
      }
    } catch (err) {
      console.warn('[MembershipStore] KV load failed, trying disk mirror:', err);
    }

    try {
      if (fs.existsSync(DATA_FILE)) {
        const raw = fs.readFileSync(DATA_FILE, 'utf8');
        const parsed = JSON.parse(raw) as Partial<PersistedMembershipDatabase>;
        db.topicSuggestions = Array.isArray(parsed.topicSuggestions) ? parsed.topicSuggestions : [];
        db.weeklyPollConfig =
          parsed.weeklyPollConfig && typeof parsed.weeklyPollConfig === 'object'
            ? parsed.weeklyPollConfig
            : null;
        db.pointTransactions = Array.isArray(parsed.pointTransactions)
          ? parsed.pointTransactions
          : [];
        db.commentLikeRewards = Array.isArray(parsed.commentLikeRewards)
          ? parsed.commentLikeRewards
          : [];
        db.abuseBlocks = Array.isArray(parsed.abuseBlocks) ? parsed.abuseBlocks : [];
      }
    } catch (err) {
      console.warn('[MembershipStore] Disk load failed, starting fresh:', err);
    }

    loaded = true;
  })();

  return loadPromise;
}

function flushDiskSync(): void {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    const tmp = `${DATA_FILE}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(db, null, 2), 'utf8');
    fs.renameSync(tmp, DATA_FILE);
  } catch (err) {
    console.warn('[MembershipStore] Disk persist failed:', err);
  }
}

function schedulePersist(): void {
  if (persistTimer) return;
  persistTimer = setTimeout(() => {
    persistTimer = null;
    flushDiskSync();
    void saveAdminKvSetting(KV_MEMBERSHIP_KEY, db).catch((err) => {
      console.warn('[MembershipStore] KV persist failed:', err);
    });
  }, 200);
}

async function persistImmediately(): Promise<void> {
  if (persistTimer) {
    clearTimeout(persistTimer);
    persistTimer = null;
  }
  flushDiskSync();
  await saveAdminKvSetting(KV_MEMBERSHIP_KEY, db).catch((err) => {
    console.warn('[MembershipStore] Immediate KV persist failed:', err);
  });
}

// ============================================================
// POINT TRANSACTION AUDIT LEDGER & ABUSE TRACKING
// ============================================================

export function recordPointTransactionSync(params: {
  actorKey: string;
  userId?: string | null;
  anonymousId?: string | null;
  action: string;
  amount: number;
  balanceAfter: number;
  lifetimeAfter: number;
  meta?: Record<string, string | number | boolean>;
}): void {
  const nowIso = new Date().toISOString();
  const rec: PointTransactionRecord = {
    id: `tx-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
    actorKey: params.actorKey,
    userId: params.userId ?? null,
    anonymousId: params.anonymousId ?? null,
    action: params.action,
    amount: Math.round(params.amount),
    balanceAfter: Math.max(0, Math.round(params.balanceAfter)),
    lifetimeAfter: Math.max(0, Math.round(params.lifetimeAfter)),
    dateKeyWib: getWibDateKey(),
    timestamp: nowIso,
    ...(params.meta ? { meta: params.meta } : {}),
  };

  if (!loaded) {
    void ensureMembershipDbLoaded().then(() => {
      db.pointTransactions.push(rec);
      if (db.pointTransactions.length > 50_000) {
        db.pointTransactions = db.pointTransactions.slice(-50_000);
      }
      schedulePersist();
    });
    return;
  }

  db.pointTransactions.push(rec);
  if (db.pointTransactions.length > 50_000) {
    db.pointTransactions = db.pointTransactions.slice(-50_000);
  }
  schedulePersist();
}

export function recordAbuseBlockSync(params: {
  type: AbuseBlockRecord['type'];
  actorKey: string;
  relatedActorKey?: string | null;
  detail: string;
}): void {
  const rec: AbuseBlockRecord = {
    id: `ab-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
    type: params.type,
    actorKey: params.actorKey,
    relatedActorKey: params.relatedActorKey ?? null,
    detail: params.detail.slice(0, 180),
    timestamp: new Date().toISOString(),
  };

  if (!loaded) {
    void ensureMembershipDbLoaded().then(() => {
      db.abuseBlocks.push(rec);
      if (db.abuseBlocks.length > 5000) {
        db.abuseBlocks = db.abuseBlocks.slice(-5000);
      }
      schedulePersist();
    });
    return;
  }

  db.abuseBlocks.push(rec);
  if (db.abuseBlocks.length > 5000) {
    db.abuseBlocks = db.abuseBlocks.slice(-5000);
  }
  schedulePersist();
}

/**
 * Checks whether a comment like is eligible for +2 author points:
 * - Self-like blocked
 * - Same (liker, commentId) already rewarded blocked
 * - Reciprocal liking loop between the same 2 accounts (>= 2 mutual likes each within 7 days) blocked & logged!
 */
export async function checkCommentLikeRewardEligibility(params: {
  likerUserId: string;
  authorUserId: string;
  commentId: string;
}): Promise<{ eligible: boolean; blockedReason?: string }> {
  await ensureMembershipDbLoaded();
  const { likerUserId, authorUserId, commentId } = params;

  if (!likerUserId || !authorUserId || likerUserId === authorUserId) {
    return { eligible: false, blockedReason: 'self_like' };
  }

  // Already rewarded this exact (liker, comment) pair before (prevents unlike -> like farming)
  const duplicate = db.commentLikeRewards.some(
    (r) => r.commentId === commentId && r.likerUserId === likerUserId
  );
  if (duplicate) {
    return { eligible: false, blockedReason: 'already_rewarded' };
  }

  // Detect reciprocal liking ring between the same 2 accounts in last 7 days
  const sevenDaysAgoMs = Date.now() - 7 * 24 * 60 * 60 * 1000;
  let aToB = 0;
  let bToA = 0;
  for (const r of db.commentLikeRewards) {
    const ts = Date.parse(r.timestamp);
    if (!Number.isFinite(ts) || ts < sevenDaysAgoMs) continue;
    if (r.likerUserId === likerUserId && r.authorUserId === authorUserId) aToB += 1;
    if (r.likerUserId === authorUserId && r.authorUserId === likerUserId) bToA += 1;
  }

  // If both accounts have mutually liked each other >= 2 times in 7 days, block further pair rewards
  if (aToB >= 2 && bToA >= 2) {
    recordAbuseBlockSync({
      type: 'reciprocal_comment_like',
      actorKey: `uid:${authorUserId}`,
      relatedActorKey: `uid:${likerUserId}`,
      detail: `Saling like berulang antar 2 akun (${aToB}x / ${bToA}x dalam 7 hari)`,
    });
    return { eligible: false, blockedReason: 'reciprocal_abuse' };
  }

  return { eligible: true };
}

export async function commitCommentLikeRewardRecord(params: {
  likerUserId: string;
  authorUserId: string;
  commentId: string;
}): Promise<void> {
  await ensureMembershipDbLoaded();
  db.commentLikeRewards.push({
    likerUserId: params.likerUserId,
    authorUserId: params.authorUserId,
    commentId: params.commentId,
    dateKeyWib: getWibDateKey(),
    timestamp: new Date().toISOString(),
  });
  if (db.commentLikeRewards.length > 30_000) {
    db.commentLikeRewards = db.commentLikeRewards.slice(-30_000);
  }
  schedulePersist();
}

// ============================================================
// FITUR "USULKAN TOPIK" (Juru Debat / >= 600 lifetime points)
// ============================================================

function toPublicSuggestion(r: TopicSuggestionRecord): TopicSuggestionPublicItem {
  return {
    id: r.id,
    authorNickname: r.authorNickname,
    authorLevelId: r.authorLevelId || 'penonton',
    isPriority: Boolean(r.isPriority),
    category: r.category || 'Makanan & Kebiasaan',
    title: r.title,
    options: r.options,
    originalTitle: r.originalTitle || r.title,
    originalOptions: r.originalOptions || r.options,
    polishedTitle: r.polishedTitle || r.title,
    polishedOptions: r.polishedOptions || r.options,
    reason: r.reason,
    status: r.status,
    rejectionReason: r.rejectionReason ?? null,
    weekKey: r.weekKey,
    createdAt: r.createdAt,
    updatedAt: r.updatedAt,
    linkedCardId: r.linkedCardId,
    publishedCardSlug: r.publishedCardSlug,
    acceptedNotifiedAt: r.acceptedNotifiedAt ?? null,
    publishedNotifiedAt: r.publishedNotifiedAt ?? r.notifiedAt ?? null,
    notifiedAt: r.notifiedAt,
  };
}

export async function getUserTopicSuggestionQuota(params: {
  actorKey: string;
  userId?: string | null;
  anonymousId?: string | null;
}): Promise<{
  weekKey: string;
  usedThisWeek: number;
  remainingThisWeek: number;
  maxPerWeek: number;
  mySuggestions: TopicSuggestionPublicItem[];
  suggestions: TopicSuggestionPublicItem[];
}> {
  await ensureMembershipDbLoaded();
  const weekKey = getIsoWeekKeyWib();
  const matches = db.topicSuggestions.filter((s) => {
    if (s.actorKey === params.actorKey) return true;
    if (params.userId && s.userId === params.userId) return true;
    if (params.anonymousId && s.anonymousId === params.anonymousId) return true;
    return false;
  });

  const usedThisWeek = matches.filter((s) => s.weekKey === weekKey).length;
  const sorted = matches
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, 30)
    .map(toPublicSuggestion);
  return {
    weekKey,
    usedThisWeek,
    remainingThisWeek: Math.max(0, TOPIC_SUGGESTION_MAX_PER_WEEK - usedThisWeek),
    maxPerWeek: TOPIC_SUGGESTION_MAX_PER_WEEK,
    mySuggestions: sorted,
    suggestions: sorted,
  };
}

export async function listActiveTopicSuggestionsForDuplicateCheck(): Promise<
  Array<{ id: string; title: string }>
> {
  await ensureMembershipDbLoaded();
  return db.topicSuggestions
    .filter((s) => s.status !== 'rejected')
    .slice(0, 200)
    .map((s) => ({ id: s.id, title: s.polishedTitle || s.title }));
}

export async function createTopicSuggestion(params: {
  actorKey: string;
  userId: string | null;
  anonymousId: string | null;
  authorNickname: string;
  authorLevelId?: MembershipLevelId;
  isPriority?: boolean;
  category?: string;
  title: string;
  options: string[];
  originalTitle?: string;
  originalOptions?: string[];
  polishedTitle?: string;
  polishedOptions?: string[];
  suggestedTags?: string[];
  reason?: string;
}): Promise<
  | { ok: true; suggestion: TopicSuggestionPublicItem; remainingThisWeek: number }
  | { ok: false; statusCode: number; error: string }
> {
  await ensureMembershipDbLoaded();

  const cleanTitle = String(params.polishedTitle || params.title || '')
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const cleanOriginalTitle = String(params.originalTitle || params.title || '')
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, TOPIC_SUGGESTION_MAX_TITLE_CHARS);

  if (cleanTitle.length < 6) {
    return { ok: false, statusCode: 400, error: 'Pertanyaan polling minimal 6 karakter.' };
  }
  if (cleanTitle.length > TOPIC_SUGGESTION_MAX_TITLE_CHARS) {
    return {
      ok: false,
      statusCode: 400,
      error: `Pertanyaan polling maksimal ${TOPIC_SUGGESTION_MAX_TITLE_CHARS} karakter.`,
    };
  }

  const rawOptions = Array.isArray(params.polishedOptions) && params.polishedOptions.length >= 2
    ? params.polishedOptions
    : Array.isArray(params.options)
      ? params.options
      : [];
  const cleanOptions = rawOptions
    .map((o) =>
      String(o || '')
        .replace(/[\r\n\t]+/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, TOPIC_SUGGESTION_MAX_OPTION_CHARS)
    )
    .filter((o) => o.length > 0);

  const cleanOriginalOptions = (Array.isArray(params.originalOptions) ? params.originalOptions : params.options || [])
    .map((o) =>
      String(o || '')
        .replace(/[\r\n\t]+/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, TOPIC_SUGGESTION_MAX_OPTION_CHARS)
    )
    .filter((o) => o.length > 0);

  if (cleanOptions.length < 2 || cleanOptions.length > 4) {
    return {
      ok: false,
      statusCode: 400,
      error: 'Masukkan 2 sampai 4 opsi jawaban yang jelas.',
    };
  }

  const uniqueLower = new Set(cleanOptions.map((o) => o.toLowerCase()));
  if (uniqueLower.size !== cleanOptions.length) {
    return {
      ok: false,
      statusCode: 400,
      error: 'Setiap opsi jawaban harus berbeda.',
    };
  }

  const cleanReason = String(params.reason || '')
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, TOPIC_SUGGESTION_MAX_REASON_CHARS);

  const cleanCategory =
    String(params.category || '')
      .replace(/[\r\n\t]+/g, ' ')
      .trim()
      .slice(0, 48) || 'Makanan & Kebiasaan';

  const cleanNickname =
    String(params.authorNickname || '')
      .replace(/[\r\n\t<>]+/g, '')
      .trim()
      .slice(0, 24) || 'Warga Kurioz';

  const quota = await getUserTopicSuggestionQuota({
    actorKey: params.actorKey,
    userId: params.userId,
    anonymousId: params.anonymousId,
  });
  if (quota.remainingThisWeek <= 0) {
    return {
      ok: false,
      statusCode: 429,
      error: `Kamu sudah mengusulkan ${TOPIC_SUGGESTION_MAX_PER_WEEK} topik minggu ini. Coba lagi minggu depan.`,
    };
  }

  const nowIso = new Date().toISOString();
  const record: TopicSuggestionRecord = {
    id: `sug-${crypto.randomUUID().slice(0, 10)}`,
    userId: params.userId,
    anonymousId: params.anonymousId,
    actorKey: params.actorKey,
    authorNickname: cleanNickname.includes('@') ? 'Warga Kurioz' : cleanNickname,
    authorLevelId: params.authorLevelId || 'penonton',
    isPriority: Boolean(params.isPriority),
    category: cleanCategory,
    title: cleanTitle,
    options: cleanOptions,
    originalTitle: cleanOriginalTitle || cleanTitle,
    originalOptions: cleanOriginalOptions.length >= 2 ? cleanOriginalOptions : cleanOptions,
    polishedTitle: cleanTitle,
    polishedOptions: cleanOptions,
    suggestedTags: Array.isArray(params.suggestedTags) ? params.suggestedTags.slice(0, 8) : [],
    reason: cleanReason,
    status: 'pending',
    rejectionReason: null,
    weekKey: quota.weekKey,
    createdAt: nowIso,
    updatedAt: nowIso,
    linkedCardId: null,
    publishedCardSlug: null,
    acceptedNotifiedAt: null,
    acceptedReadAt: null,
    publishedNotifiedAt: null,
    notifiedAt: null,
    notificationReadAt: null,
    adminNote: null,
  };

  db.topicSuggestions.unshift(record);
  await persistImmediately();

  void recordDebateAnalyticsEvent({
    event: 'topic_suggested',
    actorKey: params.actorKey,
    action: 'topic_suggested',
    meta: { category: cleanCategory, isPriority: Boolean(params.isPriority) },
  }).catch(() => {});
  void recordDebateAnalyticsEvent({
    event: 'suggestion_submitted',
    actorKey: params.actorKey,
    action: cleanCategory,
    meta: { suggestionId: record.id, isPriority: Boolean(params.isPriority) },
  }).catch(() => {});

  return {
    ok: true,
    suggestion: toPublicSuggestion(record),
    remainingThisWeek: Math.max(0, quota.remainingThisWeek - 1),
  };
}

const LEVEL_PRIORITY_SCORE: Record<string, number> = {
  suara_kurioz: 3,
  juru_debat: 2,
  penimbang: 1,
  penonton: 0,
};

export async function listTopicSuggestionsForAdmin(): Promise<TopicSuggestionRecord[]> {
  await ensureMembershipDbLoaded();
  return [...db.topicSuggestions].sort((a, b) => {
    const aActive = a.status === 'pending' || a.status === 'reviewing' ? 1 : 0;
    const bActive = b.status === 'pending' || b.status === 'reviewing' ? 1 : 0;
    if (aActive !== bActive) return bActive - aActive;
    if (aActive === 1) {
      const aPrio = (a.isPriority ? 10 : 0) + (LEVEL_PRIORITY_SCORE[a.authorLevelId || 'penonton'] || 0);
      const bPrio = (b.isPriority ? 10 : 0) + (LEVEL_PRIORITY_SCORE[b.authorLevelId || 'penonton'] || 0);
      if (aPrio !== bPrio) return bPrio - aPrio;
    }
    return b.createdAt.localeCompare(a.createdAt);
  });
}

export async function getTopicSuggestionById(id: string): Promise<TopicSuggestionRecord | null> {
  await ensureMembershipDbLoaded();
  return db.topicSuggestions.find((s) => s.id === id) || null;
}

export async function updateTopicSuggestionStatus(params: {
  id: string;
  status: TopicSuggestionStatus;
  linkedCardId?: string | null;
  adminNote?: string | null;
  rejectionReason?: string | null;
  editedTitle?: string;
  editedOptions?: string[];
  editedCategory?: string;
  editedReason?: string;
}): Promise<TopicSuggestionRecord | null> {
  await ensureMembershipDbLoaded();
  const found = db.topicSuggestions.find((s) => s.id === params.id);
  if (!found) return null;

  const nowIso = new Date().toISOString();
  found.status = params.status;
  if (params.linkedCardId !== undefined) {
    found.linkedCardId = params.linkedCardId;
  }
  if (params.adminNote !== undefined) {
    found.adminNote = params.adminNote ? String(params.adminNote).trim().slice(0, 200) : null;
  }
  if (params.rejectionReason !== undefined) {
    found.rejectionReason = params.rejectionReason
      ? String(params.rejectionReason).trim().slice(0, 180)
      : null;
  }
  if (params.editedTitle && params.editedTitle.trim().length >= 6) {
    found.title = params.editedTitle.trim().slice(0, TOPIC_SUGGESTION_MAX_TITLE_CHARS);
  }
  if (Array.isArray(params.editedOptions) && params.editedOptions.length >= 2) {
    found.options = params.editedOptions
      .map((o) => String(o || '').trim().slice(0, TOPIC_SUGGESTION_MAX_OPTION_CHARS))
      .filter(Boolean)
      .slice(0, 4);
  }
  if (params.editedCategory && params.editedCategory.trim()) {
    found.category = params.editedCategory.trim().slice(0, 48);
  }
  if (params.editedReason !== undefined) {
    found.reason = String(params.editedReason || '').trim().slice(0, TOPIC_SUGGESTION_MAX_REASON_CHARS);
  }
  if (params.status === 'accepted' && !found.acceptedNotifiedAt) {
    found.acceptedNotifiedAt = nowIso;
  }
  found.updatedAt = nowIso;
  await persistImmediately();

  void recordDebateAnalyticsEvent({
    event: 'suggestion_status_changed',
    actorKey: found.actorKey,
    action: params.status,
    meta: { suggestionId: found.id, status: params.status },
  }).catch(() => {});

  return found;
}

export async function markTopicSuggestionPublished(
  suggestionId: string,
  cardId: string,
  cardSlug: string
): Promise<{ newlyPublished: boolean; record: TopicSuggestionRecord | null }> {
  if (!suggestionId) return { newlyPublished: false, record: null };
  await ensureMembershipDbLoaded();
  const found = db.topicSuggestions.find((s) => s.id === suggestionId);
  if (!found) return { newlyPublished: false, record: null };

  const wasAlreadyPublished = Boolean(found.publishedNotifiedAt || found.publishedCardSlug);
  const nowIso = new Date().toISOString();
  found.status = 'published';
  found.linkedCardId = cardId;
  found.publishedCardSlug = cardSlug;
  if (!found.acceptedNotifiedAt) {
    found.acceptedNotifiedAt = nowIso;
  }
  if (!found.publishedNotifiedAt) {
    found.publishedNotifiedAt = nowIso;
  }
  if (!found.notifiedAt) {
    found.notifiedAt = nowIso;
  }
  found.updatedAt = nowIso;
  await persistImmediately();

  if (!wasAlreadyPublished) {
    void recordDebateAnalyticsEvent({
      event: 'suggestion_status_changed',
      actorKey: found.actorKey,
      cardId,
      action: 'published',
      meta: { suggestionId: found.id, status: 'published' },
    }).catch(() => {});
  }

  return { newlyPublished: !wasAlreadyPublished, record: found };
}

export async function getPublishedSuggestionNotificationsForUser(params: {
  actorKey: string;
  userId?: string | null;
  anonymousId?: string | null;
}): Promise<PublishedSuggestionNotification[]> {
  await ensureMembershipDbLoaded();
  const notifications: PublishedSuggestionNotification[] = [];

  for (const s of db.topicSuggestions) {
    const isOwner =
      s.actorKey === params.actorKey ||
      Boolean(params.userId && s.userId === params.userId) ||
      Boolean(params.anonymousId && s.anonymousId === params.anonymousId);
    if (!isOwner) continue;

    if (s.publishedCardSlug && (s.publishedNotifiedAt || s.notifiedAt)) {
      notifications.push({
        suggestionId: s.id,
        kind: 'published',
        title: s.title,
        cardSlug: s.publishedCardSlug,
        publishedAt: s.publishedNotifiedAt || s.notifiedAt!,
        read: Boolean(s.notificationReadAt),
      });
    } else if (s.status === 'accepted' && s.acceptedNotifiedAt) {
      notifications.push({
        suggestionId: s.id,
        kind: 'accepted',
        title: s.title,
        cardSlug: '',
        publishedAt: s.acceptedNotifiedAt,
        read: Boolean(s.acceptedReadAt),
      });
    }
  }

  return notifications
    .sort((a, b) => (b.publishedAt || '').localeCompare(a.publishedAt || ''))
    .slice(0, 12);
}

export async function markSuggestionNotificationsRead(params: {
  actorKey: string;
  userId?: string | null;
  anonymousId?: string | null;
}): Promise<void> {
  await ensureMembershipDbLoaded();
  const nowIso = new Date().toISOString();
  let changed = false;
  for (const s of db.topicSuggestions) {
    const isOwner =
      s.actorKey === params.actorKey ||
      Boolean(params.userId && s.userId === params.userId) ||
      Boolean(params.anonymousId && s.anonymousId === params.anonymousId);
    if (!isOwner) continue;

    if (s.publishedCardSlug && (s.publishedNotifiedAt || s.notifiedAt) && !s.notificationReadAt) {
      s.notificationReadAt = nowIso;
      changed = true;
    }
    if (s.acceptedNotifiedAt && !s.acceptedReadAt) {
      s.acceptedReadAt = nowIso;
      changed = true;
    }
  }
  if (changed) {
    await persistImmediately();
  }
}

export async function getSuggestionWeeklyMetrics(): Promise<SuggestionWeeklyStatRow[]> {
  await ensureMembershipDbLoaded();
  const byWeek = new Map<
    string,
    { submitted: number; accepted: number; published: number; rejected: number }
  >();

  for (const s of db.topicSuggestions) {
    const wk = s.weekKey || getIsoWeekKeyWib(Date.parse(s.createdAt) || Date.now());
    const bucket = byWeek.get(wk) || { submitted: 0, accepted: 0, published: 0, rejected: 0 };
    bucket.submitted += 1;
    if (s.status === 'accepted') bucket.accepted += 1;
    else if (s.status === 'published' || s.publishedCardSlug) {
      bucket.accepted += 1;
      bucket.published += 1;
    } else if (s.status === 'rejected') {
      bucket.rejected += 1;
    }
    byWeek.set(wk, bucket);
  }

  return Array.from(byWeek.entries())
    .sort((a, b) => b[0].localeCompare(a[0]))
    .slice(0, 10)
    .map(([weekKey, stat]) => ({
      weekKey,
      submitted: stat.submitted,
      accepted: stat.accepted,
      published: stat.published,
      rejected: stat.rejected,
      acceptRatePct:
        stat.submitted > 0 ? Math.round((stat.accepted / stat.submitted) * 1000) / 10 : 0,
    }));
}

// ============================================================
// SUARA KURIOZ: NEXT-WEEK POLL HARI INI CANDIDATE VOTING (3 CHOICES)
// ============================================================

function ensureCurrentWeeklyPollConfig(): WeeklyPollConfigRecord {
  const weekKey = getIsoWeekKeyWib();
  if (!db.weeklyPollConfig || db.weeklyPollConfig.weekKey !== weekKey) {
    const existingCandidates =
      db.weeklyPollConfig?.candidates && db.weeklyPollConfig.candidates.length === 3
        ? db.weeklyPollConfig.candidates
        : DEFAULT_WEEKLY_CANDIDATES;
    db.weeklyPollConfig = {
      weekKey,
      candidates: existingCandidates.map((c) => ({ ...c })),
      votesByActor: {},
      updatedAt: new Date().toISOString(),
    };
    schedulePersist();
  }
  return db.weeklyPollConfig;
}

export async function getWeeklyPollCandidatesView(actorKey?: string | null): Promise<{
  weekKey: string;
  candidates: WeeklyPollCandidateItem[];
  userVotedCandidateId: string | null;
  totalVotes: number;
}> {
  await ensureMembershipDbLoaded();
  const cfg = ensureCurrentWeeklyPollConfig();
  const counts: Record<string, number> = {};
  for (const c of cfg.candidates) counts[c.id] = 0;
  let totalVotes = 0;
  for (const cid of Object.values(cfg.votesByActor)) {
    if (counts[cid] !== undefined) {
      counts[cid] += 1;
      totalVotes += 1;
    }
  }
  return {
    weekKey: cfg.weekKey,
    candidates: cfg.candidates.map((c) => ({
      ...c,
      voteCount: counts[c.id] || 0,
    })),
    userVotedCandidateId: actorKey ? cfg.votesByActor[actorKey] || null : null,
    totalVotes,
  };
}

export async function voteWeeklyPollCandidate(params: {
  actorKey: string;
  candidateId: string;
}): Promise<
  | { ok: true; view: Awaited<ReturnType<typeof getWeeklyPollCandidatesView>> }
  | { ok: false; statusCode: number; error: string }
> {
  await ensureMembershipDbLoaded();
  const cfg = ensureCurrentWeeklyPollConfig();
  const target = cfg.candidates.find((c) => c.id === params.candidateId);
  if (!target) {
    return { ok: false, statusCode: 400, error: 'Kandidat Poll Hari Ini tidak ditemukan.' };
  }
  if (cfg.votesByActor[params.actorKey]) {
    return {
      ok: false,
      statusCode: 409,
      error: 'Kamu sudah memilih kandidat Poll Hari Ini untuk minggu depan.',
    };
  }
  cfg.votesByActor[params.actorKey] = target.id;
  cfg.updatedAt = new Date().toISOString();
  await persistImmediately();
  return { ok: true, view: await getWeeklyPollCandidatesView(params.actorKey) };
}

export async function updateWeeklyPollCandidatesAdmin(
  rawCandidates: Array<{ title: string; category?: string; description?: string }>
): Promise<Awaited<ReturnType<typeof getWeeklyPollCandidatesView>>> {
  await ensureMembershipDbLoaded();
  if (!Array.isArray(rawCandidates) || rawCandidates.length !== 3) {
    throw new Error('Wajib menyediakan tepat 3 kandidat topik untuk voting Suara Kurioz.');
  }
  const weekKey = getIsoWeekKeyWib();
  const cleaned = rawCandidates.map((c, idx) => {
    const title = String(c.title || '').trim().slice(0, 80);
    if (title.length < 6) {
      throw new Error(`Judul kandidat #${idx + 1} minimal 6 karakter.`);
    }
    return {
      id: `cand-${idx + 1}`,
      title,
      category: String(c.category || 'Umum').trim().slice(0, 40) || 'Umum',
      description: String(c.description || '').trim().slice(0, 160),
    };
  });

  db.weeklyPollConfig = {
    weekKey,
    candidates: cleaned,
    votesByActor: db.weeklyPollConfig?.weekKey === weekKey ? db.weeklyPollConfig.votesByActor : {},
    updatedAt: new Date().toISOString(),
  };
  await persistImmediately();
  return getWeeklyPollCandidatesView(null);
}

// ============================================================
// ADMIN ANALYTICS METRICS FOR MEMBERSHIP
// ============================================================

export async function computeMembershipTransactionMetrics(): Promise<{
  avgPointsPerActiveUserPerDay: number;
  totalPointsEarned30d: number;
  activeEarnerDays30d: number;
  totalTransactions30d: number;
  abuseBlockedCount: number;
}> {
  await ensureMembershipDbLoaded();
  const thirtyDaysAgoMs = Date.now() - 30 * 24 * 60 * 60 * 1000;
  let totalPointsEarned30d = 0;
  let totalTransactions30d = 0;
  const activeActorDaySet = new Set<string>();

  for (const tx of db.pointTransactions) {
    const ts = Date.parse(tx.timestamp);
    if (!Number.isFinite(ts) || ts < thirtyDaysAgoMs) continue;
    totalTransactions30d += 1;
    if (tx.amount > 0) {
      totalPointsEarned30d += tx.amount;
      activeActorDaySet.add(`${tx.actorKey}|${tx.dateKeyWib}`);
    }
  }

  const activeEarnerDays30d = activeActorDaySet.size;
  const avgPointsPerActiveUserPerDay =
    activeEarnerDays30d > 0
      ? Math.round((totalPointsEarned30d / activeEarnerDays30d) * 10) / 10
      : 0;

  return {
    avgPointsPerActiveUserPerDay,
    totalPointsEarned30d,
    activeEarnerDays30d,
    totalTransactions30d,
    abuseBlockedCount: db.abuseBlocks.length,
  };
}
