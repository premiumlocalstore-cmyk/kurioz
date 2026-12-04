export type AdminRole = 'super_admin' | 'editor' | 'klien';

export type AdminArticleStatus =
  | 'processing'
  | 'pending_review'
  | 'needs_check'
  | 'draft'
  | 'ready_to_publish'
  | 'scheduled'
  | 'published'
  | 'failed'
  | 'rejected';

export type PipelineStage =
  | 'queued'
  | 'extracting'
  | 'rewriting'
  | 'fact_guard'
  | 'imaging'
  | 'completed'
  | 'failed';

export type CoreCategoryId =
  | 'Teknologi'
  | 'Keuangan'
  | 'Kesehatan'
  | 'Sains'
  | 'Gaya Hidup';

export type ImageSelectionMode = 'ai_illustration' | 'uploaded' | 'licensed_source';

export interface AdminUserRecord {
  id: string;
  email: string;
  name: string;
  role: AdminRole;
  passwordHash: string;
  assignedIndustries?: string[];
  createdAt: string;
}

export interface AdminPublicUser {
  id: string;
  email: string;
  name: string;
  role: AdminRole;
  assignedIndustries?: string[];
  createdAt: string;
}

export interface FactGuardItem {
  id: string;
  kind: 'angka' | 'nama' | 'kutipan' | 'klaim';
  claimText: string;
  sourceExcerpt: string;
  verified: boolean;
}

export interface PipelineLogEntry {
  timestamp: string;
  stage: PipelineStage;
  level: 'info' | 'warn' | 'error';
  message: string;
}

export interface TokenCostRecord {
  promptTokens: number;
  outputTokens: number;
  totalTokens: number;
  estimatedUsd: number;
  estimatedIdr: number;
  callsCount: number;
}

export interface AdminArticlePollOption {
  id: string;
  label: string;
  emoji?: string;
  initialVotes: number;
}

export interface AdminArticlePoll {
  question: string;
  format?: 'chips' | 'emoji';
  kind?: 'opinion' | 'helpful' | 'fact-quiz';
  pollType?: PollTypeCode;
  correctOptionId?: string;
  explanation?: string;
  options: AdminArticlePollOption[];
}

export interface AdminArticleQuiz {
  question: string;
  options: [string, string, string];
  correctIndex: number;
  explanation: string;
}

export interface AdminCarouselSlide {
  role?: 'cover' | 'content' | 'closing';
  slideType?:
    | 'A'
    | 'B'
    | 'C'
    | 'D'
    | 'E'
    | 'F'
    | 'G'
    | 'H'
    | 'I'
    | 'J'
    | 'K'
    | 'L'
    | 'SENSITIVE_FACT';
  badge: string;
  heading: string;
  caption: string;
  bullets?: string[];
  imageUrl?: string;
  sourceName?: string;
  creditLabel?: string;
  needsAdminInput?: boolean;
}

export interface AutoFactCheckItem {
  token: string;
  kind: 'angka' | 'nama';
  foundInSource: boolean;
  location: string;
}

export interface ExtractedSlideText {
  slideNumber: number;
  text: string;
}

export interface ExtractedCoreFacts {
  who: string;
  what: string;
  when: string;
  where: string;
  keyNumbers: string[];
  whyImportant: string;
}

export interface InstagramSourceMeta {
  postUrl: string;
  accountHandle: string; // e.g. @namaakun
  caption: string;
  factCheckUrl: string | null;
  factCheckMediaName: string | null;
  screenshotUrls: string[]; // Admin-only preview, NEVER rendered in reader app
  extractedSlides: ExtractedSlideText[];
  extractedText: string;
  extractedFacts?: ExtractedCoreFacts;
  suggestedCategory?: string | null;
  missingFields: string[];
  autoFactCheck: AutoFactCheckItem[];
  copiedPhrasesOver5Words: string[];
}

export interface InstagramAccountStatRecord {
  handle: string;
  totalCount: number;
  weeklyCount: number;
  weeklySharePct: number;
  exceedsWeeklyLimit: boolean; // > 30%
  lastUsedAt: string;
}

