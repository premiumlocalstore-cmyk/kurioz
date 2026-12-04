import {
  ArrowBigUp,
  Bookmark,
  MessageSquare,
  Share2,
  Flame,
  Award,
  SlidersHorizontal,
  Check,
  BookOpen,
} from 'lucide-react';
import { NEWS_CATEGORIES, type ArticleItem, type BreakingAlertItem, type UserProfile } from '../types/news';
import { formatRelativeTime } from '../utils/format';
import { ArticleImage } from './ArticleImage';

interface FrontPageFeedProps {
  articles: ArticleItem[];
  loading: boolean;
  error: string | null;
  viewMode: 'front' | 'personalized' | 'saved';
  preferredCategories: string[];
  onTogglePreferredCategory: (cat: string) => void;
  profile: UserProfile | null;
  alerts: BreakingAlertItem[];
  onOpenArticle: (article: ArticleItem) => void;
  onVote: (articleId: number) => void;
  onBookmark: (articleId: number) => void;
  onShare: (article: ArticleItem) => void;
  onOpenBadges: () => void;
  onSignIn: () => void;
  onResetFilters: () => void;
}

export function FrontPageFeed({
  articles,
  loading,
  error,
  viewMode,
  preferredCategories,
  onTogglePreferredCategory,
  profile,
  alerts,
  onOpenArticle,
  onVote,
  onBookmark,
  onShare,
  onOpenBadges,
  onSignIn,
  onResetFilters,
}: FrontPageFeedProps) {
  if (error) {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50/70 dark:bg-red-950/30 p-6 text-center">
          <p className="text-sm font-medium text-red-800 dark:text-red-300">{error}</p>
        </div>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-10 animate-pulse">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          <div className="lg:col-span-7 h-80 rounded-xl bg-stone-200 dark:bg-slate-800" />
          <div className="lg:col-span-5 space-y-4">
            <div className="h-4 w-40 bg-stone-200 dark:bg-slate-800 rounded" />
            <div className="h-10 w-full bg-stone-200 dark:bg-slate-800 rounded" />
            <div className="h-20 w-full bg-stone-200 dark:bg-slate-800 rounded" />
            <div className="h-24 w-full bg-stone-200 dark:bg-slate-800 rounded" />
          </div>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
          {[1, 2, 3].map((n) => (
            <div key={n} className="space-y-3">
              <div className="aspect-[4/3] rounded-xl bg-stone-200 dark:bg-slate-800" />
              <div className="h-5 w-3/4 bg-stone-200 dark:bg-slate-800 rounded" />
              <div className="h-12 w-full bg-stone-200 dark:bg-slate-800 rounded" />
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (viewMode === 'saved' && !profile) {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-20 text-center">
        <Bookmark className="w-10 h-10 mx-auto text-stone-400 dark:text-slate-500 mb-4" strokeWidth={1.5} />
        <h2 className="font-serif text-3xl font-semibold text-stone-950 dark:text-slate-50">
          Your Saved Reading List
        </h2>
        <p className="mt-3 text-base text-stone-600 dark:text-slate-400 max-w-lg mx-auto leading-relaxed">
          Sign in with Google to bookmark plain-language stories across devices and build your personal news archive.
        </p>
        <button
          type="button"
          onClick={onSignIn}
          className="mt-6 px-5 py-2.5 text-sm font-medium text-white bg-stone-950 hover:bg-stone-800 dark:bg-blue-600 dark:hover:bg-blue-500 rounded-lg transition-colors cursor-pointer"
        >
          Sign In with Google
        </button>
      </div>
    );
  }

  const leadArticle = articles[0] ?? null;
  const secondaryArticles = articles.slice(1, 4);
  const wireArticles = articles.slice(4);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10 space-y-12">
      {/* Personalized Category Picker Header when on My Feed */}
      {viewMode === 'personalized' && (
        <div className="pb-6 border-b border-stone-200 dark:border-slate-800 flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div>
            <p className="text-xs font-mono uppercase tracking-widest text-stone-500 dark:text-slate-400">
              Personalized Desk
            </p>
            <h1 className="mt-1 font-serif text-3xl font-semibold text-stone-950 dark:text-slate-50">
              Your Chosen Topics
            </h1>
            <p className="mt-1.5 text-sm text-stone-600 dark:text-slate-400">
              Pick the categories you care about most. Your selections sync automatically{profile ? ' to your account.' : ' on this device.'}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {NEWS_CATEGORIES.map((cat) => {
              const selected = preferredCategories.includes(cat);
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => onTogglePreferredCategory(cat)}
                  className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border transition-colors cursor-pointer min-h-[38px] ${
                    selected
                      ? 'bg-blue-700 text-white border-blue-700 dark:bg-blue-600 dark:border-blue-600'
                      : 'bg-white dark:bg-slate-900 text-stone-700 dark:text-slate-300 border-stone-200 dark:border-slate-700 hover:border-stone-400 dark:hover:border-slate-500'
                  }`}
                >
                  {selected && <Check className="w-3.5 h-3.5" />}
                  <span>{cat}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {viewMode === 'saved' && (
        <div className="pb-6 border-b border-stone-200 dark:border-slate-800">
          <p className="text-xs font-mono uppercase tracking-widest text-stone-500 dark:text-slate-400">
            Personal Archive
          </p>
          <h1 className="mt-1 font-serif text-3xl font-semibold text-stone-950 dark:text-slate-50">
            Saved Stories ({articles.length})
          </h1>
        </div>
      )}

      {articles.length === 0 ? (
        <div className="py-16 text-center border border-stone-200 dark:border-slate-800 rounded-xl bg-white dark:bg-[#111622] px-6">
          <BookOpen className="w-9 h-9 mx-auto text-stone-400 dark:text-slate-500 mb-3" strokeWidth={1.5} />
          <h2 className="font-serif text-2xl font-semibold text-stone-900 dark:text-slate-100">
            {viewMode === 'saved'
              ? 'No saved stories yet'
              : 'No stories match your current filters'}
          </h2>
          <p className="mt-2 text-sm text-stone-600 dark:text-slate-400 max-w-md mx-auto">
            {viewMode === 'saved'
              ? 'Click the Save button on any briefing to keep it here for offline-style reference later.'
              : 'Try clearing your search terms or selecting another topic category.'}
          </p>
          {viewMode !== 'saved' && (
            <button
              type="button"
              onClick={onResetFilters}
              className="mt-5 px-4 py-2 text-sm font-medium rounded-lg bg-stone-950 text-white dark:bg-blue-600 hover:bg-stone-800 dark:hover:bg-blue-500 transition-colors cursor-pointer"
            >
              Reset all filters
            </button>
          )}
        </div>
      ) : (
        <>
          {/* TIER 1: Lead Story Hero */}
          {leadArticle && (
            <article className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch pb-10 border-b border-stone-200 dark:border-slate-800">
              <div className="lg:col-span-7">
                <button
                  type="button"
                  onClick={() => onOpenArticle(leadArticle)}
                  className="block w-full h-full min-h-[260px] lg:min-h-[420px] rounded-xl overflow-hidden border border-stone-200 dark:border-slate-800 group cursor-pointer text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700"
                >
                  <ArticleImage
                    src={leadArticle.imageUrl}
                    alt={leadArticle.title}
                    category={leadArticle.category}
                    className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
                  />
                </button>
              </div>

              <div className="lg:col-span-5 flex flex-col justify-between gap-6">
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-stone-500 dark:text-slate-400">
                    {leadArticle.isBreaking && (
                      <>
                        <span className="font-semibold text-red-700 dark:text-red-400">
                          Breaking
                        </span>
                        <span aria-hidden="true">·</span>
                      </>
                    )}
                    <span className="font-semibold text-stone-800 dark:text-slate-200">
                      {leadArticle.category}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">
                      {leadArticle.readMinutes} min read
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">
                      {formatRelativeTime(leadArticle.publishedAt)}
                    </span>
                    {leadArticle.hasRead && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="text-emerald-700 dark:text-emerald-400 font-medium">
                          Read
                        </span>
                      </>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => onOpenArticle(leadArticle)}
                    className="text-left group cursor-pointer focus-visible:outline-none"
                  >
                    <h1 className="font-serif text-3xl sm:text-4xl font-semibold text-stone-950 dark:text-slate-50 leading-[1.15] group-hover:text-blue-800 dark:group-hover:text-blue-300 transition-colors">
                      {leadArticle.title}
                    </h1>
                  </button>

                  <p className="text-base text-stone-600 dark:text-slate-300 leading-relaxed">
                    {leadArticle.deck}
                  </p>

                  {/* Plain-English AI Summary Box */}
                  <div className="p-4 rounded-xl bg-white dark:bg-[#131926] border border-stone-200 dark:border-slate-800 space-y-1.5">
                    <div className="flex items-center justify-between gap-2 text-xs text-stone-500 dark:text-slate-400">
                      <span className="font-semibold text-blue-800 dark:text-blue-300">
                        AI Summary
                      </span>
                      <span>{leadArticle.readingLevel}</span>
                    </div>
                    <p className="text-sm text-stone-800 dark:text-slate-200 leading-relaxed">
                      {leadArticle.aiSummary}
                    </p>
                  </div>
                </div>

                <div className="pt-3 border-t border-stone-200 dark:border-slate-800 flex items-center justify-between gap-4">
                  <div className="text-xs text-stone-500 dark:text-slate-400 truncate">
                    By <span className="font-medium text-stone-800 dark:text-slate-200">{leadArticle.authorName}</span>
                  </div>
                  <ArticleActionRow
                    article={leadArticle}
                    onOpen={() => onOpenArticle(leadArticle)}
                    onVote={() => onVote(leadArticle.id)}
                    onBookmark={() => onBookmark(leadArticle.id)}
                    onShare={() => onShare(leadArticle)}
                  />
                </div>
              </div>
            </article>
          )}

          {/* TIER 2: Secondary Features Grid */}
          {secondaryArticles.length > 0 && (
            <section aria-label="Featured stories" className="pb-10 border-b border-stone-200 dark:border-slate-800">
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
                {secondaryArticles.map((article) => (
                  <article
                    key={article.id}
                    className="flex flex-col justify-between bg-white dark:bg-[#111622] border border-stone-200 dark:border-slate-800 rounded-xl overflow-hidden"
                  >
                    <div>
                      <button
                        type="button"
                        onClick={() => onOpenArticle(article)}
                        className="block w-full aspect-[4/3] overflow-hidden group cursor-pointer focus-visible:outline-none"
                      >
                        <ArticleImage
                          src={article.imageUrl}
                          alt={article.title}
                          category={article.category}
                          className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                        />
                      </button>

                      <div className="p-5 space-y-3">
                        <div className="flex flex-wrap items-center gap-2 text-xs text-stone-500 dark:text-slate-400">
                          {article.isBreaking && (
                            <>
                              <span className="font-semibold text-red-700 dark:text-red-400">
                                Breaking
                              </span>
                              <span aria-hidden="true">·</span>
                            </>
                          )}
                          <span className="font-semibold text-stone-800 dark:text-slate-200">
                            {article.category}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums">{article.readMinutes} min</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums">
                            {formatRelativeTime(article.publishedAt)}
                          </span>
                        </div>

                        <button
                          type="button"
                          onClick={() => onOpenArticle(article)}
                          className="text-left group cursor-pointer focus-visible:outline-none"
                        >
                          <h2 className="font-serif text-xl font-semibold text-stone-950 dark:text-slate-50 leading-snug group-hover:text-blue-800 dark:group-hover:text-blue-300 transition-colors">
                            {article.title}
                          </h2>
                        </button>

                        <p className="text-sm text-stone-600 dark:text-slate-300 leading-relaxed">
                          {article.aiSummary}
                        </p>
                      </div>
                    </div>

                    <div className="px-5 py-3.5 border-t border-stone-100 dark:border-slate-800/80 flex items-center justify-between gap-2">
                      <span className="text-xs text-stone-500 dark:text-slate-400 truncate">
                        {article.authorName}
                      </span>
                      <ArticleActionRow
                        article={article}
                        onOpen={() => onOpenArticle(article)}
                        onVote={() => onVote(article.id)}
                        onBookmark={() => onBookmark(article.id)}
                        onShare={() => onShare(article)}
                      />
                    </div>
                  </article>
                ))}
              </div>
            </section>
          )}

          {/* TIER 3: Latest Wire + Reader Habit & Personalization Sidebar */}
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
            <div className="lg:col-span-8 space-y-5">
              <div className="flex items-baseline justify-between border-b border-stone-200 dark:border-slate-800 pb-3">
                <h2 className="font-serif text-2xl font-semibold text-stone-950 dark:text-slate-50">
                  Latest Plain-Language Wire
                </h2>
                <span className="text-xs font-mono tabular-nums text-stone-500 dark:text-slate-400">
                  {wireArticles.length} more {wireArticles.length === 1 ? 'briefing' : 'briefings'}
                </span>
              </div>

              {wireArticles.length === 0 ? (
                <p className="text-sm text-stone-500 dark:text-slate-400 py-4">
                  All matching stories are featured above.
                </p>
              ) : (
                <div className="divide-y divide-stone-200 dark:divide-slate-800">
                  {wireArticles.map((article) => (
                    <article key={article.id} className="py-5 first:pt-2 space-y-2.5">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-stone-500 dark:text-slate-400">
                        {article.isBreaking && (
                          <>
                            <span className="font-semibold text-red-700 dark:text-red-400">
                              Breaking
                            </span>
                            <span aria-hidden="true">·</span>
                          </>
                        )}
                        <span className="font-semibold text-stone-800 dark:text-slate-200">
                          {article.category}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{article.readingLevel}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">{article.readMinutes} min read</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">
                          {formatRelativeTime(article.publishedAt)}
                        </span>
                      </div>

                      <button
                        type="button"
                        onClick={() => onOpenArticle(article)}
                        className="text-left group cursor-pointer focus-visible:outline-none"
                      >
                        <h3 className="font-serif text-xl sm:text-2xl font-semibold text-stone-950 dark:text-slate-50 leading-snug group-hover:text-blue-800 dark:group-hover:text-blue-300 transition-colors">
                          {article.title}
                        </h3>
                      </button>

                      <p className="text-sm text-stone-600 dark:text-slate-300 leading-relaxed max-w-2xl">
                        <span className="font-semibold text-stone-800 dark:text-slate-200">
                          AI Summary:{' '}
                        </span>
                        {article.aiSummary}
                      </p>

                      <div className="pt-1 flex items-center justify-between gap-4">
                        <span className="text-xs text-stone-500 dark:text-slate-400">
                          {article.authorName}
                        </span>
                        <ArticleActionRow
                          article={article}
                          onOpen={() => onOpenArticle(article)}
                          onVote={() => onVote(article.id)}
                          onBookmark={() => onBookmark(article.id)}
                          onShare={() => onShare(article)}
                        />
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </div>

            {/* Right Sidebar: Reading Streak + Personalize Topics + Wire Alerts */}
            <aside className="lg:col-span-4 space-y-6">
              {/* Reading Streak & Badges Card */}
              <div className="rounded-xl bg-white dark:bg-[#111622] border border-stone-200 dark:border-slate-800 p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="font-serif text-lg font-semibold text-stone-950 dark:text-slate-50">
                    Reading Habit
                  </h3>
                  <Flame className="w-5 h-5 text-amber-600 dark:text-amber-400" />
                </div>

                {profile ? (
                  <>
                    <div className="grid grid-cols-3 gap-3 pt-1">
                      <div>
                        <p className="font-mono tabular-nums text-2xl font-semibold text-stone-950 dark:text-slate-50">
                          {profile.currentStreak}
                        </p>
                        <p className="text-xs text-stone-500 dark:text-slate-400">Day streak</p>
                      </div>
                      <div>
                        <p className="font-mono tabular-nums text-2xl font-semibold text-stone-950 dark:text-slate-50">
                          {profile.articlesReadCount}
                        </p>
                        <p className="text-xs text-stone-500 dark:text-slate-400">Stories read</p>
                      </div>
                      <div>
                        <p className="font-mono tabular-nums text-2xl font-semibold text-stone-950 dark:text-slate-50">
                          {profile.badges.length}
                        </p>
                        <p className="text-xs text-stone-500 dark:text-slate-400">Badges</p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={onOpenBadges}
                      className="w-full py-2.5 px-4 rounded-lg border border-stone-200 dark:border-slate-700 text-xs font-semibold text-stone-800 dark:text-slate-200 hover:bg-stone-50 dark:hover:bg-slate-800 transition-colors flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <Award className="w-4 h-4 text-blue-700 dark:text-blue-400" />
                      <span>View Streaks & Badges</span>
                    </button>
                  </>
                ) : (
                  <div className="space-y-3">
                    <p className="text-sm text-stone-600 dark:text-slate-400 leading-relaxed">
                      Sign in with Google to track your daily reading streak, unlock reader badges, and save stories across devices.
                    </p>
                    <button
                      type="button"
                      onClick={onSignIn}
                      className="w-full py-2.5 px-4 rounded-lg bg-stone-950 text-white dark:bg-blue-600 hover:bg-stone-800 dark:hover:bg-blue-500 text-xs font-semibold transition-colors cursor-pointer"
                    >
                      Sign In with Google
                    </button>
                  </div>
                )}
              </div>

              {/* Quick Topic Personalizer */}
              <div className="rounded-xl bg-white dark:bg-[#111622] border border-stone-200 dark:border-slate-800 p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="font-serif text-lg font-semibold text-stone-950 dark:text-slate-50">
                    Follow Topics
                  </h3>
                  <SlidersHorizontal className="w-4 h-4 text-stone-400 dark:text-slate-500" />
                </div>
                <p className="text-xs text-stone-600 dark:text-slate-400 leading-relaxed">
                  Customize which subjects appear in your personal feed.
                </p>
                <div className="flex flex-wrap gap-2">
                  {NEWS_CATEGORIES.map((cat) => {
                    const selected = preferredCategories.includes(cat);
                    return (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => onTogglePreferredCategory(cat)}
                        className={`px-3 py-1.5 rounded-md text-xs font-medium border transition-colors cursor-pointer ${
                          selected
                            ? 'bg-blue-700 text-white border-blue-700 dark:bg-blue-600 dark:border-blue-600'
                            : 'bg-stone-50 dark:bg-slate-900 text-stone-700 dark:text-slate-300 border-stone-200 dark:border-slate-700 hover:border-stone-400'
                        }`}
                      >
                        {cat}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Recent Breaking Dispatches */}
              {alerts.length > 0 && (
                <div className="rounded-xl bg-white dark:bg-[#111622] border border-stone-200 dark:border-slate-800 p-6 space-y-4">
                  <h3 className="font-serif text-lg font-semibold text-stone-950 dark:text-slate-50">
                    Breaking Dispatches
                  </h3>
                  <div className="divide-y divide-stone-100 dark:divide-slate-800">
                    {alerts.slice(0, 3).map((alert) => (
                      <div key={alert.id} className="py-3 first:pt-0 last:pb-0 space-y-1">
                        <div className="flex items-center gap-2 text-xs text-stone-500 dark:text-slate-400">
                          <span className="font-semibold text-red-700 dark:text-red-400">
                            {alert.category}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums">
                            {formatRelativeTime(alert.createdAt)}
                          </span>
                        </div>
                        <p className="text-sm font-medium text-stone-900 dark:text-slate-100 leading-snug">
                          {alert.headline}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </aside>
          </section>
        </>
      )}
    </div>
  );
}

function ArticleActionRow({
  article,
  onOpen,
  onVote,
  onBookmark,
  onShare,
}: {
  article: ArticleItem;
  onOpen: () => void;
  onVote: () => void;
  onBookmark: () => void;
  onShare: () => void;
}) {
  return (
    <div className="flex items-center gap-1 shrink-0">
      <button
        type="button"
        onClick={onVote}
        aria-label={article.hasVoted ? 'Remove upvote' : 'Upvote story'}
        className={`inline-flex items-center gap-1 px-2 py-1.5 rounded-md text-xs font-mono tabular-nums transition-colors cursor-pointer min-h-[34px] ${
          article.hasVoted
            ? 'text-blue-700 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/40 font-semibold'
            : 'text-stone-600 dark:text-slate-400 hover:bg-stone-100 dark:hover:bg-slate-800'
        }`}
      >
        <ArrowBigUp className={`w-4 h-4 ${article.hasVoted ? 'fill-current' : ''}`} />
        <span>{article.votesCount}</span>
      </button>

      <button
        type="button"
        onClick={onOpen}
        aria-label="Open comments"
        className="inline-flex items-center gap-1 px-2 py-1.5 rounded-md text-xs font-mono tabular-nums text-stone-600 dark:text-slate-400 hover:bg-stone-100 dark:hover:bg-slate-800 transition-colors cursor-pointer min-h-[34px]"
      >
        <MessageSquare className="w-3.5 h-3.5" />
        <span>{article.commentsCount}</span>
      </button>

      <button
        type="button"
        onClick={onBookmark}
        aria-label={article.hasBookmarked ? 'Remove bookmark' : 'Bookmark story'}
        className={`p-1.5 rounded-md transition-colors cursor-pointer min-w-[34px] min-h-[34px] flex items-center justify-center ${
          article.hasBookmarked
            ? 'text-amber-700 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/40'
            : 'text-stone-600 dark:text-slate-400 hover:bg-stone-100 dark:hover:bg-slate-800'
        }`}
      >
        <Bookmark className={`w-4 h-4 ${article.hasBookmarked ? 'fill-current' : ''}`} />
      </button>

      <button
        type="button"
        onClick={onShare}
        aria-label="Share story"
        className="p-1.5 rounded-md text-stone-600 dark:text-slate-400 hover:bg-stone-100 dark:hover:bg-slate-800 transition-colors cursor-pointer min-w-[34px] min-h-[34px] flex items-center justify-center"
      >
        <Share2 className="w-4 h-4" />
      </button>
    </div>
  );
}
