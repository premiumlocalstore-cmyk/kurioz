import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  ArrowLeft,
  BookOpen,
  Check,
  ChevronRight,
  ExternalLink,
  Flame,
  Pencil,
  Star,
  X,
} from 'lucide-react';
import { MOTION_DURATION, MOTION_EASE } from '../../lib/motionTokens';
import {
  getWibDateKeyClient,
  type ArticleFontSize,
  type UserPersonalizationState,
} from '../../lib/personalization';
import {
  getLevelInfo,
  type AgeRangeOption,
  type ProfessionOption,
} from '../../lib/pointsSystem';
import { computeUnifiedDebateProfileStats } from '../../lib/profileDebateStats';
import { detectInAppBrowser, openCurrentPageInExternalBrowser } from '../../lib/inAppBrowser';
import type { PublicDebateFeedCard } from './DebatePollCard';
import type { MembershipPerksData } from './MembershipPerksSections';
import { MascotBubo } from './design/MascotBubo';
import {
  AchievementsSubPage,
  HelpPolicySubPage,
  LevelSubPage,
  MajoritySubPage,
  MySuggestionsSubPage,
  PrivacyDataSubPage,
  SettingsSubPage,
  ShopSubPage,
  type ProfileSubPageId,
  type ProfileThemeMode,
} from './ProfileSubPages';
import { DemoLoginPanel, type DemoAuthSessionPayload } from './DemoLoginPanel';
import { KuriozInfoFooter } from './KuriozInfoFooter';
import { KoleksiSection } from './KoleksiSection';
import type { KoleksiCardItem, KoleksiPayload } from '../../lib/pollDebateTypes';

export type ThemeMode = ProfileThemeMode;

interface ProfileViewProps {
  cards: PublicDebateFeedCard[];
  personalization: UserPersonalizationState;
  darkMode: boolean;
  themeMode?: ThemeMode;
  authLoading?: boolean;
  onContinueReading?: () => void;
  onChangeThemeMode?: (mode: ThemeMode) => void;
  onTogglePollNotifications: () => void;
  onToggleAutoAdvance?: () => void;
  onChangeDailyGoal: (goal: number) => void;
  onChangeFontSize: (step: ArticleFontSize) => void;
  onUpdateSelectedTopics?: (topics: string[]) => void;
  onGoogleSignIn: () => Promise<void>;
  onDemoSignIn?: (session: DemoAuthSessionPayload) => Promise<void>;
  isDemoUser?: boolean;
  onGoogleSignOut: () => Promise<void>;
  onRedeemShopItem: (
    itemType: 'shield' | 'badge' | 'accessory' | 'theme',
    itemId: string
  ) => Promise<void>;
  onEquipShopItem: (
    itemType: 'badge' | 'accessory' | 'theme',
    itemId: string | null
  ) => Promise<void>;
  shopBusyItemId?: string | null;
  membershipPerks?: MembershipPerksData | null;
  onSubmitTopicSuggestion?: (payload: {
    title: string;
    options: string[];
    reason: string;
  }) => Promise<{ ok: boolean; error?: string }>;
  onVoteWeeklyCandidate?: (candidateId: string) => Promise<void>;
  onTogglePanelOptIn?: (optIn: boolean) => Promise<void>;
  onOpenCardBySlug?: (slug: string) => void;
  onShareCard?: (card: PublicDebateFeedCard) => void;
  onUpdateKenalan: (ageRange: AgeRangeOption | null) => Promise<void>;
  onUpdateProfession?: (profession: ProfessionOption | null) => Promise<void>;
  onUpdateProvince?: (province: string | null) => Promise<void>;
  onUpdateGender?: (gender: string | null) => Promise<void>;
  onDownloadMyData?: () => void;
  onOpenPrivacyPolicy: () => void;
  onDeleteAllMyData: () => Promise<void>;
  commentNickname?: string;
  onUpdateCommentNickname?: (nickname: string) => Promise<void>;
  onOpenSuggestModal?: (prefill?: string) => void;
  onOpenWelcomeSheet?: () => void;
  learnedCategories?: Array<{ category: string; score: number }>;
  onRemoveLearnedCategory?: (category: string) => Promise<void>;
  onResetAllLearnedCategories?: () => Promise<void>;
  companyLegalName?: string;
  onNavigateInfoPage?: (path: string) => void;
  koleksi?: KoleksiPayload | null;
  koleksiLoading?: boolean;
  onTapKoleksiCard?: (card: KoleksiCardItem) => void;
  onKoleksiShared?: () => void;
  requestedSubPage?: { page: ProfileSubPageId; nonce: number } | null;
}

