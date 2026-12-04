import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { getAdminKvSetting, saveAdminKvSetting } from './db.ts';
import {
  awardCommentLikedPoints,
  getReaderLevelByUserId,
} from './readerStore.ts';
import type { DebatePollCardRecord } from '../lib/pollDebateTypes.ts';
import {
  COMMENT_AUTO_HIDE_REPORT_THRESHOLD,
  COMMENT_COOLDOWN_SECONDS,
  COMMENT_DAILY_LIMIT_PER_CARD,
  COMMENT_MAX_LENGTH,
  COMMENT_REPORT_REASONS,
  extractFirstNameOnly,
  resolveTeamNameForOption,
  sanitizeCommentNickname,
  type AdminBannedCommentUser,
  type AdminCommentsOverviewResponse,
  type AdminModerationCommentItem,
  type CommentAnalyticsEventName,
  type CommentReportReason,
  type CommentSheetPayload,
  type CommentSortMode,
  type CommentTeamSummaryItem,
  type DebateCommentRecord,
  type PublicDebateComment,
} from '../lib/debateCommentTypes.ts';

interface CommentUserProfile {
  userId: string;
  nickname: string;
  rulesAcceptedAt: string | null;
  bannedFromComments: boolean;
  bannedAt: string | null;
  bannedReason: string | null;
  updatedAt: string;
}

interface CommentAnalyticsEventRecord {
  event: CommentAnalyticsEventName;
  cardId: string;
  actorKey: string; // uid:<uid> or anon:<anonymousId>
  userId: string | null;
  anonymousId: string | null;
  timestamp: string;
}

interface PersistedCommentsDatabase {
  comments: DebateCommentRecord[];
  userProfiles: Record<string, CommentUserProfile>;
  events: CommentAnalyticsEventRecord[];
}

const DATA_DIR = path.resolve(process.cwd(), '.data');
const DATA_FILE = path.join(DATA_DIR, 'kurioz-debate-comments.json');
const KV_COMMENTS_KEY = 'kurioz_debate_comments_v1';

let loaded = false;
let loadPromise: Promise<void> | null = null;
let persistTimer: ReturnType<typeof setTimeout> | null = null;

const commentDb: PersistedCommentsDatabase = {
  comments: [],
  userProfiles: {},
  events: [],
};

