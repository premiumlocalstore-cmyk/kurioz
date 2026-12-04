import { getLocalDateKey, shiftDateKey } from './personalization';

export type PollPositionVariant = 'A' | 'B';

export type AnalyticsEventName =
  | 'session_start'
  | 'onboarding_started'
  | 'onboarding_completed'
  | 'article_opened'
  | 'article_shared'
  | 'article_scroll_depth'
  | 'article_completed'
  | 'stories_started'
  | 'stories_slide_viewed'
  | 'stories_completed'
  | 'poll_voted'
  | 'poll_results_opened'
  | 'poll_shared'
  | 'poll_notification_shown'
  | 'poll_notification_opened'
  | 'poll_vote_suspicious'
  | 'quiz_answered'
  | 'audio_played'
  | 'ai_question_asked'
  | 'collection_opened'
  | 'why_this_opened'
  | 'card_viewed'
  | 'feed_scroll_depth';

export interface AnalyticsEventRecord {
  id: string;
  name: AnalyticsEventName;
  timestamp: string;
  dateKey: string;
  meta?: Record<string, string | number | boolean>;
}

export interface VariantExperimentStats {
  cardsViewed: number;
  pollVotes: number;
  articleTaps: number;
  maxScrollDepthPct: number;
  scrollSamples: number;
  scrollDepthSum: number;
}

export interface AnalyticsStore {
  firstVisitDate: string;
  activeDates: string[];
  sessionsCount: number;
  currentSessionId: string;
  currentSessionArticles: string[];
  onboardingStarts: number;
  onboardingCompletions: number;
  storiesStarts: number;
  storiesCompletions: number;
  totalArticleOpens: number;
  articleCompletions: number;
  articleScrollDepthSum: number;
  articleScrollSamples: number;
  totalShares: number;
  pollVotes: number;
  pollShares: number;
  pollNotificationsShown: number;
  pollNotificationsOpened: number;
  suspiciousVotesFlagged: number;
  quizAnswers: number;
  audioPlays: number;
  aiQuestions: number;
  abPollPosition: Record<PollPositionVariant, VariantExperimentStats>;
  recentEvents: AnalyticsEventRecord[];
}

export interface VariantMetricsSummary {
  variant: PollPositionVariant;
  label: string;
  cardsViewed: number;
  pollVotes: number;
  articleTaps: number;
  pollParticipationPct: number;
  articleTapRatePct: number;
  avgScrollDepthPct: number;
  maxScrollDepthPct: number;
}

export interface ProductMetricsSnapshot {
  d1Retained: boolean;
  d7Retained: boolean;
  activeDaysCount: number;
  articlesPerSession: number;
  currentSessionArticlesCount: number;
  storiesCompletionRatePct: number;
  shareRatePct: number;
  pollQuizParticipationPct: number;
  pollParticipationPerCardPct: number;
  pollShareRatePct: number;
  pollNotificationOpenRatePct: number;
  articleAvgScrollDepthPct: number;
  articleCompletionRatePct: number;
  aiQuestionsCount: number;
  audioPlaysCount: number;
  suspiciousVotesFlagged: number;
  onboardingCompletionRatePct: number;
  totalEventsCount: number;
  abPollExperiment: {
    activeVariant: PollPositionVariant;
    variantA: VariantMetricsSummary;
    variantB: VariantMetricsSummary;
  };
  recentEvents: AnalyticsEventRecord[];
}

const ANALYTICS_STORAGE_KEY = 'paham_metrics_v1';
const SESSION_KEY = 'paham_current_session_v1';
const AB_POLL_VARIANT_KEY = 'paham_ab_poll_position_v1';

function createEmptyVariantStats(): VariantExperimentStats {
  return {
    cardsViewed: 0,
    pollVotes: 0,
    articleTaps: 0,
    maxScrollDepthPct: 0,
    scrollSamples: 0,
    scrollDepthSum: 0,
  };
}

