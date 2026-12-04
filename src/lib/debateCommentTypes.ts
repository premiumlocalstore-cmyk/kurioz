/**
 * Shared types, canonical team badge colors, and safe helpers for
 * Kurioz Debate Comments ("Komentar dengan Badge Tim").
 *
 * Zero browser-only imports so both Vite frontend and Node 22 ESM
 * server (`server.ts`) can import this module directly with `.ts` extension.
 */

import {
  isTeamSlideType,
  toSentenceCaseSlideLabel,
  type DebateCarouselSlide,
  type DebatePollOption,
} from './pollDebateTypes.ts';
import type { MembershipLevelId } from './pointsSystem.ts';

export type CommentModerationStatus =
  | 'approved'
  | 'pending_review'
  | 'hidden_reported'
  | 'deleted';

export type CommentReportReason = 'Kasar' | 'SARA' | 'Spam' | 'Lainnya';

export const COMMENT_REPORT_REASONS: CommentReportReason[] = [
  'Kasar',
  'SARA',
  'Spam',
  'Lainnya',
];

export type CommentSortMode = 'newest' | 'most_liked';

export type CommentAnalyticsEventName =
  | 'comment_sheet_opened'
  | 'comment_posted'
  | 'comment_liked'
  | 'comment_reported';

export const COMMENT_MAX_LENGTH = 280;
export const COMMENT_DAILY_LIMIT_PER_CARD = 5;
export const COMMENT_COOLDOWN_SECONDS = 30;
export const COMMENT_AUTO_HIDE_REPORT_THRESHOLD = 3;

export const COMMENT_COMMUNITY_RULES = [
  'Santai & saling menghargai',
  'Serang idenya, bukan orangnya',
  'Tanpa SARA, kata kasar, nomor HP, atau link',
] as const;

export interface TeamColorPalette {
  optionId: 'A' | 'B' | 'C' | 'D';
  /** Dark-surface slide label text color in DebateCarousel */
  carouselLabelText: string;
  /** Dark-surface slide bullet dot color in DebateCarousel */
  carouselBulletDot: string;
  /** Small summary dot color */
  dotBg: string;
  /** Comment badge classes (light + dark mode, high contrast >= 4.5:1) */
  badgeClass: string;
}

const TEAM_PALETTES: Record<'A' | 'B' | 'C' | 'D', TeamColorPalette> = {
  A: {
    optionId: 'A',
    carouselLabelText: 'text-[#FFC83B]',
    carouselBulletDot: 'bg-[#FFC83B]',
    dotBg: 'bg-[#E5A000] dark:bg-[#FFC83B]',
    badgeClass:
      'bg-[#FFF3CC] text-[#7A4B00] border-[#F2C94C]/70 dark:bg-[#FFC83B]/20 dark:text-[#FFD970] dark:border-[#FFC83B]/40',
  },
  B: {
    optionId: 'B',
    carouselLabelText: 'text-[#D6C7FF]',
    carouselBulletDot: 'bg-[#D6C7FF]',
    dotBg: 'bg-[#6D4CC9] dark:bg-[#D6C7FF]',
    badgeClass:
      'bg-[#EFE9FF] text-[#4C2FA0] border-[#C8B6FF]/80 dark:bg-[#C8B6FF]/20 dark:text-[#DFD4FF] dark:border-[#C8B6FF]/40',
  },
  C: {
    optionId: 'C',
    carouselLabelText: 'text-[#9DF0DE]',
    carouselBulletDot: 'bg-[#9DF0DE]',
    dotBg: 'bg-[#127A6B] dark:bg-[#9DF0DE]',
    badgeClass:
      'bg-[#E2FAF4] text-[#0E5A4F] border-[#8ADEC9]/80 dark:bg-[#9DF0DE]/20 dark:text-[#A9F4E4] dark:border-[#9DF0DE]/40',
  },
  D: {
    optionId: 'D',
    carouselLabelText: 'text-[#FCD7AA]',
    carouselBulletDot: 'bg-[#FCD7AA]',
    dotBg: 'bg-[#C45E14] dark:bg-[#FCD7AA]',
    badgeClass:
      'bg-[#FFEFDC] text-[#8A3D08] border-[#F5BC7E]/80 dark:bg-[#FCD7AA]/20 dark:text-[#FDE0BC] dark:border-[#FCD7AA]/40',
  },
};

/**
 * Canonical team color lookup keyed strictly by option ID ('A' | 'B' | 'C' | 'D').
 * Guarantees Team A always keeps color A and Team B always keeps color B
 * across both DebateCarousel slides and comment badges even when options are shuffled.
 */
export function getTeamColorPalette(optionId?: string | null): TeamColorPalette {
  const key = String(optionId || 'A').trim().toUpperCase();
  if (key === 'B') return TEAM_PALETTES.B;
  if (key === 'C') return TEAM_PALETTES.C;
  if (key === 'D') return TEAM_PALETTES.D;
  return TEAM_PALETTES.A;
}

/**
 * Resolves the exact team badge name from a card's slides (e.g., "Tim Tebal", "Tim Kriuk").
 */