function getWibDateKey(ms = Date.now()): string {
  const WIB_OFFSET_MS = 7 * 60 * 60 * 1000;
  const d = new Date(ms + WIB_OFFSET_MS);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export async function ensureCommentsDbLoaded(): Promise<void> {
  if (loaded) return;
  if (loadPromise) return loadPromise;

  loadPromise = (async () => {
    try {
      const fromKv = await getAdminKvSetting<Partial<PersistedCommentsDatabase> | null>(
        KV_COMMENTS_KEY,
        null
      );
      if (fromKv && typeof fromKv === 'object') {
        commentDb.comments = Array.isArray(fromKv.comments) ? fromKv.comments : [];
        commentDb.userProfiles =
          fromKv.userProfiles && typeof fromKv.userProfiles === 'object'
            ? fromKv.userProfiles
            : {};
        commentDb.events = Array.isArray(fromKv.events) ? fromKv.events : [];
        loaded = true;
        return;
      }
    } catch (err) {
      console.warn('[DebateCommentStore] KV load failed, trying disk mirror:', err);
    }

    try {
      if (fs.existsSync(DATA_FILE)) {
        const raw = fs.readFileSync(DATA_FILE, 'utf8');
        const parsed = JSON.parse(raw) as Partial<PersistedCommentsDatabase>;
        commentDb.comments = Array.isArray(parsed.comments) ? parsed.comments : [];
        commentDb.userProfiles =
          parsed.userProfiles && typeof parsed.userProfiles === 'object'
            ? parsed.userProfiles
            : {};
        commentDb.events = Array.isArray(parsed.events) ? parsed.events : [];
      }
    } catch (err) {
      console.warn('[DebateCommentStore] Disk load failed, starting fresh:', err);
    }

    loaded = true;
  })();

  return loadPromise;
}

function flushDiskSync(): void {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    const tmp = `${DATA_FILE}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(commentDb, null, 2), 'utf8');
    fs.renameSync(tmp, DATA_FILE);
  } catch (err) {
    console.warn('[DebateCommentStore] Disk persist failed:', err);
  }
}

function schedulePersist(): void {
  if (persistTimer) return;
  persistTimer = setTimeout(() => {
    persistTimer = null;
    flushDiskSync();
    void saveAdminKvSetting(KV_COMMENTS_KEY, commentDb).catch((err) => {
      console.warn('[DebateCommentStore] KV persist failed:', err);
    });
  }, 150);
}

async function persistImmediately(): Promise<void> {
  if (persistTimer) {
    clearTimeout(persistTimer);
    persistTimer = null;
  }
  flushDiskSync();
  await saveAdminKvSetting(KV_COMMENTS_KEY, commentDb).catch((err) => {
    console.warn('[DebateCommentStore] Immediate KV persist failed:', err);
  });
}

// ============================================================
// AUTO-MODERATION FILTER (Kata kasar, SARA, Nomor HP, Link)
// ============================================================

const PROFANITY_REGEX =
  /\b(anjing|anjg|anjir|anjrit|bangsat|bgst|bajingan|bego|tolol|goblok|gblk|kontol|kntl|memek|mmk|ngentot|ngentod|jancok|jancuk|cuk|asu|perek|pelacur|lonte|kampret|brengsek|taik|tai|babi|monyet|setan|keparat|puki|pukimak|fuck|fucking|shit|bitch|asshole|bastard|dickhead|motherfucker|slut|whore)\b/i;

const SARA_HATE_REGEX =
  /\b(kafir|murtad|penistaan|rasis|pribumi\s+vs|aseng|komunis\s+laknat|dasar\s+(cina|china|jawa|batak|madura|papua|arab|kristen|islam|katolik|hindu|buddha|yahudi|kafir)|anti\s+(islam|kristen|katolik|hindu|buddha|cina|china|yahudi)|usir\s+(cina|china|etnis|suku|agama|umat)|bunuh\s+(semua|orang|umat)|dasar\s+kaum)\b/i;

const PHONE_NUMBER_REGEX =
  /(?:\+?62|0)[\s.-]?8[\d\s.-]{7,13}\d|(?:\b\d[\s.-]?){10,14}\b/;

const LINK_URL_REGEX =
  /https?:\/\/\S+|\bwww\.\S+|\b(?:bit\.ly|tinyurl\.com|t\.me|wa\.me|s\.id|linktr\.ee|youtu\.be)\/\S*|\b[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.(?:com|co\.id|id|net|org|xyz|io|me|ly|gg|shop|store|site|online|info)\b(?:\/\S*)?/i;

export function evaluateCommentAutoModeration(body: string): {
  flagged: boolean;
  reasons: string[];
} {
  const text = String(body || '');
  const reasons: string[] = [];

  if (PROFANITY_REGEX.test(text)) {
    reasons.push('Kata kasar');
  }
  if (SARA_HATE_REGEX.test(text)) {
    reasons.push('SARA / ujaran kebencian');
  }
  if (PHONE_NUMBER_REGEX.test(text)) {
    reasons.push('Nomor HP');
  }
  if (LINK_URL_REGEX.test(text)) {
    reasons.push('Link / URL');
  }

  return {
    flagged: reasons.length > 0,
    reasons,
  };
}

// ============================================================
// USER PROFILE (Nickname, Rules Ack, Comment Ban)
// ============================================================

function getOrBuildUserProfile(
  userId: string,
  fallbackDisplayName?: string | null
): CommentUserProfile {
  const existing = commentDb.userProfiles[userId];
  if (existing) return existing;
  return {
    userId,
    nickname: extractFirstNameOnly(fallbackDisplayName),
    rulesAcceptedAt: null,
    bannedFromComments: false,
    bannedAt: null,
    bannedReason: null,
    updatedAt: new Date().toISOString(),
  };
}

export async function getCommentUserProfile(
  userId: string,
  fallbackDisplayName?: string | null
): Promise<{ nickname: string; rulesAccepted: boolean; isBanned: boolean }> {
  await ensureCommentsDbLoaded();
  const prof = getOrBuildUserProfile(userId, fallbackDisplayName);
  return {
    nickname: prof.nickname || extractFirstNameOnly(fallbackDisplayName),
    rulesAccepted: Boolean(prof.rulesAcceptedAt),
    isBanned: Boolean(prof.bannedFromComments),
  };
}

export async function updateCommentUserProfile(params: {
  userId: string;
  fallbackDisplayName?: string | null;
  nickname?: string;
  rulesAccepted?: boolean;
}): Promise<{ nickname: string; rulesAccepted: boolean; isBanned: boolean }> {
  await ensureCommentsDbLoaded();
  const current = getOrBuildUserProfile(params.userId, params.fallbackDisplayName);
  const nowIso = new Date().toISOString();

  let nextNickname = current.nickname;
  if (typeof params.nickname === 'string') {
    const clean = sanitizeCommentNickname(params.nickname);
    if (clean.length < 2) {
      throw new Error('Nama panggilan minimal 2 karakter dan tidak boleh berupa email.');
    }
    nextNickname = clean;
  }

  const updated: CommentUserProfile = {
    ...current,
    nickname: nextNickname,
    rulesAcceptedAt: params.rulesAccepted ? current.rulesAcceptedAt || nowIso : current.rulesAcceptedAt,
    updatedAt: nowIso,
  };

  commentDb.userProfiles[params.userId] = updated;
  await persistImmediately();

  return {
    nickname: updated.nickname,
    rulesAccepted: Boolean(updated.rulesAcceptedAt),
    isBanned: Boolean(updated.bannedFromComments),
  };
}

// ============================================================
// PUBLIC COUNT MAP & RATE LIMIT HELPERS
// ============================================================

export async function getApprovedCommentCountMap(): Promise<Map<string, number>> {
  await ensureCommentsDbLoaded();
  const counts = new Map<string, number>();
  for (const c of commentDb.comments) {
    if (c.moderationStatus !== 'approved') continue;
    counts.set(c.cardId, (counts.get(c.cardId) ?? 0) + 1);
  }
  return counts;
}

export async function getApprovedCommentCountForCard(cardId: string): Promise<number> {
  await ensureCommentsDbLoaded();
  let count = 0;
  for (const c of commentDb.comments) {
    if (c.cardId === cardId && c.moderationStatus === 'approved') count += 1;
  }
  return count;
}

function getUserRateLimitInfo(userId: string, cardId: string): {
  remainingTodayOnCard: number;
  cooldownSecondsLeft: number;
} {
  const nowMs = Date.now();
  const todayWib = getWibDateKey(nowMs);

  let postedTodayOnCard = 0;
  let lastPostedMs = 0;

  for (const c of commentDb.comments) {
    if (c.userId !== userId || c.moderationStatus === 'deleted') continue;
    const ts = Date.parse(c.createdAt) || 0;
    if (ts > lastPostedMs) lastPostedMs = ts;
    if (c.cardId === cardId && getWibDateKey(ts) === todayWib) {
      postedTodayOnCard += 1;
    }
  }

  const remainingTodayOnCard = Math.max(0, COMMENT_DAILY_LIMIT_PER_CARD - postedTodayOnCard);
  const elapsedSec = lastPostedMs > 0 ? (nowMs - lastPostedMs) / 1000 : COMMENT_COOLDOWN_SECONDS;
  const cooldownSecondsLeft =
    elapsedSec < COMMENT_COOLDOWN_SECONDS
      ? Math.ceil(COMMENT_COOLDOWN_SECONDS - elapsedSec)
      : 0;

  return { remainingTodayOnCard, cooldownSecondsLeft };
}

function toPublicComment(
  record: DebateCommentRecord,
  viewerUserId: string | null,
  replies: PublicDebateComment[]
): PublicDebateComment {
  const rawLevel = record.isAdmin ? 'penonton' : getReaderLevelByUserId(record.userId);
  const authorLevel = rawLevel === 'penonton' ? null : rawLevel;
  return {
    id: record.id,
    cardId: record.cardId,
    parentId: record.parentId,
    authorName: record.isAdmin ? 'Kurioz' : record.authorName,
    ...(authorLevel ? { authorLevel } : {}),
    isAdmin: record.isAdmin,
    isOwn: Boolean(viewerUserId && record.userId === viewerUserId),
    teamOptionId: record.teamOptionId,
    teamName: record.teamName,
    body: record.body,
    createdAt: record.createdAt,
    likesCount: record.likes.length,
    likedByMe: Boolean(viewerUserId && record.likes.includes(viewerUserId)),
    reportedByMe: Boolean(
      viewerUserId && record.reports.some((r) => r.userId === viewerUserId)
    ),
    pendingReview: record.moderationStatus === 'pending_review',
    replies,
  };
}

// ============================================================
// PUBLIC COMMENT OPERATIONS
// ============================================================

export async function listCommentsForCard(params: {
  card: DebatePollCardRecord;
  sort: CommentSortMode;
  viewerUserId: string | null;
  viewerDisplayName?: string | null;
  userVoteChoice: string | null;
}): Promise<CommentSheetPayload> {
  await ensureCommentsDbLoaded();
  const { card, sort, viewerUserId, viewerDisplayName, userVoteChoice } = params;

  const cardComments = commentDb.comments.filter((c) => {
    if (c.cardId !== card.id) return false;
    if (c.moderationStatus === 'approved') return true;
    // Pending review comments are ONLY visible to their own author
    if (c.moderationStatus === 'pending_review' && viewerUserId && c.userId === viewerUserId) {
      return true;
    }
    return false;
  });

  // Team summary counts ONLY approved comments per team option
  const teamCounts = new Map<string, number>();
  let totalApprovedCount = 0;
  for (const c of commentDb.comments) {
    if (c.cardId !== card.id || c.moderationStatus !== 'approved') continue;
    totalApprovedCount += 1;
    const key = c.teamOptionId.toUpperCase();
    teamCounts.set(key, (teamCounts.get(key) ?? 0) + 1);
  }

  const teamSummary: CommentTeamSummaryItem[] = card.options.map((opt) => ({
    optionId: opt.id.toUpperCase(),
    teamName: resolveTeamNameForOption({
      optionId: opt.id,
      slides: card.slides,
      options: card.options,
    }),
    count: teamCounts.get(opt.id.toUpperCase()) ?? 0,
  }));

  // Group into top-level comments + 1-level replies
  const repliesByParent = new Map<string, DebateCommentRecord[]>();
  const topLevel: DebateCommentRecord[] = [];

  for (const c of cardComments) {
    if (c.parentId) {
      const list = repliesByParent.get(c.parentId) ?? [];
      list.push(c);
      repliesByParent.set(c.parentId, list);
    } else {
      topLevel.push(c);
    }
  }

  // Sort top-level comments
  topLevel.sort((a, b) => {
    if (sort === 'most_liked') {
      const diff = b.likes.length - a.likes.length;
      if (diff !== 0) return diff;
    }
    return b.createdAt.localeCompare(a.createdAt);
  });

  // Replies sorted chronologically (oldest -> newest) for natural reading
  const publicComments: PublicDebateComment[] = topLevel.map((parent) => {
    const rawReplies = (repliesByParent.get(parent.id) ?? []).sort((a, b) =>
      a.createdAt.localeCompare(b.createdAt)
    );
    const pubReplies = rawReplies.map((r) => toPublicComment(r, viewerUserId, []));
    return toPublicComment(parent, viewerUserId, pubReplies);
  });

  const userTeam = userVoteChoice
    ? {
        optionId: userVoteChoice.toUpperCase(),
        teamName: resolveTeamNameForOption({
          optionId: userVoteChoice,
          slides: card.slides,
          options: card.options,
        }),
      }
    : null;

  let viewerState = {
    isLoggedIn: false,
    nickname: '',
    rulesAccepted: false,
    isBanned: false,
    remainingTodayOnCard: COMMENT_DAILY_LIMIT_PER_CARD,
    cooldownSecondsLeft: 0,
  };

  if (viewerUserId) {
    const prof = getOrBuildUserProfile(viewerUserId, viewerDisplayName);
    const rl = getUserRateLimitInfo(viewerUserId, card.id);
    viewerState = {
      isLoggedIn: true,
      nickname: prof.nickname || extractFirstNameOnly(viewerDisplayName),
      rulesAccepted: Boolean(prof.rulesAcceptedAt),
      isBanned: Boolean(prof.bannedFromComments),
      remainingTodayOnCard: rl.remainingTodayOnCard,
      cooldownSecondsLeft: rl.cooldownSecondsLeft,
    };
  }

  return {
    cardId: card.id,
    cardTitle: card.title,
    totalApprovedCount,
    teamSummary,
    userTeam,
    viewer: viewerState,
    comments: publicComments,
  };
}

export async function createDebateComment(params: {
  card: DebatePollCardRecord;
  parentId?: string | null;
  body: string;
  userId: string;
  userDisplayName?: string | null;
  anonymousId?: string | null;
  userVoteChoice: string | null;
  isAdmin: boolean;
}): Promise<{
  statusCode: number;
  ok: boolean;
  error?: string;
  comment?: PublicDebateComment;
  pendingReview?: boolean;
  flagReasons?: string[];
  cooldownSecondsLeft?: number;
}> {
  await ensureCommentsDbLoaded();
  const { card, userId, userDisplayName, anonymousId, userVoteChoice, isAdmin } = params;

  if (card.isSensitive) {
    return {
      statusCode: 403,
      ok: false,
      error: 'Kolom komentar dinonaktifkan untuk topik sensitif ini.',
    };
  }

  const profile = getOrBuildUserProfile(userId, userDisplayName);
  if (profile.bannedFromComments && !isAdmin) {
    return {
      statusCode: 403,
      ok: false,
      error: 'Akunmu sementara tidak dapat berkomentar. Kamu tetap bisa ikut polling seperti biasa.',
    };
  }

  if (!userVoteChoice && !isAdmin) {
    return {
      statusCode: 403,
      ok: false,
      error: 'Vote dulu di kartu ini untuk ikut ngobrol.',
    };
  }

  const trimmedBody = String(params.body || '')
    .replace(/\r\n/g, '\n')
    .replace(/[ \t]+/g, ' ')
    .trim();

  if (!trimmedBody) {
    return { statusCode: 400, ok: false, error: 'Tulis komentarmu terlebih dahulu.' };
  }
  if (trimmedBody.length > COMMENT_MAX_LENGTH) {
    return {
      statusCode: 400,
      ok: false,
      error: `Komentar maksimal ${COMMENT_MAX_LENGTH} karakter.`,
    };
  }

  // Enforce 1-level replies ONLY
  let validParentId: string | null = null;
  if (params.parentId) {
    const parent = commentDb.comments.find(
      (c) => c.id === params.parentId && c.cardId === card.id && c.moderationStatus !== 'deleted'
    );
    if (!parent) {
      return { statusCode: 404, ok: false, error: 'Komentar yang ingin dibalas tidak ditemukan.' };
    }
    if (parent.parentId !== null) {
      return {
        statusCode: 400,
        ok: false,
        error: 'Balasan hanya mendukung 1 tingkat (balas ke komentar utama).',
      };
    }
    validParentId = parent.id;
  }

  // Rate limits (non-admin): 30s cooldown & max 5 comments per card per day
  if (!isAdmin) {
    const rl = getUserRateLimitInfo(userId, card.id);
    if (rl.cooldownSecondsLeft > 0) {
      return {
        statusCode: 429,
        ok: false,
        error: `Tunggu ${rl.cooldownSecondsLeft} detik lagi sebelum mengirim komentar berikutnya.`,
        cooldownSecondsLeft: rl.cooldownSecondsLeft,
      };
    }
    if (rl.remainingTodayOnCard <= 0) {
      return {
        statusCode: 429,
        ok: false,
        error: `Batas ${COMMENT_DAILY_LIMIT_PER_CARD} komentar per kartu hari ini sudah tercapai.`,
      };
    }
  }

  // Ensure user profile is saved with default first name & rules accepted once they post
  const nowIso = new Date().toISOString();
  if (!commentDb.userProfiles[userId]) {
    commentDb.userProfiles[userId] = {
      ...profile,
      rulesAcceptedAt: profile.rulesAcceptedAt || nowIso,
      updatedAt: nowIso,
    };
  } else if (!commentDb.userProfiles[userId].rulesAcceptedAt) {
    commentDb.userProfiles[userId].rulesAcceptedAt = nowIso;
    commentDb.userProfiles[userId].updatedAt = nowIso;
  }

  // Lock team badge strictly to user's CURRENT vote choice at comment creation time
  const lockedOptionId = (userVoteChoice || card.options[0]?.id || 'A').toUpperCase();
  const lockedTeamName = isAdmin
    ? 'Kurioz'
    : resolveTeamNameForOption({
        optionId: lockedOptionId,
        slides: card.slides,
        options: card.options,
      });

  // Auto-moderation check (admin bypasses auto-flag)
  const modCheck = isAdmin
    ? { flagged: false, reasons: [] }
    : evaluateCommentAutoModeration(trimmedBody);

  const record: DebateCommentRecord = {
    id: `cmt-${crypto.randomUUID().slice(0, 12)}`,
    cardId: card.id,
    parentId: validParentId,
    userId,
    authorName: isAdmin ? 'Kurioz' : commentDb.userProfiles[userId].nickname || 'Pembaca',
    isAdmin,
    teamOptionId: lockedOptionId,
    teamName: lockedTeamName,
    body: trimmedBody,
    createdAt: nowIso,
    moderationStatus: modCheck.flagged ? 'pending_review' : 'approved',
    autoFlagReasons: modCheck.reasons,
    likes: [],
    reports: [],
  };

  commentDb.comments.push(record);
  commentDb.events.push({
    event: 'comment_posted',
    cardId: card.id,
    actorKey: `uid:${userId}`,
    userId,
    anonymousId: anonymousId || null,
    timestamp: nowIso,
  });

  await persistImmediately();

  return {
    statusCode: 201,
    ok: true,
    comment: toPublicComment(record, userId, []),
    pendingReview: modCheck.flagged,
    flagReasons: modCheck.reasons,
  };
}

export async function toggleDebateCommentLike(params: {
  cardId: string;
  commentId: string;
  userId: string;
  anonymousId?: string | null;
}): Promise<{
  statusCode: number;
  ok: boolean;
  error?: string;
  liked?: boolean;
  likesCount?: number;
}> {
  await ensureCommentsDbLoaded();
  const comment = commentDb.comments.find(
    (c) =>
      c.id === params.commentId &&
      c.cardId === params.cardId &&
      c.moderationStatus === 'approved'
  );
  if (!comment) {
    return { statusCode: 404, ok: false, error: 'Komentar tidak ditemukan.' };
  }

  const idx = comment.likes.indexOf(params.userId);
  let liked: boolean;
  if (idx >= 0) {
    comment.likes.splice(idx, 1);
    liked = false;
  } else {
    comment.likes.push(params.userId);
    liked = true;
    commentDb.events.push({
      event: 'comment_liked',
      cardId: params.cardId,
      actorKey: `uid:${params.userId}`,
      userId: params.userId,
      anonymousId: params.anonymousId || null,
      timestamp: new Date().toISOString(),
    });
    if (!comment.isAdmin && comment.userId && comment.userId !== params.userId) {
      await awardCommentLikedPoints({
        authorUserId: comment.userId,
        likerUserId: params.userId,
        commentId: comment.id,
      }).catch((err) => {
        console.warn('[DebateCommentStore] Failed to award comment-liked points:', err);
      });
    }
  }

  schedulePersist();
  return {
    statusCode: 200,
    ok: true,
    liked,
    likesCount: comment.likes.length,
  };
}

export async function reportDebateComment(params: {
  cardId: string;
  commentId: string;
  userId: string;
  reason: string;
  anonymousId?: string | null;
}): Promise<{
  statusCode: number;
  ok: boolean;
  error?: string;
  autoHidden?: boolean;
  reportsCount?: number;
}> {
  await ensureCommentsDbLoaded();
  const reason = params.reason as CommentReportReason;
  if (!COMMENT_REPORT_REASONS.includes(reason)) {
    return {
      statusCode: 400,
      ok: false,
      error: 'Alasan laporan tidak valid. Pilih: Kasar, SARA, Spam, atau Lainnya.',
    };
  }

  const comment = commentDb.comments.find(
    (c) =>
      c.id === params.commentId &&
      c.cardId === params.cardId &&
      c.moderationStatus !== 'deleted'
  );
  if (!comment) {
    return { statusCode: 404, ok: false, error: 'Komentar tidak ditemukan.' };
  }
  if (comment.userId === params.userId) {
    return { statusCode: 400, ok: false, error: 'Tidak bisa melaporkan komentarmu sendiri.' };
  }

  const alreadyReported = comment.reports.some((r) => r.userId === params.userId);
  if (alreadyReported) {
    return {
      statusCode: 200,
      ok: true,
      autoHidden: comment.moderationStatus === 'hidden_reported',
      reportsCount: comment.reports.length,
    };
  }

  const nowIso = new Date().toISOString();
  comment.reports.push({
    userId: params.userId,
    reason,
    createdAt: nowIso,
  });

  let autoHidden = false;
  if (
    comment.reports.length >= COMMENT_AUTO_HIDE_REPORT_THRESHOLD &&
    comment.moderationStatus === 'approved'
  ) {
    comment.moderationStatus = 'hidden_reported';
    autoHidden = true;
  }

  commentDb.events.push({
    event: 'comment_reported',
    cardId: params.cardId,
    actorKey: `uid:${params.userId}`,
    userId: params.userId,
    anonymousId: params.anonymousId || null,
    timestamp: nowIso,
  });

  await persistImmediately();

  return {
    statusCode: 200,
    ok: true,
    autoHidden,
    reportsCount: comment.reports.length,
  };
}

export async function deleteOwnDebateComment(params: {
  cardId: string;
  commentId: string;
  userId: string;
  isAdmin?: boolean;
}): Promise<{ statusCode: number; ok: boolean; error?: string }> {
  await ensureCommentsDbLoaded();
  const comment = commentDb.comments.find(
    (c) =>
      c.id === params.commentId &&
      c.cardId === params.cardId &&
      c.moderationStatus !== 'deleted'
  );
  if (!comment) {
    return { statusCode: 404, ok: false, error: 'Komentar tidak ditemukan.' };
  }
  if (comment.userId !== params.userId && !params.isAdmin) {
    return { statusCode: 403, ok: false, error: 'Kamu hanya bisa menghapus komentarmu sendiri.' };
  }

  comment.moderationStatus = 'deleted';
  await persistImmediately();
  return { statusCode: 200, ok: true };
}

export async function recordCommentAnalyticsEvent(params: {
  event: CommentAnalyticsEventName;
  cardId: string;
  userId: string | null;
  anonymousId: string | null;
}): Promise<void> {
  await ensureCommentsDbLoaded();
  const actorKey = params.userId
    ? `uid:${params.userId}`
    : params.anonymousId
      ? `anon:${params.anonymousId}`
      : 'anon:unknown';
  commentDb.events.push({
    event: params.event,
    cardId: params.cardId,
    actorKey,
    userId: params.userId,
    anonymousId: params.anonymousId,
    timestamp: new Date().toISOString(),
  });
  // Keep event log bounded to last 50,000 events
  if (commentDb.events.length > 50_000) {
    commentDb.events = commentDb.events.slice(-40_000);
  }
  schedulePersist();
}

// ============================================================
// ADMIN MODERATION & COMMENT ANALYTICS
// ============================================================

export async function getAdminCommentsOverview(params: {
  cards: DebatePollCardRecord[];
  uniqueVoterKeys: Set<string>;
  voterUserIdToKey: Map<string, string>;
  voterAnonIdToKey: Map<string, string>;
}): Promise<AdminCommentsOverviewResponse> {
  await ensureCommentsDbLoaded();
  const todayWib = getWibDateKey();
  const cardTitleById = new Map(params.cards.map((c) => [c.id, c.title]));

  let newCommentsToday = 0;
  let heldCommentsToday = 0;
  let reportedCommentsToday = 0;
  let totalApprovedComments = 0;

  const moderationQueue: AdminModerationCommentItem[] = [];
  const recentApproved: AdminModerationCommentItem[] = [];
  const commentCountByUser = new Map<string, number>();

  const toAdminItem = (c: DebateCommentRecord): AdminModerationCommentItem => ({
    id: c.id,
    cardId: c.cardId,
    cardTitle: cardTitleById.get(c.cardId) || 'Kartu Polling',
    parentId: c.parentId,
    userId: c.userId,
    authorName: c.authorName,
    isAdmin: c.isAdmin,
    teamOptionId: c.teamOptionId,
    teamName: c.teamName,
    body: c.body,
    createdAt: c.createdAt,
    moderationStatus: c.moderationStatus,
    autoFlagReasons: c.autoFlagReasons,
    likesCount: c.likes.length,
    reports: c.reports,
    userIsBanned: Boolean(commentDb.userProfiles[c.userId]?.bannedFromComments),
  });

  for (const c of commentDb.comments) {
    if (c.moderationStatus === 'deleted') continue;

    commentCountByUser.set(c.userId, (commentCountByUser.get(c.userId) ?? 0) + 1);
    const isToday = getWibDateKey(Date.parse(c.createdAt) || 0) === todayWib;
    if (isToday) {
      newCommentsToday += 1;
      if (c.moderationStatus === 'pending_review') {
        heldCommentsToday += 1;
      }
    }
    if (c.reports.some((r) => getWibDateKey(Date.parse(r.createdAt) || 0) === todayWib)) {
      reportedCommentsToday += 1;
    }

    if (
      c.moderationStatus === 'pending_review' ||
      c.moderationStatus === 'hidden_reported' ||
      c.reports.length > 0
    ) {
      moderationQueue.push(toAdminItem(c));
    }
    if (c.moderationStatus === 'approved') {
      totalApprovedComments += 1;
      recentApproved.push(toAdminItem(c));
    }
  }

  moderationQueue.sort((a, b) => {
    // Hidden/pending first, then newest
    const prio = (s: string) => (s === 'hidden_reported' ? 0 : s === 'pending_review' ? 1 : 2);
    const pDiff = prio(a.moderationStatus) - prio(b.moderationStatus);
    if (pDiff !== 0) return pDiff;
    return b.createdAt.localeCompare(a.createdAt);
  });

  recentApproved.sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  const bannedUsers: AdminBannedCommentUser[] = Object.values(commentDb.userProfiles)
    .filter((p) => p.bannedFromComments)
    .map((p) => ({
      userId: p.userId,
      nickname: p.nickname || 'Pembaca',
      bannedAt: p.bannedAt,
      bannedReason: p.bannedReason,
      commentCount: commentCountByUser.get(p.userId) ?? 0,
    }))
    .sort((a, b) => (b.bannedAt || '').localeCompare(a.bannedAt || ''));

  // Analytics calculations
  const eventCounts = {
    comment_sheet_opened: 0,
    comment_posted: 0,
    comment_liked: 0,
    comment_reported: 0,
  };
  const votersOpenedSet = new Set<string>();
  const votersCommentedSet = new Set<string>();

  const resolveVoterKey = (userId: string | null, anonymousId: string | null): string | null => {
    if (userId && params.voterUserIdToKey.has(userId)) {
      return params.voterUserIdToKey.get(userId)!;
    }
    if (anonymousId && params.voterAnonIdToKey.has(anonymousId)) {
      return params.voterAnonIdToKey.get(anonymousId)!;
    }
    return null;
  };

  for (const ev of commentDb.events) {
    if (ev.event in eventCounts) {
      eventCounts[ev.event] += 1;
    }
    const vk = resolveVoterKey(ev.userId, ev.anonymousId);
    if (ev.event === 'comment_sheet_opened') {
      votersOpenedSet.add(vk || ev.actorKey);
    } else if (ev.event === 'comment_posted') {
      votersCommentedSet.add(vk || ev.actorKey);
    }
  }

  // Also include historical commenters in votersCommentedSet
  for (const c of commentDb.comments) {
    if (c.moderationStatus === 'deleted' || c.isAdmin) continue;
    const vk = resolveVoterKey(c.userId, null);
    votersCommentedSet.add(vk || `uid:${c.userId}`);
  }

  const totalUniqueVoters = params.uniqueVoterKeys.size;
  const uniqueVotersOpenedComments =
    totalUniqueVoters > 0
      ? Math.min(totalUniqueVoters, votersOpenedSet.size)
      : votersOpenedSet.size;
  const uniqueVotersCommented =
    totalUniqueVoters > 0
      ? Math.min(totalUniqueVoters, votersCommentedSet.size)
      : votersCommentedSet.size;

  const pctVotersOpenedComments =
    totalUniqueVoters > 0
      ? Number(((uniqueVotersOpenedComments / totalUniqueVoters) * 100).toFixed(1))
      : 0;
  const pctVotersCommented =
    totalUniqueVoters > 0
      ? Number(((uniqueVotersCommented / totalUniqueVoters) * 100).toFixed(1))
      : 0;

  const totalPublishedCommentableCards = params.cards.filter(
    (c) => c.status === 'published' && !c.isSensitive
  ).length;
  const avgCommentsPerCard =
    totalPublishedCommentableCards > 0
      ? Number((totalApprovedComments / totalPublishedCommentableCards).toFixed(1))
      : 0;

  const totalPendingQueue = moderationQueue.filter(
    (m) => m.moderationStatus === 'pending_review' || m.moderationStatus === 'hidden_reported'
  ).length;

  return {
    dailySummary: {
      dateKeyWib: todayWib,
      newCommentsToday,
      heldCommentsToday,
      reportedCommentsToday,
      totalPendingQueue,
    },
    analytics: {
      totalPublishedCommentableCards,
      totalUniqueVoters,
      uniqueVotersOpenedComments,
      uniqueVotersCommented,
      pctVotersOpenedComments,
      pctVotersCommented,
      totalApprovedComments,
      avgCommentsPerCard,
      events: eventCounts,
    },
    moderationQueue,
    recentApproved: recentApproved.slice(0, 60),
    bannedUsers,
  };
}

export async function adminModerateDebateComment(params: {
  commentId: string;
  action: 'approve' | 'delete';
}): Promise<{ ok: boolean; error?: string; status?: string }> {
  await ensureCommentsDbLoaded();
  const comment = commentDb.comments.find((c) => c.id === params.commentId);
  if (!comment) {
    return { ok: false, error: 'Komentar tidak ditemukan.' };
  }

  if (params.action === 'approve') {
    comment.moderationStatus = 'approved';
    comment.autoFlagReasons = [];
    comment.reports = [];
  } else {
    comment.moderationStatus = 'deleted';
  }

  await persistImmediately();
  return { ok: true, status: comment.moderationStatus };
}

export async function adminSetUserCommentBan(params: {
  userId: string;
  banned: boolean;
  reason?: string;
}): Promise<{ ok: boolean; banned: boolean }> {
  await ensureCommentsDbLoaded();
  const nowIso = new Date().toISOString();
  const existing = commentDb.userProfiles[params.userId];
  const fallbackName =
    commentDb.comments.find((c) => c.userId === params.userId)?.authorName || 'Pembaca';

  commentDb.userProfiles[params.userId] = {
    userId: params.userId,
    nickname: existing?.nickname || fallbackName,
    rulesAcceptedAt: existing?.rulesAcceptedAt ?? null,
    bannedFromComments: params.banned,
    bannedAt: params.banned ? nowIso : null,
    bannedReason: params.banned
      ? String(params.reason || 'Melanggar aturan ngobrol').trim().slice(0, 140)
      : null,
    updatedAt: nowIso,
  };

  await persistImmediately();
  return { ok: true, banned: params.banned };
}

export async function deleteDebateCommentsForReader(userId: string | null | undefined): Promise<number> {
  if (!userId) return 0;
  await ensureCommentsDbLoaded();
  let removed = 0;
  for (const c of commentDb.comments) {
    if (c.userId === userId && c.moderationStatus !== 'deleted') {
      c.moderationStatus = 'deleted';
      removed += 1;
    }
  }
  if (commentDb.userProfiles[userId]) {
    delete commentDb.userProfiles[userId];
  }
  if (removed > 0) {
    await persistImmediately();
  }
  return removed;
}

/**
 * Syncs stored comment `teamName` badges with updated card team slide names (P1 #1).
 */
export async function syncCommentTeamNamesForCards(
  cards: DebatePollCardRecord[]
): Promise<number> {
  await ensureCommentsDbLoaded();
  const cardById = new Map(cards.map((c) => [c.id, c]));
  let updated = 0;
  for (const c of commentDb.comments) {
    if (c.isAdmin || c.moderationStatus === 'deleted') continue;
    const card = cardById.get(c.cardId);
    if (!card) continue;
    const resolved = resolveTeamNameForOption({
      optionId: c.teamOptionId,
      slides: card.slides,
      options: card.options,
    });
    if (resolved && resolved !== c.teamName) {
      c.teamName = resolved;
      updated += 1;
    }
  }
  if (updated > 0) {
    await persistImmediately();
  }
  return updated;
}

