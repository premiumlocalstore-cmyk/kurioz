import type {
  ArticleItem,
  BreakingAlertItem,
  CommentItem,
  UserProfile,
} from '../types/news';

export interface ArticleQueryParams {
  search?: string;
  category?: string;
  categories?: string[];
  breaking?: boolean;
  bookmarked?: boolean;
  dateRange?: 'all' | 'today' | 'week';
  sort?: 'latest' | 'votes' | 'discussed' | 'quickest';
}

export interface ExplainerResult {
  oneMinuteBrief: string;
  keyTerms: Array<{ term: string; plainMeaning: string }>;
  whatHappensNext: string;
}

async function apiRequest<T>(
  url: string,
  options: RequestInit = {},
  token?: string | null
): Promise<T> {
  const headers = new Headers(options.headers);
  if (!headers.has('Content-Type') && options.body) {
    headers.set('Content-Type', 'application/json');
  }
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  const res = await fetch(url, { ...options, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data as T;
}

export async function syncAuthProfile(
  token: string,
  payload: { displayName?: string | null; photoUrl?: string | null }
): Promise<{ profile: UserProfile }> {
  return apiRequest('/api/auth/sync', { method: 'POST', body: JSON.stringify(payload) }, token);
}

export async function fetchMyProfile(token: string): Promise<{ profile: UserProfile }> {
  return apiRequest('/api/me', { method: 'GET' }, token);
}

export async function saveUserPreferences(
  token: string,
  payload: { preferredCategories?: string[]; breakingAlertsEnabled?: boolean }
): Promise<{ profile: UserProfile }> {
  return apiRequest(
    '/api/me/preferences',
    { method: 'PUT', body: JSON.stringify(payload) },
    token
  );
}

export async function fetchArticles(
  params: ArticleQueryParams,
  token?: string | null
): Promise<{ articles: ArticleItem[] }> {
  const query = new URLSearchParams();
  if (params.search?.trim()) query.set('search', params.search.trim());
  if (params.category && params.category !== 'All') query.set('category', params.category);
  if (params.categories && params.categories.length > 0) {
    query.set('categories', params.categories.join(','));
  }
  if (params.breaking) query.set('breaking', 'true');
  if (params.bookmarked) query.set('bookmarked', 'true');
  if (params.dateRange && params.dateRange !== 'all') query.set('dateRange', params.dateRange);
  if (params.sort && params.sort !== 'latest') query.set('sort', params.sort);

  const qs = query.toString();
  return apiRequest(`/api/articles${qs ? `?${qs}` : ''}`, { method: 'GET' }, token);
}

export async function fetchArticleById(
  id: number,
  token?: string | null
): Promise<{ article: ArticleItem }> {
  return apiRequest(`/api/articles/${id}`, { method: 'GET' }, token);
}

export async function toggleVoteRequest(
  articleId: number,
  token: string
): Promise<{
  articleId: number;
  hasVoted: boolean;
  votesCount: number;
  newBadges: string[];
  profile: UserProfile;
}> {
  return apiRequest(`/api/articles/${articleId}/vote`, { method: 'POST' }, token);
}

export async function toggleBookmarkRequest(
  articleId: number,
  token: string
): Promise<{
  articleId: number;
  hasBookmarked: boolean;
  newBadges: string[];
  profile: UserProfile;
}> {
  return apiRequest(`/api/articles/${articleId}/bookmark`, { method: 'POST' }, token);
}

export async function recordReadRequest(
  articleId: number,
  token: string
): Promise<{
  profile: UserProfile;
  newBadges: string[];
  alreadyRead: boolean;
}> {
  return apiRequest(`/api/articles/${articleId}/read`, { method: 'POST' }, token);
}

export async function fetchComments(articleId: number): Promise<{ comments: CommentItem[] }> {
  return apiRequest(`/api/articles/${articleId}/comments`, { method: 'GET' });
}

export async function postCommentRequest(
  articleId: number,
  content: string,
  token: string
): Promise<{
  comment: CommentItem;
  commentsCount: number;
  newBadges: string[];
  profile: UserProfile;
}> {
  return apiRequest(
    `/api/articles/${articleId}/comments`,
    { method: 'POST', body: JSON.stringify({ content }) },
    token
  );
}

export async function deleteCommentRequest(
  commentId: number,
  token: string
): Promise<{ commentId: number; articleId: number; commentsCount: number }> {
  return apiRequest(`/api/comments/${commentId}`, { method: 'DELETE' }, token);
}

export async function requestSimpleExplainer(
  articleId: number,
  question?: string
): Promise<{ explanation: ExplainerResult }> {
  return apiRequest(`/api/articles/${articleId}/explain`, {
    method: 'POST',
    body: JSON.stringify({ question }),
  });
}

export async function publishPlainLanguageStory(
  payload: {
    headlineHint?: string;
    category: string;
    rawNotes: string;
    isBreaking: boolean;
  },
  token: string
): Promise<{ article: ArticleItem; alert: BreakingAlertItem | null }> {
  return apiRequest(
    '/api/articles/publish',
    { method: 'POST', body: JSON.stringify(payload) },
    token
  );
}

export async function fetchBreakingAlerts(): Promise<{ alerts: BreakingAlertItem[] }> {
  return apiRequest('/api/alerts', { method: 'GET' });
}
