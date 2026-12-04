import crypto from 'crypto';
import { getAdminKvSetting, listAdminArticles } from './db.ts';
import {
  appendPollVoteRecord,
  findExistingValidVote,
  findReaderProfile,
  getPollSegmentBreakdownsByPoll,
  getPublicVoteCountsByPoll,
  getPublicVoteCountsForPoll,
  getSuspiciousCountForPoll,
  updateExistingVoteChoice,
} from './readerStore.ts';
import type {
  AdminPollModerationItem,
  CoreCategoryId,
  PollEnginePublicSnapshot,
  PollModerationStatus,
} from './types.ts';

const MAX_VOTES_PER_MINUTE_PER_IP = 30;
const UNDO_WINDOW_MS = 10_000;
const BOT_MIN_ELAPSED_MS = 650;
const BOT_SAME_IP_DISTINCT_DEVICES_LIMIT = 6;

interface PollModerationMeta {
  status: PollModerationStatus;
  closedAt: string | null;
  closedBy: string | null;
  suspiciousReasons: string[];
}

let featuredPollArticleId: string | null = null;
const pollModerationMap = new Map<string, PollModerationMeta>();
// C2: Per-IP rate limit window (max 30 votes / minute per IP)
const ipRateLimitWindow = new Map<string, number[]>();
// `${articleId}:${ip}` -> Map<anonymousId, timestamp> within last 60s
const ipDeviceBurstMap = new Map<string, Map<string, number>>();

function computeExactPercentages(counts: number[]): number[] {
  const total = counts.reduce((sum, n) => sum + Math.max(0, n), 0);
  if (total <= 0) return counts.map(() => 0);

  const exact = counts.map((c) => (Math.max(0, c) / total) * 100);
  const floored = exact.map((v) => Math.floor(v));
  let remainder = 100 - floored.reduce((sum, v) => sum + v, 0);

  const order = exact
    .map((v, idx) => ({ idx, frac: v - floored[idx], count: counts[idx] }))
    .sort((a, b) => b.frac - a.frac || b.count - a.count || a.idx - b.idx);

  for (let i = 0; i < order.length && remainder > 0; i += 1) {
    floored[order[i].idx] += 1;
    remainder -= 1;
  }
  return floored;
}

function getOrCreateMeta(articleId: string): PollModerationMeta {
  let meta = pollModerationMap.get(articleId);
  if (!meta) {
    meta = {
      status: 'active',
      closedAt: null,
      closedBy: null,
      suspiciousReasons: [],
    };
    pollModerationMap.set(articleId, meta);
  }
  return meta;
}

interface UnifiedPollSource {
  articleId: string;
  title: string;
  category: CoreCategoryId;
  sourceName: string;
  question: string;
  isSensitive: boolean;
  options: Array<{ id: string; label: string; emoji?: string; initialVotes: number }>;
}

async function getAllUnifiedPolls(): Promise<UnifiedPollSource[]> {
  const adminArticles = await listAdminArticles();
  const publishedAdmin = adminArticles.filter((a) => a.status === 'published');

  const map = new Map<string, UnifiedPollSource>();

  for (const a of publishedAdmin) {
    const poll = a.poll ?? {
      question: a.isSensitive ? 'Apakah info ini membantu?' : 'Bagaimana pandanganmu soal kabar ini?',
      options: a.isSensitive
        ? [
            { id: 'yes', label: 'Ya', initialVotes: 0 },
            { id: 'no', label: 'Tidak', initialVotes: 0 },
          ]
        : [
            { id: 'opt-a', label: 'Setuju', initialVotes: 0 },
            { id: 'opt-b', label: 'Ragu', initialVotes: 0 },
            { id: 'opt-c', label: 'Tidak', initialVotes: 0 },
          ],
    };
    map.set(a.id, {
      articleId: a.id,
      title: a.title,
      category: a.category,
      sourceName: a.sourceName,
      question: poll.question,
      isSensitive: Boolean(a.isSensitive),
      options: poll.options,
    });
  }

  return Array.from(map.values());
}

