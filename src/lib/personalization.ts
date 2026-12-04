import {
  CORE_CATEGORIES,
  ONBOARDING_TOPICS,
  type CoreCategory,
  type CuratedArticle,
} from '../data/curatedArticles';
import {
  DAILY_POINTS_CAP,
  getLevelInfo,
  type AgeRangeOption,
  type ConsentLogEntry,
  type MembershipLevelId,
  type PointsHistoryEntry,
  type ProfessionOption,
} from './pointsSystem';

export type FeedBucket = 'minat' | 'terkait' | 'discovery';

export interface SignalLogEntry {
  id: string;
  category: CoreCategory;
  actionLabel: string;
  delta: number;
  timestamp: string;
}

export interface ReadingStreakState {
  currentStreak: number;
  longestStreak: number;
  lastActiveDate: string | null; // YYYY-MM-DD (local date)
  activeDates: string[]; // unique YYYY-MM-DD dates with activity
}

export interface StreakMilestone {
  days: number;
  title: string;
  rewardHint: string;
}

export const STREAK_MILESTONES: StreakMilestone[] = [
  { days: 3, title: 'Pembaca Awal', rewardHint: 'Kebiasaan 3 hari mulai terbentuk' },
  { days: 7, title: 'Rutin Mingguan', rewardHint: 'Satu minggu penuh tetap update' },
  { days: 14, title: 'Kebiasaan Kuat', rewardHint: 'Dua minggu konsisten membaca' },
  { days: 30, title: 'Pembaca Setia', rewardHint: 'Satu bulan penuh literasi harian' },
];

export type ArticleFontSize = 'sm' | 'md' | 'lg';

export interface VotedPollMeta {
  optionId: string;
  votedAt: number;
  undoUsed: boolean;
  locked: boolean;
  votedMajorityOptionId?: string | null;
  votedMajorityPct?: number | null;
  votedTotalVotes?: number;
}

export interface UserPersonalizationState {
  onboardingComplete: boolean;
  selectedTopicIds: string[];
  scores: Record<CoreCategory, number>;
  likedIds: string[];
  savedIds: string[];
  sharedIds: string[];
  readIds: string[];
  completedReadIds: string[];
  dismissedIds: string[];
  votedPolls: Record<string, string>; // articleId -> optionId
  votedPollMeta: Record<string, VotedPollMeta>; // articleId -> timestamp & 10s undo lock meta
  answeredQuizzes: Record<string, number>; // articleId -> selected option index
  streak: ReadingStreakState;
  dailyGoal: number; // 2, 3, or 5 debates/day
  todayReadDate: string | null; // YYYY-MM-DD (WIB)
  todayReadIds: string[]; // debate IDs completed today (WIB)
  dailyCardCompleteDate?: string | null; // server-synced YYYY-MM-DD (WIB)
  dailyCardCompleteCount?: number;
  dailyCompletedCardIds?: string[];
  completedStoriesDate: string | null;
  pollNotificationsEnabled: boolean;
  autoAdvanceAfterVote: boolean;
  lastPollNotificationDate: string | null;
  dataSaverMode: boolean;
  fontSizeStep: ArticleFontSize;
  lastFeedArticleId: string | null;
  dismissedLoginPrompt: boolean;
  accountEmail: string | null;
  accountUid: string | null;
  accountDisplayName: string | null;
  accountPhotoUrl: string | null;
  // C3 & D9 & Bagian 5: Kartu Kenalan (Usia, Provinsi, Kesibukan, Jenis Kelamin) + Consent Log
  ageRange: AgeRangeOption | null;
  ageAnsweredAt: number | null;
  province?: string | null;
  provinceAnsweredAt?: number | null;
  provinceBonusClaimed?: boolean;
  profession: ProfessionOption | null;
  professionAnsweredAt: number | null;
  professionBonusClaimed: boolean;
  professionDismissCount: number;
  professionLastDismissedAt: number | null;
  gender?: string | null;
  genderAnsweredAt?: number | null;
  genderBonusClaimed?: boolean;
  kenalanConsentAccepted?: boolean;
  kenalanLastPromptAt?: number | null;
  categoryVoteCounts?: Record<string, number>;
  consentLog: ConsentLogEntry[];
  kenalanBonusClaimed: boolean;
  signupBonusClaimed: boolean;
  kenalanDismissCount: number;
  kenalanLastDismissedAt: number | null;
  resultsSeenCount?: number;
  serverVoteCount?: number | null;
  // C4 & Sistem Poin & Membership Kurioz
  points: number;
  lifetimePoints: number;
  dailyPointsDate: string;
  dailyPointsEarned: number;
  pointsHistory: PointsHistoryEntry[];
  rewardedReadArticleIds: string[];
  streakShields: number;
  ownedBadges: string[];
  equippedBadgeId: string | null;
  ownedAccessories: string[];
  equippedAccessoryId: string | null;
  ownedThemes: string[];
  equippedThemeId: string | null;
  panelKuriozOptIn: boolean;
  panelKuriozConsentedAt: string | null;
  pollOfDayStreakDates: string[];
  lastSeenLevelId: MembershipLevelId;
  readSecondsByCategory: Record<CoreCategory, number>;
  signalLogs: SignalLogEntry[];
}

export interface RankedFeedItem {
  article: CuratedArticle;
  bucket: FeedBucket;
  reasonText: string;
  computedScore: number;
  isCrossTopicPopular?: boolean;
}

// Keterkaitan antar kategori (untuk slot 20% "Topik terkait" dan Berita Terkait di Jelajah)
export const RELATED_CATEGORY_MAP: Record<CoreCategory, CoreCategory[]> = {
  Teknologi: ['Sains', 'Keuangan'],
  Keuangan: ['Gaya Hidup', 'Teknologi'],
  Kesehatan: ['Gaya Hidup', 'Sains'],
  Sains: ['Teknologi', 'Kesehatan'],
  'Gaya Hidup': ['Kesehatan', 'Keuangan'],
};