const FLAT_CARD =
  'rounded-[18px] bg-white dark:bg-[#191324] border border-[#231535]/[0.08] dark:border-white/[0.10]';

export function ProfileView({
  cards,
  personalization,
  darkMode,
  themeMode,
  authLoading = false,
  onContinueReading,
  onChangeThemeMode,
  onTogglePollNotifications,
  onToggleAutoAdvance,
  onChangeDailyGoal,
  onChangeFontSize,
  onUpdateSelectedTopics,
  onGoogleSignIn,
  onDemoSignIn,
  isDemoUser = false,
  onGoogleSignOut,
  onRedeemShopItem,
  onEquipShopItem,
  shopBusyItemId = null,
  membershipPerks = null,
  onSubmitTopicSuggestion,
  onVoteWeeklyCandidate,
  onTogglePanelOptIn,
  onOpenCardBySlug,
  onShareCard,
  onUpdateKenalan,
  onUpdateProfession,
  onUpdateProvince,
  onUpdateGender,
  onDownloadMyData,
  onOpenPrivacyPolicy,
  onDeleteAllMyData,
  commentNickname = '',
  onUpdateCommentNickname,
  onOpenSuggestModal,
  onOpenWelcomeSheet,
  learnedCategories = [],
  onRemoveLearnedCategory,
  onResetAllLearnedCategories,
  companyLegalName = '',
  onNavigateInfoPage,
  koleksi = null,
  koleksiLoading = false,
  onTapKoleksiCard,
  onKoleksiShared,
  requestedSubPage = null,
}: ProfileViewProps) {
  const prefersReducedMotion = Boolean(useReducedMotion());
  const [activeSubPage, setActiveSubPage] = useState<ProfileSubPageId | null>(null);

  useEffect(() => {
    if (!requestedSubPage?.page) return;
    setActiveSubPage(requestedSubPage.page);
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, [requestedSubPage?.nonce, requestedSubPage?.page]);
  const [externalLaunchNote, setExternalLaunchNote] = useState<string | null>(null);
  const [editingProfileOpen, setEditingProfileOpen] = useState(false);
  const [demoLoginOpen, setDemoLoginOpen] = useState(false);
  const [localDisplayName, setLocalDisplayName] = useState<string>('');
  const [draftName, setDraftName] = useState<string>('');
  const [savingName, setSavingName] = useState(false);
  const [nameShakeKey, setNameShakeKey] = useState(0);
  const savedScrollYRef = useRef<number>(0);
  const edgeSwipeRef = useRef<{ startX: number; startY: number } | null>(null);

  const inAppInfo = useMemo(() => detectInAppBrowser(), []);

  const stats = useMemo(
    () => computeUnifiedDebateProfileStats(cards, personalization),
    [cards, personalization]
  );

  const lifetimePoints = Math.max(
    personalization.lifetimePoints ?? 0,
    personalization.points ?? 0
  );
  const levelInfo = useMemo(() => getLevelInfo(lifetimePoints), [lifetimePoints]);
  const isLoggedIn = Boolean(personalization.accountUid && personalization.accountEmail);
  const activeThemeMode: ThemeMode = themeMode ?? (darkMode ? 'dark' : 'light');

  const greetingName =
    localDisplayName.trim() ||
    commentNickname.trim() ||
    (isLoggedIn && personalization.accountDisplayName
      ? personalization.accountDisplayName.trim().split(/\s+/)[0]
      : '') ||
    'Kamu';

  const dailyGoal = Math.max(1, personalization.dailyGoal || 3);

  // Target hari ini: STRICTLY counts debates completed TODAY (WIB / UTC+7), consistent with streak & points
  const displayReadToday = useMemo(() => {
    const todayWib = getWibDateKeyClient();
    const todayIds = new Set<string>();
    if (personalization.todayReadDate === todayWib) {
      for (const id of personalization.todayReadIds ?? []) {
        if (id) todayIds.add(id);
      }
    }
    if (personalization.dailyCardCompleteDate === todayWib) {
      for (const id of personalization.dailyCompletedCardIds ?? []) {
        if (id) todayIds.add(id);
      }
    }
    const serverDailyCount =
      personalization.dailyCardCompleteDate === todayWib
        ? Math.max(0, Number(personalization.dailyCardCompleteCount) || 0)
        : 0;
    const completedToday = Math.max(todayIds.size, serverDailyCount);
    return Math.min(dailyGoal, completedToday);
  }, [
    dailyGoal,
    personalization.dailyCardCompleteCount,
    personalization.dailyCardCompleteDate,
    personalization.dailyCompletedCardIds,
    personalization.todayReadDate,
    personalization.todayReadIds,
  ]);

  const displayPoints = personalization.points;
  const displayStreakDays = stats.effectiveStreak;
  const displayDebatesCount = stats.debatesCount;

  // Single source of truth for both text ("X dari Y debat") and progress bar width
  const dailyProgressPct = Math.min(
    100,
    Math.max(0, Math.round((displayReadToday / dailyGoal) * 100))
  );

  // Active vs new guest state
  const hasAnyKoleksi = (koleksi?.ownedCount ?? 0) > 0;
  const isNewGuest =
    !isLoggedIn &&
    !hasAnyKoleksi &&
    displayDebatesCount === 0 &&
    displayPoints === 0 &&
    displayStreakDays === 0;

  const openSubPage = (page: ProfileSubPageId) => {
    savedScrollYRef.current = window.scrollY;
    setActiveSubPage(page);
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const handleBackToMain = () => {
    setActiveSubPage(null);
    const targetY = savedScrollYRef.current;
    window.requestAnimationFrame(() => {
      window.scrollTo({ top: targetY, behavior: 'auto' });
    });
  };

  const handleOpenEditProfile = () => {
    setDraftName(greetingName);
    setEditingProfileOpen(true);
  };

  const handleSaveDisplayName = async () => {
    const cleaned = draftName.trim().slice(0, 32);
    if (!cleaned) {
      setNameShakeKey((k) => k + 1);
      return;
    }
    setLocalDisplayName(cleaned);
    if (isLoggedIn && onUpdateCommentNickname) {
      setSavingName(true);
      try {
        await onUpdateCommentNickname(cleaned);
      } finally {
        setSavingName(false);
      }
    }
    setEditingProfileOpen(false);
  };

  // C7: Left-edge swipe-back gesture on sub-pages
  const handleSubPageTouchStart = (e: React.TouchEvent) => {
    const t = e.touches[0];
    if (!t || t.clientX > 36) return;
    edgeSwipeRef.current = { startX: t.clientX, startY: t.clientY };
  };

  const handleSubPageTouchEnd = (e: React.TouchEvent) => {
    const st = edgeSwipeRef.current;
    edgeSwipeRef.current = null;
    if (!st) return;
    const t = e.changedTouches[0];
    if (!t) return;
    const dx = t.clientX - st.startX;
    const dy = Math.abs(t.clientY - st.startY);
    if (dx > 64 && dx > dy * 1.4) {
      handleBackToMain();
    }
  };

  const renderActiveSubPage = () => {
    if (activeSubPage === 'koleksi') {
      return (
        <div className="space-y-4 pb-6">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={handleBackToMain}
              aria-label="Kembali ke profil"
              data-testid="koleksi-subpage-back"
              className="w-10 h-10 rounded-full bg-white dark:bg-[#191324] border border-[#231535]/10 dark:border-white/12 flex items-center justify-center text-[#181326] dark:text-[#F8F7FB] hover:bg-[#F2EFFA] dark:hover:bg-white/10 cursor-pointer shrink-0"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <h1 className="font-display text-[22px] font-bold text-[#181326] dark:text-[#F8F7FB]">
              Koleksi
            </h1>
          </div>

          <KoleksiSection
            koleksi={koleksi}
            loading={koleksiLoading}
            mode="full"
            onTapCard={(card) => onTapKoleksiCard?.(card)}
            onStartPolling={() => onContinueReading?.()}
            onKoleksiShared={onKoleksiShared}
          />
        </div>
      );
    }
    if (activeSubPage === 'suggestions') {
      return (
        <MySuggestionsSubPage
          personalization={personalization}
          membershipPerks={membershipPerks}
          onOpenSuggestModal={onOpenSuggestModal}
          onOpenCardBySlug={onOpenCardBySlug}
          onBack={handleBackToMain}
        />
      );
    }
    if (activeSubPage === 'level') {
      return (
        <LevelSubPage
          personalization={personalization}
          membershipPerks={membershipPerks}
          onSubmitTopicSuggestion={onSubmitTopicSuggestion}
          onVoteWeeklyCandidate={onVoteWeeklyCandidate}
          onTogglePanelOptIn={onTogglePanelOptIn}
          onOpenCardBySlug={onOpenCardBySlug}
          onBack={handleBackToMain}
        />
      );
    }
    if (activeSubPage === 'shop') {
      return (
        <ShopSubPage
          personalization={personalization}
          shopBusyItemId={shopBusyItemId}
          onRedeemShopItem={onRedeemShopItem}
          onEquipShopItem={onEquipShopItem}
          onBack={handleBackToMain}
        />
      );
    }
    if (activeSubPage === 'achievements') {
      return <AchievementsSubPage stats={stats} onBack={handleBackToMain} />;
    }
    if (activeSubPage === 'majority') {
      return (
        <MajoritySubPage
          stats={stats}
          onOpenCardBySlug={onOpenCardBySlug}
          onShareCard={onShareCard}
          onBack={handleBackToMain}
        />
      );
    }
    if (activeSubPage === 'privacy') {
      return (
        <PrivacyDataSubPage
          personalization={personalization}
          stats={stats}
          commentNickname={commentNickname}
          onUpdateCommentNickname={onUpdateCommentNickname}
          onUpdateKenalan={onUpdateKenalan}
          onUpdateProfession={onUpdateProfession}
          onUpdateProvince={onUpdateProvince}
          onUpdateGender={onUpdateGender}
          onDownloadMyData={onDownloadMyData}
          onOpenPrivacyPolicy={onOpenPrivacyPolicy}
          onDeleteAllMyData={onDeleteAllMyData}
          onBack={handleBackToMain}
        />
      );
    }
    if (activeSubPage === 'settings') {
      return (
        <SettingsSubPage
          personalization={personalization}
          themeMode={activeThemeMode}
          onChangeThemeMode={(mode) => onChangeThemeMode?.(mode)}
          onTogglePollNotifications={onTogglePollNotifications}
          onToggleAutoAdvance={onToggleAutoAdvance}
          onChangeDailyGoal={onChangeDailyGoal}
          onChangeFontSize={onChangeFontSize}
          onUpdateSelectedTopics={onUpdateSelectedTopics}
          learnedCategories={learnedCategories}
          onRemoveLearnedCategory={onRemoveLearnedCategory}
          onResetAllLearnedCategories={onResetAllLearnedCategories}
          onBack={handleBackToMain}
        />
      );
    }
    if (activeSubPage === 'help') {
      return (
        <HelpPolicySubPage
          onOpenWelcomeSheet={onOpenWelcomeSheet}
          onOpenPrivacyPolicy={onOpenPrivacyPolicy}
          onOpenLevelPage={() => setActiveSubPage('level')}
          onBack={handleBackToMain}
        />
      );
    }
    return null;
  };

  return (
    <div className="relative overflow-x-clip">
      <motion.div
        animate={
          activeSubPage
            ? prefersReducedMotion
              ? { opacity: 0 }
              : { x: '-30%', opacity: 0.45 }
            : { x: '0%', opacity: 1 }
        }
        transition={{
          duration: prefersReducedMotion ? 0.12 : MOTION_DURATION.slow / 1000,
          ease: MOTION_EASE.out,
        }}
        aria-hidden={Boolean(activeSubPage)}
        className={`space-y-4 pb-4 ${activeSubPage ? 'pointer-events-none select-none h-0 overflow-hidden' : ''}`}
      >
      {/* A. Identitas Pengguna — Left greeting + Edit profil | Right Kurioz Owl on soft lavender circle */}
      <section className="flex items-center justify-between gap-3 pt-0.5" aria-label="Identitas pengguna">
        <div className="min-w-0 flex-1 pr-1">
          <h1 className="font-display text-[32px] leading-[1.12] font-semibold tracking-[-0.025em] text-[#181326] dark:text-[#F8F7FB] break-words">
            Hai, {greetingName}!
          </h1>
          <button
            type="button"
            onClick={handleOpenEditProfile}
            className="mt-3 inline-flex items-center gap-1.5 px-3.5 min-h-[38px] rounded-full bg-white/85 dark:bg-[#191324] border border-[#231535]/[0.14] dark:border-white/15 text-[13.5px] font-semibold text-[#231535] dark:text-[#ECE8F8] hover:border-[#7646E2]/45 transition-colors cursor-pointer"
          >
            <Pencil className="w-3.5 h-3.5 text-[#595270] dark:text-[#B8B0CE]" aria-hidden="true" />
            <span>Edit profil</span>
          </button>
        </div>

        {/* Kurioz Lavender Owl Mascot on soft lavender circle */}
        <div
          className="shrink-0 w-[114px] h-[114px] sm:w-[124px] sm:h-[124px] rounded-full bg-[#DDD7FA]/85 dark:bg-[#271E42] flex items-center justify-center relative"
          aria-hidden="true"
        >
          <MascotBubo
            pose="greet"
            size="md"
            accessoryId={personalization.equippedAccessoryId}
            className="w-[104px] h-[104px] sm:w-[112px] sm:h-[112px]"
          />
        </div>
      </section>

      {/* Inline Edit Profil Drawer (opens when user taps "Edit profil") */}
      {editingProfileOpen && (
        <section
          aria-label="Edit nama tampilan"
          className={`${FLAT_CARD} p-4 space-y-3`}
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-[15px] font-semibold text-[#181326] dark:text-[#F8F7FB]">
              Ubah nama tampilan
            </h2>
            <button
              type="button"
              onClick={() => setEditingProfileOpen(false)}
              aria-label="Tutup edit profil"
              className="w-8 h-8 rounded-full flex items-center justify-center text-[#595270] dark:text-[#B8B0CE] hover:bg-[#F2EFFA] dark:hover:bg-white/10 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div key={nameShakeKey} className={`flex items-center gap-2 ${nameShakeKey > 0 ? 'kurioz-error-shake' : ''}`}>
            <input
              type="text"
              value={draftName}
              maxLength={32}
              onChange={(e) => setDraftName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') void handleSaveDisplayName();
              }}
              placeholder="Nama panggilanmu..."
              className="flex-1 min-w-0 min-h-[44px] px-3.5 rounded-xl bg-[#F7F6FC] dark:bg-white/[0.06] border border-[#231535]/12 dark:border-white/15 text-[14.5px] text-[#181326] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#6B4BF5]"
            />
            <button
              type="button"
              disabled={savingName}
              onClick={() => void handleSaveDisplayName()}
              className="kurioz-cta inline-flex items-center justify-center gap-1 px-4 min-h-[44px] rounded-xl bg-[#6B4BF5] text-white text-[13.5px] font-semibold cursor-pointer disabled:opacity-50 shrink-0"
            >
              <Check className="w-4 h-4" />
              <span>Simpan</span>
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="button"
              onClick={() => {
                setEditingProfileOpen(false);
                openSubPage('privacy');
              }}
              className="text-[13px] font-semibold text-[#7646E2] dark:text-[#C0A6FF] hover:underline cursor-pointer"
            >
              Data diri &amp; privasi
            </button>
            <span className="text-[#B8B0CE]">·</span>
            <button
              type="button"
              onClick={() => {
                setEditingProfileOpen(false);
                openSubPage('settings');
              }}
              className="text-[13px] font-semibold text-[#7646E2] dark:text-[#C0A6FF] hover:underline cursor-pointer"
            >
              Pengaturan tampilan
            </button>
          </div>
        </section>
      )}

      {/* Koleksi Warga Kurioz preview (up to 6 recent owned cards + "Lihat semua") */}
      <KoleksiSection
        koleksi={koleksi}
        loading={koleksiLoading}
        mode="preview"
        onTapCard={(card) => onTapKoleksiCard?.(card)}
        onOpenAll={() => openSubPage('koleksi')}
        onStartPolling={() => onContinueReading?.()}
        onKoleksiShared={onKoleksiShared}
      />

      {/* Guest Google Sign-In CTA */}
      {!isLoggedIn && (
        <section aria-label="Masuk akun" className={`${FLAT_CARD} p-3.5 space-y-2`}>
          {inAppInfo.isInApp ? (
            <>
              <button
                type="button"
                onClick={async () => {
                  const mode = await openCurrentPageInExternalBrowser();
                  setExternalLaunchNote(
                    mode === 'intent'
                      ? 'Membuka halaman ini di Chrome...'
                      : 'Tautan disalin. Tempel di Chrome untuk masuk.'
                  );
                }}
                className={`w-full min-h-[46px] px-4 rounded-xl text-[14.5px] font-semibold inline-flex items-center justify-center gap-2 cursor-pointer ${
                  isNewGuest
                    ? 'bg-[#F2EFFA] dark:bg-white/[0.08] text-[#231535] dark:text-[#F8F7FB]'
                    : 'bg-[#6B4BF5] text-white'
                }`}
              >
                <ExternalLink className="w-4 h-4" aria-hidden="true" />
                <span>Buka di Chrome untuk masuk</span>
              </button>
              <p className="text-[13px] text-[#595270] dark:text-[#B8B0CE]">
                {externalLaunchNote || 'Simpan riwayat dan poinmu di semua HP'}
              </p>
            </>
          ) : (
            <>
              <button
                type="button"
                disabled={authLoading}
                onClick={() => void onGoogleSignIn()}
                className={`w-full min-h-[46px] px-4 rounded-xl text-[14.5px] font-semibold cursor-pointer disabled:opacity-60 transition-colors ${
                  isNewGuest
                    ? 'bg-[#F2EFFA] hover:bg-[#E7E1F6] dark:bg-white/[0.08] dark:hover:bg-white/[0.12] text-[#231535] dark:text-[#F8F7FB]'
                    : 'bg-[#6B4BF5] hover:bg-[#5B3CE0] text-white'
                }`}
              >
                {authLoading ? 'Menghubungkan...' : 'Masuk dengan Google'}
              </button>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-[13px] text-[#595270] dark:text-[#B8B0CE]">
                  Simpan riwayat dan poinmu di semua HP
                </p>
                {onDemoSignIn && !demoLoginOpen && (
                  <button
                    type="button"
                    data-testid="demo-login-toggle"
                    onClick={() => setDemoLoginOpen(true)}
                    className="text-[12.5px] font-semibold text-[#7646E2] dark:text-[#C0A6FF] hover:underline cursor-pointer"
                  >
                    Masuk akun demo
                  </button>
                )}
              </div>
              {onDemoSignIn && demoLoginOpen && (
                <DemoLoginPanel
                  onSuccess={async (session) => {
                    await onDemoSignIn(session);
                    setDemoLoginOpen(false);
                  }}
                  onCancel={() => setDemoLoginOpen(false)}
                />
              )}
            </>
          )}
        </section>
      )}
      {isLoggedIn && isDemoUser && (
        <div
          data-testid="demo-session-badge"
          className="flex items-center justify-between gap-2 px-3.5 py-2 rounded-xl bg-[#EFEAFA] dark:bg-[#241B38] text-[12.5px] text-[#4C3499] dark:text-[#D1C1FF]"
        >
          <span className="font-semibold">Sedang masuk sebagai akun demo ({personalization.accountEmail || 'demo@kurioz.id'})</span>
        </div>
      )}

      {/* B. Statistik & Target — shown once user has activity or signed-in account */}
      {!isNewGuest && (
        <>
          <section aria-label="Statistik pengguna" className="grid grid-cols-3 gap-2.5">
            <button
              type="button"
              onClick={() => openSubPage('shop')}
              className={`${FLAT_CARD} py-3.5 px-2 flex flex-col items-center justify-center text-center gap-1 cursor-pointer hover:border-[#7646E2]/30 transition-colors`}
            >
              <span
                aria-hidden="true"
                className="w-9 h-9 rounded-full bg-[#FFF4D6] dark:bg-amber-900/35 flex items-center justify-center mb-0.5"
              >
                <Star className="w-5 h-5 fill-[#FFB92A] text-[#E69500]" />
              </span>
              <span className="text-[20px] sm:text-[22px] leading-tight font-bold tabular-nums text-[#181326] dark:text-[#F8F7FB]">
                {displayPoints.toLocaleString('id-ID')}
              </span>
              <span className="text-[12.5px] leading-tight text-[#595270] dark:text-[#B8B0CE]">
                Poin
              </span>
            </button>

            <button
              type="button"
              onClick={() => openSubPage('level')}
              className={`${FLAT_CARD} py-3.5 px-2 flex flex-col items-center justify-center text-center gap-1 cursor-pointer hover:border-[#7646E2]/30 transition-colors`}
            >
              <span
                aria-hidden="true"
                className="w-9 h-9 rounded-full bg-[#FFEBE5] dark:bg-orange-950/50 flex items-center justify-center mb-0.5"
              >
                <Flame className="w-5 h-5 fill-[#FF7B54] text-[#E44E2D]" />
              </span>
              <span className="text-[20px] sm:text-[22px] leading-tight font-bold tabular-nums text-[#181326] dark:text-[#F8F7FB]">
                {displayStreakDays} hari
              </span>
              <span className="text-[12.5px] leading-tight text-[#595270] dark:text-[#B8B0CE]">
                Streak
              </span>
            </button>

            <button
              type="button"
              onClick={() => openSubPage('achievements')}
              className={`${FLAT_CARD} py-3.5 px-2 flex flex-col items-center justify-center text-center gap-1 cursor-pointer hover:border-[#7646E2]/30 transition-colors`}
            >
              <span
                aria-hidden="true"
                className="w-9 h-9 rounded-full bg-[#E9ECFF] dark:bg-indigo-950/60 flex items-center justify-center mb-0.5"
              >
                <BookOpen className="w-5 h-5 text-[#5D6CE2] dark:text-[#A5B1FF]" />
              </span>
              <span className="text-[20px] sm:text-[22px] leading-tight font-bold tabular-nums text-[#181326] dark:text-[#F8F7FB]">
                {displayDebatesCount.toLocaleString('id-ID')}
              </span>
              <span className="text-[12.5px] leading-tight text-[#595270] dark:text-[#B8B0CE]">
                Polling dijawab
              </span>
            </button>
          </section>

          <p className="text-[12px] leading-relaxed text-[#595270] dark:text-[#B8B0CE] px-1">
            Vote menambah target harian dan streak. Poin didapat dari membaca konteks atau berbagi polling
            {isLoggedIn ? '.' : ', dan tersimpan penuh saat masuk dengan Google.'}
          </p>

          {/* C. Target Hari Ini — Clean Flat Purple Accent Card */}
          <button
            type="button"
            onClick={() => onContinueReading?.()}
            className="w-full text-left rounded-[20px] bg-[#6B4BF5] hover:bg-[#5B3CE0] text-white p-4 space-y-3 border border-[#5B3CE0]/30 cursor-pointer transition-colors"
          >
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0 space-y-0.5">
                <div className="inline-flex items-center gap-1.5 text-[14.5px] font-medium text-white/95">
                  <BookOpen className="w-4 h-4 text-white/90 shrink-0" aria-hidden="true" />
                  <span>Target hari ini</span>
                </div>
                <p className="font-display text-[22px] leading-tight font-bold tabular-nums text-white">
                  {displayReadToday} dari {dailyGoal} polling
                </p>
              </div>

              <span
                aria-hidden="true"
                className="w-10 h-10 rounded-full bg-white text-[#6B4BF5] flex items-center justify-center shrink-0"
              >
                <ChevronRight className="w-5 h-5 stroke-[2.5]" />
              </span>
            </div>

            <div
              className="h-[10px] w-full rounded-full bg-white/25 overflow-hidden"
              role="progressbar"
              aria-valuenow={displayReadToday}
              aria-valuemin={0}
              aria-valuemax={dailyGoal}
              aria-label={`Progres target hari ini ${displayReadToday} dari ${dailyGoal} polling`}
            >
              <motion.div
                initial={prefersReducedMotion ? { width: `${dailyProgressPct}%` } : { width: '0%' }}
                animate={{ width: `${dailyProgressPct}%` }}
                transition={{
                  duration: prefersReducedMotion ? 0.12 : 0.6,
                  ease: MOTION_EASE.out,
                }}
                className="h-full rounded-full bg-white"
              />
            </div>
          </button>
        </>
      )}

      {/* Secondary Account & App Menu */}
      <section className="space-y-2.5 pt-2" aria-label="Menu akun dan pengaturan">
        <div
          className={`${FLAT_CARD} divide-y divide-[#231535]/[0.07] dark:divide-white/[0.08] overflow-hidden`}
        >
          <button
            type="button"
            onClick={() => openSubPage('suggestions')}
            className="kurioz-menu-row w-full px-4 min-h-[50px] flex items-center justify-between gap-3 text-left cursor-pointer hover:bg-[#F7F5FD] dark:hover:bg-white/[0.04]"
          >
            <span className="text-[15px] font-medium text-[#181326] dark:text-[#F8F7FB]">
              Usulanku
            </span>
            <span className="inline-flex items-center gap-1 text-[13.5px] text-[#6B4BF5] dark:text-[#C5B3FF] font-semibold">
              <span>
                {(membershipPerks?.topicSuggestionQuota?.suggestions?.length ?? 0) > 0
                  ? `${membershipPerks?.topicSuggestionQuota?.suggestions?.length} usulan`
                  : 'Usulkan polling'}
              </span>
              <ChevronRight className="w-4 h-4" aria-hidden="true" />
            </span>
          </button>

          <button
            type="button"
            onClick={() => openSubPage('level')}
            className="kurioz-menu-row w-full px-4 min-h-[50px] flex items-center justify-between gap-3 text-left cursor-pointer hover:bg-[#F7F5FD] dark:hover:bg-white/[0.04]"
          >
            <span className="text-[15px] font-medium text-[#181326] dark:text-[#F8F7FB]">
              Level Kurioz
            </span>
            <span className="inline-flex items-center gap-1 text-[13.5px] text-[#595270] dark:text-[#B8B0CE]">
              <span>{levelInfo.current.name}</span>
              <ChevronRight className="w-4 h-4" aria-hidden="true" />
            </span>
          </button>

          <button
            type="button"
            onClick={() => openSubPage('shop')}
            className="kurioz-menu-row w-full px-4 min-h-[50px] flex items-center justify-between gap-3 text-left cursor-pointer hover:bg-[#F7F5FD] dark:hover:bg-white/[0.04]"
          >
            <span className="text-[15px] font-medium text-[#181326] dark:text-[#F8F7FB]">
              Toko poin
            </span>
            <span className="inline-flex items-center gap-1 text-[13.5px] tabular-nums text-[#595270] dark:text-[#B8B0CE]">
              <span>{displayPoints.toLocaleString('id-ID')} poin</span>
              <ChevronRight className="w-4 h-4" aria-hidden="true" />
            </span>
          </button>

          <button
            type="button"
            onClick={() => openSubPage('achievements')}
            className="kurioz-menu-row w-full px-4 min-h-[50px] flex items-center justify-between gap-3 text-left cursor-pointer hover:bg-[#F7F5FD] dark:hover:bg-white/[0.04]"
          >
            <span className="text-[15px] font-medium text-[#181326] dark:text-[#F8F7FB]">
              Pencapaian
            </span>
            <span className="inline-flex items-center gap-1 text-[13.5px] tabular-nums text-[#595270] dark:text-[#B8B0CE]">
              <span>
                {stats.unlockedAchievementsCount}/{stats.achievements.length}
              </span>
              <ChevronRight className="w-4 h-4" aria-hidden="true" />
            </span>
          </button>

          <button
            type="button"
            onClick={() => openSubPage('majority')}
            className="kurioz-menu-row w-full px-4 min-h-[50px] flex items-center justify-between gap-3 text-left cursor-pointer hover:bg-[#F7F5FD] dark:hover:bg-white/[0.04]"
          >
            <span className="text-[15px] font-medium text-[#181326] dark:text-[#F8F7FB]">
              Pilihanmu vs mayoritas
            </span>
            <ChevronRight className="w-4 h-4 text-[#595270] dark:text-[#B8B0CE]" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={() => openSubPage('privacy')}
            className="kurioz-menu-row w-full px-4 min-h-[50px] flex items-center justify-between gap-3 text-left cursor-pointer hover:bg-[#F7F5FD] dark:hover:bg-white/[0.04]"
          >
            <span className="text-[15px] font-medium text-[#181326] dark:text-[#F8F7FB]">
              Data diri &amp; privasi
            </span>
            <ChevronRight className="w-4 h-4 text-[#595270] dark:text-[#B8B0CE]" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={() => openSubPage('settings')}
            className="kurioz-menu-row w-full px-4 min-h-[50px] flex items-center justify-between gap-3 text-left cursor-pointer hover:bg-[#F7F5FD] dark:hover:bg-white/[0.04]"
          >
            <span className="text-[15px] font-medium text-[#181326] dark:text-[#F8F7FB]">
              Pengaturan
            </span>
            <ChevronRight className="w-4 h-4 text-[#595270] dark:text-[#B8B0CE]" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={() => openSubPage('help')}
            className="kurioz-menu-row w-full px-4 min-h-[50px] flex items-center justify-between gap-3 text-left cursor-pointer hover:bg-[#F7F5FD] dark:hover:bg-white/[0.04]"
          >
            <span className="text-[15px] font-medium text-[#181326] dark:text-[#F8F7FB]">
              Bantuan &amp; kebijakan
            </span>
            <ChevronRight className="w-4 h-4 text-[#595270] dark:text-[#B8B0CE]" aria-hidden="true" />
          </button>

          {isLoggedIn && (
            <button
              type="button"
              disabled={authLoading}
              onClick={() => void onGoogleSignOut()}
              className="kurioz-menu-row w-full px-4 min-h-[50px] flex items-center justify-between gap-3 text-left cursor-pointer hover:bg-[#F7F5FD] dark:hover:bg-white/[0.04] disabled:opacity-50"
            >
              <span className="text-[15px] font-medium text-[#595270] dark:text-[#B8B0CE]">
                {authLoading ? 'Keluar...' : 'Keluar'}
              </span>
            </button>
          )}
        </div>

        {/* Mobile Info Footer (2-column link list below "Bantuan & kebijakan") */}
        {onNavigateInfoPage && (
          <div className="lg:hidden pt-3">
            <KuriozInfoFooter
              variant="mobile-profile"
              companyLegalName={companyLegalName}
              onNavigate={onNavigateInfoPage}
            />
          </div>
        )}
      </section>
      </motion.div>

      {/* C7: Slide-in Sub-Page from right (320ms) with left-edge swipe back */}
      <AnimatePresence mode="wait">
        {activeSubPage && (
          <motion.div
            key={activeSubPage}
            initial={prefersReducedMotion ? { opacity: 0 } : { x: '100%', opacity: 0.96 }}
            animate={{ x: '0%', opacity: 1 }}
            exit={prefersReducedMotion ? { opacity: 0 } : { x: '100%', opacity: 0.96 }}
            transition={{
              duration: prefersReducedMotion ? 0.12 : MOTION_DURATION.slow / 1000,
              ease: MOTION_EASE.out,
            }}
            onTouchStart={handleSubPageTouchStart}
            onTouchEnd={handleSubPageTouchEnd}
            className="w-full"
          >
            {renderActiveSubPage()}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