function buildOptionCounts(
  source: UnifiedPollSource,
  persistedCounts: Record<string, number>
): Record<string, number> {
  const result: Record<string, number> = {};
  for (const opt of source.options) {
    result[opt.id] = Math.max(0, persistedCounts[opt.id] ?? 0);
  }
  return result;
}

export async function getPublicPollEngineSnapshot(): Promise<PollEnginePublicSnapshot> {
  const sources = await getAllUnifiedPolls();
  const persistedByPoll = getPublicVoteCountsByPoll();
  const pollTallies: Record<string, Record<string, number>> = {};
  const closedPollIds: string[] = [];
  let suspiciousVotesTotal = 0;

  for (const src of sources) {
    pollTallies[src.articleId] = buildOptionCounts(src, persistedByPoll[src.articleId] ?? {});
    const meta = pollModerationMap.get(src.articleId);
    if (meta && meta.status !== 'active') {
      closedPollIds.push(src.articleId);
    }
    suspiciousVotesTotal += getSuspiciousCountForPoll(src.articleId);
  }

  const pollOfDay = await getAdminKvSetting<{ articleId?: string } | null>(
    'poll_of_the_day_v1',
    null
  );
  const pollOfTheDayId =
    pollOfDay?.articleId && sources.some((s) => s.articleId === pollOfDay.articleId)
      ? pollOfDay.articleId
      : null;

  const validFeatured =
    pollOfTheDayId ||
    (featuredPollArticleId && sources.some((s) => s.articleId === featuredPollArticleId)
      ? featuredPollArticleId
      : sources.find((s) => !s.isSensitive && !closedPollIds.includes(s.articleId))?.articleId ?? null);

  return {
    featuredPollArticleId: validFeatured,
    pollOfTheDayId,
    closedPollIds,
    pollTallies,
    pollSegments: getPollSegmentBreakdownsByPoll(30),
    suspiciousVotesTotal,
  };
}

export async function listAdminPollsForModeration(): Promise<{
  polls: AdminPollModerationItem[];
  featuredPollArticleId: string | null;
}> {
  const sources = await getAllUnifiedPolls();
  const persistedByPoll = getPublicVoteCountsByPoll();

  const polls: AdminPollModerationItem[] = sources.map((src) => {
    const counts = buildOptionCounts(src, persistedByPoll[src.articleId] ?? {});
    const meta = getOrCreateMeta(src.articleId);
    const rawCounts = src.options.map((o) => counts[o.id] ?? 0);
    const pcts = computeExactPercentages(rawCounts);
    const totalVotes = rawCounts.reduce((s, n) => s + n, 0);

    return {
      articleId: src.articleId,
      title: src.title,
      category: src.category,
      sourceName: src.sourceName,
      question: src.question,
      isSensitive: src.isSensitive,
      status: meta.status,
      totalVotes,
      suspiciousVotes: getSuspiciousCountForPoll(src.articleId),
      suspiciousReasons: meta.suspiciousReasons.slice(-5),
      isFeatured: featuredPollArticleId === src.articleId,
      options: src.options.map((o, idx) => ({
        id: o.id,
        label: o.label,
        emoji: o.emoji,
        votes: rawCounts[idx],
        pct: pcts[idx],
      })),
      closedAt: meta.closedAt,
      closedBy: meta.closedBy,
    };
  });

  polls.sort((a, b) => Number(b.isFeatured) - Number(a.isFeatured) || b.totalVotes - a.totalVotes);
  return { polls, featuredPollArticleId };
}

export function setAdminPollStatus(params: {
  articleId: string;
  status: PollModerationStatus;
  actorEmail: string;
}): PollModerationMeta {
  const meta = getOrCreateMeta(params.articleId);
  meta.status = params.status;
  if (params.status !== 'active') {
    meta.closedAt = new Date().toISOString();
    meta.closedBy = params.actorEmail;
  } else {
    meta.closedAt = null;
    meta.closedBy = null;
  }
  return meta;
}