export const SIGNAL_WEIGHTS = {
  onboarding: 10,
  relatedOnboarding: 3,
  readOpen: 4,
  readTenSeconds: 1,
  like: 3,
  vote: 3,
  save: 5,
  share: 4,
  lessInterested: -8,
} as const;

const WIB_OFFSET_MS = 7 * 60 * 60 * 1000;

/**
 * Returns YYYY-MM-DD in WIB (UTC+7, Asia/Jakarta) so client Target Hari Ini,
 * streak, and daily points are 100% consistent with server WIB calculations.
 */
export function getWibDateKeyClient(date: Date = new Date()): string {
  const wib = new Date(date.getTime() + WIB_OFFSET_MS);
  const year = wib.getUTCFullYear();
  const month = String(wib.getUTCMonth() + 1).padStart(2, '0');
  const day = String(wib.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getLocalDateKey(date: Date = new Date()): string {
  return getWibDateKeyClient(date);
}

export function shiftDateKey(dateKey: string, deltaDays: number): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  if (!y || !m || !d) return dateKey;
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
  const year = dt.getUTCFullYear();
  const month = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const day = String(dt.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function createInitialStreak(): ReadingStreakState {
  return {
    currentStreak: 0,
    longestStreak: 0,
    lastActiveDate: null,
    activeDates: [],
  };
}

export function getEffectiveStreak(
  streak: ReadingStreakState,
  streakShields: number = 0
): number {
  if (!streak.lastActiveDate || streak.currentStreak <= 0) return 0;
  const today = getLocalDateKey();
  const yesterday = shiftDateKey(today, -1);
  if (streak.lastActiveDate === today || streak.lastActiveDate === yesterday) {
    return streak.currentStreak;
  }
  // Pelindung streak melindungi 1 hari bolong (lastActiveDate === 2 hari lalu)
  const twoDaysAgo = shiftDateKey(today, -2);
  if (streakShields > 0 && streak.lastActiveDate === twoDaysAgo) {
    return streak.currentStreak;
  }
  return 0;
}

export function recordDailyActivity(
  state: UserPersonalizationState,
  targetDateKey: string = getLocalDateKey()
): {
  nextState: UserPersonalizationState;
  streakIncremented: boolean;
  shieldConsumed: boolean;
} {
  const prevStreak = state.streak ?? createInitialStreak();
  const yesterday = shiftDateKey(targetDateKey, -1);
  const twoDaysAgo = shiftDateKey(targetDateKey, -2);

  if (prevStreak.lastActiveDate === targetDateKey) {
    const activeDates = prevStreak.activeDates.includes(targetDateKey)
      ? prevStreak.activeDates
      : [...prevStreak.activeDates, targetDateKey].slice(-60);
    return {
      nextState: {
        ...state,
        streak: {
          ...prevStreak,
          currentStreak: Math.max(1, prevStreak.currentStreak),
          longestStreak: Math.max(1, prevStreak.longestStreak),
          activeDates,
        },
      },
      streakIncremented: false,
      shieldConsumed: false,
    };
  }

  let nextCurrent = 1;
  let shieldConsumed = false;
  if (prevStreak.lastActiveDate === yesterday) {
    nextCurrent = prevStreak.currentStreak + 1;
  } else if (prevStreak.lastActiveDate === twoDaysAgo && (state.streakShields ?? 0) > 0) {
    nextCurrent = prevStreak.currentStreak + 1;
    shieldConsumed = true;
  }

  const nextLongest = Math.max(prevStreak.longestStreak, nextCurrent);
  const activeDates = prevStreak.activeDates.includes(targetDateKey)
    ? prevStreak.activeDates
    : [...prevStreak.activeDates, targetDateKey].slice(-60);

  return {
    nextState: {
      ...state,
      streakShields: shieldConsumed
        ? Math.max(0, (state.streakShields ?? 0) - 1)
        : (state.streakShields ?? 0),
      streak: {
        currentStreak: nextCurrent,
        longestStreak: nextLongest,
        lastActiveDate: targetDateKey,
        activeDates,
      },
    },
    streakIncremented: true,
    shieldConsumed,
  };
}

export function awardLocalPoints(
  state: UserPersonalizationState,
  input: {
    amount: number;
    reason: string;
    kind: PointsHistoryEntry['kind'];
    bypassDailyCap?: boolean;
  }
): { nextState: UserPersonalizationState; awarded: number } {
  if (!Number.isFinite(input.amount) || input.amount <= 0) {
    return { nextState: state, awarded: 0 };
  }
  const today = getLocalDateKey();
  const prevDaily = state.dailyPointsDate === today ? state.dailyPointsEarned : 0;

  let awarded = Math.round(input.amount);
  let nextDaily = prevDaily;

  if (!input.bypassDailyCap) {
    const remaining = Math.max(0, DAILY_POINTS_CAP - prevDaily);
    awarded = Math.min(awarded, remaining);
    if (awarded <= 0) {
      return {
        nextState: {
          ...state,
          dailyPointsDate: today,
          dailyPointsEarned: prevDaily,
        },
        awarded: 0,
      };
    }
    nextDaily = prevDaily + awarded;
  }

  const entry: PointsHistoryEntry = {
    id: `pts-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    delta: awarded,
    reason: input.reason,
    kind: input.kind,
    timestamp: new Date().toISOString(),
    bypassedDailyCap: Boolean(input.bypassDailyCap),
  };

  const nextPoints = (state.points ?? 0) + awarded;
  const nextLifetime = Math.max(state.lifetimePoints ?? 0, state.points ?? 0) + awarded;

  return {
    nextState: {
      ...state,
      points: nextPoints,
      lifetimePoints: nextLifetime,
      dailyPointsDate: today,
      dailyPointsEarned: nextDaily,
      pointsHistory: [entry, ...(state.pointsHistory ?? [])].slice(0, 80),
    },
    awarded,
  };
}

/**
 * Simulasi +1 hari berturut-turut untuk mencoba tampilan streak & progress bar milestone
 */
export function simulateNextDayStreak(state: UserPersonalizationState): UserPersonalizationState {
  const prev = state.streak ?? createInitialStreak();
  const today = getLocalDateKey();
  const effective = getEffectiveStreak(prev);
  const nextStreakCount = effective + 1;
  const nextLongest = Math.max(prev.longestStreak, nextStreakCount);

  // Bangun daftar tanggal berurutan mundur dari hari ini sepanjang nextStreakCount (maks 30)
  const rebuiltDates: string[] = [];
  for (let i = Math.min(nextStreakCount, 30) - 1; i >= 0; i -= 1) {
    rebuiltDates.push(shiftDateKey(today, -i));
  }

  return {
    ...state,
    streak: {
      currentStreak: nextStreakCount,
      longestStreak: nextLongest,
      lastActiveDate: today,
      activeDates: Array.from(new Set([...prev.activeDates, ...rebuiltDates])).slice(-60),
    },
  };
}

export function createInitialPersonalization(): UserPersonalizationState {
  return {
    onboardingComplete: false,
    selectedTopicIds: [],
    scores: {
      Teknologi: 1,
      Keuangan: 1,
      Kesehatan: 1,
      Sains: 1,
      'Gaya Hidup': 1,
    },
    likedIds: [],
    savedIds: [],
    sharedIds: [],
    readIds: [],
    completedReadIds: [],
    dismissedIds: [],
    votedPolls: {},
    votedPollMeta: {},
    answeredQuizzes: {},
    streak: createInitialStreak(),
    dailyGoal: 3,
    todayReadDate: getLocalDateKey(),
    todayReadIds: [],
    dailyCardCompleteDate: getLocalDateKey(),
    dailyCardCompleteCount: 0,
    dailyCompletedCardIds: [],
    completedStoriesDate: null,
    pollNotificationsEnabled: true,
    autoAdvanceAfterVote: true,
    lastPollNotificationDate: null,
    dataSaverMode: false,
    fontSizeStep: 'md',
    lastFeedArticleId: null,
    dismissedLoginPrompt: false,
    accountEmail: null,
    accountUid: null,
    accountDisplayName: null,
    accountPhotoUrl: null,
    ageRange: null,
    ageAnsweredAt: null,
    province: null,
    provinceAnsweredAt: null,
    provinceBonusClaimed: false,
    profession: null,
    professionAnsweredAt: null,
    professionBonusClaimed: false,
    professionDismissCount: 0,
    professionLastDismissedAt: null,
    gender: null,
    genderAnsweredAt: null,
    genderBonusClaimed: false,
    kenalanConsentAccepted: false,
    kenalanLastPromptAt: null,
    categoryVoteCounts: {},
    consentLog: [],
    kenalanBonusClaimed: false,
    signupBonusClaimed: false,
    kenalanDismissCount: 0,
    kenalanLastDismissedAt: null,
    resultsSeenCount: 0,
    serverVoteCount: null,
    points: 0,
    lifetimePoints: 0,
    dailyPointsDate: getLocalDateKey(),
    dailyPointsEarned: 0,
    pointsHistory: [],
    rewardedReadArticleIds: [],
    streakShields: 0,
    ownedBadges: [],
    equippedBadgeId: null,
    ownedAccessories: [],
    equippedAccessoryId: null,
    ownedThemes: [],
    equippedThemeId: null,
    panelKuriozOptIn: false,
    panelKuriozConsentedAt: null,
    pollOfDayStreakDates: [],
    lastSeenLevelId: 'penonton',
    readSecondsByCategory: {
      Teknologi: 0,
      Keuangan: 0,
      Kesehatan: 0,
      Sains: 0,
      'Gaya Hidup': 0,
    },
    signalLogs: [],
  };
}

export function hydratePersonalizationState(raw: Partial<UserPersonalizationState> | null): UserPersonalizationState {
  const base = createInitialPersonalization();
  if (!raw || typeof raw !== 'object') return base;
  const today = getLocalDateKey();
  const isSameDay = raw.todayReadDate === today;

  return {
    ...base,
    ...raw,
    scores: { ...base.scores, ...(raw.scores ?? {}) },
    readSecondsByCategory: {
      ...base.readSecondsByCategory,
      ...(raw.readSecondsByCategory ?? {}),
    },
    votedPolls: raw.votedPolls && typeof raw.votedPolls === 'object' ? raw.votedPolls : {},
    votedPollMeta:
      raw.votedPollMeta && typeof raw.votedPollMeta === 'object' ? raw.votedPollMeta : {},
    answeredQuizzes:
      raw.answeredQuizzes && typeof raw.answeredQuizzes === 'object' ? raw.answeredQuizzes : {},
    streak:
      raw.streak && typeof raw.streak === 'object'
        ? {
            currentStreak: Number(raw.streak.currentStreak) || 0,
            longestStreak: Number(raw.streak.longestStreak) || 0,
            lastActiveDate: raw.streak.lastActiveDate ?? null,
            activeDates: Array.isArray(raw.streak.activeDates) ? raw.streak.activeDates : [],
          }
        : createInitialStreak(),
    dailyGoal: typeof raw.dailyGoal === 'number' && raw.dailyGoal >= 1 ? raw.dailyGoal : 3,
    todayReadDate: today,
    todayReadIds: isSameDay && Array.isArray(raw.todayReadIds) ? raw.todayReadIds : [],
    dailyCardCompleteDate: raw.dailyCardCompleteDate === today ? today : null,
    dailyCardCompleteCount:
      raw.dailyCardCompleteDate === today &&
      typeof raw.dailyCardCompleteCount === 'number' &&
      Number.isFinite(raw.dailyCardCompleteCount)
        ? Math.max(0, Math.round(raw.dailyCardCompleteCount))
        : 0,
    dailyCompletedCardIds:
      raw.dailyCardCompleteDate === today && Array.isArray(raw.dailyCompletedCardIds)
        ? raw.dailyCompletedCardIds.filter((id): id is string => typeof id === 'string')
        : [],
    completedStoriesDate:
      typeof raw.completedStoriesDate === 'string' ? raw.completedStoriesDate : null,
    pollNotificationsEnabled:
      typeof raw.pollNotificationsEnabled === 'boolean' ? raw.pollNotificationsEnabled : true,
    autoAdvanceAfterVote:
      typeof raw.autoAdvanceAfterVote === 'boolean' ? raw.autoAdvanceAfterVote : true,
    lastPollNotificationDate:
      typeof raw.lastPollNotificationDate === 'string' ? raw.lastPollNotificationDate : null,
    dataSaverMode: Boolean(raw.dataSaverMode),
    fontSizeStep:
      raw.fontSizeStep === 'sm' || raw.fontSizeStep === 'md' || raw.fontSizeStep === 'lg'
        ? raw.fontSizeStep
        : 'md',
    lastFeedArticleId: typeof raw.lastFeedArticleId === 'string' ? raw.lastFeedArticleId : null,
    dismissedLoginPrompt: Boolean(raw.dismissedLoginPrompt),
    accountEmail: typeof raw.accountEmail === 'string' ? raw.accountEmail : null,
    accountUid: typeof raw.accountUid === 'string' ? raw.accountUid : null,
    accountDisplayName:
      typeof raw.accountDisplayName === 'string' ? raw.accountDisplayName : null,
    accountPhotoUrl: typeof raw.accountPhotoUrl === 'string' ? raw.accountPhotoUrl : null,
    ageRange: typeof raw.ageRange === 'string' ? (raw.ageRange as AgeRangeOption) : null,
    ageAnsweredAt:
      typeof raw.ageAnsweredAt === 'number' && Number.isFinite(raw.ageAnsweredAt)
        ? raw.ageAnsweredAt
        : raw.ageRange
          ? Date.now()
          : null,
    profession:
      typeof raw.profession === 'string' ? (raw.profession as ProfessionOption) : null,
    professionAnsweredAt:
      typeof raw.professionAnsweredAt === 'number' && Number.isFinite(raw.professionAnsweredAt)
        ? raw.professionAnsweredAt
        : null,
    professionBonusClaimed: Boolean(raw.professionBonusClaimed),
    professionDismissCount:
      typeof raw.professionDismissCount === 'number' && Number.isFinite(raw.professionDismissCount)
        ? Math.max(0, Math.min(10, Math.round(raw.professionDismissCount)))
        : 0,
    professionLastDismissedAt:
      typeof raw.professionLastDismissedAt === 'number' &&
      Number.isFinite(raw.professionLastDismissedAt)
        ? raw.professionLastDismissedAt
        : null,
    consentLog: Array.isArray(raw.consentLog) ? raw.consentLog : [],
    kenalanBonusClaimed: Boolean(raw.kenalanBonusClaimed),
    signupBonusClaimed: Boolean(raw.signupBonusClaimed),
    kenalanDismissCount:
      typeof raw.kenalanDismissCount === 'number' && Number.isFinite(raw.kenalanDismissCount)
        ? Math.max(0, Math.min(10, Math.round(raw.kenalanDismissCount)))
        : 0,
    kenalanLastDismissedAt:
      typeof raw.kenalanLastDismissedAt === 'number' && Number.isFinite(raw.kenalanLastDismissedAt)
        ? raw.kenalanLastDismissedAt
        : null,
    resultsSeenCount:
      typeof raw.resultsSeenCount === 'number' && Number.isFinite(raw.resultsSeenCount)
        ? Math.max(0, Math.round(raw.resultsSeenCount))
        : 0,
    serverVoteCount:
      typeof raw.serverVoteCount === 'number' && Number.isFinite(raw.serverVoteCount)
        ? Math.max(0, Math.round(raw.serverVoteCount))
        : null,
    points:
      typeof raw.points === 'number' && Number.isFinite(raw.points)
        ? Math.max(0, Math.round(raw.points))
        : 0,
    lifetimePoints: (() => {
      const pts =
        typeof raw.points === 'number' && Number.isFinite(raw.points)
          ? Math.max(0, Math.round(raw.points))
          : 0;
      const lt =
        typeof raw.lifetimePoints === 'number' && Number.isFinite(raw.lifetimePoints)
          ? Math.max(0, Math.round(raw.lifetimePoints))
          : 0;
      return Math.max(lt, pts);
    })(),
    dailyPointsDate: today,
    dailyPointsEarned:
      raw.dailyPointsDate === today &&
      typeof raw.dailyPointsEarned === 'number' &&
      Number.isFinite(raw.dailyPointsEarned)
        ? Math.max(0, Math.round(raw.dailyPointsEarned))
        : 0,
    pointsHistory: Array.isArray(raw.pointsHistory) ? raw.pointsHistory : [],
    rewardedReadArticleIds: Array.isArray(raw.rewardedReadArticleIds)
      ? raw.rewardedReadArticleIds
      : [],
    streakShields:
      typeof raw.streakShields === 'number' && Number.isFinite(raw.streakShields)
        ? Math.max(0, Math.round(raw.streakShields))
        : 0,
    ownedBadges: Array.isArray(raw.ownedBadges) ? raw.ownedBadges : [],
    equippedBadgeId: typeof raw.equippedBadgeId === 'string' ? raw.equippedBadgeId : null,
    ownedAccessories: Array.isArray(raw.ownedAccessories) ? raw.ownedAccessories : [],
    equippedAccessoryId:
      typeof raw.equippedAccessoryId === 'string' ? raw.equippedAccessoryId : null,
    ownedThemes: Array.isArray(raw.ownedThemes) ? raw.ownedThemes : [],
    equippedThemeId: typeof raw.equippedThemeId === 'string' ? raw.equippedThemeId : null,
    panelKuriozOptIn: Boolean(raw.panelKuriozOptIn),
    panelKuriozConsentedAt:
      typeof raw.panelKuriozConsentedAt === 'string' ? raw.panelKuriozConsentedAt : null,
    pollOfDayStreakDates: Array.isArray(raw.pollOfDayStreakDates)
      ? raw.pollOfDayStreakDates.filter((d): d is string => typeof d === 'string').slice(-30)
      : [],
    lastSeenLevelId: (() => {
      const valid = raw.lastSeenLevelId;
      if (
        valid === 'penonton' ||
        valid === 'penimbang' ||
        valid === 'juru_debat' ||
        valid === 'suara_kurioz'
      ) {
        return valid;
      }
      const lt = Math.max(
        typeof raw.lifetimePoints === 'number' ? raw.lifetimePoints : 0,
        typeof raw.points === 'number' ? raw.points : 0
      );
      return getLevelInfo(lt).current.id;
    })(),
    likedIds: Array.isArray(raw.likedIds) ? raw.likedIds : [],
    savedIds: Array.isArray(raw.savedIds) ? raw.savedIds : [],
    sharedIds: Array.isArray(raw.sharedIds) ? raw.sharedIds : [],
    readIds: Array.isArray(raw.readIds) ? raw.readIds : [],
    completedReadIds: Array.isArray(raw.completedReadIds) ? raw.completedReadIds : [],
    dismissedIds: Array.isArray(raw.dismissedIds) ? raw.dismissedIds : [],
    selectedTopicIds: Array.isArray(raw.selectedTopicIds) ? raw.selectedTopicIds : [],
    signalLogs: Array.isArray(raw.signalLogs) ? raw.signalLogs : [],
  };
}

export function buildScoresFromOnboarding(topicIds: string[]): {
  scores: Record<CoreCategory, number>;
  logs: SignalLogEntry[];
} {
  const scores: Record<CoreCategory, number> = {
    Teknologi: 1,
    Keuangan: 1,
    Kesehatan: 1,
    Sains: 1,
    'Gaya Hidup': 1,
  };

  const chosenCategories = new Set<CoreCategory>();
  for (const id of topicIds) {
    const found = ONBOARDING_TOPICS.find((t) => t.id === id);
    if (found) {
      chosenCategories.add(found.mappedCategory);
    }
  }

  chosenCategories.forEach((cat) => {
    scores[cat] += SIGNAL_WEIGHTS.onboarding;
  });

  chosenCategories.forEach((cat) => {
    for (const rel of RELATED_CATEGORY_MAP[cat]) {
      if (!chosenCategories.has(rel)) {
        scores[rel] += SIGNAL_WEIGHTS.relatedOnboarding;
      }
    }
  });

  const now = new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
  const logs: SignalLogEntry[] = Array.from(chosenCategories).map((cat, i) => ({
    id: `init-${Date.now()}-${i}`,
    category: cat,
    actionLabel: 'Dipilih saat onboarding',
    delta: SIGNAL_WEIGHTS.onboarding,
    timestamp: now,
  }));

  return { scores, logs };
}

export function applySignal(
  state: UserPersonalizationState,
  category: CoreCategory,
  actionLabel: string,
  delta: number
): UserPersonalizationState {
  const nextScore = Math.max(-15, Math.min(100, (state.scores[category] ?? 0) + delta));
  const now = new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
  const newLog: SignalLogEntry = {
    id: `sig-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    category,
    actionLabel,
    delta,
    timestamp: now,
  };

  return {
    ...state,
    scores: {
      ...state.scores,
      [category]: nextScore,
    },
    signalLogs: [newLog, ...state.signalLogs].slice(0, 14),
  };
}

const TOPIC_ID_TO_EDITORIAL_CATS: Record<string, string[]> = {
  teknologi: ['Teknologi'],
  keuangan: ['Ekonomi & Keuangan'],
  politik: ['Politik & Kebijakan', 'Hukum & Kriminal', 'Nasional'],
  karir: ['Kerja & Karier', 'Pendidikan'],
  kesehatan: ['Kesehatan'],
  hiburan: ['Hiburan'],
  dunia: ['Internasional'],
  'gaya-hidup': ['Gaya Hidup'],
  sains: ['Sains & Lingkungan'],
  olahraga: ['Olahraga'],
  otomotif: ['Teknologi', 'Gaya Hidup'],
  kuliner: ['Gaya Hidup'],
  parenting: ['Gaya Hidup', 'Kesehatan', 'Pendidikan'],
};

/**
 * BAGIAN 6 + AUDIT UX K-04 — FEED "UNTUKMU" & POLL HARI INI:
 * 1. Slot #1: "Poll Hari Ini" (pin untuk semua user jika ada).
 * 2. Jika user memilih topik onboarding (selectedTopicIds.length > 0):
 *    - Minimal 70% isi feed berasal dari topik pilihan user (bila artikel yang cocok tersedia),
 *      diurutkan berdasarkan minat + usia + profesi + kebaruan + vote rate.
 *    - Maksimal 20–30% disisipkan artikel populer lintas topik dengan label jelas `isCrossTopicPopular: true` ("Lagi ramai").
 *    - Mengembalikan `matchingSelectedTopicCount` agar UI bisa menampilkan empty state jujur
 *      jika belum ada berita di topik pilihan user.
 * 3. Jika user belum memilih topik (klik "Nanti aja"):
 *    - Gunakan urutan universal (kebaruan 65% + vote rate 35%).
 */
export function buildPersonalizedFeed(
  allArticles: CuratedArticle[],
  state: UserPersonalizationState,
  options?: { pollOfTheDayId?: string | null }
): {
  items: RankedFeedItem[];
  composition: { minatPct: number; terkaitPct: number; discoveryPct: number };
  matchingSelectedTopicCount: number;
} {
  const visible = allArticles.filter((a) => !state.dismissedIds.includes(a.id));
  if (visible.length === 0) {
    return {
      items: [],
      composition: { minatPct: 0, terkaitPct: 0, discoveryPct: 0 },
      matchingSelectedTopicCount: 0,
    };
  }

  const computeRecencyNorm = (article: CuratedArticle): number => {
    const pubMs = article.publishedAt ? Date.parse(article.publishedAt) : 0;
    const ageHours = pubMs > 0 ? Math.max(0, (Date.now() - pubMs) / 3_600_000) : 24;
    return Math.max(0, 1 - Math.min(ageHours, 72) / 72);
  };

  const computeUniversalTopScore = (article: CuratedArticle): number => {
    const recency = computeRecencyNorm(article);
    const voteRate =
      typeof article.voteRate === 'number' && Number.isFinite(article.voteRate)
        ? Math.max(0, Math.min(1, article.voteRate))
        : Math.min(1, (article.voteCount ?? 0) / 50);
    return recency * 65 + voteRate * 35;
  };

  // Kumpulkan kategori editorial & core dari pilihan onboarding user
  const preferredEditorialCats = new Set<string>();
  const preferredCoreCatsFromOnboarding = new Set<CoreCategory>();
  for (const tid of state.selectedTopicIds) {
    for (const ed of TOPIC_ID_TO_EDITORIAL_CATS[tid] ?? []) {
      preferredEditorialCats.add(ed.toLowerCase());
    }
    const topicObj = ONBOARDING_TOPICS.find((t) => t.id === tid);
    if (topicObj) {
      preferredCoreCatsFromOnboarding.add(topicObj.mappedCategory);
    }
  }

  const hasSelectedTopics = state.selectedTopicIds.length > 0;
  const hasCustomCategoryScores = CORE_CATEGORIES.some(
    (c) => Math.abs((state.scores[c] ?? 1) - 1) > 0.01
  );
  const hasInterestProfile = hasSelectedTopics || hasCustomCategoryScores;
  const hasProfile =
    hasInterestProfile || Boolean(state.ageRange) || Boolean(state.profession);

  const sortedCoreCats = [...CORE_CATEGORIES].sort(
    (a, b) => (state.scores[b] ?? 0) - (state.scores[a] ?? 0)
  );
  const topCoreCats = new Set<CoreCategory>(
    sortedCoreCats.filter((c) => (state.scores[c] ?? 0) >= 6).slice(0, 3)
  );
  if (topCoreCats.size === 0 && hasCustomCategoryScores) {
    sortedCoreCats.slice(0, 2).forEach((c) => topCoreCats.add(c));
  }

  const isExactSelectedTopicMatch = (article: CuratedArticle): boolean => {
    if (!hasSelectedTopics) return false;
    const edLower = (article.editorialCategory || '').toLowerCase();
    if (edLower && preferredEditorialCats.has(edLower)) return true;

    const tagsLower = [
      ...(article.tags ?? []),
      ...(article.tagMinat ?? []),
    ].map((t) => t.toLowerCase());

    if (
      state.selectedTopicIds.some((tid) => {
        const mappedEds = TOPIC_ID_TO_EDITORIAL_CATS[tid] ?? [];
        return (
          tagsLower.includes(tid.toLowerCase()) ||
          mappedEds.some((m) => tagsLower.includes(m.toLowerCase()))
        );
      })
    ) {
      return true;
    }

    // Jika artikel tidak memiliki editorialCategory spesifik, cocokkan lewat CoreCategory onboarding
    if (!edLower && preferredCoreCatsFromOnboarding.has(article.category)) {
      return true;
    }
    return false;
  };

  const isArticleInUserInterest = (article: CuratedArticle): boolean => {
    if (hasSelectedTopics) {
      return isExactSelectedTopicMatch(article);
    }
    return topCoreCats.has(article.category);
  };

  const matchingSelectedTopicCount = hasSelectedTopics
    ? visible.filter((a) => isExactSelectedTopicMatch(a)).length
    : visible.length;

  // 1. Pin Poll Hari Ini di posisi #1
  const pinnedId = options?.pollOfTheDayId || visible.find((a) => a.isPollOfTheDay)?.id || null;
  const pinnedArticle = pinnedId ? visible.find((a) => a.id === pinnedId) ?? null : null;
  const remainingAfterPin = pinnedArticle
    ? visible.filter((a) => a.id !== pinnedArticle.id)
    : [...visible];

  // Jika user belum punya profil sama sekali ("Nanti aja" dan belum berinteraksi), pakai urutan universal
  if (!hasProfile) {
    const universalSorted = [...remainingAfterPin].sort((a, b) => {
      const diff = computeUniversalTopScore(b) - computeUniversalTopScore(a);
      if (Math.abs(diff) > 0.001) return diff;
      const pubA = a.publishedAt ? Date.parse(a.publishedAt) : 0;
      const pubB = b.publishedAt ? Date.parse(b.publishedAt) : 0;
      return pubB - pubA;
    });

    const items: RankedFeedItem[] = [];
    if (pinnedArticle) {
      items.push({
        article: { ...pinnedArticle, isPollOfTheDay: true },
        bucket: 'minat',
        reasonText: 'Poll Hari Ini · Pilihan redaksi Kurioz',
        computedScore: 100,
      });
    }
    for (const article of universalSorted) {
      items.push({
        article,
        bucket: 'minat',
        reasonText: 'Terbaru & paling ramai divote',
        computedScore: Math.round(computeUniversalTopScore(article)),
      });
    }
    return {
      items,
      composition: { minatPct: 100, terkaitPct: 0, discoveryPct: 0 },
      matchingSelectedTopicCount,
    };
  }

  const maxScore = Math.max(10, ...CORE_CATEGORIES.map((c) => state.scores[c] ?? 1));

  const scoreArticle = (article: CuratedArticle): { total: number; interestMatch: boolean } => {
    const directInterest = isArticleInUserInterest(article);
    const coreScoreNorm = Math.max(0, Math.min(1, (state.scores[article.category] ?? 1) / maxScore));
    const interestNorm = directInterest
      ? Math.max(0.9, coreScoreNorm)
      : hasInterestProfile
        ? coreScoreNorm * 0.35
        : 0.5;

    let ageNorm = 0.5;
    if (state.ageRange) {
      const targetUsia = article.targetUsia ?? [];
      if (targetUsia.length > 0) {
        const normalizedUserAge = state.ageRange === 'Di bawah 18' ? '18–24' : state.ageRange;
        ageNorm =
          targetUsia.includes(normalizedUserAge) || targetUsia.includes(state.ageRange)
            ? 1.0
            : 0.1;
      }
    }

    let profNorm = 0.5;
    if (state.profession && state.profession !== 'Lainnya') {
      const targetProf = article.targetProfesi ?? [];
      if (targetProf.length > 0) {
        profNorm = targetProf.includes(state.profession) ? 1.0 : 0.1;
      }
    }

    const recencyNorm = computeRecencyNorm(article);
    const universalBoost = computeUniversalTopScore(article) / 100;
    const unreadAdjustment = state.readIds.includes(article.id) ? -0.06 : 0.04;

    const weighted =
      interestNorm * 0.48 +
      ageNorm * 0.18 +
      profNorm * 0.18 +
      recencyNorm * 0.12 +
      universalBoost * 0.14 +
      unreadAdjustment;

    return {
      total: Number((weighted * 100).toFixed(2)),
      interestMatch: directInterest || ageNorm >= 0.9 || profNorm >= 0.9,
    };
  };

  const scoredAll = remainingAfterPin.map((article) => ({
    article,
    ...scoreArticle(article),
    inInterest: isArticleInUserInterest(article),
    universalScore: computeUniversalTopScore(article),
  }));

  const mainPool = scoredAll
    .filter((x) => x.inInterest || (!hasInterestProfile && x.interestMatch))
    .sort((a, b) => b.total - a.total);

  const discoveryPool = scoredAll
    .filter((x) => !(x.inInterest || (!hasInterestProfile && x.interestMatch)))
    .sort((a, b) => b.universalScore - a.universalScore);

  const rankedItems: RankedFeedItem[] = [];
  const usedIds = new Set<string>();

  if (pinnedArticle) {
    const pinnedInInterest = isArticleInUserInterest(pinnedArticle);
    rankedItems.push({
      article: { ...pinnedArticle, isPollOfTheDay: true },
      bucket: pinnedInInterest ? 'minat' : 'discovery',
      reasonText: 'Poll Hari Ini · Pilihan redaksi Kurioz',
      computedScore: 100,
      isCrossTopicPopular: hasSelectedTopics && !pinnedInInterest,
    });
    usedIds.add(pinnedArticle.id);
  }

  // Pola 4 minat : 1 lintas-topik populer (= 80% minat / 20% "Lagi ramai", memenuhi >= 70% minat pilihan user)
  const pattern: FeedBucket[] = ['minat', 'minat', 'minat', 'minat', 'discovery'];
  const pools = {
    minat: [...mainPool],
    discovery: [...discoveryPool],
  };

  const totalTarget = visible.length;
  let slotIndex = 0;

  while (rankedItems.length < totalTarget) {
    const desired = pattern[slotIndex % pattern.length];
    slotIndex += 1;

    const pickFrom = (key: 'minat' | 'discovery') => {
      while (pools[key].length > 0) {
        const next = pools[key].shift()!;
        if (!usedIds.has(next.article.id)) return next;
      }
      return undefined;
    };

    let chosenBucket: FeedBucket = desired;
    let picked = desired === 'discovery' ? pickFrom('discovery') : pickFrom('minat');
    if (!picked) {
      chosenBucket = desired === 'discovery' ? 'minat' : 'discovery';
      picked = pickFrom(chosenBucket === 'discovery' ? 'discovery' : 'minat');
    }
    if (!picked) break;

    usedIds.add(picked.article.id);
    const catLabel = picked.article.editorialCategory || picked.article.category;
    const isCrossTopic = hasSelectedTopics && !picked.inInterest;
    const reasonText = isCrossTopic
      ? `Lagi ramai di Kurioz · ${catLabel}`
      : state.profession &&
          state.profession !== 'Lainnya' &&
          picked.article.targetProfesi?.includes(state.profession)
        ? `Cocok untuk ${state.profession} · ${catLabel}`
        : `Sesuai topik pilihanmu · ${catLabel}`;

    rankedItems.push({
      article: picked.article,
      bucket: isCrossTopic ? 'discovery' : chosenBucket,
      reasonText,
      computedScore: Math.round(picked.total),
      isCrossTopicPopular: isCrossTopic,
    });
  }

  const counts = rankedItems.reduce(
    (acc, item) => {
      acc[item.bucket] += 1;
      return acc;
    },
    { minat: 0, terkait: 0, discovery: 0 }
  );

  const denom = Math.max(1, rankedItems.length);
  return {
    items: rankedItems,
    composition: {
      minatPct: Math.round((counts.minat / denom) * 100),
      terkaitPct: Math.round((counts.terkait / denom) * 100),
      discoveryPct: Math.round((counts.discovery / denom) * 100),
    },
    matchingSelectedTopicCount,
  };
}

const TOPIC_DISPLAY_LABELS: Record<string, string> = {
  teknologi: 'Teknologi',
  keuangan: 'Keuangan',
  kesehatan: 'Kesehatan',
  sains: 'Sains',
  'gaya-hidup': 'Gaya Hidup',
  olahraga: 'Olahraga',
  hiburan: 'Hiburan',
  parenting: 'Parenting',
};

const TOPIC_ANGLE_HINTS: Record<string, Partial<Record<CoreCategory, string>>> = {
  parenting: {
    Teknologi: 'Sebagai pembaca topik Parenting, perubahan teknologi ini ikut memengaruhi kebiasaan gadget keluarga.',
    Keuangan: 'Karena kamu mengikuti Parenting, info ini membantu mengatur pos belanja rumah tangga.',
    Kesehatan: 'Relevan dengan minat Parenting-mu untuk menjaga kebiasaan sehat harian di rumah.',
    'Gaya Hidup': 'Selaras dengan minat Parenting untuk rutinitas keluarga yang lebih tenang.',
  },
  olahraga: {
    Kesehatan: 'Sesuai minat Olahraga-mu, kebiasaan kecil ini menjaga energi dan pemulihan tubuh.',
    Sains: 'Menarik buat kamu yang suka Olahraga: kualitas lingkungan ikut memengaruhi aktivitas luar ruang.',
    'Gaya Hidup': 'Cocok dengan minat Olahraga-mu agar jadwal gerak tetap terjaga di tengah kesibukan.',
  },
  hiburan: {
    Teknologi: 'Terkait minat Hiburan-mu: cara kerja platform digital membentuk konten yang sering kamu tonton.',
    'Gaya Hidup': 'Cocok dengan minat Hiburan-mu untuk menjaga waktu santai tetap berkualitas.',
  },
};

function lowercaseFirst(sentence: string): string {
  const s = sentence.trim();
  if (!s) return s;
  // Preserve acronyms like HP, UMKM, AI, QR
  if (/^[A-Z]{2,}/.test(s)) return s;
  return s.charAt(0).toLowerCase() + s.slice(1);
}

/**
 * Menghasilkan 1 baris alasan personal "Kenapa ini penting buat kamu?"
 * secara dinamis berdasarkan tag minat pilihan user, skor kategori, dan bucket feed.
 */
export function getPersonalizedWhyImportant(input: {
  article: CuratedArticle;
  baseWhyImportant: string;
  selectedTopicIds?: string[];
  scores?: Record<CoreCategory, number>;
  bucket?: FeedBucket;
}): string {
  const { article, baseWhyImportant, selectedTopicIds = [], scores, bucket } = input;
  const cleanBase = (article.whyImportant || baseWhyImportant || '').trim();

  // 1. Cek kecocokan langsung dengan tag artikel (dari berita admin / metadata tag)
  const articleTags = (article.tags ?? []).map((t) => t.toLowerCase());
  const matchedTagId = selectedTopicIds.find(
    (topicId) =>
      articleTags.includes(topicId.toLowerCase()) ||
      articleTags.includes((TOPIC_DISPLAY_LABELS[topicId] ?? '').toLowerCase())
  );

  if (matchedTagId) {
    const label = TOPIC_DISPLAY_LABELS[matchedTagId] ?? matchedTagId;
    return `Karena kamu mengikuti ${label}: ${lowercaseFirst(cleanBase)}`;
  }

  // 2. Cek minat spesifik tambahan (Parenting, Olahraga, Hiburan) yang terhubung ke kategori artikel
  for (const specialTag of ['parenting', 'olahraga', 'hiburan']) {
    if (selectedTopicIds.includes(specialTag)) {
      const specialHint = TOPIC_ANGLE_HINTS[specialTag]?.[article.category];
      if (specialHint) {
        return cleanBase ? `${specialHint} ${cleanBase}` : specialHint;
      }
    }
  }

  // 3. Cek kecocokan langsung kategori utama user dari onboarding atau skor minat tertinggi
  const directCategorySelected = selectedTopicIds.some((id) => {
    const topic = ONBOARDING_TOPICS.find((t) => t.id === id);
    return topic?.mappedCategory === article.category;
  });

  if (directCategorySelected) {
    return `Sesuai minatmu di ${article.category}: ${lowercaseFirst(cleanBase)}`;
  }

  // 4. Jika slot terkait (20%) atau discovery (10%), jelaskan relasinya dengan topik terkuat user
  if (scores) {
    const topCat = [...CORE_CATEGORIES].sort((a, b) => (scores[b] ?? 0) - (scores[a] ?? 0))[0];
    if (bucket === 'terkait' && topCat && topCat !== article.category) {
      return `Terkait minat ${topCat}-mu: ${lowercaseFirst(cleanBase)}`;
    }
    if (bucket === 'discovery') {
      return `Wawasan baru di luar topik rutinmu: ${lowercaseFirst(cleanBase)}`;
    }
  }

  return cleanBase || 'Ringkasan cepat agar kamu tetap paham tanpa perlu baca artikel panjang.';
}

