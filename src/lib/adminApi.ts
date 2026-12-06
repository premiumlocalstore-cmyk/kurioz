import type {
  AdminArticleRecord,
  AdminBudgetSettings,
  AdminPublicUser,
  AdminRole,
  ArticleStatsRecord,
  AuditLogRecord,
  CoreCategoryId,
  ImageSelectionMode,
  MediaSourceRule,
  TokenCostRecord,
} from '../admin-server/types';

export class AdminApiError extends Error {
  status: number;
  code?: string;
  retryAfterSeconds?: number;

  constructor(message: string, status: number, code?: string, retryAfterSeconds?: number) {
    super(message);
    this.status = status;
    this.code = code;
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

async function adminFetch<T>(
  path: string,
  options: RequestInit & { passive?: boolean } = {}
): Promise<T> {
  const { passive, headers, ...rest } = options;
  const mergedHeaders: Record<string, string> = {
    'X-Requested-With': 'PahamAdmin',
    ...(passive ? { 'X-Paham-Passive': '1' } : {}),
    ...(rest.body ? { 'Content-Type': 'application/json' } : {}),
    ...(headers as Record<string, string> | undefined),
  };

  const res = await fetch(`/api/admin${path}`, {
    ...rest,
    credentials: 'include',
    headers: mergedHeaders,
  });

  const data = (await res.json().catch(() => ({}))) as {
    error?: string;
    code?: string;
    retryAfterSeconds?: number;
  };

  if (!res.ok) {
    throw new AdminApiError(
      data.error || `Permintaan gagal (${res.status}).`,
      res.status,
      data.code,
      data.retryAfterSeconds
    );
  }

  return data as T;
}

export const adminApi = {
  getAuthStatus: () => adminFetch<{ needsSetup: boolean }>('/auth/status'),

  setupFirstAdmin: (payload: { email: string; name: string; password: string }) =>
    adminFetch<{ user: AdminPublicUser; idleExpiresAt: number }>('/auth/setup', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  login: (payload: { email: string; password: string }) =>
    adminFetch<{ user: AdminPublicUser; idleExpiresAt: number }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  loginWithGoogle: (idToken: string) =>
    adminFetch<{ user: AdminPublicUser; idleExpiresAt: number }>('/auth/google', {
      method: 'POST',
      body: JSON.stringify({ idToken }),
    }),

  getDemoAccountStatus: () =>
    adminFetch<{
      ok: boolean;
      enabled: boolean;
      configured: boolean;
      canClaim: boolean;
      username: string;
      email: string;
      displayName: string;
    }>('/demo-account/status'),

  updateDemoAccountCredentials: (payload: {
    username?: string;
    email?: string;
    displayName?: string;
    password: string;
  }) =>
    adminFetch<{
      ok: boolean;
      user: { uid: string; username: string; email: string; displayName: string };
    }>('/demo-account/credentials', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  me: (passive = false) =>
    adminFetch<{ user: AdminPublicUser; idleExpiresAt: number }>('/auth/me', { passive }),

  logout: () => adminFetch<{ ok: boolean }>('/auth/logout', { method: 'POST' }),

  listUsers: () => adminFetch<{ users: AdminPublicUser[] }>('/users'),

  createUser: (payload: {
    email: string;
    name: string;
    password: string;
    role: AdminRole;
    assignedIndustries?: string[];
  }) =>
    adminFetch<{ user: AdminPublicUser }>('/users', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateUserIndustries: (id: string, assignedIndustries: string[]) =>
    adminFetch<{ ok: boolean; assignedIndustries: string[] }>(
      `/users/${encodeURIComponent(id)}/industries`,
      {
        method: 'PUT',
        body: JSON.stringify({ assignedIndustries }),
      }
    ),

  deleteUser: (id: string) =>
    adminFetch<{ ok: boolean }>(`/users/${encodeURIComponent(id)}`, { method: 'DELETE' }),

  uploadImage: (dataUrl: string) =>
    adminFetch<{ imageUrl: string }>('/upload-image', {
      method: 'POST',
      body: JSON.stringify({ dataUrl }),
    }),

  ingestLinks: (payload: {
    urls: string[];
    category?: CoreCategoryId | '';
    imageMode: ImageSelectionMode;
    uploadedImageUrl?: string;
    manualSourceText?: string;
  }) =>
    adminFetch<{
      accepted: AdminArticleRecord[];
      rejected: Array<{ url: string; reason: string; existingArticleId?: string }>;
    }>('/articles/ingest', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  listArticles: (
    filters: {
      status?: string;
      category?: string;
      source?: string;
      dateRange?: string;
      search?: string;
    } = {},
    passive = false
  ) => {
    const params = new URLSearchParams();
    if (filters.status && filters.status !== 'all') params.set('status', filters.status);
    if (filters.category && filters.category !== 'all') params.set('category', filters.category);
    if (filters.source && filters.source !== 'all') params.set('source', filters.source);
    if (filters.dateRange && filters.dateRange !== 'all') params.set('dateRange', filters.dateRange);
    if (filters.search?.trim()) params.set('search', filters.search.trim());
    const qs = params.toString();
    return adminFetch<{ articles: AdminArticleRecord[] }>(`/articles${qs ? `?${qs}` : ''}`, {
      passive,
    });
  },

  getArticle: (id: string) =>
    adminFetch<{ article: AdminArticleRecord; sourceRule: MediaSourceRule | null }>(
      `/articles/${encodeURIComponent(id)}`
    ),

  updateArticle: (id: string, patch: Partial<AdminArticleRecord>) =>
    adminFetch<{ article: AdminArticleRecord }>(`/articles/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    }),

  regenerateSection: (
    id: string,
    section: 'title' | 'summary' | 'image' | 'imageSlide',
    promptHint?: string
  ) =>
    adminFetch<{ article: AdminArticleRecord }>(
      `/articles/${encodeURIComponent(id)}/regenerate`,
      {
        method: 'POST',
        body: JSON.stringify({ section, promptHint }),
      }
    ),

  regenerateCarouselSlide: (
    id: string,
    payload: {
      slideIndex: number;
      slideType: string;
      currentSlides?: AdminArticleRecord['carouselSlides'];
    }
  ) =>
    adminFetch<{
      article: AdminArticleRecord;
      regeneratedSlide: NonNullable<AdminArticleRecord['carouselSlides']>[number];
    }>(`/articles/${encodeURIComponent(id)}/carousel-slide/regenerate`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  generateSlide: (
    id: string,
    payload: {
      title: string;
      paragraphs: string[];
      intinya?: string[];
      whyImportant?: string;
      category?: CoreCategoryId;
      promptHint?: string;
    }
  ) =>
    adminFetch<{
      article: AdminArticleRecord;
      layout: import('../admin-server/types').AdminImageSlideLayout;
    }>(`/articles/${encodeURIComponent(id)}/generate-slide`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  articleAction: (
    id: string,
    payload: {
      action: 'ready_to_publish' | 'publish' | 'schedule' | 'draft' | 'reject' | 'unpublish';
      scheduledAt?: string;
      reason?: string;
    }
  ) =>
    adminFetch<{ article: AdminArticleRecord }>(`/articles/${encodeURIComponent(id)}/action`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  retryArticle: (id: string) =>
    adminFetch<{ article: AdminArticleRecord }>(`/articles/${encodeURIComponent(id)}/retry`, {
      method: 'POST',
    }),

  deleteArticle: (id: string) =>
    adminFetch<{ ok: boolean }>(`/articles/${encodeURIComponent(id)}`, { method: 'DELETE' }),

  listSources: () => adminFetch<{ sources: MediaSourceRule[] }>('/sources'),

  saveSource: (payload: {
    domain: string;
    name: string;
    listType: 'whitelist' | 'blacklist';
    hasImageLicense: boolean;
    autoPublish: boolean;
    notes: string;
  }) =>
    adminFetch<{ source: MediaSourceRule }>('/sources', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  deleteSource: (domain: string) =>
    adminFetch<{ ok: boolean }>(`/sources/${encodeURIComponent(domain)}`, { method: 'DELETE' }),

  listAuditLogs: (limit = 100) =>
    adminFetch<{ logs: AuditLogRecord[] }>(`/audit-logs?limit=${limit}`),

  getStats: () =>
    adminFetch<{
      summary: {
        publishedToday: number;
        totalPublishedAdmin: number;
        pendingReviewCount: number;
        processingCount: number;
        failedCount: number;
        totalViews: number;
        topArticle: ArticleStatsRecord | null;
        topCategory: CoreCategoryId;
        totalAiTokens: number;
        totalAiUsd: number;
        totalAiIdr: number;
        todayAiUsd: number;
        todayAiIdr: number;
        budget: AdminBudgetSettings;
      };
      perArticle: Array<
        ArticleStatsRecord & {
          avgReadSeconds: number;
          aiUsage: TokenCostRecord | null;
        }
      >;
    }>('/stats'),

  updateBudget: (payload: AdminBudgetSettings) =>
    adminFetch<{ budget: AdminBudgetSettings }>('/settings/budget', {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  listPolls: () =>
    adminFetch<{
      polls: import('../admin-server/types').AdminPollModerationItem[];
      featuredPollArticleId: string | null;
    }>('/polls'),

  setPollStatus: (
    articleId: string,
    status: import('../admin-server/types').PollModerationStatus
  ) =>
    adminFetch<{ ok: boolean; status: import('../admin-server/types').PollModerationStatus }>(
      `/polls/${encodeURIComponent(articleId)}/status`,
      {
        method: 'POST',
        body: JSON.stringify({ status }),
      }
    ),

  setFeaturedPoll: (articleId: string | null) =>
    adminFetch<{ ok: boolean; featuredPollArticleId: string | null }>('/polls/featured', {
      method: 'POST',
      body: JSON.stringify({ articleId }),
    }),

  // ================= BAGIAN 0 & 9: ANALITIK & BASELINE CSV =================

  getAnalyticsOverview: () =>
    adminFetch<import('../admin-server/types').AdminAnalyticsOverviewResponse>(
      '/analytics/overview'
    ),

  getBaselineCsvDownloadUrl: () => '/api/admin/analytics/baseline-csv',

  selectArticlePollCandidate: (articleId: string, candidateId: string) =>
    adminFetch<{ article: AdminArticleRecord }>(
      `/articles/${encodeURIComponent(articleId)}/select-poll-candidate`,
      {
        method: 'POST',
        body: JSON.stringify({ candidateId }),
      }
    ),

  purgeAllContent: () =>
    adminFetch<{ ok: boolean; deletedArticles: number; deletedVotes: number }>(
      '/purge-all-content',
      { method: 'POST' }
    ),

  // ================= MESIN KONTEN BERBASIS POLL =================

  getContentEngineOverview: () =>
    adminFetch<import('../admin-server/types').AutoContentEngineOverviewResponse>(
      '/content-engine/overview'
    ),

  updateContentEngineConfig: (
    payload: Partial<import('../admin-server/types').AutoContentEngineConfig>
  ) =>
    adminFetch<{ config: import('../admin-server/types').AutoContentEngineConfig }>(
      '/content-engine/config',
      {
        method: 'PUT',
        body: JSON.stringify(payload),
      }
    ),

  runContentEngineNow: () =>
    adminFetch<{ ok: boolean; run: import('../admin-server/types').AutoContentEngineRunLog }>(
      '/content-engine/run',
      { method: 'POST' }
    ),

  selectPollOfTheDayNow: () =>
    adminFetch<{
      ok: boolean;
      record: import('../admin-server/types').PollOfTheDayRecord | null;
      articleId: string | null;
    }>('/content-engine/select-poll-of-day', { method: 'POST' }),

  addEducationTopic: (payload: {
    category: string;
    title: string;
    angleHint?: string;
    targetAgeRanges?: string[];
    targetProfessions?: string[];
    needsLiveFacts?: boolean;
  }) =>
    adminFetch<{ topic: import('../admin-server/types').EducationTopicRecord }>(
      '/content-engine/topics',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    ),

  generateWeeklyEducationTopics: (count = 50) =>
    adminFetch<{
      ok: boolean;
      addedCount: number;
      topics: import('../admin-server/types').EducationTopicRecord[];
      estimatedUsd: number;
    }>('/content-engine/topics/generate-weekly', {
      method: 'POST',
      body: JSON.stringify({ count }),
    }),

  deleteEducationTopic: (id: string) =>
    adminFetch<{ ok: boolean }>(`/content-engine/topics/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  // ================= KARTU POLLING PERDEBATAN RINGAN (BAGIAN 0–8) =================

  listDebateCards: (passive = false) =>
    adminFetch<{
      cards: Array<
        import('../lib/pollDebateTypes').DebatePollCardRecord & {
          totalVotes: number;
          voteRatePct: number;
        }
      >;
      settings: import('../lib/pollDebateTypes').DebateAdminSettings;
      baseline: {
        exportedAt: string;
        rowCount: number;
        purgedArticlesCount: number;
        purgedVotesCount: number;
      } | null;
    }>('/poll-cards', { passive }),

  getDebateCard: (id: string) =>
    adminFetch<{
      card: import('../lib/pollDebateTypes').DebatePollCardRecord & {
        totalVotes: number;
        voteRatePct: number;
      };
    }>(`/poll-cards/${encodeURIComponent(id)}`),

  createDebateCard: (payload: import('../admin-server/debatePollStore').SaveDebateCardInput) =>
    adminFetch<{ card: import('../lib/pollDebateTypes').DebatePollCardRecord }>('/poll-cards', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateDebateCard: (
    id: string,
    payload: Partial<import('../admin-server/debatePollStore').SaveDebateCardInput>
  ) =>
    adminFetch<{
      card: import('../lib/pollDebateTypes').DebatePollCardRecord;
      lockedQuestionAndOptions: boolean;
    }>(`/poll-cards/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  duplicateDebateCard: (id: string) =>
    adminFetch<{ card: import('../lib/pollDebateTypes').DebatePollCardRecord }>(
      `/poll-cards/${encodeURIComponent(id)}/duplicate`,
      { method: 'POST' }
    ),

  archiveDebateCard: (id: string) =>
    adminFetch<{ card: import('../lib/pollDebateTypes').DebatePollCardRecord }>(
      `/poll-cards/${encodeURIComponent(id)}/archive`,
      { method: 'POST' }
    ),

  setPollOfTheDayCard: (id: string) =>
    adminFetch<{ card: import('../lib/pollDebateTypes').DebatePollCardRecord }>(
      `/poll-cards/${encodeURIComponent(id)}/poll-of-day`,
      { method: 'POST' }
    ),

  retryDebateCard: (id: string) =>
    adminFetch<{
      card: import('../lib/pollDebateTypes').DebatePollCardRecord;
      coverError: string | null;
    }>(`/poll-cards/${encodeURIComponent(id)}/retry`, { method: 'POST' }),

  regenerateDebateCardPhoto: (id: string, adminNote?: string) =>
    adminFetch<{
      card: import('../lib/pollDebateTypes').DebatePollCardRecord;
      variations: Array<{ url: string; prompt: string }>;
      status: 'ready' | 'failed';
      error?: string;
    }>(`/poll-cards/${encodeURIComponent(id)}/regenerate-photo`, {
      method: 'POST',
      body: JSON.stringify({ adminNote }),
    }),

  generateDebateAiDraft: (payload: {
    topic: string;
    category?: string;
    jenisKartu?: 'RINGAN' | 'INSIGHT';
    kategoriIndustri?: string;
    tujuanInsight?: string;
    existingContext?: string;
    existingQuestion?: string;
    existingOptions?: Array<{ id: string; label: string }>;
    generateCover?: boolean;
    photoCount?: 1 | 2;
  }) =>
    adminFetch<{
      draft: import('../admin-server/debateAiService').AiGeneratedDebateDraft;
      coverVariations: Array<{ url: string; prompt: string }>;
      coverPhotoStatus: 'ready' | 'failed' | 'missing';
      coverError: string | null;
      validation: import('../lib/pollDebateTypes').DebateValidationResult;
    }>('/poll-cards/ai-draft', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  generateDebateCoverPhoto: (payload: {
    topic: string;
    category?: string;
    sceneHint?: string;
    adminNote?: string;
    count?: 1 | 2;
  }) =>
    adminFetch<{
      variations: Array<{ url: string; prompt: string }>;
      promptUsed: string;
      generatedCount: number;
      estimatedUsd: number;
      status: 'ready' | 'failed';
      error?: string;
    }>('/poll-cards/generate-photo', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  uploadDebateCoverPhoto: (dataUrl: string, title?: string) =>
    adminFetch<{ url: string; isAiGenerated: boolean }>('/poll-cards/upload-photo', {
      method: 'POST',
      body: JSON.stringify({ dataUrl, title }),
    }),

  parseBulkDebateText: (text: string) =>
    adminFetch<{ items: import('../lib/pollDebateTypes').ParsedBulkDebateCard[] }>(
      '/poll-cards/bulk-parse',
      {
        method: 'POST',
        body: JSON.stringify({ text }),
      }
    ),

  bulkSaveDebateCards: (payload: {
    items: import('../admin-server/debatePollStore').SaveDebateCardInput[];
    mode: 'draft' | 'auto_schedule' | 'publish_now';
    perDay?: number;
    wibHours?: string[];
  }) =>
    adminFetch<{
      created: import('../lib/pollDebateTypes').DebatePollCardRecord[];
      skipped: Array<{ title: string; reason: string }>;
    }>('/poll-cards/bulk-save', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getDebateSettings: () =>
    adminFetch<{ settings: import('../lib/pollDebateTypes').DebateAdminSettings }>('/poll-settings'),

  updateDebateSettings: (
    patch: Partial<import('../lib/pollDebateTypes').DebateAdminSettings>
  ) =>
    adminFetch<{ settings: import('../lib/pollDebateTypes').DebateAdminSettings }>('/poll-settings', {
      method: 'PUT',
      body: JSON.stringify(patch),
    }),

  getInsights: (params: {
    industry?: string;
    jenis?: string;
    fromDate?: string;
    toDate?: string;
    excludeTooFast?: boolean;
    excludeAdminOrTest?: boolean;
    excludeRefPoll?: boolean;
    sponsoredOnly?: boolean;
  } = {}) => {
    const qs = new URLSearchParams();
    if (params.industry && params.industry !== 'Semua') qs.set('industry', params.industry);
    if (params.jenis && params.jenis !== 'Semua') qs.set('jenis', params.jenis);
    if (params.fromDate) qs.set('fromDate', params.fromDate);
    if (params.toDate) qs.set('toDate', params.toDate);
    if (params.excludeTooFast === false) qs.set('excludeTooFast', 'false');
    if (params.excludeAdminOrTest === false) qs.set('excludeAdminOrTest', 'false');
    if (params.excludeRefPoll === true) qs.set('excludeRefPoll', 'true');
    if (params.sponsoredOnly) qs.set('sponsoredOnly', 'true');
    const q = qs.toString();
    return adminFetch<import('../admin-server/debatePollStore').DebateInsightsPayload>(
      `/insights${q ? `?${q}` : ''}`
    );
  },

  getInsightsCsvExportUrl: (params: {
    industry?: string;
    jenis?: string;
    fromDate?: string;
    toDate?: string;
    excludeTooFast?: boolean;
    excludeAdminOrTest?: boolean;
    excludeRefPoll?: boolean;
    sponsoredOnly?: boolean;
  } = {}) => {
    const qs = new URLSearchParams();
    if (params.industry && params.industry !== 'Semua') qs.set('industry', params.industry);
    if (params.jenis && params.jenis !== 'Semua') qs.set('jenis', params.jenis);
    if (params.fromDate) qs.set('fromDate', params.fromDate);
    if (params.toDate) qs.set('toDate', params.toDate);
    if (params.excludeTooFast === false) qs.set('excludeTooFast', 'false');
    if (params.excludeAdminOrTest === false) qs.set('excludeAdminOrTest', 'false');
    if (params.excludeRefPoll === true) qs.set('excludeRefPoll', 'true');
    if (params.sponsoredOnly) qs.set('sponsoredOnly', 'true');
    const q = qs.toString();
    return `/api/admin/insights/export-csv${q ? `?${q}` : ''}`;
  },

  // ================= MODERASI & ANALITIK KOMENTAR =================

  getCommentsOverview: (passive = false) =>
    adminFetch<import('../lib/debateCommentTypes').AdminCommentsOverviewResponse>(
      '/comments/overview',
      { passive }
    ),

  moderateComment: (commentId: string, action: 'approve' | 'delete') =>
    adminFetch<{ ok: boolean; status?: string }>(
      `/comments/${encodeURIComponent(commentId)}/moderate`,
      {
        method: 'POST',
        body: JSON.stringify({ action }),
      }
    ),

  setUserCommentBan: (userId: string, banned: boolean, reason?: string) =>
    adminFetch<{ ok: boolean; banned: boolean }>(
      `/comments/users/${encodeURIComponent(userId)}/ban`,
      {
        method: 'POST',
        body: JSON.stringify({ banned, reason }),
      }
    ),

  postOfficialCommentReply: (payload: { cardId: string; parentId?: string | null; body: string }) =>
    adminFetch<{ ok: boolean; comment?: import('../lib/debateCommentTypes').PublicDebateComment }>(
      '/comments/official-reply',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    ),

  getTopicSuggestions: (silent = false) =>
    adminFetch<{
      suggestions: Array<
        import('../lib/pointsSystem').TopicSuggestionPublicItem & {
          adminNote?: string | null;
        }
      >;
      pendingCount: number;
      weeklyPoll: {
        weekKey: string;
        candidates: import('../lib/pointsSystem').WeeklyPollCandidateItem[];
        totalVotes: number;
        userVoteCandidateId: string | null;
      };
    }>('/topic-suggestions', { passive: silent }),

  actionTopicSuggestion: (
    id: string,
    action: 'accept' | 'edit_and_accept' | 'save' | 'reject',
    options?: {
      adminNote?: string;
      rejectionReason?: string;
      editedTitle?: string;
      editedOptions?: string[];
      editedCategory?: string;
      editedReason?: string;
      runAiPipeline?: boolean;
    }
  ) =>
    adminFetch<{
      ok: boolean;
      suggestion: import('../lib/pointsSystem').TopicSuggestionPublicItem;
      createdCardId: string | null;
      aiEnriched?: boolean;
      aiWarning?: string | null;
    }>(`/topic-suggestions/${encodeURIComponent(id)}/action`, {
      method: 'POST',
      body: JSON.stringify({ action, ...(options || {}) }),
    }),

  updateWeeklyPollCandidates: (
    candidates: Array<{
      id: string;
      title: string;
      category: string;
      description: string;
    }>
  ) =>
    adminFetch<{
      ok: boolean;
      weeklyPoll: {
        weekKey: string;
        candidates: import('../lib/pointsSystem').WeeklyPollCandidateItem[];
        totalVotes: number;
        userVoteCandidateId: string | null;
      };
    }>('/weekly-poll-candidates', {
      method: 'PUT',
      body: JSON.stringify({ candidates }),
    }),

  // ================= BRIEF BRAND & DAFTAR TUNGGU =================

  listBrandBriefs: (passive = false) =>
    adminFetch<{
      ok: boolean;
      briefs: import('../lib/pollDebateTypes').BrandBriefRecord[];
      waitlist: import('../lib/pollDebateTypes').BrandWaitlistRecord[];
      newCount: number;
    }>('/brand-briefs', { passive }),

  updateBrandBrief: (
    id: string,
    patch: {
      status?: import('../lib/pollDebateTypes').BrandBriefStatus;
      internalNotes?: string;
    }
  ) =>
    adminFetch<{
      ok: boolean;
      brief: import('../lib/pollDebateTypes').BrandBriefRecord;
    }>(`/brand-briefs/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    }),

  createSponsoredPollFromBrief: (id: string) =>
    adminFetch<{
      ok: boolean;
      alreadyExisted: boolean;
      card: import('../lib/pollDebateTypes').DebatePollCardRecord;
      brief: import('../lib/pollDebateTypes').BrandBriefRecord | null;
    }>(`/brand-briefs/${encodeURIComponent(id)}/create-poll`, {
      method: 'POST',
    }),

  // ================= WARGA KURIOZ & KOLEKSI V2 =================

  getWargaCardsOverview: (passive = false) =>
    adminFetch<import('../admin-server/debatePollStore').AdminWargaCardsOverview>('/warga-cards', {
      passive,
    }),

  regenerateWargaCard: (
    cardId: import('./wargaKuriozCatalog').WargaCardId,
    mode: 'ai' | 'vector' = 'ai'
  ) =>
    adminFetch<{
      ok: boolean;
      asset?: import('../admin-server/wargaKuriozAssets').WargaAssetInfo;
      cardName?: string;
      error?: string;
    }>(`/warga-cards/${encodeURIComponent(cardId)}/regenerate`, {
      method: 'POST',
      body: JSON.stringify({ mode }),
    }),

  getKoleksiPreviewByShareCode: (shareCode: string) =>
    adminFetch<{
      ok: boolean;
      preview: import('../admin-server/debatePollStore').AdminKoleksiSharePreview;
    }>(`/koleksi-preview/${encodeURIComponent(shareCode)}`),
};
