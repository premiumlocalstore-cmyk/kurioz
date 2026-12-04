import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowBigUp,
  Bookmark,
  Share2,
  MessageSquare,
  Trash2,
  Sparkles,
  CheckCircle2,
  Send,
  Loader2,
} from 'lucide-react';
import {
  deleteCommentRequest,
  fetchComments,
  postCommentRequest,
  requestSimpleExplainer,
  type ExplainerResult,
} from '../lib/api';
import type { ArticleItem, CommentItem, UserProfile } from '../types/news';
import { formatRelativeTime } from '../utils/format';
import { ArticleImage } from './ArticleImage';

interface ArticleReaderProps {
  article: ArticleItem;
  relatedArticles: ArticleItem[];
  profile: UserProfile | null;
  token: string | null;
  incomingCommentEvent: { articleId: number; comment: CommentItem } | null;
  deletedCommentId: number | null;
  onBack: () => void;
  onSelectArticle: (article: ArticleItem) => void;
  onVote: (articleId: number) => void;
  onBookmark: (articleId: number) => void;
  onShare: (article: ArticleItem) => void;
  onRecordRead: (articleId: number) => void;
  onCommentsCountChange: (articleId: number, count: number) => void;
  onProfileUpdate: (profile: UserProfile, newBadges?: string[]) => void;
  onSignIn: () => void;
  onNotify: (msg: string) => void;
}