export function getAssignedPollVariant(): PollPositionVariant {
  try {
    const saved = localStorage.getItem(AB_POLL_VARIANT_KEY);
    if (saved === 'A' || saved === 'B') return saved;
    const assigned: PollPositionVariant = Math.random() < 0.5 ? 'A' : 'B';
    localStorage.setItem(AB_POLL_VARIANT_KEY, assigned);
    return assigned;
  } catch {
    return 'A';
  }
}

export function setPollPositionVariant(variant: PollPositionVariant): PollPositionVariant {
  try {
    localStorage.setItem(AB_POLL_VARIANT_KEY, variant);
  } catch {
    // ignore storage errors
  }
  return variant;
}

function getSessionId(): string {
  try {
    const existing = sessionStorage.getItem(SESSION_KEY);
    if (existing) return existing;
    const created = `sess_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    sessionStorage.setItem(SESSION_KEY, created);
    return created;
  } catch {
    return `sess_${Date.now()}`;
  }
}

function createInitialStore(): AnalyticsStore {
  const today = getLocalDateKey();
  return {
    firstVisitDate: today,
    activeDates: [today],
    sessionsCount: 1,
    currentSessionId: getSessionId(),
    currentSessionArticles: [],
    onboardingStarts: 0,
    onboardingCompletions: 0,
    storiesStarts: 0,
    storiesCompletions: 0,
    totalArticleOpens: 0,
    articleCompletions: 0,
    articleScrollDepthSum: 0,
    articleScrollSamples: 0,
    totalShares: 0,
    pollVotes: 0,
    pollShares: 0,
    pollNotificationsShown: 0,
    pollNotificationsOpened: 0,
    suspiciousVotesFlagged: 0,
    quizAnswers: 0,
    audioPlays: 0,
    aiQuestions: 0,
    abPollPosition: {
      A: createEmptyVariantStats(),
      B: createEmptyVariantStats(),
    },
    recentEvents: [],
  };
}

function loadStore(): AnalyticsStore {
  try {
    const raw = localStorage.getItem(ANALYTICS_STORAGE_KEY);
    if (!raw) return createInitialStore();
    const parsed = JSON.parse(raw) as Partial<AnalyticsStore>;
    const base = createInitialStore();
    const currentSess = getSessionId();
    const isNewSession = parsed.currentSessionId !== currentSess;
    const today = getLocalDateKey();
    const activeDates = Array.isArray(parsed.activeDates)
      ? Array.from(new Set([...parsed.activeDates, today])).slice(-90)
      : [today];

    const abPollPosition: Record<PollPositionVariant, VariantExperimentStats> = {
      A: {
        ...createEmptyVariantStats(),
        ...(parsed.abPollPosition?.A ?? {}),
      },
      B: {
        ...createEmptyVariantStats(),
        ...(parsed.abPollPosition?.B ?? {}),
      },
    };

    return {
      ...base,
      ...parsed,
      firstVisitDate: parsed.firstVisitDate || today,
      activeDates,
      sessionsCount: (parsed.sessionsCount || 1) + (isNewSession ? 1 : 0),
      currentSessionId: currentSess,
      currentSessionArticles: isNewSession
        ? []
        : Array.isArray(parsed.currentSessionArticles)
          ? parsed.currentSessionArticles
          : [],
      abPollPosition,
      recentEvents: Array.isArray(parsed.recentEvents) ? parsed.recentEvents : [],
    };
  } catch {
    return createInitialStore();
  }
}

function saveStore(store: AnalyticsStore) {
  try {
    localStorage.setItem(ANALYTICS_STORAGE_KEY, JSON.stringify(store));
  } catch {
    // ignore storage quota errors
  }
}

function resolveVariant(meta?: Record<string, string | number | boolean>): PollPositionVariant {
  if (meta?.variant === 'A' || meta?.variant === 'B') return meta.variant;
  return getAssignedPollVariant();
}

export function trackEvent(
  name: AnalyticsEventName,
  meta?: Record<string, string | number | boolean>
): AnalyticsStore {
  const store = loadStore();
  const today = getLocalDateKey();
  const variant = resolveVariant(meta);
  const entry: AnalyticsEventRecord = {
    id: `evt_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    name,
    timestamp: new Date().toISOString(),
    dateKey: today,
    meta: { ...meta, variant },
  };

  if (!store.activeDates.includes(today)) {
    store.activeDates = [...store.activeDates, today].slice(-90);
  }

  switch (name) {
    case 'onboarding_started':
      store.onboardingStarts += 1;
      break;
    case 'onboarding_completed':
      store.onboardingCompletions += 1;
      if (store.onboardingStarts < store.onboardingCompletions) {
        store.onboardingStarts = store.onboardingCompletions;
      }
      break;
    case 'article_opened': {
      store.totalArticleOpens += 1;
      store.abPollPosition[variant].articleTaps += 1;
      const artId = typeof meta?.articleId === 'string' ? meta.articleId : '';
      if (artId && !store.currentSessionArticles.includes(artId)) {
        store.currentSessionArticles = [...store.currentSessionArticles, artId];
      }
      break;
    }
    case 'article_shared':
      store.totalShares += 1;
      break;
    case 'article_scroll_depth': {
      const depth =
        typeof meta?.depthPct === 'number' ? Math.max(0, Math.min(100, meta.depthPct)) : 0;
      store.articleScrollDepthSum += depth;
      store.articleScrollSamples += 1;
      break;
    }
    case 'article_completed':
      store.articleCompletions += 1;
      break;
    case 'stories_started':
      store.storiesStarts += 1;
      break;
    case 'stories_completed':
      store.storiesCompletions += 1;
      if (store.storiesStarts < store.storiesCompletions) {
        store.storiesStarts = store.storiesCompletions;
      }
      break;
    case 'poll_voted':
      store.pollVotes += 1;
      store.abPollPosition[variant].pollVotes += 1;
      break;
    case 'poll_shared':
      store.pollShares += 1;
      break;
    case 'poll_notification_shown':
      store.pollNotificationsShown += 1;
      break;
    case 'poll_notification_opened':
      store.pollNotificationsOpened += 1;
      break;
    case 'poll_vote_suspicious':
      store.suspiciousVotesFlagged += 1;
      break;
    case 'quiz_answered':
      store.quizAnswers += 1;
      break;
    case 'audio_played':
      store.audioPlays += 1;
      break;
    case 'ai_question_asked':
      store.aiQuestions += 1;
      break;
    case 'card_viewed':
      store.abPollPosition[variant].cardsViewed += 1;
      break;
    case 'feed_scroll_depth': {
      const depth = typeof meta?.depthPct === 'number' ? Math.max(0, Math.min(100, meta.depthPct)) : 0;
      const bucket = store.abPollPosition[variant];
      bucket.maxScrollDepthPct = Math.max(bucket.maxScrollDepthPct, depth);
      bucket.scrollSamples += 1;
      bucket.scrollDepthSum += depth;
      break;
    }
    default:
      break;
  }

  store.recentEvents = [entry, ...store.recentEvents].slice(0, 40);
  saveStore(store);
  return store;
}

