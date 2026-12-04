import { Search, X, Bell, Sun, Moon, Flame, Radio } from 'lucide-react';
import { NEWS_CATEGORIES } from '../types/news';
import { formatEditionDate } from '../utils/format';

interface SearchFilterBarProps {
  search: string;
  onSearchChange: (val: string) => void;
  selectedCategory: string;
  onCategoryChange: (cat: string) => void;
  dateRange: 'all' | 'today' | 'week';
  onDateRangeChange: (val: 'all' | 'today' | 'week') => void;
  sortBy: 'latest' | 'votes' | 'discussed' | 'quickest';
  onSortChange: (val: 'latest' | 'votes' | 'discussed' | 'quickest') => void;
  breakingOnly: boolean;
  onBreakingOnlyChange: (val: boolean) => void;
  darkMode: boolean;
  onToggleDarkMode: () => void;
  alertCount: number;
  onOpenAlerts: () => void;
  wsConnected: boolean;
  activeReaders: number;
  currentStreak: number | null;
  onOpenBadges: () => void;
  showSearchControls: boolean;
}

export function SearchFilterBar({
  search,
  onSearchChange,
  selectedCategory,
  onCategoryChange,
  dateRange,
  onDateRangeChange,
  sortBy,
  onSortChange,
  breakingOnly,
  onBreakingOnlyChange,
  darkMode,
  onToggleDarkMode,
  alertCount,
  onOpenAlerts,
  wsConnected,
  activeReaders,
  currentStreak,
  onOpenBadges,
  showSearchControls,
}: SearchFilterBarProps) {
  return (
    <section className="border-b border-stone-200 dark:border-slate-800 bg-white dark:bg-[#10151F]">
      {/* Operational edition utility ribbon */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs border-b border-stone-100 dark:border-slate-800/80">
        <div className="flex flex-wrap items-center gap-2.5 text-stone-600 dark:text-slate-400">
          <span className="font-medium text-stone-900 dark:text-slate-200">
            {formatEditionDate()}
          </span>
          <span aria-hidden="true">·</span>
          <span>Plain-English Edition</span>
          {wsConnected && (
            <>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1.5 font-mono tabular-nums text-stone-700 dark:text-slate-300">
                <Radio className="w-3.5 h-3.5 text-blue-700 dark:text-blue-400" />
                Live wire ({activeReaders} online)
              </span>
            </>
          )}
        </div>

        <div className="flex items-center gap-2">
          {currentStreak !== null && (
            <button
              type="button"
              onClick={onOpenBadges}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium text-stone-800 dark:text-slate-200 hover:bg-stone-100 dark:hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Flame className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
              <span className="font-mono tabular-nums">{currentStreak}-day streak</span>
            </button>
          )}

          <button
            type="button"
            onClick={onOpenAlerts}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium text-stone-800 dark:text-slate-200 hover:bg-stone-100 dark:hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Bell className="w-3.5 h-3.5 text-red-700 dark:text-red-400" />
            <span>Breaking Alerts</span>
            <span className="font-mono tabular-nums text-stone-500 dark:text-slate-400">
              ({alertCount})
            </span>
          </button>

          <button
            type="button"
            onClick={onToggleDarkMode}
            aria-label={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium text-stone-800 dark:text-slate-200 hover:bg-stone-100 dark:hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            {darkMode ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
            <span>{darkMode ? 'Light' : 'Dark'}</span>
          </button>
        </div>
      </div>

      {/* Intuitive Search & Filters Bar */}
      {showSearchControls && (
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 space-y-3">
          <div className="flex flex-col lg:flex-row gap-3 lg:items-center">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-stone-400 dark:text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={search}
                onChange={(e) => onSearchChange(e.target.value)}
                placeholder="Search headlines, plain-language summaries, or topics..."
                aria-label="Search news stories"
                className="w-full pl-10 pr-9 py-2.5 text-sm rounded-lg border border-stone-200 dark:border-slate-700 bg-stone-50 dark:bg-slate-900 text-stone-900 dark:text-slate-100 placeholder:text-stone-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-700 dark:focus:ring-blue-500 transition-colors"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => onSearchChange('')}
                  aria-label="Clear search"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-stone-400 hover:text-stone-700 dark:hover:text-slate-200 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Filter by date range"
                value={dateRange}
                onChange={(e) => onDateRangeChange(e.target.value as 'all' | 'today' | 'week')}
                className="px-3 py-2.5 text-xs font-medium rounded-lg border border-stone-200 dark:border-slate-700 bg-stone-50 dark:bg-slate-900 text-stone-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-700 cursor-pointer min-h-[40px]"
              >
                <option value="all">Any time</option>
                <option value="today">Past 24 hours</option>
                <option value="week">Past 7 days</option>
              </select>

              <select
                aria-label="Sort articles"
                value={sortBy}
                onChange={(e) =>
                  onSortChange(e.target.value as 'latest' | 'votes' | 'discussed' | 'quickest')
                }
                className="px-3 py-2.5 text-xs font-medium rounded-lg border border-stone-200 dark:border-slate-700 bg-stone-50 dark:bg-slate-900 text-stone-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-700 cursor-pointer min-h-[40px]"
              >
                <option value="latest">Latest first</option>
                <option value="votes">Most upvoted</option>
                <option value="discussed">Most discussed</option>
                <option value="quickest">Quickest read</option>
              </select>

              <button
                type="button"
                onClick={() => onBreakingOnlyChange(!breakingOnly)}
                className={`px-3 py-2.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer min-h-[40px] ${
                  breakingOnly
                    ? 'bg-red-700 text-white border-red-700 dark:bg-red-600 dark:border-red-600'
                    : 'bg-stone-50 dark:bg-slate-900 text-stone-700 dark:text-slate-300 border-stone-200 dark:border-slate-700 hover:border-stone-300 dark:hover:border-slate-600'
                }`}
              >
                Breaking only
              </button>
            </div>
          </div>

          {/* Interactive category filter buttons */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 -mx-1 px-1">
            {(['All', ...NEWS_CATEGORIES] as const).map((cat) => {
              const active = selectedCategory === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => onCategoryChange(cat)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer min-h-[34px] ${
                    active
                      ? 'bg-stone-950 text-white dark:bg-slate-100 dark:text-slate-950'
                      : 'text-stone-600 dark:text-slate-400 hover:bg-stone-100 dark:hover:bg-slate-800 hover:text-stone-900 dark:hover:text-slate-100'
                  }`}
                >
                  {cat}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}
