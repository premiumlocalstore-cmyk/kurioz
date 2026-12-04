import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  BarChart3,
  Briefcase,
  Clock,
  Layers,
  Lightbulb,
  LogOut,
  Menu,
  MessageSquare,
  Moon,
  PlusSquare,
  Settings,
  Sticker,
  Sun,
  Upload,
  X,
} from 'lucide-react';
import { adminApi, AdminApiError } from '../../lib/adminApi';
import type { AdminPublicUser } from '../../admin-server/types';
import {
  DEFAULT_DEBATE_ADMIN_SETTINGS,
  type DebateAdminSettings,
} from '../../lib/pollDebateTypes';
import { AdminLoginPage } from './AdminLoginPage';
import {
  AdminDebateCardsListView,
  type AdminDebateCardListItem,
} from './AdminDebateCardsListView';
import { AdminDebateCardEditorView } from './AdminDebateCardEditorView';
import { AdminBulkImportView } from './AdminBulkImportView';
import { AdminInsightsView } from './AdminInsightsView';
import { AdminDebateSettingsView } from './AdminDebateSettingsView';
import { AdminCommentsModerationView } from './AdminCommentsModerationView';
import { AdminTopicSuggestionsView } from './AdminTopicSuggestionsView';
import { AdminBrandBriefsView } from './AdminBrandBriefsView';
import { AdminWargaCardsView } from './AdminWargaCardsView';
import { BrandLogo } from '../BrandLogo';

/**
 * Admin menus:
 * 1. Kartu  2. Buat Kartu  3. Import Massal  4. Warga Kurioz  5. Usulan Topik  6. Brief brand  7. Komentar  8. Insight  9. Pengaturan
 * Role `klien` only sees Insight.
 */
type AdminSection =
  | 'kartu'
  | 'buat'
  | 'import'
  | 'warga_kurioz'
  | 'usulan'
  | 'brief_brand'
  | 'komentar'
  | 'insight'
  | 'pengaturan';

const IDLE_TIMEOUT_MS = 30 * 60 * 1000;

interface AdminAppProps {
  onExitToReader: () => void;
}