export function ArticleReader({
  article,
  relatedArticles,
  profile,
  token,
  incomingCommentEvent,
  deletedCommentId,
  onBack,
  onSelectArticle,
  onVote,
  onBookmark,
  onShare,
  onRecordRead,
  onCommentsCountChange,
  onProfileUpdate,
  onSignIn,
  onNotify,
}: ArticleReaderProps) {
  const [comments, setComments] = useState<CommentItem[]>([]);
  const [loadingComments, setLoadingComments] = useState(true);
  const [commentText, setCommentText] = useState('');
  const [submittingComment, setSubmittingComment] = useState(false);
  const [commentError, setCommentError] = useState<string | null>(null);

  const [explainer, setExplainer] = useState<ExplainerResult | null>(null);
  const [explainerQuestion, setExplainerQuestion] = useState('');
  const [loadingExplainer, setLoadingExplainer] = useState(false);
  const [explainerError, setExplainerError] = useState<string | null>(null);

  const [scrollProgress, setScrollProgress] = useState(0);

  // Reading progress indicator
  useEffect(() => {
    const handleScroll = () => {
      const total = document.documentElement.scrollHeight - window.innerHeight;
      if (total <= 0) {
        setScrollProgress(100);
        return;
      }
      setScrollProgress(Math.min(100, Math.round((window.scrollY / total) * 100)));
    };
    window.addEventListener('scroll', handleScroll, { passive: true });
    handleScroll();
    return () => window.removeEventListener('scroll', handleScroll);
  }, [article.id]);

  // Load comments & record read progress for signed-in users
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
    setExplainer(null);
    setExplainerError(null);
    setExplainerQuestion('');
    setLoadingComments(true);

    fetchComments(article.id)
      .then((res) => setComments(res.comments))
      .catch(() => setComments([]))
      .finally(() => setLoadingComments(false));

    if (token) {
      const timer = setTimeout(() => {
        onRecordRead(article.id);
      }, 1400);
      return () => clearTimeout(timer);
    }
  }, [article.id, token]);

  // Real-time comment arrival (idempotent)
  useEffect(() => {
    if (!incomingCommentEvent || incomingCommentEvent.articleId !== article.id) return;
    setComments((prev) => {
      if (prev.some((c) => c.id === incomingCommentEvent.comment.id)) return prev;
      return [incomingCommentEvent.comment, ...prev];
    });
  }, [incomingCommentEvent, article.id]);

  // Real-time comment deletion
  useEffect(() => {
    if (!deletedCommentId) return;
    setComments((prev) => prev.filter((c) => c.id !== deletedCommentId));
  }, [deletedCommentId]);

  const handlePostComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) {
      onSignIn();
      return;
    }
    const trimmed = commentText.trim();
    if (trimmed.length < 2) return;

    setSubmittingComment(true);
    setCommentError(null);
    try {
      const res = await postCommentRequest(article.id, trimmed, token);
      setComments((prev) => {
        if (prev.some((c) => c.id === res.comment.id)) return prev;
        return [res.comment, ...prev];
      });
      setCommentText('');
      onCommentsCountChange(article.id, res.commentsCount);
      onProfileUpdate(res.profile, res.newBadges);
      onNotify('Comment posted.');
    } catch (err) {
      setCommentError(err instanceof Error ? err.message : 'Unable to post comment.');
    } finally {
      setSubmittingComment(false);
    }
  };

  const handleDeleteComment = async (commentId: number) => {
    if (!token) return;
    try {
      const res = await deleteCommentRequest(commentId, token);
      setComments((prev) => prev.filter((c) => c.id !== commentId));
      onCommentsCountChange(article.id, res.commentsCount);
      onNotify('Comment removed.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not delete comment.');
    }
  };

  const handleRunExplainer = async (customQuestion?: string) => {
    setLoadingExplainer(true);
    setExplainerError(null);
    try {
      const res = await requestSimpleExplainer(article.id, customQuestion);
      setExplainer(res.explanation);
    } catch (err) {
      setExplainerError(
        err instanceof Error ? err.message : 'Could not generate simplified explainer.'
      );
    } finally {
      setLoadingExplainer(false);
    }
  };

  const paragraphs = article.body
    .split(/\n\n+/)
    .map((p) => p.trim())
    .filter(Boolean);

  return (
    <div className="relative">
      {/* Subtle reading depth progress bar */}
      <div className="fixed top-16 left-0 right-0 h-[2px] bg-stone-200/60 dark:bg-slate-800 z-30">
        <div
          className="h-full bg-blue-700 dark:bg-blue-400 transition-[width] duration-150"
          style={{ width: `${scrollProgress}%` }}
        />
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 text-sm font-medium text-stone-600 dark:text-slate-400 hover:text-stone-950 dark:hover:text-slate-100 mb-6 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to stories</span>
        </button>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
          {/* Main Editorial Column */}
          <article className="lg:col-span-8 space-y-8">
            <header className="space-y-4">
              <div className="flex flex-wrap items-center gap-2 text-xs text-stone-500 dark:text-slate-400">
                {article.isBreaking && (
                  <>
                    <span className="font-semibold text-red-700 dark:text-red-400">Breaking</span>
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

              <h1 className="font-serif text-3xl sm:text-4xl lg:text-[2.65rem] font-semibold text-stone-950 dark:text-slate-50 leading-[1.15]">
                {article.title}
              </h1>

              <p className="text-lg sm:text-xl text-stone-600 dark:text-slate-300 leading-relaxed max-w-2xl">
                {article.deck}
              </p>

              <div className="pt-4 border-t border-b border-stone-200 dark:border-slate-800 py-3 flex flex-wrap items-center justify-between gap-4">
                <div>
                  <p className="text-sm font-semibold text-stone-900 dark:text-slate-100">
                    {article.authorName}
                  </p>
                  <p className="text-xs text-stone-500 dark:text-slate-400">{article.authorRole}</p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onVote(article.id)}
                    className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border text-xs font-semibold transition-colors cursor-pointer min-h-[38px] ${
                      article.hasVoted
                        ? 'bg-blue-700 text-white border-blue-700 dark:bg-blue-600 dark:border-blue-600'
                        : 'bg-white dark:bg-slate-900 text-stone-800 dark:text-slate-200 border-stone-200 dark:border-slate-700 hover:border-stone-400'
                    }`}
                  >
                    <ArrowBigUp className={`w-4 h-4 ${article.hasVoted ? 'fill-current' : ''}`} />
                    <span className="font-mono tabular-nums">Upvote ({article.votesCount})</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => onBookmark(article.id)}
                    className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border text-xs font-semibold transition-colors cursor-pointer min-h-[38px] ${
                      article.hasBookmarked
                        ? 'bg-amber-100 text-amber-900 border-amber-300 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800'
                        : 'bg-white dark:bg-slate-900 text-stone-800 dark:text-slate-200 border-stone-200 dark:border-slate-700 hover:border-stone-400'
                    }`}
                  >
                    <Bookmark className={`w-4 h-4 ${article.hasBookmarked ? 'fill-current' : ''}`} />
                    <span>{article.hasBookmarked ? 'Saved' : 'Save'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => onShare(article)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-stone-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-stone-800 dark:text-slate-200 hover:border-stone-400 transition-colors cursor-pointer min-h-[38px]"
                  >
                    <Share2 className="w-4 h-4" />
                    <span>Share</span>
                  </button>
                </div>
              </div>
            </header>

            {article.imageUrl && (
              <figure className="space-y-2">
                <div className="rounded-xl overflow-hidden border border-stone-200 dark:border-slate-800 aspect-[16/9]">
                  <ArticleImage
                    src={article.imageUrl}
                    alt={article.title}
                    category={article.category}
                    className="w-full h-full object-cover"
                  />
                </div>
                {article.imageCaption && (
                  <figcaption className="text-xs font-serif italic text-stone-500 dark:text-slate-400">
                    {article.imageCaption}
                  </figcaption>
                )}
              </figure>
            )}

            {/* Structured AI-Generated Summary Briefing */}
            <section
              aria-label="AI-generated plain-language summary"
              className="rounded-xl bg-white dark:bg-[#121826] border border-stone-200 dark:border-slate-800 p-6 space-y-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-stone-100 dark:border-slate-800">
                <div className="flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-blue-700 dark:text-blue-400" />
                  <h2 className="text-sm font-semibold text-stone-950 dark:text-slate-50">
                    AI Plain-Language Summary
                  </h2>
                </div>
                <span className="text-xs text-stone-500 dark:text-slate-400">
                  {article.readingLevel}
                </span>
              </div>

              <p className="text-base font-medium text-stone-900 dark:text-slate-100 leading-relaxed">
                {article.aiSummary}
              </p>

              {article.aiTakeaways.length > 0 && (
                <div className="space-y-2 pt-1">
                  <p className="text-xs font-semibold uppercase tracking-wider text-stone-500 dark:text-slate-400">
                    Key Takeaways
                  </p>
                  <ul className="space-y-2">
                    {article.aiTakeaways.map((point, idx) => (
                      <li
                        key={idx}
                        className="flex items-start gap-2.5 text-sm text-stone-700 dark:text-slate-300 leading-relaxed"
                      >
                        <CheckCircle2 className="w-4 h-4 text-blue-700 dark:text-blue-400 shrink-0 mt-0.5" />
                        <span>{point}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="pt-3 border-t border-stone-100 dark:border-slate-800">
                <p className="text-xs font-semibold uppercase tracking-wider text-stone-500 dark:text-slate-400 mb-1">
                  Why It Matters
                </p>
                <p className="text-sm text-stone-700 dark:text-slate-300 leading-relaxed">
                  {article.aiWhyItMatters}
                </p>
              </div>
            </section>

            {/* Full Easy-to-Understand Article Body */}
            <div className="max-w-prose space-y-5 text-base sm:text-[1.0625rem] text-stone-800 dark:text-slate-200 leading-[1.8]">
              {paragraphs.map((para, index) => (
                <p key={index} className={index === 0 ? 'editorial-dropcap' : ''}>
                  {para}
                </p>
              ))}
            </div>

            {/* Live Reader Discussion */}
            <section
              aria-label="Reader discussion"
              className="pt-8 border-t border-stone-200 dark:border-slate-800 space-y-6"
            >
              <div className="flex items-center justify-between">
                <h2 className="font-serif text-2xl font-semibold text-stone-950 dark:text-slate-50 flex items-center gap-2.5">
                  <MessageSquare className="w-5 h-5 text-stone-500 dark:text-slate-400" />
                  <span>Reader Discussion ({comments.length})</span>
                </h2>
              </div>

              <form onSubmit={handlePostComment} className="space-y-3">
                <textarea
                  value={commentText}
                  onChange={(e) => setCommentText(e.target.value)}
                  rows={3}
                  maxLength={1000}
                  placeholder={
                    profile
                      ? 'Share a clear, constructive thought on this briefing...'
                      : 'Sign in with Google to join the live discussion...'
                  }
                  className="w-full rounded-xl border border-stone-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-3.5 text-sm text-stone-900 dark:text-slate-100 placeholder:text-stone-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-700"
                />
                {commentError && (
                  <p className="text-xs text-red-700 dark:text-red-400">{commentError}</p>
                )}
                <div className="flex items-center justify-between gap-3">
                  <span className="text-xs text-stone-500 dark:text-slate-400">
                    Comments appear live for everyone reading this story.
                  </span>
                  <button
                    type="submit"
                    disabled={submittingComment || (Boolean(profile) && commentText.trim().length < 2)}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-stone-950 text-white dark:bg-blue-600 hover:bg-stone-800 dark:hover:bg-blue-500 text-xs font-semibold transition-colors disabled:opacity-50 cursor-pointer min-h-[40px]"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>{profile ? (submittingComment ? 'Posting...' : 'Post Comment') : 'Sign In to Comment'}</span>
                  </button>
                </div>
              </form>

              {loadingComments ? (
                <p className="text-sm text-stone-500 dark:text-slate-400">Loading comments...</p>
              ) : comments.length === 0 ? (
                <p className="text-sm text-stone-500 dark:text-slate-400 py-4">
                  No comments yet. Be the first to share a perspective and earn the Civic Voice badge.
                </p>
              ) : (
                <div className="divide-y divide-stone-200 dark:divide-slate-800">
                  {comments.map((comment) => (
                    <div key={comment.id} className="py-4 flex items-start gap-3">
                      {comment.authorPhoto ? (
                        <img
                          src={comment.authorPhoto}
                          alt={comment.authorName}
                          referrerPolicy="no-referrer"
                          className="w-8 h-8 rounded-full object-cover shrink-0 mt-0.5"
                        />
                      ) : (
                        <div className="w-8 h-8 rounded-full bg-stone-200 dark:bg-slate-800 text-stone-700 dark:text-slate-200 text-xs font-semibold flex items-center justify-center shrink-0 mt-0.5">
                          {comment.authorName.charAt(0).toUpperCase()}
                        </div>
                      )}
                      <div className="flex-1 min-w-0 space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 text-xs">
                            <span className="font-semibold text-stone-900 dark:text-slate-100">
                              {comment.authorName}
                            </span>
                            <span aria-hidden="true" className="text-stone-400">
                              ·
                            </span>
                            <span className="font-mono tabular-nums text-stone-500 dark:text-slate-400">
                              {formatRelativeTime(comment.createdAt)}
                            </span>
                          </div>
                          {profile?.uid === comment.userUid && (
                            <button
                              type="button"
                              onClick={() => handleDeleteComment(comment.id)}
                              aria-label="Delete your comment"
                              className="p-1 text-stone-400 hover:text-red-600 dark:hover:text-red-400 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                        <p className="text-sm text-stone-700 dark:text-slate-300 leading-relaxed whitespace-pre-wrap">
                          {comment.content}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </article>

          {/* Margin Rail: On-Demand AI Simplifier + Related Briefings */}
          <aside className="lg:col-span-4 space-y-6 lg:sticky lg:top-24">
            <div className="rounded-xl bg-white dark:bg-[#111622] border border-stone-200 dark:border-slate-800 p-6 space-y-4">
              <div className="space-y-1">
                <h3 className="font-serif text-lg font-semibold text-stone-950 dark:text-slate-50">
                  Explain Even Simpler
                </h3>
                <p className="text-xs text-stone-600 dark:text-slate-400 leading-relaxed">
                  Want a 30-second breakdown or a plain explanation of any term in this story?
                </p>
              </div>

              <div className="space-y-2.5">
                <input
                  type="text"
                  value={explainerQuestion}
                  onChange={(e) => setExplainerQuestion(e.target.value)}
                  placeholder="Optional: ask about a term or impact..."
                  className="w-full px-3 py-2 text-xs rounded-lg border border-stone-200 dark:border-slate-700 bg-stone-50 dark:bg-slate-900 text-stone-900 dark:text-slate-100 placeholder:text-stone-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-700"
                />
                <button
                  type="button"
                  onClick={() => handleRunExplainer(explainerQuestion.trim() || undefined)}
                  disabled={loadingExplainer}
                  className="w-full py-2.5 px-4 rounded-lg bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 text-white text-xs font-semibold transition-colors flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer min-h-[40px]"
                >
                  {loadingExplainer ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Generating Plain Breakdown...</span>
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-4 h-4" />
                      <span>Generate Simple Explainer</span>
                    </>
                  )}
                </button>
              </div>

              {explainerError && (
                <p className="text-xs text-red-700 dark:text-red-400">{explainerError}</p>
              )}

              {explainer && (
                <div className="pt-4 border-t border-stone-200 dark:border-slate-800 space-y-4 text-sm">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wider text-blue-700 dark:text-blue-400 mb-1">
                      30-Second Breakdown
                    </p>
                    <p className="text-stone-800 dark:text-slate-200 leading-relaxed">
                      {explainer.oneMinuteBrief}
                    </p>
                  </div>

                  {explainer.keyTerms.length > 0 && (
                    <div className="space-y-2">
                      <p className="text-xs font-semibold uppercase tracking-wider text-stone-500 dark:text-slate-400">
                        Key Terms Explained
                      </p>
                      <dl className="space-y-2">
                        {explainer.keyTerms.map((item, idx) => (
                          <div key={idx} className="text-xs leading-relaxed">
                            <dt className="font-semibold text-stone-900 dark:text-slate-100 inline">
                              {item.term}:{' '}
                            </dt>
                            <dd className="text-stone-600 dark:text-slate-300 inline">
                              {item.plainMeaning}
                            </dd>
                          </div>
                        ))}
                      </dl>
                    </div>
                  )}

                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wider text-stone-500 dark:text-slate-400 mb-1">
                      What Happens Next
                    </p>
                    <p className="text-xs text-stone-700 dark:text-slate-300 leading-relaxed">
                      {explainer.whatHappensNext}
                    </p>
                  </div>
                </div>
              )}
            </div>

            {/* Related Stories */}
            {relatedArticles.length > 0 && (
              <div className="rounded-xl bg-white dark:bg-[#111622] border border-stone-200 dark:border-slate-800 p-6 space-y-4">
                <h3 className="font-serif text-lg font-semibold text-stone-950 dark:text-slate-50">
                  Continue Reading
                </h3>
                <div className="divide-y divide-stone-100 dark:divide-slate-800">
                  {relatedArticles.slice(0, 4).map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => onSelectArticle(item)}
                      className="block w-full text-left py-3 first:pt-0 last:pb-0 group cursor-pointer"
                    >
                      <div className="flex items-center gap-2 text-xs text-stone-500 dark:text-slate-400">
                        <span className="font-semibold text-stone-700 dark:text-slate-300">
                          {item.category}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">{item.readMinutes} min</span>
                      </div>
                      <p className="mt-1 font-serif text-base font-semibold text-stone-900 dark:text-slate-100 group-hover:text-blue-700 dark:group-hover:text-blue-400 leading-snug transition-colors">
                        {item.title}
                      </p>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </aside>
        </div>
      </div>
    </div>
  );
}
