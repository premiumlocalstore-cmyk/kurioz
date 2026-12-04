export const NEWS_CATEGORIES = [
  'World',
  'Technology',
  'Science',
  'Economy',
  'Health',
  'Climate',
] as const;

export type NewsCategory = (typeof NEWS_CATEGORIES)[number];

export interface ArticleItem {
  id: number;
  slug: string;
  title: string;
  deck: string;
  body: string;
  aiSummary: string;
  aiTakeaways: string[];
  aiWhyItMatters: string;
  readingLevel: string;
  category: string;
  authorName: string;
  authorRole: string;
  imageUrl: string | null;
  imageCaption: string | null;
  readMinutes: number;
  isBreaking: boolean;
  isFeatured: boolean;
  votesCount: number;
  commentsCount: number;
  publishedAt: string;
  hasVoted?: boolean;
  hasBookmarked?: boolean;
  hasRead?: boolean;
}

export interface CommentItem {
  id: number;
  articleId: number;
  userUid: string;
  authorName: string;
  authorPhoto: string | null;
  content: string;
  createdAt: string;
}

export interface BreakingAlertItem {
  id: number;
  articleId: number | null;
  headline: string;
  summary: string;
  category: string;
  createdAt: string;
}

export interface EarnedBadge {
  badgeKey: string;
  earnedAt: string;
}

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  photoUrl: string | null;
  preferredCategories: string[];
  breakingAlertsEnabled: boolean;
  currentStreak: number;
  longestStreak: number;
  lastReadDate: string | null;
  articlesReadCount: number;
  commentsCount: number;
  votesCount: number;
  bookmarksCount: number;
  badges: EarnedBadge[];
}

export interface BadgeCatalogItem {
  key: string;
  name: string;
  description: string;
  target: number;
  metric: 'articlesReadCount' | 'currentStreak' | 'commentsCount' | 'bookmarksCount' | 'votesCount' | 'special';
}

export const BADGE_CATALOG: BadgeCatalogItem[] = [
  {
    key: 'first_read',
    name: 'First Briefing',
    description: 'Finished reading your first plain-language story.',
    target: 1,
    metric: 'articlesReadCount',
  },
  {
    key: 'curious_mind',
    name: 'Curious Reader',
    description: 'Completed 5 full briefings across the portal.',
    target: 5,
    metric: 'articlesReadCount',
  },
  {
    key: 'streak_3',
    name: '3-Day Habit',
    description: 'Kept a daily news reading streak for 3 consecutive days.',
    target: 3,
    metric: 'currentStreak',
  },
  {
    key: 'streak_7',
    name: 'Weekly Regular',
    description: 'Read clear-language reporting 7 days in a row.',
    target: 7,
    metric: 'currentStreak',
  },
  {
    key: 'civic_voice',
    name: 'Civic Voice',
    description: 'Contributed your first thoughtful comment to a story.',
    target: 1,
    metric: 'commentsCount',
  },
  {
    key: 'fact_curator',
    name: 'Fact Curator',
    description: 'Saved 3 or more stories to your reading archive.',
    target: 3,
    metric: 'bookmarksCount',
  },
  {
    key: 'signal_booster',
    name: 'Signal Booster',
    description: 'Upvoted 3 stories to surface clear reporting.',
    target: 3,
    metric: 'votesCount',
  },
  {
    key: 'breaking_responder',
    name: 'Breaking Responder',
    description: 'Read a live breaking alert briefing.',
    target: 1,
    metric: 'special',
  },
];

export interface RealtimeEvent {
  type:
    | 'connected'
    | 'article:published'
    | 'article:voted'
    | 'comment:created'
    | 'comment:deleted'
    | 'alert:breaking'
    | 'presence:count';
  payload: Record<string, unknown>;
}
