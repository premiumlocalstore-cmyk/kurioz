import { useState, useRef, useEffect } from 'react';
import { Menu, X, LogOut, Flame, Award, Bookmark } from 'lucide-react';
import type { UserProfile } from '../types/news';

export type NavTab = 'front' | 'personalized' | 'saved' | 'badges' | 'publish';

interface HeaderProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  profile: UserProfile | null;
  signingIn: boolean;
  onSignIn: () => void;
  onSignOut: () => void;
}

const NAV_ITEMS: Array<{ id: NavTab; label: string }> = [
  { id: 'front', label: 'Front Page' },
  { id: 'personalized', label: 'My Feed' },
  { id: 'saved', label: 'Saved' },
  { id: 'badges', label: 'Badges' },
  { id: 'publish', label: 'Publish' },
];

export function Header({
  activeTab,
  onSelectTab,
  profile,
  signingIn,
  onSignIn,
  onSignOut,
}: HeaderProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setAccountMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleNavClick = (tab: NavTab) => {
    onSelectTab(tab);
    setMobileMenuOpen(false);
  };

  return (
    <header className="sticky top-0 z-40 bg-[#F9F9F7]/95 dark:bg-[#0B0E14]/95 backdrop-blur-sm border-b border-stone-200 dark:border-slate-800">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
        {/* Zone 1: Single text element wordmark */}
        <button
          type="button"
          onClick={() => handleNavClick('front')}
          className="font-serif text-2xl font-bold tracking-tight text-stone-950 dark:text-slate-50 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700 rounded-sm"
        >
          The Clearline
        </button>

        {/* Zone 2: 5 clean single-line text navigation links */}
        <nav
          aria-label="Primary navigation"
          className="hidden md:flex items-center gap-7 text-sm font-medium"
        >
          {NAV_ITEMS.map((item) => {
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavClick(item.id)}
                className={`relative py-1 whitespace-nowrap shrink-0 transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700 rounded-sm ${
                  isActive
                    ? 'text-stone-950 dark:text-white font-semibold'
                    : 'text-stone-600 dark:text-slate-400 hover:text-stone-950 dark:hover:text-slate-100'
                }`}
              >
                {item.label}
                {isActive && (
                  <span className="absolute left-0 right-0 -bottom-[21px] h-[2px] bg-blue-700 dark:bg-blue-400" />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: 1 primary action (Sign in or Account dropdown) + mobile menu toggle */}
        <div className="flex items-center gap-3 shrink-0" ref={menuRef}>
          {profile ? (
            <div className="relative">
              <button
                type="button"
                onClick={() => setAccountMenuOpen((prev) => !prev)}
                className="flex items-center gap-2.5 px-3 py-1.5 rounded-lg border border-stone-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-stone-300 dark:hover:border-slate-700 transition-colors cursor-pointer whitespace-nowrap shrink-0 min-h-[40px]"
              >
                {profile.photoUrl ? (
                  <img
                    src={profile.photoUrl}
                    alt={profile.displayName}
                    referrerPolicy="no-referrer"
                    className="w-6 h-6 rounded-full object-cover"
                  />
                ) : (
                  <span className="w-6 h-6 rounded-full bg-blue-700 text-white text-xs font-semibold flex items-center justify-center">
                    {profile.displayName.charAt(0).toUpperCase()}
                  </span>
                )}
                <span className="text-sm font-medium text-stone-900 dark:text-slate-100 max-w-[110px] truncate">
                  {profile.displayName.split(' ')[0]}
                </span>
              </button>

              {accountMenuOpen && (
                <div className="absolute right-0 mt-2 w-64 rounded-xl bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-800 shadow-lg p-4 z-50">
                  <div className="pb-3 border-b border-stone-200 dark:border-slate-800">
                    <p className="text-sm font-semibold text-stone-900 dark:text-slate-100 truncate">
                      {profile.displayName}
                    </p>
                    <p className="text-xs text-stone-500 dark:text-slate-400 truncate">
                      {profile.email}
                    </p>
                  </div>

                  <div className="py-3 grid grid-cols-2 gap-2 border-b border-stone-200 dark:border-slate-800">
                    <div className="p-2 rounded-lg bg-stone-50 dark:bg-slate-800/70">
                      <div className="flex items-center gap-1.5 text-xs text-stone-500 dark:text-slate-400">
                        <Flame className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                        <span>Streak</span>
                      </div>
                      <p className="mt-1 font-mono tabular-nums text-base font-semibold text-stone-900 dark:text-slate-100">
                        {profile.currentStreak}d
                      </p>
                    </div>
                    <div className="p-2 rounded-lg bg-stone-50 dark:bg-slate-800/70">
                      <div className="flex items-center gap-1.5 text-xs text-stone-500 dark:text-slate-400">
                        <Award className="w-3.5 h-3.5 text-blue-700 dark:text-blue-400" />
                        <span>Badges</span>
                      </div>
                      <p className="mt-1 font-mono tabular-nums text-base font-semibold text-stone-900 dark:text-slate-100">
                        {profile.badges.length}
                      </p>
                    </div>
                  </div>

                  <div className="pt-2 space-y-1">
                    <button
                      type="button"
                      onClick={() => {
                        setAccountMenuOpen(false);
                        onSelectTab('saved');
                      }}
                      className="w-full flex items-center gap-2.5 px-2.5 py-2 text-sm text-stone-700 dark:text-slate-300 hover:bg-stone-100 dark:hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
                    >
                      <Bookmark className="w-4 h-4" />
                      <span>Saved Stories ({profile.bookmarksCount})</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setAccountMenuOpen(false);
                        onSignOut();
                      }}
                      className="w-full flex items-center gap-2.5 px-2.5 py-2 text-sm text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 rounded-lg transition-colors cursor-pointer"
                    >
                      <LogOut className="w-4 h-4" />
                      <span>Sign Out</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <button
              type="button"
              onClick={onSignIn}
              disabled={signingIn}
              className="px-4 py-2 text-sm font-medium text-white bg-stone-950 hover:bg-stone-800 dark:bg-blue-600 dark:hover:bg-blue-500 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60 min-h-[40px]"
            >
              {signingIn ? 'Signing in...' : 'Sign In'}
            </button>
          )}

          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            className="md:hidden p-2 rounded-lg text-stone-700 dark:text-slate-300 hover:bg-stone-200/70 dark:hover:bg-slate-800 min-w-[44px] min-h-[44px] flex items-center justify-center cursor-pointer"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile navigation drawer */}
      {mobileMenuOpen && (
        <nav
          aria-label="Mobile navigation"
          className="md:hidden border-t border-stone-200 dark:border-slate-800 bg-[#F9F9F7] dark:bg-[#0B0E14] px-4 py-3 space-y-1"
        >
          {NAV_ITEMS.map((item) => {
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavClick(item.id)}
                className={`w-full text-left px-3 py-3 rounded-lg text-sm font-medium transition-colors cursor-pointer min-h-[44px] ${
                  isActive
                    ? 'bg-stone-900 text-white dark:bg-blue-600'
                    : 'text-stone-700 dark:text-slate-300 hover:bg-stone-200/60 dark:hover:bg-slate-800'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>
      )}
    </header>
  );
}