export interface AdminImageSlideLayout {
  layoutVariant: 'editorial_split' | 'bold_stat' | 'quote_highlight' | 'poster_stack';
  themeTone: 'velvet_pink' | 'deep_cobalt' | 'emerald_ink' | 'amber_noir' | 'violet_plum';
  kicker: string;
  heroStat: string;
  heroStatLabel: string;
  displayHeadline: string;
  highlightPhrase: string;
  subDeck: string;
  keyTakeaways: string[];
  swipeCta: string;
}

export interface AdminImageSlide {
  imageUrl: string;
  imageAlt: string;
  promptHint: string;
  mode: ImageSelectionMode;
  aspectRatio: '4:5';
  visualLayout?: AdminImageSlideLayout;
}

export interface AdminArticleRecord {
  id: string;
  sourceUrl: string;
  normalizedUrl: string;
  sourceDomain: string;
  sourceName: string;
  sourceAuthor: string;
  sourcePublishedAt: string;
  originalTitle: string;
  originalContent: string;
  sourceImageUrl: string | null;
  urlVerifiedAt?: string | null;
  urlVerifyStatus?: number | null;

  status: AdminArticleStatus;
  pipelineStage: PipelineStage;
  pipelineProgress: number; // 0..100
  retryCount: number;
  errorMessage: string | null;
  pipelineLogs: PipelineLogEntry[];

  // AI & Editorial fields (all editable)
  title: string;
  category: CoreCategoryId;
  editorialCategory?: string;
  tags: string[];
  readMinutes: number;
  intinya: [string, string, string];
  whyImportant: string;
  paragraphs: string[];
  carouselSlides?: AdminCarouselSlide[];
  imageSlide?: AdminImageSlide;
  contentKind: 'berita' | 'explainer';
  curationLabel: 'Diringkas AI' | 'Dikurasi redaksi';

  // Instagram Manual Curation & Auto Content Engine fields
  sourceKind?: 'rss' | 'manual_url' | 'instagram' | 'auto_engine';
  contentType?: 'berita' | 'edukasi';
  targetUsia?: string[];
  targetProfesi?: string[];
  tagMinat?: string[];
  sources?: Array<{ name: string; url: string }>;
  autoGuardReasons?: string[];
  autoRunId?: string;
  autoFactCheck?: AutoFactCheckItem[];
  instagramHandle?: string;
  instagramPostUrl?: string;
  factCheckUrl?: string | null;
  factCheckMediaName?: string | null;
  officialMediaChecked?: boolean;
  instagramMeta?: InstagramSourceMeta;

  imageMode: ImageSelectionMode;
  imageUrl: string;
  imageAlt: string;
  imagePromptHint: string;

  /** Bagian 4: Content-driven cover (angka | ilustrasi | pertanyaan) */
  cover?: ArticleCoverConfig;
  /** Bagian 3: Poll-First engine metadata */
  pollType?: PollTypeCode;
  pollScore?: number;
  pollCandidates?: PollCandidateWithScore[];
  researchSummary?: ArticleResearchSummary;
  /** Bagian 7: Honest editorial verification flag (true ONLY when human admin reviews & approves) */
  adminReviewed?: boolean;
  adminReviewedBy?: string | null;
  adminReviewedAt?: string | null;
  /** Bagian 6: Pinned Poll Hari Ini flag */
  isPollOfTheDay?: boolean;

  poll: AdminArticlePoll | null;
  quiz: AdminArticleQuiz | null;
  factGuard: FactGuardItem[];

  isSensitive?: boolean;
  aiDetectedSensitive?: boolean;

  includeInStories: boolean;
  scheduledAt: string | null;
  publishedAt: string | null;
  rejectionReason: string | null;