export function AdminApp({ onExitToReader }: AdminAppProps) {
  const [authLoading, setAuthLoading] = useState(true);
  const [user, setUser] = useState<AdminPublicUser | null>(null);
  const [idleExpiresAt, setIdleExpiresAt] = useState<number>(Date.now() + IDLE_TIMEOUT_MS);
  const [idleMinutesLeft, setIdleMinutesLeft] = useState<number>(30);
  const [idleMessage, setIdleMessage] = useState<string | null>(null);

  const [section, setSection] = useState<AdminSection>('kartu');
  const [cards, setCards] = useState<AdminDebateCardListItem[]>([]);
  const [settings, setSettings] = useState<DebateAdminSettings>(DEFAULT_DEBATE_ADMIN_SETTINGS);
  const [baselineMeta, setBaselineMeta] = useState<{
    exportedAt: string;
    rowCount: number;
    purgedArticlesCount: number;
    purgedVotesCount: number;
  } | null>(null);
  const [editingCard, setEditingCard] = useState<AdminDebateCardListItem | null>(null);
  const [pendingCommentQueueCount, setPendingCommentQueueCount] = useState<number>(0);
  const [pendingTopicSuggestionsCount, setPendingTopicSuggestionsCount] = useState<number>(0);
  const [newBrandBriefsCount, setNewBrandBriefsCount] = useState<number>(0);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [darkMode, setDarkMode] = useState<boolean>(() =>
    document.documentElement.classList.contains('dark')
  );

  const lastClientActivityRef = useRef<number>(Date.now());

  const handleToggleDarkMode = () => {
    setDarkMode((prev) => {
      const next = !prev;
      document.documentElement.classList.toggle('dark', next);
      const themeMeta = document.querySelector('meta[name="theme-color"]');
      if (themeMeta) {
        themeMeta.setAttribute('content', next ? '#120D1B' : '#E6E9FB');
      }
      try {
        localStorage.setItem('paham_theme', next ? 'dark' : 'light');
      } catch {
        // ignore
      }
      return next;
    });
  };

  const handleSessionExpired = useCallback((message?: string) => {
    setUser(null);
    setCards([]);
    setEditingCard(null);
    setIdleMessage(
      message || 'Auto-logout: sesi berakhir karena tidak ada aktivitas selama 30 menit.'
    );
  }, []);

  const refreshDebateData = useCallback(async () => {
    try {
      const res = await adminApi.listDebateCards(true);
      setCards(res.cards);
      setSettings(res.settings);
      setBaselineMeta(res.baseline);
    } catch (err) {
      if (err instanceof AdminApiError && err.status === 401) {
        handleSessionExpired(err.message);
      }
    }
  }, [handleSessionExpired]);

  // Verify existing HTTP-only cookie session on mount
  useEffect(() => {
    adminApi
      .me(true)
      .then((res) => {
        setUser(res.user);
        setIdleExpiresAt(res.idleExpiresAt);
        lastClientActivityRef.current = Date.now();
        if (res.user.role === 'klien') {
          setSection('insight');
          return;
        }
        return Promise.all([
          adminApi.listDebateCards(true).then((d) => {
            setCards(d.cards);
            setSettings(d.settings);
            setBaselineMeta(d.baseline);
          }),
          adminApi
            .getCommentsOverview(true)
            .then((c) => setPendingCommentQueueCount(c.dailySummary.totalPendingQueue))
            .catch(() => {}),
          adminApi
            .getTopicSuggestions(true)
            .then((s) => setPendingTopicSuggestionsCount(s.pendingCount))
            .catch(() => {}),
          adminApi
            .listBrandBriefs(true)
            .then((b) => setNewBrandBriefsCount(b.newCount))
            .catch(() => {}),
        ]);
      })
      .catch(() => {
        setUser(null);
      })
      .finally(() => setAuthLoading(false));
  }, []);

  // Client-side 30-minute inactivity auto-logout watcher
  useEffect(() => {
    if (!user) return;

    const markActivity = () => {
      lastClientActivityRef.current = Date.now();
      setIdleExpiresAt(Date.now() + IDLE_TIMEOUT_MS);
    };

    const events = ['pointerdown', 'keydown', 'scroll'];
    events.forEach((ev) => window.addEventListener(ev, markActivity, { passive: true }));

    const timer = setInterval(() => {
      const remainingMs = Math.max(
        0,
        Math.min(
          idleExpiresAt - Date.now(),
          lastClientActivityRef.current + IDLE_TIMEOUT_MS - Date.now()
        )
      );
      setIdleMinutesLeft(Math.ceil(remainingMs / 60000));

      if (remainingMs <= 0) {
        void adminApi.logout().catch(() => {});
        handleSessionExpired(
          'Auto-logout: sesi berakhir otomatis setelah 30 menit tidak ada aktivitas.'
        );
      }
    }, 10_000);

    return () => {
      events.forEach((ev) => window.removeEventListener(ev, markActivity));
      clearInterval(timer);
    };
  }, [user, idleExpiresAt, handleSessionExpired]);

  const handleLogout = async () => {
    try {
      await adminApi.logout();
    } catch {
      // ignore
    }
    setUser(null);
    setIdleMessage(null);
  };

  if (authLoading) {
    return (
      <div className="min-h-screen bg-[#F7F7F8] dark:bg-[#0A0D12] flex items-center justify-center text-sm text-stone-500">
        Memeriksa sesi Kurioz Admin...
      </div>
    );
  }

  if (!user) {
    return (
      <AdminLoginPage
        idleMessage={idleMessage}
        onAuthenticated={(loggedInUser, expiresAt) => {
          setUser(loggedInUser);
          setIdleExpiresAt(expiresAt);
          setIdleMessage(null);
          lastClientActivityRef.current = Date.now();
          if (loggedInUser.role === 'klien') {
            setSection('insight');
          } else {
            setSection('kartu');
            void refreshDebateData();
            void adminApi
              .listBrandBriefs(true)
              .then((b) => setNewBrandBriefsCount(b.newCount))
              .catch(() => {});
          }
        }}
        onBackToApp={onExitToReader}
      />
    );
  }

  const isClient = user.role === 'klien';
  const effectiveSection: AdminSection = isClient ? 'insight' : section;
  const draftCount = cards.filter((c) => c.status === 'draft' || c.status === 'scheduled').length;

  const navItems: Array<{
    id: AdminSection;
    label: string;
    icon: typeof Layers;
    count?: number;
  }> = isClient
    ? [{ id: 'insight', label: 'Insight', icon: BarChart3 }]
    : [
        {
          id: 'kartu',
          label: 'Kartu',
          icon: Layers,
          count: draftCount > 0 ? draftCount : undefined,
        },
        { id: 'buat', label: 'Buat Kartu', icon: PlusSquare },
        { id: 'import', label: 'Import Massal', icon: Upload },
        { id: 'warga_kurioz', label: 'Warga Kurioz', icon: Sticker },
        {
          id: 'usulan',
          label: 'Usulan Topik',
          icon: Lightbulb,
          count: pendingTopicSuggestionsCount > 0 ? pendingTopicSuggestionsCount : undefined,
        },
        {
          id: 'brief_brand',
          label: 'Brief brand',
          icon: Briefcase,
          count: newBrandBriefsCount > 0 ? newBrandBriefsCount : undefined,
        },
        {
          id: 'komentar',
          label: 'Komentar',
          icon: MessageSquare,
          count: pendingCommentQueueCount > 0 ? pendingCommentQueueCount : undefined,
        },
        { id: 'insight', label: 'Insight', icon: BarChart3 },
        { id: 'pengaturan', label: 'Pengaturan', icon: Settings },
      ];

  const sectionBreadcrumb: Record<AdminSection, string> = {
    kartu: 'Kartu Polling',
    buat: editingCard ? `Edit: ${editingCard.title}` : 'Buat Kartu Polling',
    import: 'Import Massal',
    warga_kurioz: 'Kartu Warga Kurioz',
    usulan: 'Usulan Topik & Kandidat',
    brief_brand: 'Brief brand',
    komentar: 'Moderasi & Analitik Komentar',
    insight: 'Insight & Laporan',
    pengaturan: 'Pengaturan',
  };

  const handleSelectNav = (id: AdminSection) => {
    if (isClient && id !== 'insight') return;
    if (id === 'buat') {
      setEditingCard(null);
    }
    setSection(id);
    setMobileMenuOpen(false);
    if (!isClient && id === 'kartu') {
      void refreshDebateData();
    }
  };

  return (
    <div className="min-h-screen bg-[#F7F7F8] dark:bg-[#0A0D12] text-stone-950 dark:text-slate-100 flex">
      {/* Desktop Sidebar (256px) */}
      <aside className="hidden lg:flex lg:flex-col w-64 shrink-0 bg-white dark:bg-[#121721] border-r border-stone-200 dark:border-slate-800 sticky top-0 h-screen">
        <div className="h-16 px-5 border-b border-stone-200 dark:border-slate-800 flex items-center justify-between gap-2">
          <BrandLogo height={28} />
          <span className="text-[11px] font-semibold uppercase tracking-wider text-stone-500 dark:text-slate-400">
            {isClient ? 'Klien' : 'Admin'}
          </span>
        </div>

        <nav className="flex-1 p-3 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = effectiveSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelectNav(item.id)}
                className={`w-full flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-stone-950 dark:bg-violet-600 text-white'
                    : 'text-stone-700 dark:text-slate-300 hover:bg-stone-100 dark:hover:bg-slate-800'
                }`}
              >
                <span className="inline-flex items-center gap-2.5 truncate">
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </span>
                {item.count !== undefined && (
                  <span
                    className={`font-mono tabular-nums text-[11px] font-semibold ${
                      active ? 'text-white/90' : 'text-amber-700 dark:text-amber-400'
                    }`}
                  >
                    {item.count}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-stone-200 dark:border-slate-800 space-y-3">
          <div className="text-xs space-y-0.5">
            <p className="font-semibold text-stone-950 dark:text-slate-100 truncate">{user.name}</p>
            <p className="text-stone-500 dark:text-slate-400 truncate">{user.email}</p>
            <p className="text-[11px] font-semibold text-violet-700 dark:text-violet-400">
              {user.role === 'super_admin'
                ? 'Super Admin'
                : user.role === 'klien'
                  ? 'Klien (Baca Saja)'
                  : 'Editor'}
            </p>
            {isClient && user.assignedIndustries && user.assignedIndustries.length > 0 && (
              <p className="text-[10px] text-stone-500 dark:text-slate-400 truncate">
                Industri: {user.assignedIndustries.join(', ')}
              </p>
            )}
          </div>

          <div className="flex items-center justify-between gap-2 pt-2 border-t border-stone-200 dark:border-slate-800">
            <button
              type="button"
              onClick={onExitToReader}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-stone-600 dark:text-slate-400 hover:text-stone-950 dark:hover:text-white cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Feed User</span>
            </button>

            <button
              type="button"
              onClick={() => void handleLogout()}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-rose-700 dark:text-rose-400 hover:underline cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Keluar</span>
            </button>
          </div>
        </div>
      </aside>

      {/* Mobile Sidebar Overlay */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/50"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="relative z-10 w-64 max-w-[80vw] bg-white dark:bg-[#121721] h-full flex flex-col border-r border-stone-200 dark:border-slate-800">
            <div className="h-14 px-4 border-b border-stone-200 dark:border-slate-800 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <BrandLogo height={24} />
                <span className="text-[11px] font-semibold uppercase tracking-wider text-stone-500 dark:text-slate-400">
                  {isClient ? 'Klien' : 'Admin'}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="p-2 rounded-lg text-stone-600 dark:text-slate-300"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 p-3 space-y-1">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = effectiveSection === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleSelectNav(item.id)}
                    className={`w-full flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-sm font-medium ${
                      active
                        ? 'bg-stone-950 dark:bg-violet-600 text-white'
                        : 'text-stone-700 dark:text-slate-300'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
            <div className="p-4 border-t border-stone-200 dark:border-slate-800 flex items-center justify-between">
              <button
                type="button"
                onClick={onExitToReader}
                className="text-xs font-medium text-stone-600 dark:text-slate-400"
              >
                Ke Feed User
              </button>
              <button
                type="button"
                onClick={() => void handleLogout()}
                className="text-xs font-semibold text-rose-700 dark:text-rose-400"
              >
                Keluar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="h-16 px-4 sm:px-8 bg-white dark:bg-[#121721] border-b border-stone-200 dark:border-slate-800 flex items-center justify-between gap-4 sticky top-0 z-20">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Buka menu navigasi"
              className="lg:hidden p-2 rounded-lg text-stone-700 dark:text-slate-300 hover:bg-stone-100 dark:hover:bg-slate-800"
            >
              <Menu className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-2 text-xs sm:text-sm min-w-0">
              <span className="text-stone-500 dark:text-slate-400 whitespace-nowrap">
                {isClient ? 'Portal Klien' : 'Kurioz Admin'}
              </span>
              <span aria-hidden="true" className="text-stone-300 dark:text-slate-700">
                /
              </span>
              <span className="font-semibold text-stone-950 dark:text-slate-100 truncate">
                {sectionBreadcrumb[effectiveSection]}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
            <span
              title="Sesi otomatis keluar jika 30 menit tidak aktif"
              className="hidden sm:inline-flex items-center gap-1.5 text-xs font-mono tabular-nums text-stone-500 dark:text-slate-400 whitespace-nowrap"
            >
              <Clock className="w-3.5 h-3.5" />
              <span>Auto-logout {idleMinutesLeft}m</span>
            </span>

            <button
              type="button"
              onClick={handleToggleDarkMode}
              aria-label="Ubah tema terang atau gelap"
              className="w-9 h-9 rounded-lg border border-stone-200 dark:border-slate-700 flex items-center justify-center text-stone-700 dark:text-slate-300 hover:bg-stone-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-8 max-w-[1400px] w-full space-y-5">
          {effectiveSection === 'kartu' && !isClient && (
            <AdminDebateCardsListView
              cards={cards}
              baselineMeta={baselineMeta}
              onRefresh={refreshDebateData}
              onCreateNew={() => {
                setEditingCard(null);
                setSection('buat');
              }}
              onGoBulkImport={() => setSection('import')}
              onEditCard={(card) => {
                setEditingCard(card);
                setSection('buat');
              }}
            />
          )}

          {effectiveSection === 'buat' && !isClient && (
            <AdminDebateCardEditorView
              editingCard={editingCard}
              allCards={cards}
              categories={settings.categories}
              onSaved={async () => {
                await refreshDebateData();
                setEditingCard(null);
                setSection('kartu');
              }}
              onCancel={() => {
                setEditingCard(null);
                setSection('kartu');
              }}
            />
          )}

          {effectiveSection === 'import' && !isClient && (
            <AdminBulkImportView
              categories={settings.categories}
              defaultPerDay={settings.defaultDailyScheduleCount}
              defaultWibHours={settings.defaultScheduleWibHours}
              onSaved={async () => {
                await refreshDebateData();
                setSection('kartu');
              }}
            />
          )}

          {effectiveSection === 'warga_kurioz' && !isClient && <AdminWargaCardsView />}

          {effectiveSection === 'usulan' && !isClient && (
            <AdminTopicSuggestionsView
              categories={settings.categories}
              onPendingCountChange={(count) => setPendingTopicSuggestionsCount(count)}
              onOpenCreatedCardInEditor={async (cardId) => {
                const res = await adminApi.listDebateCards(true);
                setCards(res.cards);
                setSettings(res.settings);
                setBaselineMeta(res.baseline);
                const found = res.cards.find((c) => c.id === cardId) ?? null;
                if (found) {
                  setEditingCard(found);
                  setSection('buat');
                }
              }}
            />
          )}

          {effectiveSection === 'brief_brand' && !isClient && (
            <AdminBrandBriefsView
              onNewCountChange={(count) => setNewBrandBriefsCount(count)}
              onOpenCreatedCardInEditor={async (cardId) => {
                const res = await adminApi.listDebateCards(true);
                setCards(res.cards);
                setSettings(res.settings);
                setBaselineMeta(res.baseline);
                const found = res.cards.find((c) => c.id === cardId) ?? null;
                if (found) {
                  setEditingCard(found);
                  setSection('buat');
                }
              }}
            />
          )}

          {effectiveSection === 'komentar' && !isClient && (
            <AdminCommentsModerationView
              onPendingCountChange={(count) => setPendingCommentQueueCount(count)}
            />
          )}

          {effectiveSection === 'insight' && <AdminInsightsView user={user} />}

          {effectiveSection === 'pengaturan' && !isClient && (
            <AdminDebateSettingsView
              currentUser={user}
              settings={settings}
              baselineMeta={baselineMeta}
              onSettingsUpdated={(next) => setSettings(next)}
            />
          )}
        </main>
      </div>
    </div>
  );
}