function summarizeVariant(
  variant: PollPositionVariant,
  label: string,
  stats: VariantExperimentStats
): VariantMetricsSummary {
  const denom = Math.max(1, stats.cardsViewed);
  return {
    variant,
    label,
    cardsViewed: stats.cardsViewed,
    pollVotes: stats.pollVotes,
    articleTaps: stats.articleTaps,
    pollParticipationPct:
      stats.pollVotes > 0 ? Math.min(100, Math.round((stats.pollVotes / denom) * 100)) : 0,
    articleTapRatePct:
      stats.articleTaps > 0 ? Math.min(100, Math.round((stats.articleTaps / denom) * 100)) : 0,
    avgScrollDepthPct:
      stats.scrollSamples > 0 ? Math.round(stats.scrollDepthSum / stats.scrollSamples) : 0,
    maxScrollDepthPct: stats.maxScrollDepthPct,
  };
}

export function getMetricsSnapshot(): ProductMetricsSnapshot {
  const store = loadStore();
  const d1Date = shiftDateKey(store.firstVisitDate, 1);
  const d7Date = shiftDateKey(store.firstVisitDate, 7);

  const d1Retained = store.activeDates.includes(d1Date);
  const d7Retained = store.activeDates.some((d) => d >= d7Date);

  const sessions = Math.max(1, store.sessionsCount);
  const articlesPerSession = Number((store.totalArticleOpens / sessions).toFixed(1));

  const storiesCompletionRatePct =
    store.storiesStarts > 0
      ? Math.min(100, Math.round((store.storiesCompletions / store.storiesStarts) * 100))
      : 0;

  const shareBase = Math.max(1, store.totalArticleOpens);
  const shareRatePct =
    store.totalShares > 0 ? Math.min(100, Math.round((store.totalShares / shareBase) * 100)) : 0;

  const interactionCount = store.pollVotes + store.quizAnswers;
  const pollQuizBase = Math.max(1, store.totalArticleOpens + store.pollVotes);
  const pollQuizParticipationPct =
    interactionCount > 0 ? Math.min(100, Math.round((interactionCount / pollQuizBase) * 100)) : 0;

  const totalCardsViewed =
    (store.abPollPosition.A.cardsViewed || 0) + (store.abPollPosition.B.cardsViewed || 0);
  const pollParticipationPerCardPct =
    store.pollVotes > 0 && totalCardsViewed > 0
      ? Math.min(100, Math.round((store.pollVotes / totalCardsViewed) * 100))
      : 0;

  const pollShareRatePct =
    store.pollShares > 0
      ? Math.min(100, Math.round((store.pollShares / Math.max(1, store.pollVotes)) * 100))
      : 0;

  const pollNotificationOpenRatePct =
    store.pollNotificationsShown > 0
      ? Math.min(
          100,
          Math.round((store.pollNotificationsOpened / store.pollNotificationsShown) * 100)
        )
      : 0;

  const articleAvgScrollDepthPct =
    store.articleScrollSamples > 0
      ? Math.round(store.articleScrollDepthSum / store.articleScrollSamples)
      : 0;

  const articleCompletionRatePct =
    store.totalArticleOpens > 0
      ? Math.min(100, Math.round((store.articleCompletions / store.totalArticleOpens) * 100))
      : 0;

  const onboardingCompletionRatePct =
    store.onboardingStarts > 0
      ? Math.min(100, Math.round((store.onboardingCompletions / store.onboardingStarts) * 100))
      : 100;

  return {
    d1Retained,
    d7Retained,
    activeDaysCount: store.activeDates.length,
    articlesPerSession,
    currentSessionArticlesCount: store.currentSessionArticles.length,
    storiesCompletionRatePct,
    shareRatePct,
    pollQuizParticipationPct,
    pollParticipationPerCardPct,
    pollShareRatePct,
    pollNotificationOpenRatePct,
    articleAvgScrollDepthPct,
    articleCompletionRatePct,
    aiQuestionsCount: store.aiQuestions,
    audioPlaysCount: store.audioPlays,
    suspiciousVotesFlagged: store.suspiciousVotesFlagged,
    onboardingCompletionRatePct,
    totalEventsCount: store.recentEvents.length,
    abPollExperiment: {
      activeVariant: getAssignedPollVariant(),
      variantA: summarizeVariant('A', 'Varian A · Poll di bawah Intinya', store.abPollPosition.A),
      variantB: summarizeVariant('B', 'Varian B · Poll di atas Intinya (Hook)', store.abPollPosition.B),
    },
    recentEvents: store.recentEvents,
  };
}
