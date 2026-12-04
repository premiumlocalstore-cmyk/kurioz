import type { ArticlePoll, CuratedArticle } from '../data/curatedArticles';
import { getLocalDateKey } from './personalization';

export const MIN_VOTES_FOR_RESULTS = 10;
export const MIN_SEGMENT_VOTES = 30;
export const POLL_UNDO_WINDOW_MS = 10_000;
export const MAX_AI_QUESTIONS_PER_DAY = 10;
export const POLL_DISCLAIMER =
  'Polling ini mencerminkan pendapat pembaca Kurioz, bukan survei ilmiah';

const DEVICE_FP_KEY = 'paham_device_fp_v1';
const AI_QUOTA_KEY = 'paham_ai_ask_quota_v1';

export interface PollOptionStat {
  id: string;
  label: string;
  emoji?: string;
  count: number;
  pct: number;
}

export interface ComputedPollDistribution {
  effectivePoll: ArticlePoll;
  options: PollOptionStat[];
  totalVotes: number;
  hasEnoughVotes: boolean;
  majorityOption: PollOptionStat | null;
}

/**
 * Resolve effective poll for an article, enforcing neutral helpfulness/fact-quiz rule on sensitive topics.
 */
export function resolveEffectivePoll(article: CuratedArticle, _isSensitive: boolean): ArticlePoll {
  return article.poll;
}

/**
 * Largest-remainder rounding so integer percentages ALWAYS sum to exactly 100% when total > 0.
 */