export function resolveTeamNameForOption(params: {
  optionId: string;
  slides?: DebateCarouselSlide[];
  options?: DebatePollOption[];
}): string {
  const targetId = params.optionId.trim().toUpperCase();
  const slides = Array.isArray(params.slides) ? params.slides : [];
  const options = Array.isArray(params.options) ? params.options : [];

  // 1. Explicit linkedOptionIds match on team slides
  for (const slide of slides) {
    if (!isTeamSlideType(slide.type)) continue;
    const linked = (slide.linkedOptionIds || []).map((id) => id.trim().toUpperCase());
    if (linked.includes(targetId)) {
      const name = toSentenceCaseSlideLabel(slide.campName || slide.label || '', slide.type);
      if (name) return name;
    }
  }

  // 2. Match by option index against ordered team slides
  const optIdx = options.findIndex((o) => o.id.trim().toUpperCase() === targetId);
  const teamSlides = slides.filter((s) => isTeamSlideType(s.type));
  if (optIdx >= 0 && teamSlides[optIdx]) {
    const s = teamSlides[optIdx];
    const name = toSentenceCaseSlideLabel(s.campName || s.label || '', s.type);
    if (name) return name;
  }

  // 3. Fallback to option label
  const opt = options.find((o) => o.id.trim().toUpperCase() === targetId);
  if (opt?.label?.trim()) {
    return opt.label.trim();
  }
  return `Tim ${targetId}`;
}

/**
 * Extracts ONLY the first name from Google displayName.
 * NEVER returns an email address or anything containing '@'.
 */
export function extractFirstNameOnly(displayName?: string | null): string {
  const raw = String(displayName || '').trim();
  if (!raw || raw.includes('@')) return 'Pembaca';
  const cleaned = raw.replace(/[^\p{L}\p{N}\s'-]/gu, ' ').trim();
  const first = cleaned.split(/\s+/).filter(Boolean)[0] || '';
  if (!first || first.includes('@')) return 'Pembaca';
  return first.slice(0, 24);
}

export function sanitizeCommentNickname(raw: string): string {
  const stripped = String(raw || '')
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/<[^>]*>/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!stripped || stripped.includes('@')) return '';
  return stripped.slice(0, 24);
}

/**
 * Formats relative timestamps in Indonesian ("Baru saja", "5 mnt lalu", "2 jam lalu", "3 hari lalu").
 */
export function formatCommentRelativeTimeId(isoDate: string, nowMs = Date.now()): string {
  const ts = Date.parse(isoDate);
  if (!Number.isFinite(ts)) return 'Baru saja';
  const diffSec = Math.max(0, Math.floor((nowMs - ts) / 1000));
  if (diffSec < 60) return 'Baru saja';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin} mnt lalu`;
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) return `${diffHours} jam lalu`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 30) return `${diffDays} hari lalu`;
  const diffMonths = Math.floor(diffDays / 30);
  return `${diffMonths} bln lalu`;
}

export interface CommentReportRecord {
  userId: string;
  reason: CommentReportReason;
  createdAt: string;
}

export interface DebateCommentRecord {
  id: string;
  cardId: string;
  parentId: string | null;
  userId: string;
  authorName: string; // Nickname only — NEVER email
  isAdmin: boolean;
  teamOptionId: string; // 'A' | 'B' | 'C' | 'D' (locked at comment creation time)
  teamName: string; // Locked team badge label at comment creation time
  body: string;
  createdAt: string;
  moderationStatus: CommentModerationStatus;
  autoFlagReasons: string[];
  likes: string[]; // Array of userIds
  reports: CommentReportRecord[];
}

export interface PublicDebateComment {
  id: string;
  cardId: string;
  parentId: string | null;
  authorName: string;
  authorLevel?: MembershipLevelId | null;
  isAdmin: boolean;
  isOwn: boolean;
  teamOptionId: string;
  teamName: string;
  body: string;
  createdAt: string;
  likesCount: number;
  likedByMe: boolean;
  reportedByMe: boolean;
  pendingReview: boolean; // true only when author views their own held comment
  replies: PublicDebateComment[];
}

export interface CommentTeamSummaryItem {
  optionId: string;
  teamName: string;
  count: number;
}

export interface CommentViewerState {
  isLoggedIn: boolean;
  nickname: string;
  rulesAccepted: boolean;
  isBanned: boolean;
  remainingTodayOnCard: number;
  cooldownSecondsLeft: number;
}

export interface CommentSheetPayload {
  cardId: string;
  cardTitle: string;
  totalApprovedCount: number;
  teamSummary: CommentTeamSummaryItem[];
  userTeam: { optionId: string; teamName: string } | null;
  viewer: CommentViewerState;
  comments: PublicDebateComment[];
}

export interface AdminModerationCommentItem {
  id: string;
  cardId: string;
  cardTitle: string;
  parentId: string | null;
  userId: string;
  authorName: string;
  isAdmin: boolean;
  teamOptionId: string;
  teamName: string;
  body: string;
  createdAt: string;
  moderationStatus: CommentModerationStatus;
  autoFlagReasons: string[];
  likesCount: number;
  reports: CommentReportRecord[];
  userIsBanned: boolean;
}

export interface AdminBannedCommentUser {
  userId: string;
  nickname: string;
  bannedAt: string | null;
  bannedReason: string | null;
  commentCount: number;
}

export interface AdminCommentAnalyticsSummary {
  totalPublishedCommentableCards: number;
  totalUniqueVoters: number;
  uniqueVotersOpenedComments: number;
  uniqueVotersCommented: number;
  pctVotersOpenedComments: number;
  pctVotersCommented: number;
  totalApprovedComments: number;
  avgCommentsPerCard: number;
  events: {
    comment_sheet_opened: number;
    comment_posted: number;
    comment_liked: number;
    comment_reported: number;
  };
}

export interface AdminCommentsOverviewResponse {
  dailySummary: {
    dateKeyWib: string;
    newCommentsToday: number;
    heldCommentsToday: number;
    reportedCommentsToday: number;
    totalPendingQueue: number;
  };
  analytics: AdminCommentAnalyticsSummary;
  moderationQueue: AdminModerationCommentItem[];
  recentApproved: AdminModerationCommentItem[];
  bannedUsers: AdminBannedCommentUser[];
}