  aiUsage: TokenCostRecord;
  createdBy: string;
  updatedBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface MediaSourceRule {
  domain: string;
  name: string;
  listType: 'whitelist' | 'blacklist';
  hasImageLicense: boolean;
  autoPublish: boolean; // default OFF
  notes: string;
  updatedAt: string;
  updatedBy: string;
}

export interface AuditLogRecord {
  id: string;
  articleId: string | null;
  articleTitle: string | null;
  actorEmail: string;
  actorRole: AdminRole;
  action: string;
  summary: string;
  createdAt: string;
}

export interface ArticleStatsRecord {
  articleId: string;
  title: string;
  category: CoreCategoryId;
  sourceName: string;
  publishedAt: string | null;
  views: number;
  totalReadSeconds: number;
  readSessions: number;
  likes: number;
  saves: number;
  shares: number;
  pollVotes: Record<string, number>;
}

export interface AdminBudgetSettings {
  dailyUsdLimit: number;
  usdToIdrRate: number;
}

export interface AdminPollModerationOption {
  id: string;
  label: string;
  emoji?: string;
  votes: number;
  pct: number;
}

export type PollModerationStatus = 'active' | 'completed' | 'suspended';

export interface AdminPollModerationItem {
  articleId: string;
  title: string;
  category: CoreCategoryId;
  sourceName: string;
  question: string;
  isSensitive: boolean;
  status: PollModerationStatus;
  totalVotes: number;
  suspiciousVotes: number;
  suspiciousReasons: string[];
  isFeatured: boolean;
  options: AdminPollModerationOption[];
  closedAt: string | null;
  closedBy: string | null;
}

export interface PollEnginePublicSnapshot {
  featuredPollArticleId: string | null;
  pollOfTheDayId?: string | null;
  closedPollIds: string[];
  pollTallies: Record<string, Record<string, number>>;
  pollSegments?: Record<string, PollSegmentBreakdown>;
  suspiciousVotesTotal: number;
}

// ================= AUTO NEWS SOURCING TYPES =================

export type SourcingCategoryId =
  | 'Teknologi'
  | 'Ekonomi'
  | 'Politik'
  | 'Kesehatan'
  | 'Olahraga'
  | 'Hiburan'
  | 'Gaya Hidup'
  | 'Sains';

export type SourcingSourceType = 'rss' | 'google_news' | 'news_api';
export type NewsApiProvider = 'newsdata' | 'gnews' | 'currents';
export type TrustWeight = 1 | 2 | 3 | 4 | 5;

export interface AutoSourcingSource {
  id: string;
  name: string;
  type: SourcingSourceType;
  url?: string;
  query?: string;
  generatedFeedUrl?: string;
  apiProvider?: NewsApiProvider;
  defaultCategory: SourcingCategoryId;
  trustWeight: TrustWeight;
  active: boolean;
  domain: string;
  rateLimitMs: number;
  lastFetchedAt: string | null;
  lastSuccessAt: string | null;
  latestItemPublishedAt?: string | null;
  staleAutoDisabledAt?: string | null;
  consecutiveFailures: number;
  lastError: string | null;
  totalItemsFetched: number;
  createdAt: string;
  updatedAt: string;
}

export interface AutoSourcingConfig {
  enabled: boolean;
  intervalMinutes: number;
  scoreThreshold: number;
  maxClustersPerDay: number;
  categoryQuotas: Record<SourcingCategoryId, number>;
  autoPublishTrust5NonSensitive: boolean;
  respectRobotsTxt: boolean;
  lastRunAt: string | null;
  nextRunAt: string | null;
  quotaPausedUntil?: string | null;
  quotaPauseReason?: string | null;
}

export interface ClusterSourceItem {
  url: string;
  normalizedUrl: string;
  domain: string;
  sourceId: string;
  sourceName: string;
  sourceType: SourcingSourceType;
  trustWeight: TrustWeight;
  title: string;
  snippet: string;
  publishedAt: string;
}

export interface ClusterAiFlags {
  isSensitive: boolean;
  isClickbait: boolean;
  isOpinionOrAdvertorial: boolean;
  isUnverifiedHoax: boolean;
}

export interface ClusterScoreBreakdown {
  publicImportance: number;
  discussionPotential: number;
  freshness: number;
  mediaCoverage: number;
  categoryFit: number;
}

export interface ClusterKeywordMatch {
  matchedCategory: SourcingCategoryId | null;
  matchedKeywords: string[];
  confidence: 'high' | 'medium' | 'low';
}

export type StoryClusterStatus =
  | 'scored'
  | 'below_threshold'
  | 'quota_skipped'
  | 'queued_pipeline'
  | 'ready_review'
  | 'approved'
  | 'scheduled'
  | 'rejected'
  | 'auto_published'
  | 'failed';

export interface StoryCluster {
  id: string;
  canonicalTitle: string;
  category: SourcingCategoryId;
  categorySource?: 'feed_default' | 'keyword_match';
  keywordMatch?: ClusterKeywordMatch;
  categoryValidated?: boolean;
  categoryValidationNote?: string | null;
  primarySource: ClusterSourceItem;
  sources: ClusterSourceItem[];
  aiScore: number;
  scoreBreakdown: ClusterScoreBreakdown;
  aiReason: string;
  flags: ClusterAiFlags;
  status: StoryClusterStatus;
  linkedArticleId: string | null;
  scheduledAt: string | null;
  rejectionReason: string | null;
  reviewedBy: string | null;
  reviewedAt: string | null;
  aiCostUsd: number;
  aiCostIdr: number;
  createdAt: string;
  updatedAt: string;
}

export interface SourcingRejectionFeedback {
  id: string;
  clusterId: string;
  title: string;
  category: SourcingCategoryId;
  aiScore: number;
  reason: string;
  actorEmail: string;
  createdAt: string;
}

export type SourcingSourceHealthStatus =
  | 'active_ok'
  | 'ready'
  | 'degraded'
  | 'error'
  | 'stale_inactive'
  | 'optional_unconfigured'
  | 'disabled';

export interface SourcingSourceStatusSummary {
  sourceId: string;
  role: 'primary' | 'optional';
  status: SourcingSourceHealthStatus;
  label: string;
  detail: string;
  requiresApiKey: boolean;
  apiKeyEnvVar?: 'NEWSDATA_API_KEY' | 'GNEWS_API_KEY' | 'CURRENTS_API_KEY';
  apiKeyConfigured: boolean;
}

export interface SourcingStaleAlert {
  sourceId: string;
  sourceName: string;
  category: SourcingCategoryId;
  latestItemPublishedAt: string | null;
  hoursSinceUpdate: number;
  disabledAt: string;
}

export interface SourcingFeedTestItem {
  title: string;
  url: string;
  publishedAt: string | null;
  matchedCategory: SourcingCategoryId | null;
  matchedKeywords: string[];
}

export interface SourcingFeedTestResult {
  ok: boolean;
  resolvedUrl: string;
  itemCount: number;
  latestPublishedAt: string | null;
  hoursSinceLatest: number | null;
  isStale48h: boolean;
  items: SourcingFeedTestItem[];
}

export interface SourcingFetchRunError {
  sourceId: string;
  sourceName: string;
  message: string;
}

export interface SourcingFetchRunLog {
  id: string;
  startedAt: string;
  finishedAt: string;
  trigger: 'scheduler' | 'cloud_scheduler' | 'manual';
  actorEmail: string;
  mode?: 'rss_only' | 'rss_plus_api';
  skippedOptionalSources?: number;
  itemsFetched: number;
  newItemsAfterDedup: number;
  clustersCreated: number;
  clustersPassedThreshold: number;
  clustersSentToPipeline: number;
  aiCostUsd: number;
  aiCostIdr: number;
  errors: SourcingFetchRunError[];
}

export interface SourcingDailyMetrics {
  date: string;
  itemsFetched: number;
  passedSelection: number;
  approved: number;
  rejected: number;
  autoPublished: number;
  aiCostUsd: number;
  aiCostIdr: number;
}

export interface SourcingOverviewResponse {
  config: AutoSourcingConfig;
  sourcingMode: 'rss_only' | 'rss_plus_api';
  sources: AutoSourcingSource[];
  sourceStatuses: Record<string, SourcingSourceStatusSummary>;
  clusters: StoryCluster[];
  dailyMetrics: SourcingDailyMetrics[];
  recentRuns: SourcingFetchRunLog[];
  rejectionFeedback: SourcingRejectionFeedback[];
  alerts: Array<{
    sourceId: string;
    sourceName: string;
    consecutiveFailures: number;
    lastError: string;
    lastFetchedAt: string | null;
  }>;
  staleAlerts: SourcingStaleAlert[];
  secretStatus: {
    newsdataConfigured: boolean;
    gnewsConfigured: boolean;
    currentsConfigured: boolean;
    schedulerSecretConfigured: boolean;
    geminiConfigured: boolean;
  };
  isRunning: boolean;
}

export type PollTypeCode =
  | 'PILIH_AB'
  | 'PREDIKSI'
  | 'PENGALAMAN'
  | 'NIAT'
  | 'MITOS_FAKTA';

export type ArticleCoverType = 'angka' | 'ilustrasi' | 'pertanyaan';

export interface ArticleCoverConfig {
  type: ArticleCoverType;
  /** COVER ANGKA: huge statistic e.g. "Rp 15.000", "42%", "1,2 Juta" */
  statValue?: string;
  /** COVER ANGKA: 1-line context <= 10 words */
  statContext?: string;
  /** COVER ILUSTRASI KHUSUS: generated image URL (/uploads/covers/...) */
  illustrationUrl?: string;
  /** COVER ILUSTRASI KHUSUS: short hook title <= 8 words */
  hookTitle?: string;
  /** COVER ILUSTRASI KHUSUS: prompt used for generation */
  illustrationPrompt?: string;
  /** COVER PERTANYAAN: poll question text */
  questionText?: string;
  /** COVER PERTANYAAN: 2-3 contrasting option chips */
  optionChips?: string[];
  /** Official media credit displayed small at bottom */
  sourceLabel?: string;
}

export interface PollCandidateScoreBreakdown {
  kepentinganPribadi: number; // 1..5
  duaSisiNyata: number; // 1..5
  jawabTigaDetik: number; // 1..5
  spesifikBerita: number; // 1..5
  rataRata: number; // 1..5
}

export interface PollCandidateWithScore {
  id: string;
  pollType: PollTypeCode;
  question: string;
  options: Array<{ id: string; label: string }>;
  correctOptionId?: string;
  explanation?: string;
  scores: PollCandidateScoreBreakdown;
  rationale?: string;
  selected?: boolean;
}

export interface ArticleResearchSummary {
  topicHeadline: string;
  publishedAtHint?: string;
  factPoints: string[];
  keyNumbers: string[];
  keyNames: string[];
  sources: Array<{ name: string; url: string }>;
}

export interface BaselineCsvRow {
  id: string;
  judul: string;
  kategori: string;
  impresi_kartu: number;
  jumlah_vote: number;
  vote_rate_pct: number;
}

export interface BaselineCsvSnapshot {
  capturedAt: string;
  totalArticles: number;
  totalImpressions: number;
  totalVotes: number;
  avgVoteRatePct: number;
  rows: BaselineCsvRow[];
  csvContent: string;
}

export interface PollOfTheDayRecord {
  dateWib: string; // YYYY-MM-DD
  articleId: string;
  title: string;
  pollQuestion: string;
  pollScore: number;
  selectedAt: string;
  source: 'auto_06wib' | 'manual_admin' | 'created_fresh';
}

export interface PollSegmentBreakdown {
  byAge: Array<{
    segment: string;
    totalVotes: number;
    counts: Record<string, number>;
  }>;
  byProfession: Array<{
    segment: string;
    totalVotes: number;
    counts: Record<string, number>;
  }>;
}

export interface AutoContentEngineConfig {
  paused: boolean;
  /** Active schedule window in WIB (default 07.00 - 21.00) */
  daytimeStartWib: number; // default 7
  daytimeEndWib: number; // default 21
  /** Total contents created per hourly run (default 2 -> ~30/day) */
  totalPerHour: number; // default 2
  /** Target berita share percentage (default 60%, edukasi 40%) */
  newsRatioPct: number; // default 60
  /** Legacy fields kept compatible for existing callers */
  daytimeNewsCount: number; // default 1-2
  daytimeEduCount: number; // default 0-1
  nightEduCount: number; // default 0 (inactive outside 07.00-21.00)
  /** Hour in WIB to pick/create Poll Hari Ini (default 6 = 06.00 WIB) */
  pollOfDayHourWib: number; // default 6
  monthlyBudgetWarnIdr: number; // default 1_500_000
  researchModel: string; // gemini-4-hydrogen (grounded)
  writerModel: string; // gemini-3.1-flash-lite (ungrounded)
  imageModel: string; // gemini-3.1-flash-lite-image (custom covers)
  lastWeeklyTopicGenAt: string | null;
  updatedAt: string;
}

export interface EducationTopicRecord {
  id: string;
  category: string;
  targetAgeRanges: string[];
  targetProfessions: string[];
  title: string;
  angleHint: string;
  preferredPollType?: PollTypeCode;
  needsLiveFacts: boolean;
  createdAt: string;
  createdBy: 'seed' | 'ai_weekly' | 'admin';
  lastUsedAt: string | null;
}

export interface DiscardedCandidateLog {
  title: string;
  kind: 'berita' | 'edukasi';
  category: string;
  pollScore?: number;
  reason: string;
}

export interface AutoContentRunItemSummary {
  slotIndex: number;
  kind: 'berita' | 'edukasi';
  category: string;
  targetAge: string;
  targetProfession: string;
  title: string;
  pollType?: PollTypeCode;
  pollScore?: number;
  coverType?: ArticleCoverType;
  outcome: 'published' | 'review' | 'discarded' | 'failed';
  articleId: string | null;
  reasons: string[];
}

export interface AutoContentEngineRunLog {
  id: string;
  trigger: 'cloud_scheduler' | 'scheduler' | 'manual' | 'poll_of_day';
  actorEmail: string;
  startedAt: string;
  finishedAt: string;
  wibHour: number;
  wibLabel: string;
  slotsPlanned: number;
  newsPlanned: number;
  eduPlanned: number;
  candidatesFound: number;
  discardedCandidates: DiscardedCandidateLog[];
  createdCount: number;
  publishedCount: number;
  reviewCount: number;
  discardedCount: number;
  failedCount: number;
  groundedCallsCount: number; // strictly <= 1 per run
  searchQueryCount: number;
  writerCallsCount: number;
  imagesGeneratedCount: number;
  inputTokens: number;
  outputTokens: number;
  estimatedUsd: number;
  estimatedIdr: number;
  error: string | null;
  items: AutoContentRunItemSummary[];
}

export interface AutoContentMonthlyCostSummary {
  monthKey: string; // YYYY-MM
  runsCount: number;
  totalCreated: number;
  totalPublished: number;
  totalReview: number;
  totalDiscarded: number;
  totalSearchQueries: number;
  totalImagesGenerated: number;
  currentMonthUsd: number;
  currentMonthIdr: number;
  projectedMonthUsd: number;
  projectedMonthIdr: number;
  budgetWarnIdr: number;
  exceedsBudgetWarning: boolean;
}

export interface AutoContentEngineOverviewResponse {
  config: AutoContentEngineConfig;
  isRunning: boolean;
  schedulerSecretConfigured: boolean;
  geminiConfigured: boolean;
  currentWibHour: number;
  activeUsers7d: number;
  categoryWeights: Record<string, number>;
  pollOfTheDay: PollOfTheDayRecord | null;
  monthlyCost: AutoContentMonthlyCostSummary;
  recentRuns: AutoContentEngineRunLog[];
  reviewQueue: AdminArticleRecord[];
  educationTopics: EducationTopicRecord[];
  segmentCoverage24h: {
    ages: Record<string, number>;
    professions: Record<string, number>;
  };
}

export interface AdminAnalyticsContentRow {
  articleId: string;
  title: string;
  editorialCategory: string;
  contentType: 'berita' | 'edukasi';
  pollType: PollTypeCode | 'UNKNOWN';
  coverType: ArticleCoverType;
  pollScore: number | null;
  publishedAt: string | null;
  adminReviewed: boolean;
  isPollOfTheDay: boolean;
  impressions: number;
  votes: number;
  voteRatePct: number;
  shares: number;
  likes: number;
  saves: number;
}

export interface AdminAnalyticsGroupSummary {
  key: string;
  label: string;
  count: number;
  impressions: number;
  votes: number;
  avgVoteRatePct: number;
}

export interface AdminAnalyticsOverviewResponse {
  generatedAt: string;
  currentTotals: {
    totalPublished: number;
    totalImpressions: number;
    totalVotes: number;
    avgVoteRatePct: number;
    totalShares: number;
  };
  baseline: {
    available: boolean;
    capturedAt: string | null;
    totalArticles: number;
    totalImpressions: number;
    totalVotes: number;
    avgVoteRatePct: number;
    deltaVoteRatePct: number | null;
  };
  byPollType: AdminAnalyticsGroupSummary[];
  byCategory: AdminAnalyticsGroupSummary[];
  perContent: AdminAnalyticsContentRow[];
}