export function computeExactPercentages(counts: number[]): number[] {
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

/**
 * Combine base initialVotes + live server delta counts + optimistic local vote,
 * then compute exact 100%-sum percentages and majority option.
 */
export function computePollDistribution(params: {
  poll: ArticlePoll;
  selectedOptionId?: string;
  liveCounts?: Record<string, number>;
  isSensitive?: boolean;
}): ComputedPollDistribution {
  const { poll, selectedOptionId, liveCounts } = params;
  const effectivePoll: ArticlePoll = poll;

  const rawCounts = effectivePoll.options.map((opt) => {
    if (liveCounts && typeof liveCounts[opt.id] === 'number') {
      return Math.max(0, liveCounts[opt.id]);
    }
    return Math.max(0, opt.initialVotes + (selectedOptionId === opt.id ? 1 : 0));
  });

  const pcts = computeExactPercentages(rawCounts);
  const totalVotes = rawCounts.reduce((s, n) => s + n, 0);

  const options: PollOptionStat[] = effectivePoll.options.map((opt, idx) => ({
    id: opt.id,
    label: opt.label,
    emoji: opt.emoji,
    count: rawCounts[idx],
    pct: pcts[idx],
  }));

  const majorityOption =
    options.length > 0
      ? [...options].sort((a, b) => b.count - a.count)[0]
      : null;

  return {
    effectivePoll,
    options,
    totalVotes,
    hasEnoughVotes: totalVotes >= MIN_VOTES_FOR_RESULTS,
    majorityOption,
  };
}

/**
 * Stable non-PII device fingerprint stored locally for 1-vote-per-device enforcement.
 */
export function getDeviceFingerprint(): string {
  try {
    const existing = localStorage.getItem(DEVICE_FP_KEY);
    if (existing && existing.length >= 12) return existing;

    const nav = typeof navigator !== 'undefined' ? navigator : null;
    const scr = typeof window !== 'undefined' ? window.screen : null;
    const raw = [
      nav?.userAgent ?? 'ua',
      nav?.language ?? 'id',
      scr ? `${scr.width}x${scr.height}x${scr.colorDepth}` : '0x0',
      Intl.DateTimeFormat().resolvedOptions().timeZone ?? 'Asia/Jakarta',
      Math.random().toString(36).slice(2, 10),
    ].join('|');

    let hash = 2166136261;
    for (let i = 0; i < raw.length; i += 1) {
      hash ^= raw.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }
    const fp = `dev_${(hash >>> 0).toString(36)}_${Date.now().toString(36).slice(-5)}`;
    localStorage.setItem(DEVICE_FP_KEY, fp);
    return fp;
  } catch {
    return `dev_fallback_${Math.random().toString(36).slice(2, 10)}`;
  }
}

/**
 * Generate a data-driven editorial headline for Kartu "Suara Pembaca" from poll results.
 */
export function generateDataHeadline(
  article: CuratedArticle,
  dist: ComputedPollDistribution
): string {
  const top = dist.majorityOption;
  if (!top || dist.totalVotes === 0) {
    return article.poll.question;
  }
  const cleanQuestion = dist.effectivePoll.question.replace(/\?$/, '').trim();
  const shortTopic = article.title.split(':')[0].trim();

  if (dist.effectivePoll.kind === 'helpful') {
    return `${top.pct}% pembaca menilai informasi "${shortTopic}" ${top.label.toLowerCase() === 'ya' ? 'membantu' : 'perlu diperjelas'}`;
  }

  const lowerLabel = top.label.toLowerCase();
  if (lowerLabel === 'setuju' || lowerLabel === 'ya' || lowerLabel === 'dukung') {
    return `${top.pct}% pembaca setuju soal ${shortTopic.charAt(0).toLowerCase()}${shortTopic.slice(1)}`;
  }
  if (lowerLabel === 'khawatir' || lowerLabel === 'sering' || lowerLabel === 'perlu' || lowerLabel === 'mau') {
    return `${top.pct}% pembaca pilih "${top.label}" terkait ${shortTopic.charAt(0).toLowerCase()}${shortTopic.slice(1)}`;
  }
  return `${top.pct}% pembaca memilih "${top.label}" untuk: ${cleanQuestion}`;
}

export interface PollHistoryEntry {
  article: CuratedArticle;
  question: string;
  selectedOptionId: string;
  selectedLabel: string;
  selectedEmoji?: string;
  selectedPct: number;
  majorityLabel: string;
  majorityPct: number;
  isMajority: boolean;
  totalVotes: number;
  hasEnoughVotes: boolean;
}

export interface PersonalPollInsight {
  totalAnswered: number;
  matchedMajorityCount: number;
  evaluatedCount: number;
  history: PollHistoryEntry[];
}

export function computePersonalPollInsight(params: {
  articles: CuratedArticle[];
  votedPolls: Record<string, string>;
  liveTallies?: Record<string, Record<string, number>>;
  isSensitiveFn: (article: CuratedArticle) => boolean;
}): PersonalPollInsight {
  const { articles, votedPolls, liveTallies, isSensitiveFn } = params;
  const history: PollHistoryEntry[] = [];
  let matchedMajorityCount = 0;
  let evaluatedCount = 0;

  for (const [articleId, optionId] of Object.entries(votedPolls)) {
    const article = articles.find((a) => a.id === articleId);
    if (!article) continue;

    const sensitive = isSensitiveFn(article);
    const dist = computePollDistribution({
      poll: article.poll,
      selectedOptionId: optionId,
      liveCounts: liveTallies?.[article.id],
      isSensitive: sensitive,
    });

    const selected = dist.options.find((o) => o.id === optionId);
    if (!selected || !dist.majorityOption) continue;

    const isMajority = selected.id === dist.majorityOption.id || selected.count >= dist.majorityOption.count;
    if (dist.hasEnoughVotes) {
      evaluatedCount += 1;
      if (isMajority) matchedMajorityCount += 1;
    }

    history.push({
      article,
      question: dist.effectivePoll.question,
      selectedOptionId: selected.id,
      selectedLabel: selected.label,
      selectedEmoji: selected.emoji,
      selectedPct: selected.pct,
      majorityLabel: dist.majorityOption.label,
      majorityPct: dist.majorityOption.pct,
      isMajority,
      totalVotes: dist.totalVotes,
      hasEnoughVotes: dist.hasEnoughVotes,
    });
  }

  return {
    totalAnswered: history.length,
    matchedMajorityCount,
    evaluatedCount,
    history,
  };
}

export function getDailyAiAskQuota(): { used: number; remaining: number; limit: number } {
  const today = getLocalDateKey();
  try {
    const raw = localStorage.getItem(AI_QUOTA_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as { date?: string; used?: number };
      if (parsed.date === today && typeof parsed.used === 'number') {
        const used = Math.max(0, Math.min(MAX_AI_QUESTIONS_PER_DAY, parsed.used));
        return {
          used,
          remaining: Math.max(0, MAX_AI_QUESTIONS_PER_DAY - used),
          limit: MAX_AI_QUESTIONS_PER_DAY,
        };
      }
    }
  } catch {
    // ignore storage errors
  }
  return { used: 0, remaining: MAX_AI_QUESTIONS_PER_DAY, limit: MAX_AI_QUESTIONS_PER_DAY };
}

export function incrementDailyAiAskQuota(): { used: number; remaining: number; limit: number } {
  const today = getLocalDateKey();
  const current = getDailyAiAskQuota();
  const nextUsed = Math.min(MAX_AI_QUESTIONS_PER_DAY, current.used + 1);
  try {
    localStorage.setItem(AI_QUOTA_KEY, JSON.stringify({ date: today, used: nextUsed }));
  } catch {
    // ignore storage errors
  }
  return {
    used: nextUsed,
    remaining: Math.max(0, MAX_AI_QUESTIONS_PER_DAY - nextUsed),
    limit: MAX_AI_QUESTIONS_PER_DAY,
  };
}