export function setAdminFeaturedPoll(articleId: string | null): string | null {
  featuredPollArticleId = articleId && articleId.trim() ? articleId.trim() : null;
  return featuredPollArticleId;
}

export function resetPollModerationMemory(): void {
  featuredPollArticleId = null;
  pollModerationMap.clear();
  ipRateLimitWindow.clear();
  ipDeviceBurstMap.clear();
}

export interface SubmitPollVoteResult {
  ok: boolean;
  statusCode: number;
  accepted: boolean;
  voteId?: string;
  existingChoice?: string;
  flaggedSuspicious?: boolean;
  locked?: boolean;
  undoUsed?: boolean;
  reason?: string;
  counts?: Record<string, number>;
  totalVotes?: number;
}

export async function submitIntegrityPollVote(input: {
  articleId: string;
  optionId: string;
  anonymousId: string;
  userId?: string | null;
  ip: string;
  elapsedSinceViewMs?: number;
  isUndoChange?: boolean;
}): Promise<SubmitPollVoteResult> {
  const sources = await getAllUnifiedPolls();
  const source = sources.find((s) => s.articleId === input.articleId);
  if (!source) {
    return { ok: false, statusCode: 404, accepted: false, reason: 'Poll tidak ditemukan.' };
  }

  const meta = getOrCreateMeta(source.articleId);
  const getCurrentCounts = () =>
    buildOptionCounts(source, getPublicVoteCountsForPoll(source.articleId));
  const countsBefore = getCurrentCounts();
  const totalBefore = Object.values(countsBefore).reduce((s, n) => s + n, 0);

  if (meta.status !== 'active') {
    return {
      ok: false,
      statusCode: 403,
      accepted: false,
      reason:
        meta.status === 'suspended'
          ? 'Polling ini sedang ditangguhkan oleh redaksi.'
          : 'Polling ini telah selesai dan tidak lagi menerima suara baru.',
      counts: countsBefore,
      totalVotes: totalBefore,
    };
  }

  if (!source.options.some((o) => o.id === input.optionId)) {
    return { ok: false, statusCode: 400, accepted: false, reason: 'Opsi polling tidak valid.' };
  }

  const readerProfile = findReaderProfile(input.anonymousId, input.userId);
  const ageRange = readerProfile?.ageRange ?? null;
  const profession = readerProfile?.profession ?? null;
  const effectiveUserId = input.userId ?? readerProfile?.userId ?? null;
  const now = Date.now();

  // C2: 1 vote per anonymous_id (and user_id if signed in) per poll
  const existingVote = findExistingValidVote({
    pollId: source.articleId,
    anonymousId: input.anonymousId,
    userId: effectiveUserId,
  });

  if (existingVote) {
    const existingVotedAt = Date.parse(existingVote.timestamp) || now;
    const withinUndoWindow = now - existingVotedAt <= UNDO_WINDOW_MS;

    if (existingVote.choice === input.optionId) {
      return {
        ok: false,
        statusCode: 409,
        accepted: false,
        voteId: existingVote.vote_id,
        existingChoice: existingVote.choice,
        locked: Boolean(existingVote.undo_used) || !withinUndoWindow,
        undoUsed: Boolean(existingVote.undo_used),
        reason: 'Kamu sudah memilih di polling ini.',
        counts: countsBefore,
        totalVotes: totalBefore,
      };
    }

    // Allow 1x change within 10 seconds as an UPDATE (same vote_id, not a new vote) only on explicit undo
    if (input.isUndoChange === true && !existingVote.undo_used && withinUndoWindow) {
      updateExistingVoteChoice(existingVote.vote_id, input.optionId);
      const updatedCounts = getCurrentCounts();
      return {
        ok: true,
        statusCode: 200,
        accepted: true,
        voteId: existingVote.vote_id,
        existingChoice: input.optionId,
        locked: true,
        undoUsed: true,
        counts: updatedCounts,
        totalVotes: Object.values(updatedCounts).reduce((s, n) => s + n, 0),
      };
    }

    // Reject 2nd vote from the same anonymous_id / user_id
    return {
      ok: false,
      statusCode: 409,
      accepted: false,
      voteId: existingVote.vote_id,
      existingChoice: existingVote.choice,
      locked: true,
      undoUsed: Boolean(existingVote.undo_used),
      reason: '1 suara per perangkat untuk setiap polling. Pilihanmu sudah tercatat.',
      counts: countsBefore,
      totalVotes: totalBefore,
    };
  }

  // C2: Rate limit per IP — max 30 votes per minute per IP.
  // Votes exceeding 30/min are saved with is_suspicious = true and NOT counted in public results.
  const recentIpTimestamps = (ipRateLimitWindow.get(input.ip) ?? []).filter(
    (ts) => now - ts < 60_000
  );
  const ipRateExceeded = recentIpTimestamps.length >= MAX_VOTES_PER_MINUTE_PER_IP;
  recentIpTimestamps.push(now);
  ipRateLimitWindow.set(input.ip, recentIpTimestamps);

  // Bot burst checks (fast submission < 650ms or many distinct anonymous_ids from same IP on same poll)
  const burstKey = `${source.articleId}:${input.ip}`;
  let ipDevices = ipDeviceBurstMap.get(burstKey);
  if (!ipDevices) {
    ipDevices = new Map<string, number>();
    ipDeviceBurstMap.set(burstKey, ipDevices);
  }
  for (const [dev, ts] of ipDevices.entries()) {
    if (now - ts > 60_000) ipDevices.delete(dev);
  }
  ipDevices.set(input.anonymousId, now);

  let suspiciousReason: string | null = null;
  if (ipRateExceeded) {
    suspiciousReason = `Melebihi batas ${MAX_VOTES_PER_MINUTE_PER_IP} vote/menit dari IP sama`;
  } else if (
    typeof input.elapsedSinceViewMs === 'number' &&
    input.elapsedSinceViewMs >= 0 &&
    input.elapsedSinceViewMs < BOT_MIN_ELAPSED_MS &&
    !input.isUndoChange
  ) {
    suspiciousReason = `Vote terlalu cepat (${Math.round(input.elapsedSinceViewMs)}ms)`;
  } else if (ipDevices.size >= BOT_SAME_IP_DISTINCT_DEVICES_LIMIT) {
    suspiciousReason = `Lonjakan ${ipDevices.size} perangkat dari IP sama dalam 1 menit`;
  }

  const voteId = `vote_${crypto.randomUUID()}`;

  if (suspiciousReason) {
    meta.suspiciousReasons = [...meta.suspiciousReasons, suspiciousReason].slice(-10);
    // Record with is_suspicious = true for audit/CSV export, excluded from public results!
    appendPollVoteRecord({
      vote_id: voteId,
      anonymous_id: input.anonymousId,
      user_id: effectiveUserId,
      poll_id: source.articleId,
      choice: input.optionId,
      age_range: ageRange,
      profession,
      timestamp: new Date(now).toISOString(),
      is_suspicious: true,
    });
    return {
      ok: true,
      statusCode: 202,
      accepted: false,
      voteId,
      flaggedSuspicious: true,
      reason: 'Suara terdeteksi melebihi batas wajar dan ditandai agar hasil publik tetap akurat.',
      counts: countsBefore,
      totalVotes: totalBefore,
    };
  }

  // Record valid vote with exact C2 schema
  appendPollVoteRecord({
    vote_id: voteId,
    anonymous_id: input.anonymousId,
    user_id: effectiveUserId,
    poll_id: source.articleId,
    choice: input.optionId,
    age_range: ageRange,
    profession,
    timestamp: new Date(now).toISOString(),
    is_suspicious: false,
    undo_used: false,
  });

  const nextCounts = getCurrentCounts();
  return {
    ok: true,
    statusCode: 200,
    accepted: true,
    voteId,
    existingChoice: input.optionId,
    locked: false,
    undoUsed: false,
    counts: nextCounts,
    totalVotes: Object.values(nextCounts).reduce((s, n) => s + n, 0),
  };
}
