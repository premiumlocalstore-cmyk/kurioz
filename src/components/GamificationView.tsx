import { Flame, Award, BookOpen, MessageSquare, Bookmark, ArrowBigUp, CheckCircle2, Lock } from 'lucide-react';
import { BADGE_CATALOG, type UserProfile } from '../types/news';

interface GamificationViewProps {
  profile: UserProfile | null;
  onSignIn: () => void;
  onBrowseNews: () => void;
}

export function GamificationView({ profile, onSignIn, onBrowseNews }: GamificationViewProps) {
  if (!profile) {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-20 text-center space-y-5">
        <Award className="w-11 h-11 mx-auto text-blue-700 dark:text-blue-400" strokeWidth={1.5} />
        <h1 className="font-serif text-3xl sm:text-4xl font-semibold text-stone-950 dark:text-slate-50">
          Build Your Daily Reading Streak
        </h1>
        <p className="text-base text-stone-600 dark:text-slate-400 max-w-lg mx-auto leading-relaxed">
          Sign in with Google to track daily streaks, unlock reader badges for finishing briefings and joining discussions, and sync your reading milestones.
        </p>
        <button
          type="button"
          onClick={onSignIn}
          className="px-6 py-3 rounded-lg bg-stone-950 text-white dark:bg-blue-600 hover:bg-stone-800 dark:hover:bg-blue-500 text-sm font-semibold transition-colors cursor-pointer"
        >
          Sign In with Google
        </button>
      </div>
    );
  }

  const earnedMap = new Map(profile.badges.map((b) => [b.badgeKey, b.earnedAt]));

  // Build 7-day habit visual strip
  const recentDays = Array.from({ length: 7 }, (_, idx) => {
    const dt = new Date();
    dt.setDate(dt.getDate() - (6 - idx));
    const key = dt.toISOString().slice(0, 10);
    const dayLabel = dt.toLocaleDateString('en-US', { weekday: 'short' });
    const daysFromToday = 6 - idx;
    const isActive =
      profile.lastReadDate === new Date().toISOString().slice(0, 10)
        ? daysFromToday < profile.currentStreak
        : daysFromToday > 0 && daysFromToday <= profile.currentStreak;
    return { key, dayLabel, isActive };
  });

  const getMetricValue = (metric: (typeof BADGE_CATALOG)[number]['metric']) => {
    switch (metric) {
      case 'articlesReadCount':
        return profile.articlesReadCount;
      case 'currentStreak':
        return Math.max(profile.currentStreak, profile.longestStreak);
      case 'commentsCount':
        return profile.commentsCount;
      case 'bookmarksCount':
        return profile.bookmarksCount;
      case 'votesCount':
        return profile.votesCount;
      default:
        return 0;
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-10">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-6 border-b border-stone-200 dark:border-slate-800">
        <div>
          <p className="text-xs font-mono uppercase tracking-widest text-stone-500 dark:text-slate-400">
            Reader Milestones
          </p>
          <h1 className="mt-1 font-serif text-3xl sm:text-4xl font-semibold text-stone-950 dark:text-slate-50">
            Reading Streaks & Badges
          </h1>
          <p className="mt-2 text-sm text-stone-600 dark:text-slate-400">
            Stay informed in plain English every day to grow your streak and unlock recognition badges.
          </p>
        </div>
        <button
          type="button"
          onClick={onBrowseNews}
          className="px-4 py-2.5 rounded-lg bg-stone-950 text-white dark:bg-blue-600 hover:bg-stone-800 dark:hover:bg-blue-500 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          Read Today&apos;s Briefings
        </button>
      </div>

      {/* 4-column summary metrics strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl bg-white dark:bg-[#111622] border border-stone-200 dark:border-slate-800 p-5">
          <div className="flex items-center justify-between text-xs text-stone-500 dark:text-slate-400">
            <span>Current Streak</span>
            <Flame className="w-4 h-4 text-amber-600 dark:text-amber-400" />
          </div>
          <p className="mt-2 font-mono tabular-nums text-3xl font-semibold text-stone-950 dark:text-slate-50">
            {profile.currentStreak} <span className="text-sm font-sans font-normal text-stone-500">days</span>
          </p>
          <p className="mt-1 text-xs text-stone-500 dark:text-slate-400 font-mono tabular-nums">
            Best: {profile.longestStreak} days
          </p>
        </div>

        <div className="rounded-xl bg-white dark:bg-[#111622] border border-stone-200 dark:border-slate-800 p-5">
          <div className="flex items-center justify-between text-xs text-stone-500 dark:text-slate-400">
            <span>Briefings Read</span>
            <BookOpen className="w-4 h-4 text-blue-700 dark:text-blue-400" />
          </div>
          <p className="mt-2 font-mono tabular-nums text-3xl font-semibold text-stone-950 dark:text-slate-50">
            {profile.articlesReadCount}
          </p>
          <p className="mt-1 text-xs text-stone-500 dark:text-slate-400">Completed articles</p>
        </div>

        <div className="rounded-xl bg-white dark:bg-[#111622] border border-stone-200 dark:border-slate-800 p-5">
          <div className="flex items-center justify-between text-xs text-stone-500 dark:text-slate-400">
            <span>Badges Earned</span>
            <Award className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
          </div>
          <p className="mt-2 font-mono tabular-nums text-3xl font-semibold text-stone-950 dark:text-slate-50">
            {profile.badges.length}
            <span className="text-base text-stone-400">/{BADGE_CATALOG.length}</span>
          </p>
          <p className="mt-1 text-xs text-stone-500 dark:text-slate-400">Milestones unlocked</p>
        </div>

        <div className="rounded-xl bg-white dark:bg-[#111622] border border-stone-200 dark:border-slate-800 p-5">
          <div className="flex items-center justify-between text-xs text-stone-500 dark:text-slate-400">
            <span>Civic Activity</span>
            <MessageSquare className="w-4 h-4 text-stone-500 dark:text-slate-400" />
          </div>
          <div className="mt-2 flex items-baseline gap-4 font-mono tabular-nums text-sm text-stone-800 dark:text-slate-200">
            <span className="inline-flex items-center gap-1">
              <ArrowBigUp className="w-4 h-4 text-blue-700 dark:text-blue-400" />
              {profile.votesCount}
            </span>
            <span className="inline-flex items-center gap-1">
              <MessageSquare className="w-3.5 h-3.5 text-stone-500" />
              {profile.commentsCount}
            </span>
            <span className="inline-flex items-center gap-1">
              <Bookmark className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
              {profile.bookmarksCount}
            </span>
          </div>
          <p className="mt-2 text-xs text-stone-500 dark:text-slate-400">Votes · Comments · Saves</p>
        </div>
      </div>

      {/* 7-Day Activity Strip */}
      <section className="rounded-xl bg-white dark:bg-[#111622] border border-stone-200 dark:border-slate-800 p-6 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-serif text-xl font-semibold text-stone-950 dark:text-slate-50">
            7-Day Reading Cadence
          </h2>
          <span className="text-xs text-stone-500 dark:text-slate-400">
            Read at least one story daily to extend your streak
          </span>
        </div>
        <div className="grid grid-cols-7 gap-2 sm:gap-3">
          {recentDays.map((day) => (
            <div
              key={day.key}
              className={`rounded-lg border p-3 text-center transition-colors ${
                day.isActive
                  ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-300 dark:border-amber-800 text-amber-900 dark:text-amber-300'
                  : 'bg-stone-50 dark:bg-slate-900/60 border-stone-200 dark:border-slate-800 text-stone-500 dark:text-slate-400'
              }`}
            >
              <p className="text-xs font-medium">{day.dayLabel}</p>
              <div className="mt-2 flex justify-center">
                {day.isActive ? (
                  <Flame className="w-5 h-5 text-amber-600 dark:text-amber-400" />
                ) : (
                  <span className="w-5 h-5 rounded-full border border-dashed border-stone-300 dark:border-slate-700 inline-block" />
                )}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Badges Catalog */}
      <section className="space-y-4">
        <h2 className="font-serif text-2xl font-semibold text-stone-950 dark:text-slate-50">
          Reader Badges
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
          {BADGE_CATALOG.map((badge) => {
            const earnedDate = earnedMap.get(badge.key);
            const isEarned = Boolean(earnedDate);
            const currentVal = isEarned ? badge.target : getMetricValue(badge.metric);
            const pct = Math.min(100, Math.round((currentVal / badge.target) * 100));

            return (
              <div
                key={badge.key}
                className={`rounded-xl border p-5 flex flex-col justify-between gap-4 ${
                  isEarned
                    ? 'bg-white dark:bg-[#121928] border-blue-200 dark:border-blue-900/70'
                    : 'bg-stone-50/70 dark:bg-[#0F141F] border-stone-200 dark:border-slate-800'
                }`}
              >
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    {isEarned ? (
                      <CheckCircle2 className="w-5 h-5 text-blue-700 dark:text-blue-400" />
                    ) : (
                      <Lock className="w-4 h-4 text-stone-400 dark:text-slate-600" />
                    )}
                    <span
                      className={`text-xs font-mono tabular-nums ${
                        isEarned
                          ? 'text-emerald-700 dark:text-emerald-400 font-medium'
                          : 'text-stone-500 dark:text-slate-400'
                      }`}
                    >
                      {isEarned ? 'Unlocked' : `${Math.min(currentVal, badge.target)}/${badge.target}`}
                    </span>
                  </div>

                  <h3 className="font-serif text-lg font-semibold text-stone-950 dark:text-slate-50">
                    {badge.name}
                  </h3>
                  <p className="text-xs text-stone-600 dark:text-slate-400 leading-relaxed">
                    {badge.description}
                  </p>
                </div>

                <div className="space-y-1.5">
                  <div className="h-1.5 w-full rounded-full bg-stone-200 dark:bg-slate-800 overflow-hidden">
                    <div
                      className={`h-full rounded-full ${
                        isEarned ? 'bg-blue-700 dark:bg-blue-400' : 'bg-stone-400 dark:bg-slate-600'
                      }`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  {earnedDate && (
                    <p className="text-[11px] text-stone-500 dark:text-slate-400 font-mono">
                      Earned {new Date(earnedDate).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
                    </p>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
