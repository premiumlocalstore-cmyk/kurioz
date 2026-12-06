import { Fragment, Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, MotionConfig, motion, useReducedMotion } from 'motion/react';
import {
  ArrowLeft,
  Bookmark,
  Check,
  Compass,
  Flame,
  Home,
  LogIn,
  RefreshCw,
  Sparkles,
  Star,
  TrendingUp,
  User,
  X,
} from 'lucide-react';
import type { User as FirebaseUser } from 'firebase/auth';
import type { DemoAuthSessionPayload, EndUserAuth } from './components/paham/DemoLoginPanel';
import {
  DEFAULT_DEBATE_CATEGORIES,
  type DebateCategory,
  type FeedSourceType,
  type KoleksiAnsweredPollItem,
  type KoleksiCardItem,
  type KoleksiCardUnlockEvent,
  type KoleksiPayload,
  type PublicDebatePollCard,
  type PublicSiteBrandInfo,
} from './lib/pollDebateTypes';
import {
  buildHomeCategoryChips,
  categoryToSlug,
  getCategoryShortLabel,
  slugToCategory,
} from './lib/searchAndCategories';
import type { PublicVoteSummary } from './admin-server/debatePollStore';
import {
  createInitialPersonalization,
  getEffectiveStreak,
  getLocalDateKey,
  hydratePersonalizationState,
  type ArticleFontSize,
  type UserPersonalizationState,
} from './lib/personalization';
import {
  KENALAN_CONSENT_TEXT,
  KENALAN_CONSENT_VERSION,
  KENALAN_COOLDOWN_MS,
  KENALAN_MIN_VOTES_TRIGGER,
  type AgeRangeOption,
  type MembershipLevelId,
  type ProfessionOption,
} from './lib/pointsSystem';
import {
  buildDeviceAuthHeaders,
  clearAnonymousIdEverywhere,
  ensureDeviceIdentitySynced,
  getDeviceIdentitySync,
  updateStoredShareCode,
  type DeviceIdentity,
} from './lib/anonymousId';
import { BrandLogo } from './components/BrandLogo';
import { DebatePollCard, type PublicDebateFeedCard } from './components/paham/DebatePollCard';
import { ExploreSearchView } from './components/paham/ExploreSearchView';
import {
  TopicSuggestionModal,
  type SubmitSuggestionResponse,
} from './components/paham/TopicSuggestionModal';
import { ValoSplashScreen } from './components/paham/ValoSplashScreen';
import { ValoIntroScreen } from './components/paham/ValoIntroScreen';
import { DebateCategoryIcon } from './lib/topicIcons';
import { KenalanCard, type KenalanStepMode } from './components/paham/KenalanCard';
import { FeedSkeleton } from './components/paham/FeedSkeleton';
import { OfflineIndicator } from './components/pwa/OfflineIndicator';
import { MascotBubo } from './components/paham/design/MascotBubo';
import type { ThemeMode } from './components/paham/ProfileView';
import type { ProfileSubPageId } from './components/paham/ProfileSubPages';
import type { MembershipPerksData } from './components/paham/MembershipPerksSections';
import { LevelUpCelebrationModal } from './components/paham/LevelUpCelebrationModal';
import { PointsFloatingChip, type FloatingPointsEvent } from './components/paham/PointsFloatingChip';
import { CardUnlockRevealModal } from './components/paham/CardUnlockRevealModal';
import { KoleksiCardSheet } from './components/paham/KoleksiCardSheet';
import { triggerHapticLight, triggerHapticSuccess } from './lib/haptics';
import {
  initSoundUnlock,
  playLevelFanfare,
  playPointsChime,
} from './lib/soundEffects';
import type { LagiRamaiPayload, LagiRamaiTabId } from './lib/lagiRamaiTypes';
import {
  MOTION_EASE,
  SPRING_BOUNCE,
  SPRING_SOFT,
  applyLowEndDeviceClass,
} from './lib/motionTokens';
import { KuriozInfoFooter } from './components/paham/KuriozInfoFooter';
import { InfoPageView } from './components/paham/InfoPageView';
import {
  DEFAULT_BRAND_CONTACT_EMAIL,
  DEFAULT_COMPANY_LEGAL_NAME,
  getInfoPageById,
  resolveInfoPageFromPath,
  type InfoPageId,
} from './lib/infoPages';

function AnimatedHeaderPoints({ value }: { value: number }) {
  const prefersReducedMotion = Boolean(useReducedMotion());
  const [display, setDisplay] = useState(value);
  const prevRef = useRef(value);

  useEffect(() => {
    const start = prevRef.current;
    prevRef.current = value;
    if (prefersReducedMotion || start === value) {
      setDisplay(value);
      return;
    }
    let rafId = 0;
    let t0 = 0;
    const duration = 520;
    const step = (ts: number) => {
      if (!t0) t0 = ts;
      const p = Math.min(1, (ts - t0) / duration);
      const eased = 1 - Math.pow(1 - p, 3);
      setDisplay(Math.round(start + (value - start) * eased));
      if (p < 1) {
        rafId = window.requestAnimationFrame(step);
      } else {
        setDisplay(value);
      }
    };
    rafId = window.requestAnimationFrame(step);
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [prefersReducedMotion, value]);

  return <>{display.toLocaleString('id-ID')}</>;
}

const DebateShareBottomSheet = lazy(() =>
  import('./components/paham/DebateShareBottomSheet').then((m) => ({
    default: m.DebateShareBottomSheet,
  }))
);
const CommentBottomSheet = lazy(() =>
  import('./components/paham/CommentBottomSheet').then((m) => ({
    default: m.CommentBottomSheet,
  }))
);
const ProfileView = lazy(() =>
  import('./components/paham/ProfileView').then((m) => ({ default: m.ProfileView }))
);
const PrivacyPolicyModal = lazy(() =>
  import('./components/paham/PrivacyPolicyModal').then((m) => ({
    default: m.PrivacyPolicyModal,
  }))
);
const LagiRamaiView = lazy(() =>
  import('./components/paham/LagiRamaiView').then((m) => ({
    default: m.LagiRamaiView,
  }))
);

type BottomTab = 'beranda' | 'jelajah' | 'lagi_ramai' | 'tersimpan' | 'profil';

type AutoAdvanceCancelReason =
  | 'touch'
  | 'scroll'
  | 'carousel_swipe'
  | 'open_comments'
  | 'save'
  | 'share'
  | 'follow_up_answer'
  | 'tab_inactive'
  | 'undo'
  | 'navigation';

interface ActiveAutoAdvanceState {
  sourceCardId: string;
  targetCardId: string;
  phase: 'waiting_result' | 'counting';
  countdownDurationMs: number;
  countdownStartedAt: number | null;
  runKey: number;
}

const AUTO_ADVANCE_HOLD_MS = 1500;
const AUTO_ADVANCE_SCROLL_MS = 450;
const SPLASH_FIRST_OPEN_MS = 2200;
const SPLASH_REPEAT_MIN_MS = 400;
const SPLASH_REPEAT_MAX_MS = 1000;

const STORAGE_KEY = 'paham_personalization_v1';
const THEME_STORAGE_KEY = 'paham_theme';

function loadStoredThemeMode(): ThemeMode {
  try {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === 'light' || saved === 'dark' || saved === 'system') return saved;
  } catch {
    // ignore
  }
  return 'system';
}

function loadStoredState(): UserPersonalizationState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<UserPersonalizationState>;
      if (parsed && typeof parsed === 'object') {
        return hydratePersonalizationState(parsed);
      }
    }
  } catch {
    // ignore
  }
  return createInitialPersonalization();
}

function resolveTabFromPath(): {
  tab: BottomTab;
  pollSlug: string | null;
  categorySlug: string | null;
  infoPageId: InfoPageId | null;
  isNotFound: boolean;
} {
  if (typeof window === 'undefined') {
    return { tab: 'beranda', pollSlug: null, categorySlug: null, infoPageId: null, isNotFound: false };
  }
  const p = window.location.pathname.replace(/\/+$/, '') || '/';
  if (p === '/') {
    return { tab: 'beranda', pollSlug: null, categorySlug: null, infoPageId: null, isNotFound: false };
  }
  const infoPage = resolveInfoPageFromPath(p);
  if (infoPage) {
    return { tab: 'beranda', pollSlug: null, categorySlug: null, infoPageId: infoPage.id, isNotFound: false };
  }
  if (p.startsWith('/poll/')) {
    const rawSlug = p.slice('/poll/'.length).trim();
    if (!rawSlug || rawSlug.includes('/')) {
      return { tab: 'beranda', pollSlug: null, categorySlug: null, infoPageId: null, isNotFound: true };
    }
    return {
      tab: 'beranda',
      pollSlug: decodeURIComponent(rawSlug),
      categorySlug: null,
      infoPageId: null,
      isNotFound: false,
    };
  }
  if (p.startsWith('/kategori/')) {
    const rawSlug = decodeURIComponent(p.slice('/kategori/'.length)).trim().toLowerCase();
    if (!rawSlug || rawSlug.includes('/')) {
      return { tab: 'beranda', pollSlug: null, categorySlug: null, infoPageId: null, isNotFound: true };
    }
    if (rawSlug === 'untukmu') {
      return {
        tab: 'beranda',
        pollSlug: null,
        categorySlug: 'untukmu',
        infoPageId: null,
        isNotFound: false,
      };
    }
    const resolvedCategory = slugToCategory(rawSlug);
    if (!resolvedCategory) {
      return { tab: 'beranda', pollSlug: null, categorySlug: null, infoPageId: null, isNotFound: true };
    }
    const canonicalSlug = categoryToSlug(resolvedCategory);
    if (canonicalSlug !== rawSlug) {
      try {
        window.history.replaceState({}, '', `/kategori/${encodeURIComponent(canonicalSlug)}`);
      } catch {
        // ignore history errors
      }
    }
    return {
      tab: 'beranda',
      pollSlug: null,
      categorySlug: canonicalSlug,
      infoPageId: null,
      isNotFound: false,
    };
  }
  if (p === '/jelajah' || p === '/cari') {
    return { tab: 'jelajah', pollSlug: null, categorySlug: null, infoPageId: null, isNotFound: false };
  }
  if (p === '/trending' || p === '/lagi-ramai') {
    return { tab: 'lagi_ramai', pollSlug: null, categorySlug: null, infoPageId: null, isNotFound: false };
  }
  if (p === '/tersimpan') {
    return { tab: 'tersimpan', pollSlug: null, categorySlug: null, infoPageId: null, isNotFound: false };
  }
  if (p === '/profil') {
    return { tab: 'profil', pollSlug: null, categorySlug: null, infoPageId: null, isNotFound: false };
  }
  return { tab: 'beranda', pollSlug: null, categorySlug: null, infoPageId: null, isNotFound: true };
}

const IS_DEV_MODE = import.meta.env.DEV;
const SESSION_ID_STORAGE_KEY = 'kurioz_session_id_v1';

function getOrCreateSessionId(): string {
  if (typeof window === 'undefined') return 'ssr';
  try {
    const existing = window.sessionStorage.getItem(SESSION_ID_STORAGE_KEY);
    if (existing && existing.length >= 8) return existing;
    const generated =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID().slice(0, 24)
        : `s_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
    window.sessionStorage.setItem(SESSION_ID_STORAGE_KEY, generated);
    return generated;
  } catch {
    return `s_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
  }
}

const ENTRY_SRC_STORAGE_KEY = 'kurioz_entry_src_v1';

function extractExplicitSrcParam(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const params = new URLSearchParams(window.location.search);
    const raw = params.get('src')?.trim() || '';
    const clean = raw.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 40);
    if (clean) {
      window.sessionStorage.setItem(ENTRY_SRC_STORAGE_KEY, clean);
      return clean;
    }
    const stored = window.sessionStorage.getItem(ENTRY_SRC_STORAGE_KEY);
    if (stored) return stored.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 40) || null;
  } catch {
    // ignore
  }
  return null;
}

function resolveInitialEntrySource(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const explicitSrc = extractExplicitSrcParam();
    if (explicitSrc) return explicitSrc;
    const params = new URLSearchParams(window.location.search);
    const utm = params.get('utm_source')?.trim();
    if (utm) return utm.slice(0, 40);
    if (params.get('ref_poll')?.trim()) return 'share_ref';
    const ref = params.get('ref')?.trim();
    if (ref) return ref.slice(0, 40);
  } catch {
    // ignore
  }
  return null;
}

export default function App() {
  const initialRoute = useMemo(() => resolveTabFromPath(), []);
  const [activeTab, setActiveTabState] = useState<BottomTab>(initialRoute.tab);
  const [activeInfoPage, setActiveInfoPage] = useState<InfoPageId | null>(initialRoute.infoPageId);
  const [isNotFoundRoute, setIsNotFoundRoute] = useState<boolean>(initialRoute.isNotFound);
  const [siteInfo, setSiteInfo] = useState<PublicSiteBrandInfo>({
    companyLegalName: DEFAULT_COMPANY_LEGAL_NAME,
    brandContactEmail: DEFAULT_BRAND_CONTACT_EMAIL,
    pilotSlotsLeft: 10,
    pricePerResponseIdr: 1000,
    minSponsoredPriceIdr: 500000,
    customResearchStartPriceIdr: 3500000,
  });
  const companyLegalName = siteInfo.companyLegalName;
  const [highlightedSlug, setHighlightedSlug] = useState<string | null>(initialRoute.pollSlug);
  const [highlightedCard, setHighlightedCard] = useState<PublicDebateFeedCard | null>(null);
  const [highlightedNotFound, setHighlightedNotFound] = useState<boolean>(false);
  const [highlightedLoading, setHighlightedLoading] = useState<boolean>(Boolean(initialRoute.pollSlug));
  const [activeHomeChipSlug, setActiveHomeChipSlug] = useState<string>(
    initialRoute.categorySlug || 'untukmu'
  );
  const sessionId = useMemo(() => getOrCreateSessionId(), []);
  const explicitSrcParam = useMemo(() => extractExplicitSrcParam(), []);
  const initialEntrySource = useMemo(() => resolveInitialEntrySource(), []);
  const entrySrcSentRef = useRef<boolean>(false);

  const [personalization, setPersonalization] = useState<UserPersonalizationState>(loadStoredState);
  const [deviceIdentity, setDeviceIdentity] = useState<DeviceIdentity>(() =>
    getDeviceIdentitySync()
  );
  const anonymousId = deviceIdentity.anonymousId;
  const shareCode = deviceIdentity.shareCode;
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  // Demo end-user session token stays in React memory and is restored across refreshes from a verified HttpOnly cookie
  const [demoUser, setDemoUser] = useState<EndUserAuth | null>(null);
  const [demoSessionChecked, setDemoSessionChecked] = useState<boolean>(false);
  const activeUser: EndUserAuth | null = firebaseUser ?? demoUser;
  const [authLoading, setAuthLoading] = useState(false);

  const [cards, setCards] = useState<PublicDebateFeedCard[]>([]);
  const [catalogCards, setCatalogCards] = useState<PublicDebateFeedCard[]>([]);
  const [categories, setCategories] = useState<string[]>([...DEFAULT_DEBATE_CATEGORIES]);
  const [feedLoading, setFeedLoading] = useState<boolean>(true);
  const [feedError, setFeedError] = useState<string | null>(null);
  const [needsInterestOnboarding, setNeedsInterestOnboarding] = useState<boolean>(false);
  const [onboardingSelectedTopics, setOnboardingSelectedTopics] = useState<string[]>([]);
  const [onboardingSaving, setOnboardingSaving] = useState<boolean>(false);
  const [learnedCategories, setLearnedCategories] = useState<
    Array<{ category: string; score: number }>
  >([]);
  const [suggestModalOpen, setSuggestModalOpen] = useState<boolean>(false);
  const [suggestModalPrefill, setSuggestModalPrefill] = useState<string>('');
  const chipScrollPositionsRef = useRef<Record<string, number>>({});
  const berandaScrollRef = useRef<HTMLDivElement | null>(null);

  const [sharingCard, setSharingCard] = useState<PublicDebateFeedCard | null>(null);
  const [commentingCard, setCommentingCard] = useState<PublicDebateFeedCard | null>(null);
  const [commentNickname, setCommentNickname] = useState<string>('');
  const [privacyOpen, setPrivacyOpen] = useState<boolean>(false);
  const [kenalanDismissedInSession, setKenalanDismissedInSession] = useState<boolean>(false);
  const [levelUpModalLevel, setLevelUpModalLevel] = useState<MembershipLevelId | null>(null);
  const [membershipPerks, setMembershipPerks] = useState<MembershipPerksData | null>(null);
  const [koleksi, setKoleksi] = useState<KoleksiPayload | null>(null);
  const [koleksiLoading, setKoleksiLoading] = useState<boolean>(false);
  const [hasUnseenCard, setHasUnseenCard] = useState<boolean>(false);
  const [selectedKoleksiCardSheet, setSelectedKoleksiCardSheet] = useState<KoleksiCardItem | null>(
    null
  );
  const [activeCardUnlockModal, setActiveCardUnlockModal] = useState<KoleksiCardUnlockEvent | null>(
    null
  );
  const [profileSubPageRequest, setProfileSubPageRequest] = useState<{
    page: ProfileSubPageId;
    nonce: number;
  } | null>(null);
  const pendingCardUnlockRef = useRef<KoleksiCardUnlockEvent | null>(null);
  const cardRevealShownInSessionRef = useRef<boolean>(false);
  const cardRevealTimerRef = useRef<number | null>(null);
  const flushPendingCardUnlockRef = useRef<((delayMs?: number) => void) | null>(null);
  const koleksiDeepLinkEntryRef = useRef<boolean>(
    typeof window !== 'undefined' &&
      (initialRoute.tab === 'profil' ||
        new URLSearchParams(window.location.search).get('src') === 'wa_koleksi')
  );
  const [shopBusyItemId, setShopBusyItemId] = useState<string | null>(null);
  const [notifBannerDismissed, setNotifBannerDismissed] = useState<boolean>(false);
  const [mascotTipDismissed, setMascotTipDismissed] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem('kurioz_front_mascot_tip_dismissed_v1') === '1';
    } catch {
      return false;
    }
  });
  const handleDismissMascotTip = useCallback(() => {
    setMascotTipDismissed(true);
    try {
      window.localStorage.setItem('kurioz_front_mascot_tip_dismissed_v1', '1');
    } catch {
      // ignore storage errors
    }
  }, []);

  // P0 New-user onboarding: Full-screen Valo Intro (first visit only, never for share links or returning voters)
  const arrivedFromShareLink =
    Boolean(initialRoute.pollSlug) ||
    (typeof window !== 'undefined' &&
      new URLSearchParams(window.location.search).has('ref_poll'));
  const entryPath: 'beranda' | 'share_link' = arrivedFromShareLink ? 'share_link' : 'beranda';
  const entrySource = initialEntrySource || (arrivedFromShareLink ? 'share_link' : 'direct');
  const [isFirstOpenSplash] = useState<boolean>(() => {
    if (
      typeof window === 'undefined' ||
      arrivedFromShareLink ||
      initialRoute.infoPageId ||
      initialRoute.isNotFound
    ) {
      return false;
    }
    try {
      const seen = window.localStorage.getItem('kurioz_welcome_seen_v1') === '1';
      if (seen) return false;
      const saved = loadStoredState();
      return Object.keys(saved.votedPolls || {}).length === 0;
    } catch {
      return false;
    }
  });
  const [splashVisible, setSplashVisible] = useState<boolean>(
    () => !initialRoute.infoPageId && !initialRoute.isNotFound
  );
  const splashStartedAtRef = useRef<number>(Date.now());
  const splashDismissedRef = useRef<boolean>(
    Boolean(initialRoute.infoPageId || initialRoute.isNotFound)
  );
  const splashResultRef = useRef<{ durationMs: number; timedOut: boolean } | null>(null);
  const splashDurationLoggedRef = useRef<boolean>(false);
  const [welcomeSheetOpen, setWelcomeSheetOpen] = useState<boolean>(() => {
    if (initialRoute.infoPageId === 'cara-kerja') return true;
    if (
      typeof window === 'undefined' ||
      arrivedFromShareLink ||
      initialRoute.infoPageId ||
      initialRoute.isNotFound
    ) {
      return false;
    }
    try {
      const seen = window.localStorage.getItem('kurioz_welcome_seen_v1') === '1';
      if (seen) return false;
      const saved = loadStoredState();
      if (Object.keys(saved.votedPolls || {}).length > 0) return false;
      return initialRoute.tab === 'beranda';
    } catch {
      return false;
    }
  });
  const [firstCardPulseNonce, setFirstCardPulseNonce] = useState<number>(0);
  const [voteOptionTooltipVisible, setVoteOptionTooltipVisible] = useState<boolean>(false);
  const [photoSwipeTooltipCardId, setPhotoSwipeTooltipCardId] = useState<string | null>(null);
  const appOpenedAtRef = useRef<number>(Date.now());
  const welcomeShownLoggedRef = useRef<boolean>(false);
  const introOpenedAtRef = useRef<number | null>(null);
  const introCompletedAtRef = useRef<number | null>(null);
  const pickTopicsHintLoggedRef = useRef<boolean>(false);
  const completedCardSentRef = useRef<Set<string>>(new Set());
  const levelUpShownInSessionRef = useRef(false);
  const firstCardSeenAtRef = useRef<number | null>(null);
  const firstCardSeenLoggedRef = useRef(false);
  const firstVoteLoggedRef = useRef(false);
  const [feedRefreshGen, setFeedRefreshGen] = useState(0);
  const [headerScrolled, setHeaderScrolled] = useState(false);

  // Retention P0 state: keep session-voted cards visible until reload/refresh, anchor inline cards after voted card
  const [sessionVotedIds, setSessionVotedIds] = useState<string[]>([]);
  const [lastVotedCardId, setLastVotedCardId] = useState<string | null>(null);
  const [thirdVoteAnchorCardId, setThirdVoteAnchorCardId] = useState<string | null>(null);
  const sessionVotesCountRef = useRef<number>(0);
  const lastSessionEndSentNRef = useRef<number>(0);
  const resultsViewedCardIdsRef = useRef<Set<string>>(new Set());
  const pollViewedCardIdsRef = useRef<Set<string>>(new Set());
  const shareVisitSentSlugRef = useRef<Set<string>>(new Set());
  const kenalanShownKeyRef = useRef<string | null>(null);
  const personalizationRef = useRef(personalization);
  personalizationRef.current = personalization;

  // Auto-advance after vote state & refs
  const [activeAutoAdvance, setActiveAutoAdvance] = useState<ActiveAutoAdvanceState | null>(null);
  const activeAutoAdvanceRef = useRef<ActiveAutoAdvanceState | null>(null);
  const autoAdvanceResultTimerRef = useRef<number | null>(null);
  const autoAdvanceCountdownTimerRef = useRef<number | null>(null);
  const autoAdvanceRunSeqRef = useRef<number>(0);
  const programmaticScrollRef = useRef<boolean>(false);
  const cancelSmoothScrollRef = useRef<(() => void) | null>(null);
  const visibleFeedCardsRef = useRef<PublicDebateFeedCard[]>([]);
  const userVotedMapRef = useRef<Record<string, string>>({});

  const showLevelUpOncePerSession = useCallback((lvl: MembershipLevelId | null | undefined) => {
    if (!lvl || levelUpShownInSessionRef.current) return;
    levelUpShownInSessionRef.current = true;
    playLevelFanfare();
    setLevelUpModalLevel(lvl);
  }, []);

  // Lagi Ramai state (simulation/sample data is ONLY ever available in development mode)
  const [lagiRamaiDemoMode, setLagiRamaiDemoMode] = useState<boolean>(IS_DEV_MODE);
  const effectiveTrendingDemoMode = IS_DEV_MODE && lagiRamaiDemoMode;
  const [lagiRamaiSubTab, setLagiRamaiSubTab] = useState<LagiRamaiTabId>('top_polling');
  const [lagiRamaiAgeGroup, setLagiRamaiAgeGroup] = useState<AgeRangeOption>('18–24');
  const [lagiRamaiExpandedId, setLagiRamaiExpandedId] = useState<string | null>(null);
  const [lagiRamaiRevealedIds, setLagiRamaiRevealedIds] = useState<string[]>([]);
  const [publicLagiRamai, setPublicLagiRamai] = useState<LagiRamaiPayload | null>(null);
  const [publicLagiRamaiLoading, setPublicLagiRamaiLoading] = useState<boolean>(false);
  const [leaderboardOptIn, setLeaderboardOptIn] = useState<boolean>(false);
  const [leaderboardAlias, setLeaderboardAlias] = useState<string>('');
  const [leaderboardBusy, setLeaderboardBusy] = useState<boolean>(false);
  const [returnedFromLagiRamai, setReturnedFromLagiRamai] = useState<boolean>(false);

  useEffect(() => {
    if (!activeUser) {
      setCommentNickname('');
      return;
    }
    let cancelled = false;
    void (async () => {
      try {
        const token = await activeUser.getIdToken();
        const res = await fetch('/api/public/reader/comment-profile', {
          headers: { Authorization: `Bearer ${token}` },
        });
        const data = (await res.json().catch(() => ({}))) as {
          ok?: boolean;
          profile?: { nickname?: string };
        };
        if (!cancelled && res.ok && data.profile?.nickname) {
          setCommentNickname(data.profile.nickname);
        }
      } catch {
        // ignore
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [activeUser]);

  const [themeMode, setThemeMode] = useState<ThemeMode>(loadStoredThemeMode);
  const [darkMode, setDarkMode] = useState<boolean>(false);
  const [toast, setToast] = useState<string | null>(null);
  const [floatingPoints, setFloatingPoints] = useState<FloatingPointsEvent | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const floatingPointsTimerRef = useRef<number | null>(null);
  const floatingSeqRef = useRef<number>(0);
  const tabScrollRef = useRef<Record<BottomTab, number>>({
    beranda: 0,
    jelajah: 0,
    lagi_ramai: 0,
    tersimpan: 0,
    profil: 0,
  });

  useEffect(() => initSoundUnlock(), []);
  useEffect(() => {
    applyLowEndDeviceClass();
  }, []);
  useEffect(() => {
    const onScroll = () => {
      setHeaderScrolled(window.scrollY > 8);
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 3000);
  }, []);

  const triggerPointsGain = useCallback((amount: number) => {
    if (!Number.isFinite(amount) || amount <= 0) return;
    playPointsChime();
    floatingSeqRef.current += 1;
    setFloatingPoints({ id: floatingSeqRef.current, amount: Math.round(amount) });
    if (floatingPointsTimerRef.current) window.clearTimeout(floatingPointsTimerRef.current);
    floatingPointsTimerRef.current = window.setTimeout(() => setFloatingPoints(null), 650);
  }, []);

  const handleUpdateCommentNickname = useCallback(
    async (nextNickname: string) => {
      if (!activeUser) return;
      const token = await activeUser.getIdToken();
      const res = await fetch('/api/public/reader/comment-profile', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ nickname: nextNickname }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        profile?: { nickname?: string };
      };
      if (!res.ok || !data.ok) {
        showToast(data.error || 'Gagal memperbarui nama panggilan.');
        return;
      }
      setCommentNickname(data.profile?.nickname || nextNickname);
      showToast('Nama panggilan diperbarui.');
    },
    [activeUser, showToast]
  );

  const handleApprovedCommentCountChange = useCallback((cardId: string, newCount: number) => {
    const safeCount = Math.max(0, newCount);
    setCards((prev) =>
      prev.map((c) => (c.id === cardId ? { ...c, commentCount: safeCount } : c))
    );
    setCatalogCards((prev) =>
      prev.map((c) => (c.id === cardId ? { ...c, commentCount: safeCount } : c))
    );
    setCommentingCard((prev) =>
      prev && prev.id === cardId ? { ...prev, commentCount: safeCount } : prev
    );
  }, []);

  const setActiveTab = useCallback(
    (next: BottomTab) => {
      const leavingInfoPage = activeInfoPage !== null;
      const leavingNotFound = isNotFoundRoute;
      if (leavingInfoPage) {
        setActiveInfoPage(null);
      }
      if (leavingNotFound) {
        setIsNotFoundRoute(false);
      }
      if (next === activeTab && !leavingInfoPage && !leavingNotFound) {
        if (next === 'beranda' && berandaScrollRef.current) {
          berandaScrollRef.current.scrollTo({ top: 0, behavior: 'smooth' });
        } else {
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }
        return;
      }
      if (activeTab === 'beranda' && !leavingInfoPage && !leavingNotFound) {
        const y = berandaScrollRef.current?.scrollTop ?? 0;
        tabScrollRef.current.beranda = y;
        chipScrollPositionsRef.current[activeHomeChipSlug] = y;
      } else if (!leavingInfoPage && !leavingNotFound) {
        tabScrollRef.current[activeTab] = window.scrollY;
      }
      cancelAutoAdvanceRef.current?.('navigation');
      setActiveTabState(next);
      if (next !== 'beranda') {
        setReturnedFromLagiRamai(false);
      }
      const berandaPath =
        activeHomeChipSlug && activeHomeChipSlug !== 'untukmu'
          ? `/kategori/${encodeURIComponent(activeHomeChipSlug)}`
          : '/';
      const pathMap: Record<BottomTab, string> = {
        beranda: berandaPath,
        jelajah: '/jelajah',
        lagi_ramai: '/trending',
        tersimpan: '/tersimpan',
        profil: '/profil',
      };
      if (window.location.pathname !== pathMap[next]) {
        window.history.pushState({}, '', pathMap[next]);
      }
      const savedY =
        next === 'beranda'
          ? chipScrollPositionsRef.current[activeHomeChipSlug] ?? tabScrollRef.current.beranda ?? 0
          : tabScrollRef.current[next] ?? 0;
      window.requestAnimationFrame(() => {
        if (next === 'beranda' && berandaScrollRef.current) {
          berandaScrollRef.current.scrollTo({ top: savedY, behavior: 'auto' });
        } else {
          window.scrollTo({ top: savedY, behavior: 'auto' });
        }
      });
    },
    [activeHomeChipSlug, activeInfoPage, activeTab, isNotFoundRoute]
  );

  // Theme application
  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const apply = () => {
      const isDark = themeMode === 'dark' || (themeMode === 'system' && mq.matches);
      setDarkMode(isDark);
      document.documentElement.classList.toggle('dark', isDark);
      document.documentElement.style.colorScheme = isDark ? 'dark' : 'light';
    };
    apply();
    try {
      localStorage.setItem(THEME_STORAGE_KEY, themeMode);
    } catch {
      // ignore
    }
    if (themeMode === 'system') {
      mq.addEventListener('change', apply);
      return () => mq.removeEventListener('change', apply);
    }
  }, [themeMode]);

  // Apply text size preference
  useEffect(() => {
    const px =
      personalization.fontSizeStep === 'sm'
        ? '15px'
        : personalization.fontSizeStep === 'lg'
          ? '17px'
          : '16px';
    document.documentElement.style.fontSize = px;
  }, [personalization.fontSizeStep]);

  // Persist personalization locally
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(personalization));
    } catch {
      // ignore
    }
  }, [personalization]);

  // Ensure server-issued device identity (anonymousId + deviceSecret + shareCode) is synced
  useEffect(() => {
    let cancelled = false;
    void ensureDeviceIdentitySynced()
      .then((identity) => {
        if (!cancelled && identity.anonymousId && identity.deviceSecret) {
          setDeviceIdentity(identity);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  // Fetch public site info (COMPANY_LEGAL_NAME, BRAND_CONTACT_EMAIL, pilot quota & pricing)
  useEffect(() => {
    let cancelled = false;
    void fetch('/api/public/site-info')
      .then((res) => (res.ok ? res.json() : null))
      .then(
        (
          data: {
            companyLegalName?: string;
            COMPANY_LEGAL_NAME?: string;
            brandContactEmail?: string;
            BRAND_CONTACT_EMAIL?: string;
            pilotSlotsLeft?: number;
            PILOT_SLOTS_LEFT?: number;
            pricePerResponseIdr?: number;
            minSponsoredPriceIdr?: number;
            customResearchStartPriceIdr?: number;
          } | null
        ) => {
          if (!cancelled && data) {
            setSiteInfo((prev) => ({
              companyLegalName:
                typeof data.companyLegalName === 'string'
                  ? data.companyLegalName.trim()
                  : typeof data.COMPANY_LEGAL_NAME === 'string'
                    ? data.COMPANY_LEGAL_NAME.trim()
                    : prev.companyLegalName,
              brandContactEmail: String(
                data.brandContactEmail ?? data.BRAND_CONTACT_EMAIL ?? prev.brandContactEmail
              ).trim() || DEFAULT_BRAND_CONTACT_EMAIL,
              pilotSlotsLeft:
                typeof data.pilotSlotsLeft === 'number' && Number.isFinite(data.pilotSlotsLeft)
                  ? Math.max(0, Math.round(data.pilotSlotsLeft))
                  : typeof data.PILOT_SLOTS_LEFT === 'number' &&
                      Number.isFinite(data.PILOT_SLOTS_LEFT)
                    ? Math.max(0, Math.round(data.PILOT_SLOTS_LEFT))
                    : prev.pilotSlotsLeft,
              pricePerResponseIdr:
                typeof data.pricePerResponseIdr === 'number' &&
                Number.isFinite(data.pricePerResponseIdr)
                  ? Math.max(100, Math.round(data.pricePerResponseIdr))
                  : prev.pricePerResponseIdr,
              minSponsoredPriceIdr:
                typeof data.minSponsoredPriceIdr === 'number' &&
                Number.isFinite(data.minSponsoredPriceIdr)
                  ? Math.max(50000, Math.round(data.minSponsoredPriceIdr))
                  : prev.minSponsoredPriceIdr,
              customResearchStartPriceIdr:
                typeof data.customResearchStartPriceIdr === 'number' &&
                Number.isFinite(data.customResearchStartPriceIdr)
                  ? Math.max(100000, Math.round(data.customResearchStartPriceIdr))
                  : prev.customResearchStartPriceIdr,
            }));
          }
        }
      )
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  // Sync document.title and meta description for the 8 info pages
  useEffect(() => {
    const defaultTitle = 'Kurioz: Opini ringan sehari-hari';
    const defaultDescription =
      'Kurioz adalah tempat berbagi pendapat soal hal sehari-hari dan melihat pilihan orang lain, tanpa perlu daftar.';
    const nextTitle = activeInfoPage ? getInfoPageById(activeInfoPage).title : defaultTitle;
    const nextDescription = activeInfoPage
      ? getInfoPageById(activeInfoPage).description
      : defaultDescription;
    document.title = nextTitle;
    const metaDesc = document.querySelector('meta[name="description"]');
    if (metaDesc) {
      metaDesc.setAttribute('content', nextDescription);
    }
  }, [activeInfoPage]);

  // Auth headers: always attach verified deviceSecret headers (never query string!) + Firebase Bearer if signed in
  const getOptionalAuthHeaders = useCallback(async (): Promise<Record<string, string>> => {
    let activeIdentity = deviceIdentity;
    if (!activeIdentity.anonymousId || !activeIdentity.deviceSecret) {
      try {
        activeIdentity = await ensureDeviceIdentitySynced();
        setDeviceIdentity(activeIdentity);
      } catch {
        // offline fallback
      }
    }
    const headers: Record<string, string> = {
      ...buildDeviceAuthHeaders(activeIdentity),
    };
    if (activeUser) {
      try {
        const token = await activeUser.getIdToken();
        headers.Authorization = `Bearer ${token}`;
      } catch {
        // ignore
      }
    }
    return headers;
  }, [deviceIdentity, activeUser]);

  // Fetch full catalog (including voted cards) for Jelajah, Profil ("Debat diikuti"), Tersimpan, and deep links
  const fetchCatalog = useCallback(async () => {
    try {
      const headers = await getOptionalAuthHeaders();
      const res = await fetch('/api/public/poll-cards?mode=populer', { headers });
      if (!res.ok) return;
      const data = (await res.json()) as {
        cards?: PublicDebateFeedCard[];
        categories?: string[];
      };
      if (Array.isArray(data.cards)) {
        setCatalogCards(data.cards);
      }
      if (Array.isArray(data.categories) && data.categories.length > 0) {
        setCategories(data.categories);
      }
    } catch {
      // non-blocking
    }
  }, [getOptionalAuthHeaders]);

  // Fetch public debate poll feed for Beranda (always excludes already-voted polls via excludeVoted=1)
  const fetchFeed = useCallback(
    async (chipSlugOverride?: string) => {
      const targetSlug = (chipSlugOverride ?? activeHomeChipSlug ?? 'untukmu').trim().toLowerCase();
      setFeedError(null);
      try {
        const headers = await getOptionalAuthHeaders();
        const params = new URLSearchParams();
        if (targetSlug === 'populer') {
          params.set('mode', 'populer');
        } else if (targetSlug === 'untukmu' || !targetSlug) {
          params.set('mode', 'untukmu');
        } else {
          params.set('mode', 'category');
          params.set('category', targetSlug);
        }
        params.set('excludeVoted', '1');

        const res = await fetch(`/api/public/poll-cards?${params.toString()}`, { headers });
        if (!res.ok) throw new Error('Gagal memuat kartu polling.');
        const data = (await res.json()) as {
          cards?: PublicDebateFeedCard[];
          categories?: string[];
          needsInterestOnboarding?: boolean;
        };
        if (Array.isArray(data.cards)) {
          setCards(data.cards);
        }
        if (Array.isArray(data.categories) && data.categories.length > 0) {
          setCategories(data.categories);
        }
        if (typeof data.needsInterestOnboarding === 'boolean') {
          setNeedsInterestOnboarding(data.needsInterestOnboarding);
        }
      } catch (err) {
        setFeedError(err instanceof Error ? err.message : 'Gagal memuat feed.');
      } finally {
        setFeedLoading(false);
      }
    },
    [activeHomeChipSlug, getOptionalAuthHeaders]
  );

  // Load full catalog on mount / identity ready so Profile, Jelajah, Tersimpan, and /poll/{slug} have all cards
  useEffect(() => {
    void fetchCatalog();
  }, [fetchCatalog]);

  useEffect(() => {
    void fetchFeed();
  }, [fetchFeed]);

  const handlePullToRefresh = useCallback(async () => {
    setSessionVotedIds([]);
    await Promise.all([fetchFeed(), fetchCatalog()]);
    setFeedRefreshGen((g) => g + 1);
  }, [fetchCatalog, fetchFeed]);

  // Track 60-day analytics events
  const appOpenSentRef = useRef(false);
  const cancelAutoAdvanceRef = useRef<((reason: AutoAdvanceCancelReason) => void) | null>(null);
  const trackAnalyticsEvent = useCallback(
    async (
      event:
        | 'app_open'
        | 'card_impression'
        | 'carousel_slide_viewed'
        | 'result_viewed'
        | 'share_opened'
        | 'share_completed'
        | 'first_card_seen'
        | 'first_vote'
        | 'category_chip_tap'
        | 'more_like_this'
        | 'less_of_this'
        | 'welcome_shown'
        | 'welcome_start'
        | 'welcome_skip'
        | 'hint_shown'
        | 'auto_advance_done'
        | 'auto_advance_cancelled'
        | 'next_button_tap'
        | 'vote_n'
        | 'results_seen'
        | 'kenalan_shown'
        | 'kenalan_dismissed'
        | 'followup_shown'
        | 'session_end_after_vote_n'
        | 'splash_duration_ms'
        | 'intro_shown'
        | 'intro_start'
        | 'intro_skip'
        | 'intro_time_on_screen_ms'
        | 'brand_contact_click'
        | 'brand_page_view'
        | 'brand_cta_click'
        | 'brand_brief_submit'
        | 'brand_waitlist_submit'
        | 'brand_sample_report_view'
        | 'poll_viewed'
        | 'share_tap'
        | 'share_visit'
        | 'sticker_earned'
        | 'card_progress'
        | 'card_unlocked'
        | 'card_sheet_opened'
        | 'card_poll_result_opened'
        | 'card_next_poll_tap'
        | 'koleksi_opened'
        | 'koleksi_shared'
        | 'entry_src',
      extra?: {
        cardId?: string;
        slideNumber?: number;
        meta?: Record<string, string | number | boolean>;
      }
    ) => {
      const isPublicOrGuestEvent =
        event === 'poll_viewed' ||
        event === 'share_visit' ||
        event === 'entry_src' ||
        event === 'brand_contact_click' ||
        event === 'brand_page_view' ||
        event === 'brand_cta_click' ||
        event === 'brand_brief_submit' ||
        event === 'brand_waitlist_submit' ||
        event === 'brand_sample_report_view';
      if (!anonymousId && !activeUser && !isPublicOrGuestEvent) return;
      try {
        const headers = await getOptionalAuthHeaders();
        await fetch('/api/public/analytics/event', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...headers },
          body: JSON.stringify({
            event,
            cardId: extra?.cardId,
            slideNumber: extra?.slideNumber,
            meta: extra?.meta,
            entryPath,
            entrySource,
            sessionId,
          }),
          keepalive: true,
        });
      } catch {
        // non-blocking
      }
    },
    [activeUser, anonymousId, entryPath, entrySource, getOptionalAuthHeaders, sessionId]
  );

  // Capture ?src= on any URL and fire deduped entry_src analytics event once per session
  useEffect(() => {
    if (!explicitSrcParam || entrySrcSentRef.current) return;
    entrySrcSentRef.current = true;
    void trackAnalyticsEvent('entry_src', {
      meta: { src: explicitSrcParam },
    });
  }, [explicitSrcParam, trackAnalyticsEvent]);

  // Fetch personal Koleksi V2 Warga Kurioz cards (syncs cleanly across device guest and Google/demo sign-in)
  const fetchKoleksi = useCallback(async () => {
    if (!anonymousId && !activeUser) return;
    setKoleksiLoading(true);
    try {
      const headers = await getOptionalAuthHeaders();
      const res = await fetch('/api/public/koleksi', { headers });
      if (!res.ok) return;
      const data = (await res.json()) as { ok?: boolean } & Partial<KoleksiPayload>;
      if (data.ok && Array.isArray(data.cards)) {
        const payload: KoleksiPayload = {
          ownedCount: typeof data.ownedCount === 'number' ? data.ownedCount : 0,
          totalCards: typeof data.totalCards === 'number' ? data.totalCards : data.cards.length,
          goldCount: typeof data.goldCount === 'number' ? data.goldCount : 0,
          unlockedCategoryCount:
            typeof data.unlockedCategoryCount === 'number' ? data.unlockedCategoryCount : 0,
          hasUnseenCard: Boolean(data.hasUnseenCard),
          shareCode: typeof data.shareCode === 'string' ? data.shareCode : null,
          cards: data.cards,
          recentOwnedCards: Array.isArray(data.recentOwnedCards) ? data.recentOwnedCards : [],
        };
        setKoleksi(payload);
        setSelectedKoleksiCardSheet((prev) =>
          prev ? payload.cards.find((c) => c.id === prev.id) ?? prev : null
        );
        if (activeTab !== 'profil') {
          setHasUnseenCard(payload.hasUnseenCard);
        }
      }
    } catch {
      // non-blocking
    } finally {
      setKoleksiLoading(false);
    }
  }, [activeTab, activeUser, anonymousId, getOptionalAuthHeaders]);

  useEffect(() => {
    void fetchKoleksi();
  }, [fetchKoleksi]);

  // When user opens Profil tab, mark Koleksi seen and log koleksi_opened
  const prevTabForKoleksiRef = useRef<BottomTab | null>(null);
  useEffect(() => {
    const enteringProfil = activeTab === 'profil' && prevTabForKoleksiRef.current !== 'profil';
    prevTabForKoleksiRef.current = activeTab;
    if (!enteringProfil) return;

    const entryKind = hasUnseenCard
      ? 'tab_dot'
      : koleksiDeepLinkEntryRef.current
        ? 'deep_link'
        : 'profile';
    koleksiDeepLinkEntryRef.current = false;

    void trackAnalyticsEvent('koleksi_opened', {
      meta: { entry: entryKind },
    });
    void fetchKoleksi();

    if (hasUnseenCard) {
      setHasUnseenCard(false);
      void (async () => {
        try {
          const headers = await getOptionalAuthHeaders();
          await fetch('/api/public/koleksi/seen', { method: 'POST', headers });
        } catch {
          // non-blocking
        }
      })();
    }
  }, [activeTab, fetchKoleksi, getOptionalAuthHeaders, hasUnseenCard, trackAnalyticsEvent]);

  const flushPendingCardUnlock = useCallback((delayMs = 0) => {
    if (cardRevealShownInSessionRef.current) {
      pendingCardUnlockRef.current = null;
      return;
    }
    const nextEvent = pendingCardUnlockRef.current;
    if (!nextEvent) return;
    pendingCardUnlockRef.current = null;
    if (cardRevealTimerRef.current !== null) {
      window.clearTimeout(cardRevealTimerRef.current);
      cardRevealTimerRef.current = null;
    }
    const showNow = () => {
      cardRevealTimerRef.current = null;
      if (cardRevealShownInSessionRef.current) return;
      cardRevealShownInSessionRef.current = true;
      setActiveCardUnlockModal(nextEvent);
    };
    if (delayMs <= 0) {
      showNow();
    } else {
      cardRevealTimerRef.current = window.setTimeout(showNow, delayMs);
    }
  }, []);

  flushPendingCardUnlockRef.current = flushPendingCardUnlock;

  useEffect(() => {
    return () => {
      if (cardRevealTimerRef.current !== null) {
        window.clearTimeout(cardRevealTimerRef.current);
      }
    };
  }, []);

  const handleTapKoleksiCard = useCallback(
    (card: KoleksiCardItem) => {
      void trackAnalyticsEvent('card_sheet_opened', {
        meta: {
          wargaCardId: card.id,
          tier: card.tier,
          newParticipants: card.newParticipantsTotal,
        },
      });
      setSelectedKoleksiCardSheet(card);
    },
    [trackAnalyticsEvent]
  );

  const handleOpenKoleksiPoll = useCallback(
    (poll: KoleksiAnsweredPollItem, card: KoleksiCardItem) => {
      void trackAnalyticsEvent('card_poll_result_opened', {
        cardId: poll.pollId,
        meta: {
          wargaCardId: card.id,
          newParticipants: poll.newParticipants,
        },
      });
      setSelectedKoleksiCardSheet(null);
      setHighlightedSlug(poll.slug);
      setActiveTab('beranda');
      if (typeof window !== 'undefined') {
        const nextPath = `/poll/${encodeURIComponent(poll.slug)}`;
        if (window.location.pathname !== nextPath) {
          window.history.pushState({}, '', nextPath);
        }
      }
    },
    [setActiveTab, trackAnalyticsEvent]
  );

  const handleExploreKoleksiCategory = useCallback(
    (category: DebateCategory | null, card: KoleksiCardItem) => {
      void trackAnalyticsEvent('card_next_poll_tap', {
        meta: {
          wargaCardId: card.id,
          category: category ?? 'untukmu',
        },
      });
      setSelectedKoleksiCardSheet(null);
      setHighlightedSlug(null);
      setHighlightedCard(null);
      setSessionVotedIds([]);
      const nextSlug = category ? categoryToSlug(category) : 'untukmu';
      setActiveHomeChipSlug(nextSlug);
      setActiveTab('beranda');
      if (typeof window !== 'undefined') {
        const nextPath =
          nextSlug === 'untukmu' ? '/' : `/kategori/${encodeURIComponent(nextSlug)}`;
        if (window.location.pathname !== nextPath) {
          window.history.pushState({}, '', nextPath);
        }
      }
      void fetchFeed(nextSlug);
    },
    [fetchFeed, setActiveTab, trackAnalyticsEvent]
  );

  const handleKoleksiShared = useCallback(() => {
    void trackAnalyticsEvent('koleksi_shared', {
      meta: {
        ownedCount: koleksi?.ownedCount ?? 0,
        goldCount: koleksi?.goldCount ?? 0,
      },
    });
  }, [koleksi?.goldCount, koleksi?.ownedCount, trackAnalyticsEvent]);

  // Direct /poll/{slug} resolver (supports active, closed/archived, and clean 404 states)
  useEffect(() => {
    const slug = highlightedSlug?.trim();
    if (!slug) {
      setHighlightedCard(null);
      setHighlightedNotFound(false);
      setHighlightedLoading(false);
      return;
    }
    let cancelled = false;
    setHighlightedLoading(true);
    setHighlightedNotFound(false);
    void (async () => {
      try {
        const headers = await getOptionalAuthHeaders();
        const res = await fetch(`/api/public/poll-cards/${encodeURIComponent(slug)}`, { headers });
        if (cancelled) return;
        if (res.status === 404) {
          setHighlightedCard(null);
          setHighlightedNotFound(true);
          return;
        }
        if (!res.ok) {
          setHighlightedCard(null);
          setHighlightedNotFound(true);
          return;
        }
        const data = (await res.json()) as { card?: PublicDebateFeedCard };
        if (data.card) {
          setHighlightedCard(data.card);
          setHighlightedNotFound(false);
          if (arrivedFromShareLink && !shareVisitSentSlugRef.current.has(data.card.id)) {
            shareVisitSentSlugRef.current.add(data.card.id);
            void trackAnalyticsEvent('share_visit', {
              cardId: data.card.id,
              meta: {
                isClosed: Boolean(data.card.isClosed || data.card.voteSummary?.isClosed),
              },
            });
          }
        } else {
          setHighlightedCard(null);
          setHighlightedNotFound(true);
        }
      } catch {
        if (!cancelled) {
          setHighlightedCard(null);
          setHighlightedNotFound(true);
        }
      } finally {
        if (!cancelled) {
          setHighlightedLoading(false);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [arrivedFromShareLink, getOptionalAuthHeaders, highlightedSlug, trackAnalyticsEvent]);

  // Track session_end_after_vote_n when user leaves/hides tab after voting in this session
  useEffect(() => {
    const emitSessionEnd = () => {
      const n = sessionVotesCountRef.current;
      if (n <= 0 || n === lastSessionEndSentNRef.current) return;
      lastSessionEndSentNRef.current = n;
      void trackAnalyticsEvent('session_end_after_vote_n', { meta: { n } });
    };
    const onVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        emitSessionEnd();
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('pagehide', emitSessionEnd);
    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('pagehide', emitSessionEnd);
    };
  }, [trackAnalyticsEvent]);

  // Auto-advance helpers: clear timers, cancel with analytics, 450ms ease-out smooth scroll, schedule after vote
  const clearAutoAdvanceTimers = useCallback(() => {
    if (autoAdvanceResultTimerRef.current !== null) {
      window.clearTimeout(autoAdvanceResultTimerRef.current);
      autoAdvanceResultTimerRef.current = null;
    }
    if (autoAdvanceCountdownTimerRef.current !== null) {
      window.clearTimeout(autoAdvanceCountdownTimerRef.current);
      autoAdvanceCountdownTimerRef.current = null;
    }
  }, []);

  const cancelAutoAdvance = useCallback(
    (reason: AutoAdvanceCancelReason) => {
      const current = activeAutoAdvanceRef.current;
      if (!current) return;
      clearAutoAdvanceTimers();
      activeAutoAdvanceRef.current = null;
      setActiveAutoAdvance(null);
      const remainingMs =
        current.phase === 'counting' && current.countdownStartedAt !== null
          ? Math.max(0, current.countdownDurationMs - (Date.now() - current.countdownStartedAt))
          : current.countdownDurationMs;
      void trackAnalyticsEvent('auto_advance_cancelled', {
        cardId: current.sourceCardId,
        meta: {
          reason,
          targetCardId: current.targetCardId,
          remainingMs,
          phase: current.phase,
        },
      });
      if (
        reason !== 'navigation' &&
        reason !== 'tab_inactive' &&
        reason !== 'open_comments' &&
        reason !== 'share'
      ) {
        flushPendingCardUnlockRef.current?.(240);
      }
    },
    [clearAutoAdvanceTimers, trackAnalyticsEvent]
  );

  cancelAutoAdvanceRef.current = cancelAutoAdvance;

  useEffect(() => {
    return () => {
      clearAutoAdvanceTimers();
      cancelSmoothScrollRef.current?.();
    };
  }, [clearAutoAdvanceTimers]);

  const scrollToPollCardSmooth = useCallback((targetCardId: string) => {
    cancelSmoothScrollRef.current?.();
    cancelSmoothScrollRef.current = null;

    const snapContainer = berandaScrollRef.current;
    const targetEl =
      document.getElementById(`poll-snap-${targetCardId}`) ||
      document.getElementById(`poll-card-${targetCardId}`);
    if (!targetEl) return false;

    const prefersReduced =
      typeof window !== 'undefined' &&
      Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches);

    if (snapContainer) {
      const containerRect = snapContainer.getBoundingClientRect();
      const targetRect = targetEl.getBoundingClientRect();
      const rawTargetTop = snapContainer.scrollTop + (targetRect.top - containerRect.top);
      const maxTop = Math.max(0, snapContainer.scrollHeight - snapContainer.clientHeight);
      const targetTop = Math.max(0, Math.min(maxTop, Math.round(rawTargetTop)));

      if (prefersReduced) {
        programmaticScrollRef.current = true;
        snapContainer.scrollTo({ top: targetTop, behavior: 'auto' });
        const releaseId = window.setTimeout(() => {
          programmaticScrollRef.current = false;
        }, 80);
        cancelSmoothScrollRef.current = () => {
          window.clearTimeout(releaseId);
          programmaticScrollRef.current = false;
        };
        return true;
      }

      const startTop = snapContainer.scrollTop;
      const deltaTop = targetTop - startTop;
      if (Math.abs(deltaTop) < 2) return true;

      let rafId = 0;
      let releaseTimerId: number | null = null;
      let cancelled = false;
      let startTs = 0;

      // Temporarily pause CSS scroll-snap so 450ms ease-out animation glides smoothly without fighting snap
      snapContainer.style.scrollSnapType = 'none';

      const stopOnUserInterrupt = () => {
        if (cancelled) return;
        cancelled = true;
        if (rafId) window.cancelAnimationFrame(rafId);
        if (releaseTimerId !== null) window.clearTimeout(releaseTimerId);
        snapContainer.style.scrollSnapType = '';
        programmaticScrollRef.current = false;
        window.removeEventListener('touchstart', stopOnUserInterrupt);
        window.removeEventListener('wheel', stopOnUserInterrupt);
      };

      programmaticScrollRef.current = true;
      window.addEventListener('touchstart', stopOnUserInterrupt, { passive: true });
      window.addEventListener('wheel', stopOnUserInterrupt, { passive: true });

      const step = (ts: number) => {
        if (cancelled) return;
        if (!startTs) startTs = ts;
        const t = Math.min(1, (ts - startTs) / AUTO_ADVANCE_SCROLL_MS);
        const eased = 1 - Math.pow(1 - t, 3);
        snapContainer.scrollTop = startTop + deltaTop * eased;
        if (t < 1) {
          rafId = window.requestAnimationFrame(step);
        } else {
          snapContainer.scrollTop = targetTop;
          snapContainer.style.scrollSnapType = '';
          window.removeEventListener('touchstart', stopOnUserInterrupt);
          window.removeEventListener('wheel', stopOnUserInterrupt);
          releaseTimerId = window.setTimeout(() => {
            programmaticScrollRef.current = false;
            cancelSmoothScrollRef.current = null;
          }, 80);
        }
      };

      rafId = window.requestAnimationFrame(step);
      cancelSmoothScrollRef.current = stopOnUserInterrupt;
      return true;
    }

    // Fallback for non-snap scroll containers
    const elTop = targetEl.getBoundingClientRect().top;
    const targetY = Math.max(0, Math.round(window.scrollY + elTop - 56));
    window.scrollTo({ top: targetY, behavior: prefersReduced ? 'auto' : 'smooth' });
    return true;
  }, []);

  const findNextUnvotedCardId = useCallback((sourceCardId: string, extraVotedId?: string): string | null => {
    const list = visibleFeedCardsRef.current;
    const voted = userVotedMapRef.current;
    const idx = list.findIndex((c) => c.id === sourceCardId);
    if (idx === -1 || idx >= list.length - 1) return null;
    for (let i = idx + 1; i < list.length; i += 1) {
      const candidate = list[i];
      if (
        candidate.id !== extraVotedId &&
        !voted[candidate.id] &&
        !candidate.voteSummary.userChoice
      ) {
        return candidate.id;
      }
    }
    return null;
  }, []);

  const scheduleAutoAdvanceAfterVote = useCallback(
    (params: {
      sourceCardId: string;
      optionCount: number;
      voteSummary: PublicVoteSummary;
    }): boolean => {
      clearAutoAdvanceTimers();
      activeAutoAdvanceRef.current = null;
      setActiveAutoAdvance(null);

      // Respect user setting ("Lanjut otomatis setelah vote", default active)
      if (!personalization.autoAdvanceAfterVote) return false;
      // Only run on Beranda feed
      if (activeTab !== 'beranda') return false;
      // Respect prefers-reduced-motion (no auto-advance; only static "Debat berikutnya" button)
      if (
        typeof window !== 'undefined' &&
        window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches
      ) {
        return false;
      }
      // Do not auto-advance if browser tab is inactive
      if (typeof document !== 'undefined' && document.hidden) return false;
      // Do not auto-advance if a follow-up question appears
      if (params.voteSummary.behaviorFollowUp && !params.voteSummary.userBehaviorChoice) {
        return false;
      }
      // Do not auto-advance if user is the very first voter (card shows "Ajak teman jawab")
      if (params.voteSummary.totalVotes <= 1) return false;

      const targetCardId = findNextUnvotedCardId(params.sourceCardId, params.sourceCardId);
      if (!targetCardId) return false;

      // Wait until the result bar sweep animation completes before starting the 1.5s countdown
      const resultAnimMs = params.voteSummary.showPercentages
        ? params.optionCount === 2
          ? 880
          : params.optionCount >= 4
            ? 1050
            : 980
        : 480;

      autoAdvanceRunSeqRef.current += 1;
      const runKey = autoAdvanceRunSeqRef.current;
      const waitingState: ActiveAutoAdvanceState = {
        sourceCardId: params.sourceCardId,
        targetCardId,
        phase: 'waiting_result',
        countdownDurationMs: AUTO_ADVANCE_HOLD_MS,
        countdownStartedAt: null,
        runKey,
      };
      activeAutoAdvanceRef.current = waitingState;
      setActiveAutoAdvance(waitingState);

      autoAdvanceResultTimerRef.current = window.setTimeout(() => {
        autoAdvanceResultTimerRef.current = null;
        if (activeAutoAdvanceRef.current?.runKey !== runKey) return;
        if (typeof document !== 'undefined' && document.hidden) {
          cancelAutoAdvance('tab_inactive');
          return;
        }
        const countingState: ActiveAutoAdvanceState = {
          sourceCardId: params.sourceCardId,
          targetCardId,
          phase: 'counting',
          countdownDurationMs: AUTO_ADVANCE_HOLD_MS,
          countdownStartedAt: Date.now(),
          runKey,
        };
        activeAutoAdvanceRef.current = countingState;
        setActiveAutoAdvance(countingState);

        autoAdvanceCountdownTimerRef.current = window.setTimeout(() => {
          autoAdvanceCountdownTimerRef.current = null;
          if (activeAutoAdvanceRef.current?.runKey !== runKey) return;
          if (typeof document !== 'undefined' && document.hidden) {
            cancelAutoAdvance('tab_inactive');
            return;
          }
          activeAutoAdvanceRef.current = null;
          setActiveAutoAdvance(null);
          const scrolled = scrollToPollCardSmooth(targetCardId);
          if (scrolled) {
            void trackAnalyticsEvent('auto_advance_done', {
              cardId: params.sourceCardId,
              meta: { targetCardId },
            });
          }
          // Reveal newly unlocked Warga Kurioz card cleanly AFTER auto-advance settles
          flushPendingCardUnlockRef.current?.(500);
        }, AUTO_ADVANCE_HOLD_MS);
      }, resultAnimMs);

      return true;
    },
    [
      activeTab,
      cancelAutoAdvance,
      clearAutoAdvanceTimers,
      findNextUnvotedCardId,
      personalization.autoAdvanceAfterVote,
      scrollToPollCardSmooth,
      trackAnalyticsEvent,
    ]
  );

  const handleNextDebateTap = useCallback(
    (sourceCardId: string) => {
      const current = activeAutoAdvanceRef.current;
      const wasCountingDown = Boolean(
        current && current.sourceCardId === sourceCardId && current.phase === 'counting'
      );
      clearAutoAdvanceTimers();
      activeAutoAdvanceRef.current = null;
      setActiveAutoAdvance(null);

      const targetCardId = findNextUnvotedCardId(sourceCardId, sourceCardId);
      if (!targetCardId) return;
      scrollToPollCardSmooth(targetCardId);
      void trackAnalyticsEvent('next_button_tap', {
        cardId: sourceCardId,
        meta: { targetCardId, wasCountingDown },
      });
    },
    [clearAutoAdvanceTimers, findNextUnvotedCardId, scrollToPollCardSmooth, trackAnalyticsEvent]
  );

  // Cancel pending auto-advance on touch, scroll, wheel, or browser tab becoming hidden
  useEffect(() => {
    if (!activeAutoAdvance) return;

    const handleUserTouchOrPointer = (e: Event) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest?.('[data-auto-advance-next-btn="true"]')) {
        return;
      }
      const actionEl = target?.closest?.('[data-auto-advance-action]') as HTMLElement | null;
      const specificReason = actionEl?.getAttribute('data-auto-advance-action') as
        | AutoAdvanceCancelReason
        | null;
      cancelAutoAdvance(specificReason || 'touch');
    };

    const handleUserScrollOrWheel = () => {
      if (programmaticScrollRef.current) return;
      cancelAutoAdvance('scroll');
    };

    const handleVisibilityChange = () => {
      if (document.hidden) {
        cancelAutoAdvance('tab_inactive');
      }
    };

    const snapEl = berandaScrollRef.current;
    window.addEventListener('touchstart', handleUserTouchOrPointer, { passive: true, capture: true });
    window.addEventListener('pointerdown', handleUserTouchOrPointer, { passive: true, capture: true });
    window.addEventListener('wheel', handleUserScrollOrWheel, { passive: true });
    window.addEventListener('scroll', handleUserScrollOrWheel, { passive: true });
    snapEl?.addEventListener('scroll', handleUserScrollOrWheel, { passive: true });
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      window.removeEventListener('touchstart', handleUserTouchOrPointer, { capture: true });
      window.removeEventListener('pointerdown', handleUserTouchOrPointer, { capture: true });
      window.removeEventListener('wheel', handleUserScrollOrWheel);
      window.removeEventListener('scroll', handleUserScrollOrWheel);
      snapEl?.removeEventListener('scroll', handleUserScrollOrWheel);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [activeAutoAdvance, cancelAutoAdvance]);

  const handleFirstCardSeen = useCallback(
    (cardId: string) => {
      if (firstCardSeenLoggedRef.current) return;
      firstCardSeenLoggedRef.current = true;
      firstCardSeenAtRef.current = Date.now();
      void trackAnalyticsEvent('first_card_seen', { cardId });
    },
    [trackAnalyticsEvent]
  );

  useEffect(() => {
    if (!anonymousId || appOpenSentRef.current) return;
    appOpenSentRef.current = true;
    void trackAnalyticsEvent('app_open');
  }, [anonymousId, trackAnalyticsEvent]);

  // Splash timing:
  // - First open (never seen intro): hold 2,200ms (Valo -> wordmark -> tagline -> positioning), tap skips immediately.
  // - Subsequent opens: only while loading, min. 400ms (avoid flicker), max. 1,000ms hard cap, tap skips immediately.
  const dismissSplash = useCallback(
    (timedOut: boolean) => {
      if (splashDismissedRef.current) return;
      splashDismissedRef.current = true;
      const cap = isFirstOpenSplash ? SPLASH_FIRST_OPEN_MS : SPLASH_REPEAT_MAX_MS;
      const durationMs = Math.min(cap, Math.max(0, Date.now() - splashStartedAtRef.current));
      splashResultRef.current = { durationMs, timedOut };
      setSplashVisible(false);
    },
    [isFirstOpenSplash]
  );

  useEffect(() => {
    if (!splashVisible) return;
    const elapsed = Date.now() - splashStartedAtRef.current;

    if (isFirstOpenSplash) {
      const remaining = Math.max(0, SPLASH_FIRST_OPEN_MS - elapsed);
      const firstOpenTimer = window.setTimeout(() => {
        dismissSplash(false);
      }, remaining);
      return () => window.clearTimeout(firstOpenTimer);
    }

    if (!feedLoading) {
      const waitMin = Math.max(0, SPLASH_REPEAT_MIN_MS - elapsed);
      const minTimer = window.setTimeout(() => {
        dismissSplash(false);
      }, waitMin);
      return () => window.clearTimeout(minTimer);
    }

    const remainingCap = Math.max(0, SPLASH_REPEAT_MAX_MS - elapsed);
    const hardCapTimer = window.setTimeout(() => {
      dismissSplash(true);
    }, remainingCap);
    return () => window.clearTimeout(hardCapTimer);
  }, [dismissSplash, feedLoading, isFirstOpenSplash, splashVisible]);

  // Log splash_duration_ms once splash closes and identity is ready
  useEffect(() => {
    if (
      splashVisible ||
      splashDurationLoggedRef.current ||
      !splashResultRef.current ||
      (!anonymousId && !activeUser)
    ) {
      return;
    }
    splashDurationLoggedRef.current = true;
    void trackAnalyticsEvent('splash_duration_ms', {
      meta: {
        durationMs: splashResultRef.current.durationMs,
        timedOut: splashResultRef.current.timedOut,
      },
    });
  }, [activeUser, anonymousId, splashVisible, trackAnalyticsEvent]);

  // Suppress auto-intro if server hydration discovers the reader has already voted before
  useEffect(() => {
    if (!welcomeSheetOpen || introOpenedAtRef.current !== null) return;
    if ((personalization.serverVoteCount ?? 0) > 0 || Object.keys(personalization.votedPolls || {}).length > 0) {
      setWelcomeSheetOpen(false);
    }
  }, [personalization.serverVoteCount, personalization.votedPolls, welcomeSheetOpen]);

  // Log intro_shown once when initial auto Valo intro screen becomes visible (after splash)
  useEffect(() => {
    if (
      splashVisible ||
      !welcomeSheetOpen ||
      welcomeShownLoggedRef.current ||
      (!anonymousId && !activeUser)
    ) {
      return;
    }
    welcomeShownLoggedRef.current = true;
    if (introOpenedAtRef.current === null) {
      introOpenedAtRef.current = Date.now();
    }
    void trackAnalyticsEvent('intro_shown', { meta: { source: 'first_visit' } });
  }, [activeUser, anonymousId, splashVisible, trackAnalyticsEvent, welcomeSheetOpen]);

  const markWelcomeSeen = useCallback(() => {
    try {
      window.localStorage.setItem('kurioz_welcome_seen_v1', '1');
    } catch {
      // ignore
    }
  }, []);

  const handleOpenWelcomeSheet = useCallback(
    (source: 'share_banner' | 'help_menu') => {
      welcomeShownLoggedRef.current = true;
      introOpenedAtRef.current = Date.now();
      setWelcomeSheetOpen(true);
      void trackAnalyticsEvent('intro_shown', { meta: { source } });
    },
    [trackAnalyticsEvent]
  );

  const handleNavigateInfoPage = useCallback(
    (path: string) => {
      const page = resolveInfoPageFromPath(path);
      if (!page) return;
      cancelAutoAdvanceRef.current?.('navigation');
      setIsNotFoundRoute(false);
      setHighlightedSlug(null);
      setReturnedFromLagiRamai(false);
      if (window.location.pathname !== page.path) {
        window.history.pushState({}, '', page.path);
      }
      setActiveInfoPage(page.id);
      if (page.id === 'cara-kerja') {
        handleOpenWelcomeSheet('help_menu');
      } else {
        setWelcomeSheetOpen(false);
        window.requestAnimationFrame(() => {
          window.scrollTo({ top: 0, behavior: 'auto' });
        });
      }
    },
    [handleOpenWelcomeSheet]
  );

  const handleWelcomeStart = useCallback(() => {
    const now = Date.now();
    const timeOnScreenMs =
      introOpenedAtRef.current !== null ? Math.max(0, now - introOpenedAtRef.current) : 0;
    introOpenedAtRef.current = null;
    introCompletedAtRef.current = now;
    markWelcomeSeen();
    setWelcomeSheetOpen(false);
    if (activeInfoPage === 'cara-kerja') {
      setActiveInfoPage(null);
      if (window.location.pathname === '/cara-kerja') {
        window.history.replaceState({}, '', '/');
      }
    }
    void trackAnalyticsEvent('intro_start', { meta: { timeOnScreenMs } });
    void trackAnalyticsEvent('intro_time_on_screen_ms', {
      meta: { durationMs: timeOnScreenMs, action: 'start' },
    });
    if (activeTab !== 'beranda') {
      setActiveTab('beranda');
    }
    window.requestAnimationFrame(() => {
      window.scrollTo({ top: 0, behavior: 'smooth' });
      setFirstCardPulseNonce((n) => n + 1);
    });
  }, [activeInfoPage, activeTab, markWelcomeSeen, setActiveTab, trackAnalyticsEvent]);

  const handleWelcomeSkip = useCallback(() => {
    const now = Date.now();
    const timeOnScreenMs =
      introOpenedAtRef.current !== null ? Math.max(0, now - introOpenedAtRef.current) : 0;
    introOpenedAtRef.current = null;
    introCompletedAtRef.current = now;
    markWelcomeSeen();
    setWelcomeSheetOpen(false);
    if (activeInfoPage === 'cara-kerja') {
      setActiveInfoPage(null);
      if (window.location.pathname === '/cara-kerja') {
        const fallbackPath =
          activeTab === 'jelajah'
            ? '/jelajah'
            : activeTab === 'lagi_ramai'
              ? '/trending'
              : activeTab === 'tersimpan'
                ? '/tersimpan'
                : activeTab === 'profil'
                  ? '/profil'
                  : '/';
        window.history.replaceState({}, '', fallbackPath);
      }
    }
    void trackAnalyticsEvent('intro_skip', { meta: { timeOnScreenMs } });
    void trackAnalyticsEvent('intro_time_on_screen_ms', {
      meta: { durationMs: timeOnScreenMs, action: 'skip' },
    });
  }, [activeInfoPage, activeTab, markWelcomeSeen, trackAnalyticsEvent]);

  // Share referral credit (?ref_poll=<shareCode>&poll_id=...)
  // Server counts unique openers via signed visitor cookie + IP/UA hash (NEVER sends visitorAnonymousId!)
  const shareOpenSentRef = useRef(false);
  useEffect(() => {
    if (shareOpenSentRef.current) return;
    const params = new URLSearchParams(window.location.search);
    const refCode = params.get('ref_poll')?.trim() || '';
    const pollId = params.get('poll_id')?.trim() || '';
    if (!refCode) return;
    shareOpenSentRef.current = true;
    try {
      window.sessionStorage.setItem(
        'kurioz_ref_poll_v1',
        JSON.stringify({ sharer: refCode, pollId: pollId || null, at: Date.now() })
      );
    } catch {
      // ignore storage restrictions
    }
    if (pollId && refCode !== shareCode) {
      void (async () => {
        try {
          const headers = await getOptionalAuthHeaders();
          await fetch('/api/public/polls/share-open', {
            method: 'POST',
            credentials: 'same-origin',
            headers: { 'Content-Type': 'application/json', ...headers },
            body: JSON.stringify({
              shareCode: refCode,
              pollId,
            }),
          });
        } catch {
          // non-blocking
        }
      })();
    }
  }, [getOptionalAuthHeaders, shareCode]);

  // Popstate listener (restores saved scroll position cleanly + handles /kategori/{slug} and info pages)
  useEffect(() => {
    const onPop = () => {
      const r = resolveTabFromPath();
      setIsNotFoundRoute(r.isNotFound);
      setActiveInfoPage(r.infoPageId);
      if (r.infoPageId === 'cara-kerja') {
        setWelcomeSheetOpen(true);
      } else if (r.infoPageId || r.isNotFound) {
        setWelcomeSheetOpen(false);
      }
      setActiveTabState(r.tab);
      setHighlightedSlug(r.pollSlug);
      if (r.tab === 'beranda' && !r.infoPageId && !r.isNotFound) {
        const nextSlug = r.categorySlug || 'untukmu';
        setActiveHomeChipSlug(nextSlug);
      } else {
        setReturnedFromLagiRamai(false);
      }
      const savedY = r.infoPageId || r.isNotFound
        ? 0
        : r.tab === 'beranda' && r.categorySlug
          ? chipScrollPositionsRef.current[r.categorySlug] ?? 0
          : tabScrollRef.current[r.tab] ?? 0;
      window.requestAnimationFrame(() => {
        if (r.tab === 'beranda' && !r.infoPageId && !r.isNotFound && berandaScrollRef.current) {
          berandaScrollRef.current.scrollTo({ top: savedY, behavior: 'auto' });
        } else {
          window.scrollTo({ top: savedY, behavior: 'auto' });
        }
      });
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  // Switch Home category chip without full reload, sync URL (/kategori/{slug}), save/restore scroll position
  const handleSelectHomeChip = useCallback(
    (nextSlugRaw: string) => {
      const nextSlug = (nextSlugRaw || 'untukmu').trim().toLowerCase();
      const leavingInfo = activeInfoPage !== null;
      const leavingNotFound = isNotFoundRoute;
      if (leavingInfo) {
        setActiveInfoPage(null);
      }
      if (leavingNotFound) {
        setIsNotFoundRoute(false);
      }
      if (activeTab === 'beranda' && !leavingInfo && !leavingNotFound) {
        chipScrollPositionsRef.current[activeHomeChipSlug] =
          berandaScrollRef.current?.scrollTop ?? 0;
      }
      setHighlightedSlug(null);
      setReturnedFromLagiRamai(false);
      cancelAutoAdvance('navigation');
      if (nextSlug === activeHomeChipSlug && activeTab === 'beranda' && !leavingInfo && !leavingNotFound) {
        berandaScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }
      triggerHapticLight();
      setActiveHomeChipSlug(nextSlug);
      setActiveTabState('beranda');
      const nextPath =
        nextSlug === 'untukmu' ? '/' : `/kategori/${encodeURIComponent(nextSlug)}`;
      if (window.location.pathname !== nextPath) {
        window.history.pushState({}, '', nextPath);
      }
      void trackAnalyticsEvent('category_chip_tap', { meta: { slug: nextSlug } });
      const savedY = chipScrollPositionsRef.current[nextSlug] ?? 0;
      window.requestAnimationFrame(() => {
        berandaScrollRef.current?.scrollTo({ top: savedY, behavior: 'auto' });
      });
    },
    [activeHomeChipSlug, activeInfoPage, activeTab, cancelAutoAdvance, isNotFoundRoute, trackAnalyticsEvent]
  );

  // Fetch real public Lagi Ramai payload when user visits Lagi Ramai (no anonymousId in query string!)
  const fetchPublicLagiRamai = useCallback(async () => {
    setPublicLagiRamaiLoading(true);
    try {
      const headers = await getOptionalAuthHeaders();
      const res = await fetch('/api/public/lagi-ramai', { headers });
      const json = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        data?: LagiRamaiPayload;
      };
      if (res.ok && json.ok && json.data) {
        setPublicLagiRamai(json.data);
        if (typeof json.data.currentUserOptedIn === 'boolean') {
          setLeaderboardOptIn(json.data.currentUserOptedIn);
        }
        if (typeof json.data.currentUserAlias === 'string') {
          setLeaderboardAlias(json.data.currentUserAlias);
        }
      }
    } catch {
      // keep existing state cleanly
    } finally {
      setPublicLagiRamaiLoading(false);
    }
  }, [getOptionalAuthHeaders]);

  useEffect(() => {
    if (activeTab === 'lagi_ramai') {
      void fetchPublicLagiRamai();
    }
  }, [activeTab, lagiRamaiDemoMode, fetchPublicLagiRamai]);

  const handleToggleLeaderboardOptIn = useCallback(
    async (nextOptIn: boolean) => {
      if (leaderboardBusy) return;
      setLeaderboardBusy(true);
      try {
        const headers = await getOptionalAuthHeaders();
        const preferredAlias =
          commentNickname.trim() ||
          leaderboardAlias.trim() ||
          (activeUser?.displayName ? activeUser.displayName.trim().split(/\s+/)[0] : '') ||
          'Warga Kurioz';

        const res = await fetch('/api/public/reader/leaderboard-opt-in', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...headers },
          body: JSON.stringify({
            anonymousId,
            optIn: nextOptIn,
            alias: preferredAlias,
          }),
        });
        const data = (await res.json().catch(() => ({}))) as {
          ok?: boolean;
          optIn?: boolean;
          alias?: string;
          error?: string;
        };
        if (!res.ok || !data.ok) {
          showToast(data.error || 'Gagal memperbarui pengaturan peringkat publik.');
          return;
        }
        setLeaderboardOptIn(Boolean(data.optIn));
        if (data.alias) setLeaderboardAlias(data.alias);
        showToast(
          data.optIn
            ? 'Namamu kini tampil di peringkat poin publik.'
            : 'Namamu disembunyikan dari peringkat poin publik.'
        );
        void fetchPublicLagiRamai();
      } catch {
        showToast('Gagal memperbarui pengaturan peringkat publik.');
      } finally {
        setLeaderboardBusy(false);
      }
    },
    [
      anonymousId,
      commentNickname,
      fetchPublicLagiRamai,
      activeUser?.displayName,
      getOptionalAuthHeaders,
      leaderboardAlias,
      leaderboardBusy,
      showToast,
    ]
  );

  const handleShareLagiRamaiSummary = useCallback(
    async (shareText: string) => {
      void trackAnalyticsEvent('share_tap', {
        meta: { surface: 'trending', simulated: effectiveTrendingDemoMode },
      });
      try {
        if (typeof navigator !== 'undefined' && navigator.share) {
          await navigator.share({ text: shareText });
          return;
        }
      } catch {
        // user cancelled or unavailable; fall through to clipboard
      }
      try {
        if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
          await navigator.clipboard.writeText(shareText);
          showToast('Ringkasan berhasil disalin.');
          return;
        }
      } catch {
        // ignore
      }
      showToast('Ringkasan siap dibagikan.');
    },
    [effectiveTrendingDemoMode, showToast, trackAnalyticsEvent]
  );

  // Helper to apply authoritative server reader profile into local React state
  const applyServerReaderProfile = useCallback(
    (
      serverProfile?: {
        points?: number;
        lifetimePoints?: number;
        pointsHistory?: UserPersonalizationState['pointsHistory'];
        dailyPointsDate?: string | null;
        dailyPointsEarned?: number;
        dailyCardCompleteDate?: string | null;
        dailyCardCompleteCount?: number;
        dailyCompletedCardIds?: string[];
        completedReadIds?: string[];
        streak?: UserPersonalizationState['streak'];
        streakShields?: number;
        ownedBadges?: string[];
        equippedBadgeId?: string | null;
        ownedAccessories?: string[];
        equippedAccessoryId?: string | null;
        ownedThemes?: string[];
        equippedThemeId?: string | null;
        panelKuriozOptIn?: boolean;
        panelKuriozConsentedAt?: string | null;
        pollOfDayStreakDates?: string[];
        savedIds?: string[];
        ageRange?: AgeRangeOption | null;
        province?: string | null;
        profession?: ProfessionOption | null;
        gender?: string | null;
        kenalanConsentAccepted?: boolean;
        kenalanLastPromptAt?: number | null;
        consentLog?: UserPersonalizationState['consentLog'];
      } | null
    ) => {
      if (!serverProfile) return;
      const todayWib = getLocalDateKey();
      setPersonalization((prev) => {
        const serverDailyDate =
          typeof serverProfile.dailyCardCompleteDate === 'string'
            ? serverProfile.dailyCardCompleteDate
            : null;
        const serverDailyIds =
          serverDailyDate === todayWib && Array.isArray(serverProfile.dailyCompletedCardIds)
            ? serverProfile.dailyCompletedCardIds
            : [];
        const prevTodayIds = prev.todayReadDate === todayWib ? prev.todayReadIds : [];
        const mergedTodayIds = Array.from(new Set([...prevTodayIds, ...serverDailyIds]));

        return {
          ...prev,
          points:
            typeof serverProfile.points === 'number' ? serverProfile.points : prev.points,
          lifetimePoints:
            typeof serverProfile.lifetimePoints === 'number'
              ? Math.max(serverProfile.lifetimePoints, serverProfile.points ?? 0)
              : Math.max(prev.lifetimePoints ?? 0, serverProfile.points ?? prev.points),
          pointsHistory: Array.isArray(serverProfile.pointsHistory)
            ? serverProfile.pointsHistory
            : prev.pointsHistory,
          dailyPointsDate:
            typeof serverProfile.dailyPointsDate === 'string' && serverProfile.dailyPointsDate
              ? serverProfile.dailyPointsDate
              : prev.dailyPointsDate,
          dailyPointsEarned:
            typeof serverProfile.dailyPointsEarned === 'number'
              ? serverProfile.dailyPointsEarned
              : prev.dailyPointsEarned,
          dailyCardCompleteDate:
            serverDailyDate === todayWib
              ? todayWib
              : prev.dailyCardCompleteDate === todayWib
                ? todayWib
                : serverDailyDate,
          dailyCardCompleteCount:
            serverDailyDate === todayWib && typeof serverProfile.dailyCardCompleteCount === 'number'
              ? Math.max(serverProfile.dailyCardCompleteCount, mergedTodayIds.length)
              : prev.dailyCardCompleteDate === todayWib
                ? Math.max(prev.dailyCardCompleteCount ?? 0, mergedTodayIds.length)
                : 0,
          dailyCompletedCardIds: mergedTodayIds,
          todayReadDate: todayWib,
          todayReadIds: mergedTodayIds,
          completedReadIds: Array.from(
            new Set([...(prev.completedReadIds ?? []), ...(serverProfile.completedReadIds ?? [])])
          ),
          streak: serverProfile.streak ?? prev.streak,
          streakShields:
            typeof serverProfile.streakShields === 'number'
            ? serverProfile.streakShields
            : prev.streakShields,
        ownedBadges: Array.isArray(serverProfile.ownedBadges)
          ? serverProfile.ownedBadges
          : prev.ownedBadges,
        equippedBadgeId:
          serverProfile.equippedBadgeId !== undefined
            ? serverProfile.equippedBadgeId
            : prev.equippedBadgeId,
        ownedAccessories: Array.isArray(serverProfile.ownedAccessories)
          ? serverProfile.ownedAccessories
          : prev.ownedAccessories,
        equippedAccessoryId:
          serverProfile.equippedAccessoryId !== undefined
            ? serverProfile.equippedAccessoryId
            : prev.equippedAccessoryId,
        ownedThemes: Array.isArray(serverProfile.ownedThemes)
          ? serverProfile.ownedThemes
          : prev.ownedThemes,
        equippedThemeId:
          serverProfile.equippedThemeId !== undefined
            ? serverProfile.equippedThemeId
            : prev.equippedThemeId,
        panelKuriozOptIn:
          typeof serverProfile.panelKuriozOptIn === 'boolean'
            ? serverProfile.panelKuriozOptIn
            : prev.panelKuriozOptIn,
        panelKuriozConsentedAt:
          serverProfile.panelKuriozConsentedAt !== undefined
            ? serverProfile.panelKuriozConsentedAt
            : prev.panelKuriozConsentedAt,
        pollOfDayStreakDates: Array.isArray(serverProfile.pollOfDayStreakDates)
          ? serverProfile.pollOfDayStreakDates
          : prev.pollOfDayStreakDates,
        savedIds: Array.from(new Set([...prev.savedIds, ...(serverProfile.savedIds ?? [])])),
        ageRange: serverProfile.ageRange ?? prev.ageRange,
        province: serverProfile.province ?? prev.province,
        profession: serverProfile.profession ?? prev.profession,
        gender: serverProfile.gender ?? prev.gender,
        kenalanConsentAccepted:
          Boolean(serverProfile.kenalanConsentAccepted) || Boolean(prev.kenalanConsentAccepted),
        kenalanLastPromptAt: serverProfile.kenalanLastPromptAt ?? prev.kenalanLastPromptAt,
        consentLog:
          serverProfile.consentLog && serverProfile.consentLog.length > 0
            ? serverProfile.consentLog
            : prev.consentLog,
        };
      });
    },
    []
  );

  // Fetch membership perks (via verified deviceSecret/login headers — never query anonymousId!)
  const fetchMembershipPerks = useCallback(async () => {
    if (!deviceIdentity.deviceSecret && !activeUser) return;
    try {
      const headers = await getOptionalAuthHeaders();
      const res = await fetch('/api/public/membership/perks', { headers });
      if (!res.ok) return;
      const data = (await res.json()) as MembershipPerksData & { ok?: boolean };
      if (data.ok) {
        setMembershipPerks(data);
      }
    } catch {
      // offline
    }
  }, [deviceIdentity.deviceSecret, activeUser, getOptionalAuthHeaders]);

  // Fetch reader interest profile (learned categories + selected topics)
  const fetchReaderInterests = useCallback(async () => {
    if (!deviceIdentity.deviceSecret && !activeUser) return;
    try {
      const headers = await getOptionalAuthHeaders();
      const res = await fetch('/api/public/reader/interests', { headers });
      if (!res.ok) return;
      const data = (await res.json()) as {
        ok?: boolean;
        selectedTopics?: string[];
        learnedCategories?: Array<{ category: string; score: number }>;
      };
      if (data.ok) {
        if (Array.isArray(data.learnedCategories)) {
          setLearnedCategories(data.learnedCategories);
        }
        if (Array.isArray(data.selectedTopics) && data.selectedTopics.length > 0) {
          setPersonalization((prev) =>
            prev.selectedTopicIds.length > 0
              ? prev
              : { ...prev, selectedTopicIds: data.selectedTopics! }
          );
        }
      }
    } catch {
      // offline
    }
  }, [activeUser, deviceIdentity.deviceSecret, getOptionalAuthHeaders]);

  // Hydrate server profile & authoritative votedPolls (migrates legacy local votes missing on server)
  const rebootstrapAttemptedRef = useRef(false);
  useEffect(() => {
    if (!deviceIdentity.deviceSecret && !activeUser) return;
    let cancelled = false;
    (async () => {
      try {
        const headers = await getOptionalAuthHeaders();
        const res = await fetch('/api/public/reader/state', { headers });
        if (res.status === 401 && !activeUser && !rebootstrapAttemptedRef.current && !cancelled) {
          rebootstrapAttemptedRef.current = true;
          const fresh = await ensureDeviceIdentitySynced(true).catch(() => null);
          if (fresh && !cancelled) {
            setDeviceIdentity(fresh);
          }
          return;
        }
        if (!res.ok || cancelled) return;
        const data = (await res.json()) as {
          profile?: Parameters<typeof applyServerReaderProfile>[0] & { shareCode?: string | null };
          shareCode?: string | null;
          monthlyShieldGranted?: boolean;
          votedPolls?: Record<string, string>;
          votedPollMeta?: Record<
            string,
            { optionId: string; votedAt: number; undoUsed: boolean; locked: boolean }
          >;
          serverVoteCount?: number;
        };
        const resolvedCode = data.shareCode || data.profile?.shareCode || '';
        if (resolvedCode && resolvedCode !== deviceIdentity.shareCode && !cancelled) {
          updateStoredShareCode(resolvedCode);
          setDeviceIdentity((prev) => ({ ...prev, shareCode: resolvedCode }));
        }
        if (data.profile && !cancelled) {
          applyServerReaderProfile(data.profile);
          if (data.monthlyShieldGranted) {
            showToast('Bonus Juru Opini: +1 Pelindung Streak gratis bulan ini!');
          }
        }

        let finalVotedPolls: Record<string, string> = { ...(data.votedPolls || {}) };
        let finalVotedMeta = { ...(data.votedPollMeta || {}) };
        let finalServerCount =
          typeof data.serverVoteCount === 'number'
            ? data.serverVoteCount
            : Object.keys(finalVotedPolls).length;

        // Detect any local votes missing on server (e.g. from older identity before deviceSecret migration)
        const localVotedPolls = personalizationRef.current.votedPolls || {};
        const missingOnServer: Record<string, string> = {};
        for (const [cardId, choice] of Object.entries(localVotedPolls)) {
          if (cardId && choice && !finalVotedPolls[cardId]) {
            missingOnServer[cardId] = choice;
          }
        }

        let migratedAny = false;
        if (Object.keys(missingOnServer).length > 0 && !cancelled) {
          try {
            const syncRes = await fetch('/api/public/reader/sync-votes', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json', ...headers },
              body: JSON.stringify({ localVotes: missingOnServer }),
            });
            if (syncRes.ok && !cancelled) {
              const syncData = (await syncRes.json()) as {
                ok?: boolean;
                migratedCount?: number;
                votedPolls?: Record<string, string>;
                votedPollMeta?: Record<
                  string,
                  { optionId: string; votedAt: number; undoUsed: boolean; locked: boolean }
                >;
                serverVoteCount?: number;
              };
              if (syncData.ok) {
                finalVotedPolls = { ...finalVotedPolls, ...(syncData.votedPolls || {}) };
                finalVotedMeta = { ...finalVotedMeta, ...(syncData.votedPollMeta || {}) };
                if (typeof syncData.serverVoteCount === 'number') {
                  finalServerCount = syncData.serverVoteCount;
                } else {
                  finalServerCount = Object.keys(finalVotedPolls).length;
                }
                if ((syncData.migratedCount ?? 0) > 0) {
                  migratedAny = true;
                }
              }
            }
          } catch {
            // offline; keep local votes until next online sync
          }
        }

        const serverHadUnknownVotes = Object.keys(finalVotedPolls).some(
          (cardId) => !localVotedPolls[cardId]
        );

        if (!cancelled) {
          setPersonalization((prev) => ({
            ...prev,
            votedPolls: { ...prev.votedPolls, ...finalVotedPolls },
            votedPollMeta: { ...prev.votedPollMeta, ...finalVotedMeta },
            serverVoteCount: finalServerCount,
          }));
          if (migratedAny || serverHadUnknownVotes) {
            void fetchFeed();
            void fetchCatalog();
          }
        }
      } catch {
        // offline
      }
    })();
    void fetchMembershipPerks();
    void fetchReaderInterests();
    return () => {
      cancelled = true;
    };
  }, [
    applyServerReaderProfile,
    deviceIdentity.deviceSecret,
    deviceIdentity.shareCode,
    fetchCatalog,
    fetchFeed,
    fetchMembershipPerks,
    fetchReaderInterests,
    activeUser,
    getOptionalAuthHeaders,
    showToast,
  ]);

  // Restore active demo reader session across page refreshes from server-verified HttpOnly cookie
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const res = await fetch('/api/public/auth/demo-session', {
          credentials: 'include',
          cache: 'no-store',
        });
        const data = (await res.json().catch(() => ({}))) as {
          ok?: boolean;
          authenticated?: boolean;
          token?: string;
          user?: {
            uid: string;
            username?: string;
            email: string;
            displayName: string;
            isDemo?: boolean;
          };
        };
        if (!cancelled && res.ok && data.ok && data.authenticated && data.token && data.user) {
          const restoredToken = data.token;
          const restoredUser = data.user;
          setDemoUser({
            uid: restoredUser.uid,
            email: restoredUser.email,
            displayName: restoredUser.displayName,
            photoURL: null,
            isDemo: true,
            getIdToken: async () => restoredToken,
          });
          setPersonalization((prev) =>
            prev.accountUid && prev.accountUid !== restoredUser.uid
              ? prev
              : {
                  ...prev,
                  accountUid: restoredUser.uid,
                  accountEmail: restoredUser.email,
                  accountDisplayName: restoredUser.displayName,
                  accountPhotoUrl: null,
                }
          );
        }
      } catch {
        // ignore network errors during session restore
      } finally {
        if (!cancelled) {
          setDemoSessionChecked(true);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // Clear stale persisted demo accountUid only after confirming no active demo session cookie exists
  useEffect(() => {
    if (!demoSessionChecked) return;
    if (personalization.accountUid === 'demo-reader-kurioz' && !demoUser) {
      setPersonalization((prev) =>
        prev.accountUid === 'demo-reader-kurioz'
          ? {
              ...prev,
              accountUid: null,
              accountEmail: null,
              accountDisplayName: null,
              accountPhotoUrl: null,
            }
          : prev
      );
    }
  }, [demoSessionChecked, demoUser, personalization.accountUid]);

  // Lazy-load Firebase Auth listener only if previously signed in with Google
  useEffect(() => {
    if (!personalization.accountUid || personalization.accountUid === 'demo-reader-kurioz') return;
    let unsub: (() => void) | undefined;
    void (async () => {
      try {
        const [{ onAuthStateChanged }, { auth }] = await Promise.all([
          import('firebase/auth'),
          import('./lib/firebase'),
        ]);
        unsub = onAuthStateChanged(auth, (user) => {
          setFirebaseUser(user);
        });
      } catch {
        // ignore
      }
    })();
    return () => unsub?.();
  }, [personalization.accountUid]);

  // Google Sign-In + Server Merge (+50 bonus first time)
  const handleGoogleSignIn = useCallback(async () => {
    setAuthLoading(true);
    try {
      const [{ GoogleAuthProvider, signInWithPopup }, { auth }] = await Promise.all([
        import('firebase/auth'),
        import('./lib/firebase'),
      ]);
      const provider = new GoogleAuthProvider();
      const cred = await signInWithPopup(auth, provider);
      const user = cred.user;
      if (demoUser) {
        setDemoUser(null);
        void fetch('/api/public/auth/demo-logout', {
          method: 'POST',
          credentials: 'include',
        }).catch(() => {});
      }
      setFirebaseUser(user);
      const token = await user.getIdToken();
      const deviceHeaders = buildDeviceAuthHeaders(deviceIdentity);

      const res = await fetch('/api/public/reader/merge', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
          ...deviceHeaders,
        },
        body: JSON.stringify({
          snapshot: {
            points: personalization.points,
            streak: personalization.streak,
            savedIds: personalization.savedIds,
            streakShields: personalization.streakShields,
            ownedBadges: personalization.ownedBadges,
            equippedBadgeId: personalization.equippedBadgeId,
            ageRange: personalization.ageRange,
            profession: personalization.profession,
            consentLog: personalization.consentLog,
          },
        }),
      });

      const merged = res.ok ? await res.json() : null;
      setPersonalization((prev) => ({
        ...prev,
        accountUid: user.uid,
        accountEmail: user.email,
        accountDisplayName: user.displayName,
        accountPhotoUrl: user.photoURL,
        signupBonusClaimed: true,
      }));
      if (merged?.shareCode || merged?.profile?.shareCode) {
        const nextShare = merged.shareCode || merged.profile.shareCode;
        updateStoredShareCode(nextShare);
        setDeviceIdentity((prev) => ({ ...prev, shareCode: nextShare }));
      }
      if (merged?.profile) {
        applyServerReaderProfile(merged.profile);
      }
      if (merged?.leveledUpTo) {
        showLevelUpOncePerSession(merged.leveledUpTo as MembershipLevelId);
      }
      if (merged?.signupBonusAwarded > 0) {
        triggerPointsGain(merged.signupBonusAwarded);
      }
      showToast(
        merged?.signupBonusAwarded > 0
          ? `Berhasil masuk! +${merged.signupBonusAwarded} poin bonus daftar.`
          : 'Berhasil masuk dengan Google!'
      );
      void fetchFeed();
      void fetchMembershipPerks();
    } catch {
      showToast('Gagal masuk dengan Google. Coba lagi.');
    } finally {
      setAuthLoading(false);
    }
  }, [anonymousId, applyServerReaderProfile, demoUser, fetchFeed, fetchMembershipPerks, personalization, showToast]);

  const handleDemoSignIn = useCallback(
    async (session: DemoAuthSessionPayload) => {
      setAuthLoading(true);
      try {
        const nextDemoUser: EndUserAuth = {
          uid: session.user.uid,
          email: session.user.email,
          displayName: session.user.displayName,
          photoURL: null,
          isDemo: true,
          getIdToken: async () => session.token,
        };
        setDemoUser(nextDemoUser);

        const deviceHeaders = buildDeviceAuthHeaders(deviceIdentity);
        const res = await fetch('/api/public/reader/merge', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${session.token}`,
            ...deviceHeaders,
          },
          body: JSON.stringify({
            snapshot: {
              points: personalization.points,
              streak: personalization.streak,
              savedIds: personalization.savedIds,
              streakShields: personalization.streakShields,
              ownedBadges: personalization.ownedBadges,
              equippedBadgeId: personalization.equippedBadgeId,
              ageRange: personalization.ageRange,
              profession: personalization.profession,
              consentLog: personalization.consentLog,
            },
          }),
        });

        const merged = res.ok ? await res.json() : null;
        setPersonalization((prev) => ({
          ...prev,
          accountUid: session.user.uid,
          accountEmail: session.user.email,
          accountDisplayName: session.user.displayName,
          accountPhotoUrl: null,
          signupBonusClaimed: true,
        }));
        if (merged?.shareCode || merged?.profile?.shareCode) {
          const nextShare = merged.shareCode || merged.profile.shareCode;
          updateStoredShareCode(nextShare);
          setDeviceIdentity((prev) => ({ ...prev, shareCode: nextShare }));
        }
        if (merged?.profile) {
          applyServerReaderProfile(merged.profile);
        }
        if (merged?.leveledUpTo) {
          showLevelUpOncePerSession(merged.leveledUpTo as MembershipLevelId);
        }
        if (merged?.signupBonusAwarded > 0) {
          triggerPointsGain(merged.signupBonusAwarded);
        }
        showToast(
          merged?.signupBonusAwarded > 0
            ? `Masuk akun demo! +${merged.signupBonusAwarded} poin bonus daftar.`
            : `Berhasil masuk sebagai ${session.user.displayName}!`
        );
        void fetchFeed();
        void fetchMembershipPerks();
      } finally {
        setAuthLoading(false);
      }
    },
    [
      applyServerReaderProfile,
      deviceIdentity,
      fetchFeed,
      fetchMembershipPerks,
      personalization,
      showLevelUpOncePerSession,
      showToast,
      triggerPointsGain,
    ]
  );

  const handleGoogleSignOut = useCallback(async () => {
    setAuthLoading(true);
    try {
      if (demoUser) {
        try {
          const token = await demoUser.getIdToken();
          await fetch('/api/public/auth/demo-logout', {
            method: 'POST',
            credentials: 'include',
            headers: { Authorization: `Bearer ${token}` },
          });
        } catch {
          // ignore network errors on logout
        }
        setDemoUser(null);
      }
      if (firebaseUser) {
        const [{ signOut }, { auth }] = await Promise.all([
          import('firebase/auth'),
          import('./lib/firebase'),
        ]);
        await signOut(auth);
        setFirebaseUser(null);
      }
      setPersonalization((prev) => ({
        ...prev,
        accountUid: null,
        accountEmail: null,
        accountDisplayName: null,
        accountPhotoUrl: null,
      }));
      showToast(demoUser ? 'Berhasil keluar dari akun demo.' : 'Berhasil keluar dari akun Google.');
    } finally {
      setAuthLoading(false);
    }
  }, [demoUser, firebaseUser, showToast]);

  // Vote on a Debate Poll Card
  const handleVote = useCallback(
    async (params: {
      cardId: string;
      choice: string;
      displayedOptionOrder: string[];
      timeToVoteMs: number;
      isUndoChange?: boolean;
      voteMethod?: 'swipe' | 'tap';
      feedSource?: FeedSourceType;
      openedContextSlide?: boolean;
    }) => {
      const hadPriorVotes = Object.keys(personalization.votedPolls ?? {}).length > 0;
      let fromRefPoll = false;
      let refPollSharer: string | null = null;
      try {
        const rawRef = window.sessionStorage.getItem('kurioz_ref_poll_v1');
        if (rawRef) {
          const parsed = JSON.parse(rawRef) as { sharer?: string; pollId?: string | null };
          if (parsed?.sharer) {
            fromRefPoll = true;
            refPollSharer = parsed.sharer;
          }
        }
      } catch {
        // ignore
      }

      const headers = await getOptionalAuthHeaders();
      const res = await fetch(`/api/public/poll-cards/${encodeURIComponent(params.cardId)}/vote`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...headers },
        body: JSON.stringify({
          choice: params.choice,
          anonymousId,
          displayedOptionOrder: params.displayedOptionOrder,
          timeToVoteMs: params.timeToVoteMs,
          isUndoChange: params.isUndoChange,
          voteMethod: params.voteMethod,
          feedSource: params.feedSource,
          openedContextSlide: Boolean(params.openedContextSlide),
          fromRefPoll,
          refPollSharer,
          entryPath,
          entrySource,
          sessionId,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        voteSummary?: PublicVoteSummary;
        weeklyBonusAwarded?: number;
        pollOfDayConsecutiveDays?: number;
        leveledUpTo?: MembershipLevelId | null;
        profile?: Parameters<typeof applyServerReaderProfile>[0];
        cardUnlocked?: KoleksiCardUnlockEvent | null;
        allUnlockedCards?: KoleksiCardUnlockEvent[];
      };

      if (!res.ok && !data.voteSummary) {
        showToast(data.error || 'Gagal mencatat pilihan.');
        return;
      }

      if (data.voteSummary) {
        const votedCard =
          cards.find((c) => c.id === params.cardId) ||
          catalogCards.find((c) => c.id === params.cardId) ||
          (highlightedCard?.id === params.cardId ? highlightedCard : undefined);
        const applyVoteUpdate = (prev: PublicDebateFeedCard[]) =>
          prev.map((c) =>
            c.id === params.cardId
              ? {
                  ...c,
                  totalVotes: data.voteSummary!.totalVotes,
                  voteSummary: data.voteSummary!,
                }
              : c
          );
        setCards(applyVoteUpdate);
        setCatalogCards(applyVoteUpdate);
        setHighlightedCard((prev) =>
          prev && prev.id === params.cardId
            ? {
                ...prev,
                totalVotes: data.voteSummary!.totalVotes,
                voteSummary: data.voteSummary!,
              }
            : prev
        );

        // Bagian D + P0 Onboarding: Record first_vote with first_card_seen, app_open, and post-intro delays
        if (!params.isUndoChange && !hadPriorVotes && !firstVoteLoggedRef.current) {
          firstVoteLoggedRef.current = true;
          const nowMs = Date.now();
          const delayMs = firstCardSeenAtRef.current
            ? Math.max(0, nowMs - firstCardSeenAtRef.current)
            : params.timeToVoteMs;
          const appOpenToFirstVoteMs = Math.max(0, nowMs - appOpenedAtRef.current);
          const introToFirstVoteMs =
            introCompletedAtRef.current !== null
              ? Math.max(0, nowMs - introCompletedAtRef.current)
              : undefined;
          void trackAnalyticsEvent('first_vote', {
            cardId: params.cardId,
            meta: {
              delayMs,
              appOpenToFirstVoteMs,
              ...(introToFirstVoteMs !== undefined ? { introToFirstVoteMs } : {}),
            },
          });
        }

        // Contextual hints: clear idle vote tooltip on first vote & show once-only photo swipe tooltip on first result
        if (!params.isUndoChange) {
          setVoteOptionTooltipVisible(false);
          if (!hadPriorVotes) {
            let alreadyShownPhotoHint = false;
            try {
              alreadyShownPhotoHint =
                window.localStorage.getItem('kurioz_hint_swipe_reasons_v1') === '1';
            } catch {
              // ignore
            }
            if (!alreadyShownPhotoHint) {
              try {
                window.localStorage.setItem('kurioz_hint_swipe_reasons_v1', '1');
              } catch {
                // ignore
              }
              setPhotoSwipeTooltipCardId(params.cardId);
              void trackAnalyticsEvent('hint_shown', {
                cardId: params.cardId,
                meta: { kind: 'swipe_photo_reasons' },
              });
            }
          }
        }

        // Voting itself gives ZERO points and does NOT count as completing a card to last slide
        // (Target hari ini strictly counts debates completed today in WIB, consistent with streak & points).
        if (!params.isUndoChange && votedCard) {
          handleDismissMascotTip();
          const wasAlreadyVoted = Boolean(personalization.votedPolls?.[params.cardId]);
          const priorVoteCount = Math.max(
            Object.keys(personalization.votedPolls ?? {}).length,
            personalization.serverVoteCount ?? 0
          );
          const nextVoteN = wasAlreadyVoted ? priorVoteCount : priorVoteCount + 1;

          setSessionVotedIds((prev) =>
            prev.includes(params.cardId) ? prev : [...prev, params.cardId]
          );
          setLastVotedCardId(params.cardId);
          if (nextVoteN === 3) {
            setThirdVoteAnchorCardId(params.cardId);
          }
          sessionVotesCountRef.current += 1;

          void trackAnalyticsEvent('vote_n', {
            cardId: params.cardId,
            meta: {
              n: nextVoteN,
              sessionVoteN: sessionVotesCountRef.current,
            },
          });

          const summarySnapshot = data.voteSummary;
          const snapshotMajorityId = summarySnapshot?.topOptionIds?.[0] ?? null;
          const snapshotMajorityPct =
            snapshotMajorityId && summarySnapshot?.showPercentages
              ? summarySnapshot.optionPercentages?.[snapshotMajorityId] ?? null
              : null;

          setPersonalization((prev) => {
            const nextVotedPolls = { ...prev.votedPolls, [params.cardId]: params.choice };
            const nextCatCounts = {
              ...(prev.categoryVoteCounts ?? {}),
              [votedCard.category]: ((prev.categoryVoteCounts ?? {})[votedCard.category] ?? 0) + 1,
            };
            const prevServerCount = prev.serverVoteCount ?? Object.keys(prev.votedPolls ?? {}).length;
            const todayWib = getLocalDateKey();
            const yesterdayWib = getLocalDateKey(new Date(Date.now() - 86_400_000));
            const prevTodayIds = prev.todayReadDate === todayWib ? prev.todayReadIds : [];
            const nextTodayIds = prevTodayIds.includes(params.cardId)
              ? prevTodayIds
              : [...prevTodayIds, params.cardId];
            const prevDailyCount =
              prev.dailyCardCompleteDate === todayWib ? prev.dailyCardCompleteCount ?? 0 : 0;
            const nextDailyCount = Math.max(prevDailyCount, nextTodayIds.length);
            const prevStreak = prev.streak ?? {
              currentStreak: 0,
              longestStreak: 0,
              lastActiveDate: null,
              activeDates: [],
            };
            let nextStreak = prevStreak;
            if (prevStreak.lastActiveDate !== todayWib) {
              const nextCurrent =
                prevStreak.lastActiveDate === yesterdayWib
                  ? (prevStreak.currentStreak || 0) + 1
                  : 1;
              const nextActiveDates = Array.from(
                new Set([...(prevStreak.activeDates ?? []), todayWib])
              ).slice(-60);
              nextStreak = {
                currentStreak: nextCurrent,
                longestStreak: Math.max(prevStreak.longestStreak || 0, nextCurrent),
                lastActiveDate: todayWib,
                activeDates: nextActiveDates,
              };
            }
            return {
              ...prev,
              votedPolls: nextVotedPolls,
              votedPollMeta: {
                ...prev.votedPollMeta,
                [params.cardId]: {
                  optionId: params.choice,
                  votedAt: summarySnapshot?.votedAt ?? Date.now(),
                  undoUsed: Boolean(summarySnapshot?.undoUsed),
                  locked: Boolean(summarySnapshot?.locked),
                  votedMajorityOptionId: snapshotMajorityId,
                  votedMajorityPct: snapshotMajorityPct,
                  votedTotalVotes: summarySnapshot?.totalVotes ?? 1,
                },
              },
              serverVoteCount: Math.max(
                prevServerCount + (wasAlreadyVoted ? 0 : 1),
                Object.keys(nextVotedPolls).length
              ),
              categoryVoteCounts: nextCatCounts,
              todayReadDate: todayWib,
              todayReadIds: nextTodayIds,
              dailyCardCompleteDate: todayWib,
              dailyCompletedCardIds: nextTodayIds,
              dailyCardCompleteCount: nextDailyCount,
              streak: nextStreak,
            };
          });
          if (data.profile) {
            applyServerReaderProfile(data.profile);
          }
          if (data.weeklyBonusAwarded && data.weeklyBonusAwarded > 0) {
            triggerHapticSuccess();
            triggerPointsGain(data.weeklyBonusAwarded);
            showToast(
              `Bonus mingguan! 7 hari berturut-turut ikut Poll Hari Ini: +${data.weeklyBonusAwarded} poin`
            );
            void fetchMembershipPerks();
          }
          if (data.leveledUpTo) {
            showLevelUpOncePerSession(data.leveledUpTo);
          }

          // Koleksi V2 Warga Kurioz card unlock handling (max 1 reveal modal per session, strictly after auto-advance)
          const unlockedCard = data.cardUnlocked ?? data.allUnlockedCards?.[0] ?? null;
          void fetchKoleksi();
          if (unlockedCard) {
            setHasUnseenCard(true);
            if (!cardRevealShownInSessionRef.current) {
              pendingCardUnlockRef.current = unlockedCard;
            }
          }

          // Auto-advance to the next unvoted poll after result animation + 1.5s hold
          const autoAdvanceScheduled = scheduleAutoAdvanceAfterVote({
            sourceCardId: params.cardId,
            optionCount: votedCard.options.length,
            voteSummary: data.voteSummary,
          });

          if (!autoAdvanceScheduled && pendingCardUnlockRef.current) {
            const prefersReduced =
              typeof window !== 'undefined' &&
              Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches);
            flushPendingCardUnlock(prefersReduced ? 220 : 950);
          }
        }
      }
    },
    [
      anonymousId,
      applyServerReaderProfile,
      cards,
      catalogCards,
      entryPath,
      entrySource,
      fetchKoleksi,
      fetchMembershipPerks,
      flushPendingCardUnlock,
      getOptionalAuthHeaders,
      handleDismissMascotTip,
      highlightedCard,
      personalization.votedPolls,
      scheduleAutoAdvanceAfterVote,
      sessionId,
      showLevelUpOncePerSession,
      showToast,
      trackAnalyticsEvent,
      triggerPointsGain,
    ]
  );

  // Bagian 4: Follow-up behavior answer
  const handleBehaviorVote = useCallback(
    async (cardId: string, behaviorChoice: string) => {
      cancelAutoAdvance('follow_up_answer');
      const headers = await getOptionalAuthHeaders();
      const res = await fetch(
        `/api/public/poll-cards/${encodeURIComponent(cardId)}/behavior-vote`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...headers },
          body: JSON.stringify({ behaviorChoice, anonymousId }),
        }
      );
      const data = (await res.json()) as {
        ok?: boolean;
        voteSummary?: PublicVoteSummary;
      };
      if (data.ok && data.voteSummary) {
        setCards((prev) =>
          prev.map((c) => (c.id === cardId ? { ...c, voteSummary: data.voteSummary! } : c))
        );
        showToast('Terima kasih! Jawaban lanjutan tersimpan.');
      }
    },
    [anonymousId, cancelAutoAdvance, getOptionalAuthHeaders, showToast]
  );

  // Impression, Slide View, Result View, Save, Share & Personalization Signals
  const handleImpression = useCallback(
    (cardId: string, feedSource?: FeedSourceType) => {
      if (!pollViewedCardIdsRef.current.has(cardId)) {
        pollViewedCardIdsRef.current.add(cardId);
        void trackAnalyticsEvent('poll_viewed', {
          cardId,
          meta: feedSource ? { feedSource } : undefined,
        });
      }
      void getOptionalAuthHeaders()
        .then((headers) =>
          fetch(`/api/public/poll-cards/${encodeURIComponent(cardId)}/event`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', ...headers },
            body: JSON.stringify({ event: 'impression', anonymousId, feedSource }),
            keepalive: true,
          })
        )
        .catch(() => {});
    },
    [anonymousId, getOptionalAuthHeaders, trackAnalyticsEvent]
  );

  const handleMoreLikeThis = useCallback(
    (card: PublicDebateFeedCard) => {
      triggerHapticLight();
      void trackAnalyticsEvent('more_like_this', {
        cardId: card.id,
        meta: { category: card.category },
      });
      showToast(`Lebih banyak topik ${getCategoryShortLabel(card.category)} di Untukmu`);
      void (async () => {
        try {
          const headers = await getOptionalAuthHeaders();
          const res = await fetch('/api/public/reader/interests/signal', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', ...headers },
            body: JSON.stringify({
              signal: 'more_like_this',
              category: card.category,
              cardId: card.id,
            }),
          });
          if (res.ok) {
            void fetchReaderInterests();
          }
        } catch {
          // non-blocking
        }
      })();
    },
    [fetchReaderInterests, getOptionalAuthHeaders, showToast, trackAnalyticsEvent]
  );

  const handleLessOfThis = useCallback(
    (card: PublicDebateFeedCard) => {
      triggerHapticLight();
      void trackAnalyticsEvent('less_of_this', {
        cardId: card.id,
        meta: { category: card.category },
      });
      showToast(`Topik ${getCategoryShortLabel(card.category)} akan dikurangi di Untukmu`);
      void (async () => {
        try {
          const headers = await getOptionalAuthHeaders();
          const res = await fetch('/api/public/reader/interests/signal', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', ...headers },
            body: JSON.stringify({
              signal: 'less_of_this',
              category: card.category,
              cardId: card.id,
            }),
          });
          if (res.ok) {
            void fetchReaderInterests();
          }
        } catch {
          // non-blocking
        }
      })();
    },
    [fetchReaderInterests, getOptionalAuthHeaders, showToast, trackAnalyticsEvent]
  );

  const handleFastSkip = useCallback(
    (cardId: string, category: string) => {
      void getOptionalAuthHeaders()
        .then((headers) =>
          fetch('/api/public/reader/interests/signal', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', ...headers },
            body: JSON.stringify({
              signal: 'fast_skip',
              category,
              cardId,
            }),
            keepalive: true,
          })
        )
        .catch(() => {});
    },
    [getOptionalAuthHeaders]
  );

  const handleUpdateSelectedTopicsSynced = useCallback(
    (topics: string[]) => {
      setPersonalization((p) => ({ ...p, selectedTopicIds: topics }));
      void (async () => {
        try {
          const headers = await getOptionalAuthHeaders();
          const res = await fetch('/api/public/reader/interests/signal', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', ...headers },
            body: JSON.stringify({ action: 'onboarding_topics', topics }),
          });
          if (res.ok) {
            setNeedsInterestOnboarding(false);
            void fetchReaderInterests();
            if (activeHomeChipSlug === 'untukmu') {
              void fetchFeed('untukmu');
            }
          }
        } catch {
          // offline
        }
      })();
    },
    [activeHomeChipSlug, fetchFeed, fetchReaderInterests, getOptionalAuthHeaders]
  );

  const handleSaveOnboardingTopics = useCallback(async () => {
    if (onboardingSelectedTopics.length === 0 || onboardingSaving) return;
    setOnboardingSaving(true);
    try {
      const headers = await getOptionalAuthHeaders();
      const res = await fetch('/api/public/reader/interests/signal', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...headers },
        body: JSON.stringify({
          action: 'onboarding_topics',
          topics: onboardingSelectedTopics,
        }),
      });
      if (res.ok) {
        setPersonalization((p) => ({ ...p, selectedTopicIds: onboardingSelectedTopics }));
        setNeedsInterestOnboarding(false);
        triggerHapticSuccess();
        showToast('Minat topik tersimpan! Feed Untukmu sudah disesuaikan.');
        void fetchReaderInterests();
        void fetchFeed('untukmu');
      }
    } finally {
      setOnboardingSaving(false);
    }
  }, [
    fetchFeed,
    fetchReaderInterests,
    getOptionalAuthHeaders,
    onboardingSaving,
    onboardingSelectedTopics,
    showToast,
  ]);

  const handleDismissOnboarding = useCallback(async () => {
    setNeedsInterestOnboarding(false);
    try {
      const headers = await getOptionalAuthHeaders();
      await fetch('/api/public/reader/interests/signal', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...headers },
        body: JSON.stringify({ action: 'dismiss_onboarding' }),
      });
    } catch {
      // ignore
    }
  }, [getOptionalAuthHeaders]);

  const handleRemoveLearnedCategory = useCallback(
    async (category: string) => {
      try {
        const headers = await getOptionalAuthHeaders();
        const res = await fetch(
          `/api/public/reader/interests/learned/${encodeURIComponent(category)}`,
          { method: 'DELETE', headers }
        );
        const data = (await res.json().catch(() => ({}))) as {
          ok?: boolean;
          learnedCategories?: Array<{ category: string; score: number }>;
        };
        if (res.ok && data.ok) {
          setLearnedCategories(data.learnedCategories || []);
          showToast(`Minat "${getCategoryShortLabel(category)}" dihapus.`);
          if (activeHomeChipSlug === 'untukmu') void fetchFeed('untukmu');
        }
      } catch {
        showToast('Gagal menghapus minat topik.');
      }
    },
    [activeHomeChipSlug, fetchFeed, getOptionalAuthHeaders, showToast]
  );

  const handleResetAllLearnedCategories = useCallback(async () => {
    try {
      const headers = await getOptionalAuthHeaders();
      const res = await fetch('/api/public/reader/interests/learned/__ALL__', {
        method: 'DELETE',
        headers,
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        learnedCategories?: Array<{ category: string; score: number }>;
      };
      if (res.ok && data.ok) {
        setLearnedCategories(data.learnedCategories || []);
        showToast('Semua minat otomatis berhasil direset.');
        if (activeHomeChipSlug === 'untukmu') void fetchFeed('untukmu');
      }
    } catch {
      showToast('Gagal mereset minat otomatis.');
    }
  }, [activeHomeChipSlug, fetchFeed, getOptionalAuthHeaders, showToast]);

  const handleSlideViewed = useCallback(
    (cardId: string, slideNumber: number, totalSlides: number) => {
      if (slideNumber > 1 && activeAutoAdvanceRef.current?.sourceCardId === cardId) {
        cancelAutoAdvance('carousel_swipe');
      }
      void trackAnalyticsEvent('carousel_slide_viewed', { cardId, slideNumber });
      if (totalSlides > 1 && slideNumber === totalSlides) {
        setPersonalization((prev) => {
          const todayKey = getLocalDateKey(); // WIB (UTC+7)
          const alreadyRead = prev.readIds.includes(cardId);
          const alreadyCompleted = prev.completedReadIds.includes(cardId);
          const existingToday = prev.todayReadDate === todayKey ? prev.todayReadIds : [];
          const nextTodayIds = existingToday.includes(cardId)
            ? existingToday
            : [...existingToday, cardId];
          const nextReadIds = alreadyRead ? prev.readIds : [cardId, ...prev.readIds];
          const nextCompletedIds = alreadyCompleted
            ? prev.completedReadIds
            : [cardId, ...prev.completedReadIds];
          return {
            ...prev,
            readIds: nextReadIds,
            completedReadIds: nextCompletedIds,
            todayReadDate: todayKey,
            todayReadIds: nextTodayIds,
            dailyCardCompleteDate: todayKey,
            dailyCompletedCardIds: nextTodayIds,
            dailyCardCompleteCount: Math.max(
              prev.dailyCardCompleteDate === todayKey ? (prev.dailyCardCompleteCount ?? 0) : 0,
              nextTodayIds.length
            ),
          };
        });

        // Server-authoritative card completion (+5 max 5/day, 1x/card) + daily streak (+10 once/day)
        if (!completedCardSentRef.current.has(cardId)) {
          completedCardSentRef.current.add(cardId);
          void (async () => {
            try {
              const headers = await getOptionalAuthHeaders();
              const res = await fetch('/api/public/points/card-complete', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', ...headers },
                body: JSON.stringify({ anonymousId, cardId }),
              });
              if (!res.ok) return;
              const data = (await res.json()) as {
                ok?: boolean;
                cardPointsAwarded?: number;
                streakPointsAwarded?: number;
                totalAwarded?: number;
                leveledUpTo?: MembershipLevelId | null;
                profile?: Parameters<typeof applyServerReaderProfile>[0];
              };
              if (data.profile) {
                applyServerReaderProfile(data.profile);
              }
              if ((data.totalAwarded ?? 0) > 0) {
                triggerHapticSuccess();
                triggerPointsGain(data.totalAwarded ?? 0);
                if ((data.streakPointsAwarded ?? 0) > 0 && (data.cardPointsAwarded ?? 0) > 0) {
                  showToast(
                    `+${data.cardPointsAwarded} poin kartu tuntas · +${data.streakPointsAwarded} poin streak harian!`
                  );
                } else if ((data.cardPointsAwarded ?? 0) > 0) {
                  showToast(`+${data.cardPointsAwarded} poin dari menuntaskan kartu!`);
                } else if ((data.streakPointsAwarded ?? 0) > 0) {
                  showToast(`+${data.streakPointsAwarded} poin streak harian!`);
                }
                void fetchMembershipPerks();
              }
              if (data.leveledUpTo) {
                showLevelUpOncePerSession(data.leveledUpTo);
              }
            } catch {
              // offline
            }
          })();
        }
      }
    },
    [
      anonymousId,
      applyServerReaderProfile,
      fetchMembershipPerks,
      getOptionalAuthHeaders,
      showToast,
      trackAnalyticsEvent,
      triggerPointsGain,
    ]
  );

  const handleResultViewed = useCallback(
    (cardId: string) => {
      void trackAnalyticsEvent('result_viewed', { cardId });
      if (!resultsViewedCardIdsRef.current.has(cardId)) {
        resultsViewedCardIdsRef.current.add(cardId);
        void trackAnalyticsEvent('results_seen', { cardId });
        setPersonalization((prev) => ({
          ...prev,
          resultsSeenCount: (prev.resultsSeenCount ?? 0) + 1,
        }));
      }
    },
    [trackAnalyticsEvent]
  );

  const handleFollowUpShown = useCallback(
    (cardId: string) => {
      void trackAnalyticsEvent('followup_shown', { cardId });
    },
    [trackAnalyticsEvent]
  );

  const handleOpenShare = useCallback(
    (card: PublicDebateFeedCard) => {
      cancelAutoAdvance('share');
      void trackAnalyticsEvent('share_opened', { cardId: card.id });
      void trackAnalyticsEvent('share_tap', { cardId: card.id, meta: { surface: activeTab } });
      setSharingCard(card);
    },
    [activeTab, cancelAutoAdvance, trackAnalyticsEvent]
  );

  const handleToggleSave = useCallback(
    (cardId: string) => {
      cancelAutoAdvance('save');
      const wasSaved = personalization.savedIds.includes(cardId);
      setPersonalization((prev) => ({
        ...prev,
        savedIds: wasSaved
          ? prev.savedIds.filter((id) => id !== cardId)
          : [cardId, ...prev.savedIds],
      }));
      fetch(`/api/public/poll-cards/${encodeURIComponent(cardId)}/event`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ event: wasSaved ? 'unsave' : 'save', anonymousId }),
        keepalive: true,
      }).catch(() => {});
      // C6: Save shows "Disimpan" toast; unsave is silent
      if (!wasSaved) {
        showToast('Disimpan');
      }
    },
    [anonymousId, cancelAutoAdvance, personalization.savedIds, showToast]
  );

  const handleCardShared = useCallback(
    (card: PublicDebateFeedCard) => {
      fetch(`/api/public/poll-cards/${encodeURIComponent(card.id)}/event`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ event: 'share', anonymousId }),
        keepalive: true,
      }).catch(() => {});
      showToast('Kartu polling siap dibagikan!');
    },
    [anonymousId, showToast]
  );

  // Bagian 5 (P0): Kartu Kenalan only appears when user has voted >= 5 AND seen >= 3 results,
  // max 1x per 3 days, inserted right after the newly voted card, and never back-to-back with another prompt
  const activeKenalanMode = useMemo<KenalanStepMode | null>(() => {
    if (kenalanDismissedInSession) return null;
    if (welcomeSheetOpen || suggestModalOpen) return null;
    if (!lastVotedCardId) return null;
    const totalUserVotes = Math.max(
      Object.keys(personalization.votedPolls ?? {}).length,
      personalization.serverVoteCount ?? 0
    );
    if (totalUserVotes < KENALAN_MIN_VOTES_TRIGGER) return null;
    if ((personalization.resultsSeenCount ?? 0) < 3) return null;

    // Under-18 rule: NEVER ask follow-up demographic questions!
    if (personalization.ageRange === 'Di bawah 18') return null;

    // 3-day cooldown between Kenalan cards (consent -> age allowed immediately once accepted)
    const lastPrompt = personalization.kenalanLastPromptAt ?? 0;
    const cooldownActive = lastPrompt > 0 && Date.now() - lastPrompt < KENALAN_COOLDOWN_MS;

    if (!personalization.kenalanConsentAccepted) {
      if (cooldownActive) return null;
      return 'consent';
    }
    if (!personalization.ageRange) {
      return 'age';
    }
    if (cooldownActive) return null;
    if (!personalization.province) return 'province';
    if (!personalization.profession) return 'profession';
    if (!personalization.gender) return 'gender';
    return null;
  }, [kenalanDismissedInSession, lastVotedCardId, personalization, suggestModalOpen, welcomeSheetOpen]);

  useEffect(() => {
    if (!activeKenalanMode || !lastVotedCardId) return;
    const key = `${activeKenalanMode}:${lastVotedCardId}`;
    if (kenalanShownKeyRef.current === key) return;
    kenalanShownKeyRef.current = key;
    void trackAnalyticsEvent('kenalan_shown', {
      cardId: lastVotedCardId,
      meta: { mode: activeKenalanMode },
    });
  }, [activeKenalanMode, lastVotedCardId, trackAnalyticsEvent]);

  const handleKenalanConsent = useCallback(
    async (accepted: boolean) => {
      const headers = await getOptionalAuthHeaders();
      await fetch('/api/public/reader/consent', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...headers },
        body: JSON.stringify({
          anonymousId,
          accepted,
          consentVersion: KENALAN_CONSENT_VERSION,
        }),
      }).catch(() => {});

      const nowIso = new Date().toISOString();
      setPersonalization((prev) => ({
        ...prev,
        kenalanConsentAccepted: accepted,
        kenalanLastPromptAt: accepted ? 0 : Date.now(), // If accepted, show step 1 (age) right away
        consentLog: accepted
          ? [
              {
                consentedAt: nowIso,
                consentVersion: KENALAN_CONSENT_VERSION,
                consentText: KENALAN_CONSENT_TEXT,
              },
              ...prev.consentLog,
            ]
          : prev.consentLog,
      }));
      if (!accepted) {
        setKenalanDismissedInSession(true);
        void trackAnalyticsEvent('kenalan_dismissed', {
          cardId: lastVotedCardId ?? undefined,
          meta: { mode: 'consent', reason: 'declined' },
        });
      }
    },
    [anonymousId, getOptionalAuthHeaders, lastVotedCardId, trackAnalyticsEvent]
  );

  const handleKenalanFieldAnswer = useCallback(
    async (
      field: 'age' | 'province' | 'profession' | 'gender',
      value: string | null
    ): Promise<{ pointsAwarded: number }> => {
      const headers = await getOptionalAuthHeaders();
      const res = await fetch('/api/public/reader/kenalan-field', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...headers },
        body: JSON.stringify({ anonymousId, field, value }),
      });
      const data = res.ok
        ? ((await res.json()) as {
            pointsAwarded?: number;
            leveledUpTo?: MembershipLevelId | null;
            profile?: Parameters<typeof applyServerReaderProfile>[0];
          })
        : {};
      const awarded = data.pointsAwarded ?? 0;

      if (data.profile) {
        applyServerReaderProfile(data.profile);
      }
      setPersonalization((prev) => {
        const next: UserPersonalizationState = {
          ...prev,
          kenalanLastPromptAt: Date.now(),
        };
        if (field === 'age') {
          next.ageRange = (value as AgeRangeOption | null) ?? null;
          if (value === 'Di bawah 18') {
            next.province = null;
            next.profession = null;
            next.gender = null;
          }
        } else if (field === 'province') {
          next.province = value;
        } else if (field === 'profession') {
          next.profession = (value as ProfessionOption | null) ?? null;
        } else if (field === 'gender') {
          next.gender = value;
        }
        return next;
      });
      if (awarded > 0) {
        triggerHapticSuccess();
        triggerPointsGain(awarded);
        showToast(`Terima kasih! +${awarded} poin`);
        void fetchMembershipPerks();
      }
      if (data.leveledUpTo) {
        showLevelUpOncePerSession(data.leveledUpTo);
      }
      return { pointsAwarded: awarded };
    },
    [
      anonymousId,
      applyServerReaderProfile,
      fetchMembershipPerks,
      getOptionalAuthHeaders,
      showToast,
      triggerPointsGain,
    ]
  );

  // Server-authoritative Point Shop redeem & equip
  const handleRedeemShopItem = useCallback(
    async (itemType: 'shield' | 'badge' | 'accessory' | 'theme', itemId: string) => {
      setShopBusyItemId(itemId);
      try {
        const headers = await getOptionalAuthHeaders();
        const res = await fetch('/api/public/shop/redeem', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...headers },
          body: JSON.stringify({ anonymousId, itemType, itemId }),
        });
        const data = (await res.json().catch(() => ({}))) as {
          ok?: boolean;
          error?: string;
          itemName?: string;
          profile?: Parameters<typeof applyServerReaderProfile>[0];
        };
        if (!res.ok || !data.ok) {
          showToast(data.error || 'Gagal menukar poin.');
          return;
        }
        if (data.profile) applyServerReaderProfile(data.profile);
        triggerHapticSuccess();
        showToast(`${data.itemName || 'Item'} berhasil ditukar! Levelmu tetap aman.`);
      } catch {
        showToast('Gagal menukar poin. Periksa koneksi.');
      } finally {
        setShopBusyItemId(null);
      }
    },
    [anonymousId, applyServerReaderProfile, getOptionalAuthHeaders, showToast]
  );

  const handleEquipShopItem = useCallback(
    async (itemType: 'badge' | 'accessory' | 'theme', itemId: string | null) => {
      setShopBusyItemId(itemId || itemType);
      try {
        const headers = await getOptionalAuthHeaders();
        const res = await fetch('/api/public/shop/equip', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...headers },
          body: JSON.stringify({ anonymousId, itemType, itemId }),
        });
        const data = (await res.json().catch(() => ({}))) as {
          ok?: boolean;
          error?: string;
          profile?: Parameters<typeof applyServerReaderProfile>[0];
        };
        if (!res.ok || !data.ok) {
          showToast(data.error || 'Gagal memperbarui item.');
          return;
        }
        if (data.profile) applyServerReaderProfile(data.profile);
        triggerHapticLight();
      } finally {
        setShopBusyItemId(null);
      }
    },
    [anonymousId, applyServerReaderProfile, getOptionalAuthHeaders, showToast]
  );

  // Open user poll suggestion modal (login-gated with friendly redirect to Profil)
  const handleOpenSuggestModal = useCallback(
    (prefillQuestion = '') => {
      if (!activeUser) {
        showToast('Masuk untuk mengirim usulan');
        setActiveTab('profil');
        return;
      }
      setSuggestModalPrefill(prefillQuestion);
      setSuggestModalOpen(true);
    },
    [activeUser, setActiveTab, showToast]
  );

  // User Poll Suggestion submission (all logged-in users; max 3/week; Juru Debat+ gets priority queue)
  const handleSubmitTopicSuggestion = useCallback(
    async (payload: {
      title: string;
      options: string[];
      category?: string;
      reason: string;
    }): Promise<SubmitSuggestionResponse> => {
      if (!activeUser) {
        showToast('Masuk untuk mengirim usulan');
        setSuggestModalOpen(false);
        setActiveTab('profil');
        return { ok: false, requireLogin: true, error: 'Masuk untuk mengirim usulan' };
      }
      try {
        const headers = await getOptionalAuthHeaders();
        const res = await fetch('/api/public/suggestions', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...headers },
          body: JSON.stringify({
            nickname:
              commentNickname ||
              (personalization.accountDisplayName || '').trim().split(/\s+/)[0] ||
              undefined,
            title: payload.title,
            options: payload.options,
            category: payload.category,
            reason: payload.reason,
          }),
        });
        const data = (await res.json().catch(() => ({}))) as SubmitSuggestionResponse;
        if (res.status === 401 || data.requireLogin) {
          showToast('Masuk untuk mengirim usulan');
          setSuggestModalOpen(false);
          setActiveTab('profil');
          return {
            ok: false,
            requireLogin: true,
            error: data.error || 'Masuk untuk mengirim usulan',
          };
        }
        if (!res.ok || !data.ok) {
          return {
            ok: false,
            error: data.error || 'Gagal mengirim usulan polling.',
            rejected: data.rejected,
            duplicate: data.duplicate,
          };
        }
        triggerHapticSuccess();
        showToast('Usulan pollingmu terkirim ke redaksi!');
        void fetchMembershipPerks();
        return { ok: true, remainingThisWeek: data.remainingThisWeek };
      } catch {
        return { ok: false, error: 'Gagal mengirim usulan. Periksa koneksi.' };
      }
    },
    [
      activeUser,
      commentNickname,
      fetchMembershipPerks,
      getOptionalAuthHeaders,
      personalization.accountDisplayName,
      setActiveTab,
      showToast,
    ]
  );

  // Suara Kurioz: Vote 1 of 3 Poll Hari Ini candidates
  const handleVoteWeeklyCandidate = useCallback(
    async (candidateId: string) => {
      try {
        const headers = await getOptionalAuthHeaders();
        const res = await fetch('/api/public/membership/weekly-poll-vote', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...headers },
          body: JSON.stringify({ anonymousId, candidateId }),
        });
        const data = (await res.json().catch(() => ({}))) as {
          ok?: boolean;
          error?: string;
        };
        if (!res.ok || !data.ok) {
          showToast(data.error || 'Gagal mencatat pilihan kandidat.');
          return;
        }
        triggerHapticSuccess();
        showToast('Pilihan kandidat Poll Hari Ini minggu depan tersimpan!');
        void fetchMembershipPerks();
      } catch {
        showToast('Gagal menyimpan pilihan kandidat.');
      }
    },
    [anonymousId, fetchMembershipPerks, getOptionalAuthHeaders, showToast]
  );

  // Suara Kurioz: Panel Kurioz opt-in / opt-out
  const handleTogglePanelOptIn = useCallback(
    async (optIn: boolean) => {
      try {
        const headers = await getOptionalAuthHeaders();
        const res = await fetch('/api/public/membership/panel-opt-in', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...headers },
          body: JSON.stringify({ anonymousId, optIn }),
        });
        const data = (await res.json().catch(() => ({}))) as {
          ok?: boolean;
          error?: string;
          profile?: Parameters<typeof applyServerReaderProfile>[0];
        };
        if (!res.ok || !data.ok) {
          showToast(data.error || 'Gagal memperbarui status Panel Kurioz.');
          return;
        }
        if (data.profile) applyServerReaderProfile(data.profile);
        showToast(
          optIn
            ? 'Terima kasih! Kamu resmi bergabung di Panel Kurioz.'
            : 'Keikutsertaan Panel Kurioz telah dibatalkan.'
        );
      } catch {
        showToast('Gagal memperbarui status Panel Kurioz.');
      }
    },
    [anonymousId, applyServerReaderProfile, getOptionalAuthHeaders, showToast]
  );

  const handleMarkPublishedNotificationsRead = useCallback(async () => {
    setNotifBannerDismissed(true);
    try {
      const headers = await getOptionalAuthHeaders();
      await fetch('/api/public/membership/notifications/read', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...headers },
        body: JSON.stringify({ anonymousId }),
      });
      setMembershipPerks((prev) =>
        prev
          ? {
              ...prev,
              notifications: prev.notifications.map((n) => ({ ...n, read: true })),
            }
          : prev
      );
    } catch {
      // ignore
    }
  }, [anonymousId, getOptionalAuthHeaders]);

  const handleOpenCardBySlug = useCallback(
    (slug: string) => {
      setActiveInfoPage(null);
      setHighlightedSlug(slug);
      setActiveTab('beranda');
      if (window.location.pathname !== `/poll/${slug}`) {
        window.history.pushState({}, '', `/poll/${slug}`);
      }
    },
    [setActiveTab]
  );

  const handleOpenStoryFromLagiRamai = useCallback((slug: string) => {
    tabScrollRef.current.lagi_ramai = window.scrollY;
    setHighlightedSlug(slug);
    setReturnedFromLagiRamai(true);
    setActiveTabState('beranda');
    if (window.location.pathname !== `/poll/${slug}`) {
      window.history.pushState({}, '', `/poll/${slug}`);
    }
    window.requestAnimationFrame(() => {
      if (berandaScrollRef.current) {
        berandaScrollRef.current.scrollTo({ top: 0, behavior: 'auto' });
      } else {
        window.scrollTo({ top: 0, behavior: 'auto' });
      }
    });
  }, []);

  const handleReturnToLagiRamai = useCallback(() => {
    setReturnedFromLagiRamai(false);
    setHighlightedSlug(null);
    setActiveTabState('lagi_ramai');
    if (window.location.pathname !== '/trending') {
      window.history.pushState({}, '', '/trending');
    }
    const savedY = tabScrollRef.current.lagi_ramai ?? 0;
    window.requestAnimationFrame(() => {
      window.scrollTo({ top: savedY, behavior: 'auto' });
    });
  }, []);

  const handleDownloadMyData = useCallback(async () => {
    try {
      const headers = await getOptionalAuthHeaders();
      const res = await fetch('/api/public/reader/export', { headers });
      if (!res.ok) throw new Error('Gagal mengunduh data.');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'kurioz-data-saya.json';
      a.click();
      URL.revokeObjectURL(url);
      showToast('File data pribadimu berhasil diunduh.');
    } catch {
      showToast('Gagal mengunduh data.');
    }
  }, [getOptionalAuthHeaders, showToast]);

  const handleDeleteAllMyData = useCallback(async () => {
    const headers = await getOptionalAuthHeaders();
    await fetch('/api/public/reader/data', {
      method: 'DELETE',
      headers,
    }).catch(() => {});
    await clearAnonymousIdEverywhere();
    localStorage.removeItem(STORAGE_KEY);
    setPersonalization(createInitialPersonalization());
    setKenalanDismissedInSession(false);
    const freshIdentity = await ensureDeviceIdentitySynced(true).catch(() => ({
      anonymousId: '',
      deviceSecret: '',
      shareCode: '',
    }));
    setDeviceIdentity(freshIdentity);
    showToast('Semua datamu telah dihapus secara permanen.');
    void fetchFeed();
  }, [fetchFeed, getOptionalAuthHeaders, showToast]);

  const homeCategoryChips = useMemo(
    () => buildHomeCategoryChips(categories),
    [categories]
  );

  // Beranda feed (personalized "Untukmu", "Populer", or filtered /kategori/{slug})
  // Never shows already-voted polls unless voted during this active session (to keep result/auto-advance visible)
  // or explicitly opened via /poll/{slug} deep link.
  const visibleFeedCards = useMemo(() => {
    const votedLocal = personalization.votedPolls || {};
    const highlightLower = highlightedSlug ? highlightedSlug.toLowerCase() : null;
    let list = cards.filter((c) => {
      const isHighlightedMatch =
        Boolean(highlightLower) &&
        (c.slug.toLowerCase() === highlightLower || c.id.toLowerCase() === highlightLower);
      if (isHighlightedMatch) return true;
      if (sessionVotedIds.includes(c.id)) return true;
      return !votedLocal[c.id] && !c.voteSummary.userChoice;
    });
    if (highlightedSlug) {
      const target =
        (highlightedCard &&
        (highlightedCard.slug.toLowerCase() === highlightedSlug.toLowerCase() ||
          highlightedCard.id.toLowerCase() === highlightedSlug.toLowerCase())
          ? highlightedCard
          : null) ||
        list.find(
          (c) =>
            c.slug.toLowerCase() === highlightedSlug.toLowerCase() ||
            c.id.toLowerCase() === highlightedSlug.toLowerCase()
        ) ||
        catalogCards.find(
          (c) =>
            c.slug.toLowerCase() === highlightedSlug.toLowerCase() ||
            c.id.toLowerCase() === highlightedSlug.toLowerCase()
        );
      if (target) {
        list = [target, ...list.filter((c) => c.id !== target.id)];
      }
    }
    return list;
  }, [cards, catalogCards, highlightedCard, highlightedSlug, personalization.votedPolls, sessionVotedIds]);

  const allKnownCards = catalogCards.length > 0 ? catalogCards : cards;

  const savedCards = useMemo(
    () => allKnownCards.filter((c) => personalization.savedIds.includes(c.id)),
    [allKnownCards, personalization.savedIds]
  );

  const effectiveStreak = getEffectiveStreak(
    personalization.streak,
    personalization.streakShields
  );

  const userVotedMap = useMemo(() => {
    const map: Record<string, string> = { ...(personalization.votedPolls || {}) };
    for (const c of cards) {
      if (c.voteSummary.userChoice) {
        map[c.id] = c.voteSummary.userChoice;
      }
    }
    return map;
  }, [cards, personalization.votedPolls]);

  visibleFeedCardsRef.current = visibleFeedCards;
  userVotedMapRef.current = userVotedMap;

  const desktopNavItems: Array<{ id: BottomTab; label: string; icon: typeof Home }> = [
    { id: 'beranda', label: 'Beranda', icon: Home },
    { id: 'jelajah', label: 'Jelajah', icon: Compass },
    { id: 'lagi_ramai', label: 'Trending', icon: TrendingUp },
    { id: 'tersimpan', label: 'Tersimpan', icon: Bookmark },
    { id: 'profil', label: 'Profil', icon: User },
  ];

  const mobileNavItems: Array<{ id: BottomTab; label: string; icon: typeof Home }> = [
    { id: 'beranda', label: 'Beranda', icon: Home },
    { id: 'jelajah', label: 'Jelajah', icon: Compass },
    { id: 'lagi_ramai', label: 'Trending', icon: TrendingUp },
    { id: 'profil', label: 'Profil', icon: User },
  ];

  const totalUserVotesCount = Object.keys(userVotedMap).length;

  // Contextual hint 1 (once): if first vote isn't done after 6s on Beranda, show tooltip above options
  useEffect(() => {
    if (
      activeTab !== 'beranda' ||
      feedLoading ||
      visibleFeedCards.length === 0 ||
      welcomeSheetOpen ||
      totalUserVotesCount > 0
    ) {
      if (totalUserVotesCount > 0 && voteOptionTooltipVisible) {
        setVoteOptionTooltipVisible(false);
      }
      return;
    }
    let alreadySeen = false;
    try {
      alreadySeen = window.localStorage.getItem('kurioz_hint_vote_idle_v1') === '1';
    } catch {
      // ignore
    }
    if (alreadySeen) return;

    const firstCardId = visibleFeedCards[0]?.id;
    const timer = window.setTimeout(() => {
      try {
        window.localStorage.setItem('kurioz_hint_vote_idle_v1', '1');
      } catch {
        // ignore
      }
      setVoteOptionTooltipVisible(true);
      void trackAnalyticsEvent('hint_shown', {
        cardId: firstCardId,
        meta: { kind: 'vote_options_idle_6s' },
      });
    }, 6000);

    return () => window.clearTimeout(timer);
  }, [
    activeTab,
    feedLoading,
    totalUserVotesCount,
    trackAnalyticsEvent,
    visibleFeedCards,
    voteOptionTooltipVisible,
    welcomeSheetOpen,
  ]);

  // Contextual hint 3 (once): inline compact "Pilih 3 topik favoritmu" card inserted after the 3rd voted card (never at top of feed)
  const topicPickerAnchorCardId = thirdVoteAnchorCardId || lastVotedCardId;
  const showThirdVoteTopicPicker =
    needsInterestOnboarding &&
    totalUserVotesCount >= 3 &&
    Boolean(topicPickerAnchorCardId) &&
    activeHomeChipSlug === 'untukmu' &&
    !feedLoading;

  useEffect(() => {
    if (!showThirdVoteTopicPicker || pickTopicsHintLoggedRef.current) return;
    let alreadyLogged = false;
    try {
      alreadyLogged = window.localStorage.getItem('kurioz_hint_pick_topics_v1') === '1';
    } catch {
      // ignore
    }
    pickTopicsHintLoggedRef.current = true;
    if (!alreadyLogged) {
      try {
        window.localStorage.setItem('kurioz_hint_pick_topics_v1', '1');
      } catch {
        // ignore
      }
      void trackAnalyticsEvent('hint_shown', { meta: { kind: 'pick_3_topics' } });
    }
  }, [showThirdVoteTopicPicker, trackAnalyticsEvent]);

  const isInfoTextPage = Boolean(activeInfoPage && activeInfoPage !== 'cara-kerja');
  const isBerandaFullScreen = activeTab === 'beranda' && !isInfoTextPage && !isNotFoundRoute;
  const showShareInlineFooter =
    arrivedFromShareLink && totalUserVotesCount === 0 && !activeInfoPage && !isNotFoundRoute;
  const desktopSidePopularPolls = useMemo(
    () =>
      [...allKnownCards]
        .sort((a, b) => (b.voteSummary.totalVotes || 0) - (a.voteSummary.totalVotes || 0))
        .slice(0, 3),
    [allKnownCards]
  );

  return (
    <MotionConfig reducedMotion="user">
      <div
        className={`${
          isBerandaFullScreen ? 'h-[100dvh] overflow-hidden' : 'min-h-screen'
        } bg-[#FAF8FF] dark:bg-[#120D1B] text-[#16131F] dark:text-[#F8F7FB] transition-colors`}
      >
        <OfflineIndicator />

        {/* Desktop 3-Column Shell (Left Nav + Centered Main Column + Right Info Rail) */}
        <div
          className={`max-w-[1180px] mx-auto flex ${
            isBerandaFullScreen ? 'h-[100dvh] overflow-hidden' : 'min-h-screen'
          }`}
        >
          {/* Desktop Left Sidebar */}
          <aside className="hidden lg:flex flex-col w-60 xl:w-64 shrink-0 sticky top-0 h-[100dvh] p-5 justify-between border-r border-[#231535]/[0.08] dark:border-white/[0.08]">
            <div className="space-y-6">
              <button
                type="button"
                onClick={() => {
                  handleSelectHomeChip('untukmu');
                }}
                className="flex items-center gap-2.5 cursor-pointer text-left"
              >
                <BrandLogo height={30} variant={darkMode ? 'reverse' : 'primary'} />
              </button>

              <p className="text-xs font-semibold text-[#595270] dark:text-[#AFA8C7] leading-relaxed">
                Kurioz adalah tempat berbagi pendapat soal hal sehari-hari dan melihat pilihan orang lain, tanpa perlu daftar.
              </p>

              <nav className="space-y-1.5" aria-label="Navigasi utama">
                {desktopNavItems.map((item) => {
                  const Icon = item.icon;
                  const active = !isInfoTextPage && activeTab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      data-koleksi-profil-tab={item.id === 'profil' ? '1' : undefined}
                      onClick={() => setActiveTab(item.id)}
                      className={`w-full flex items-center gap-3 px-4 py-3 rounded-2xl text-sm font-bold transition-colors cursor-pointer min-h-[46px] ${
                        active
                          ? 'bg-[#7646E2] text-white dark:bg-[#8B5CF6] dark:text-white'
                          : 'text-[#4A4362] dark:text-[#C8C1DC] hover:bg-white/75 dark:hover:bg-white/[0.07]'
                      }`}
                    >
                      <span className="relative inline-flex">
                        <Icon className="w-5 h-5" />
                        {item.id === 'profil' && hasUnseenCard && !active && (
                          <span
                            data-testid="profil-tab-unseen-dot"
                            aria-label="Kartu baru di koleksi"
                            className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-[#6B4BF5] ring-2 ring-white dark:ring-[#191324]"
                          />
                        )}
                      </span>
                      <span>{item.label}</span>
                      {item.id === 'tersimpan' && savedCards.length > 0 && (
                        <span className="ml-auto text-xs tabular-nums opacity-80">
                          {savedCards.length}
                        </span>
                      )}
                    </button>
                  );
                })}
              </nav>
            </div>

            {/* Streak & Points Widget */}
            <div className="rounded-[20px] p-4 bg-white/90 dark:bg-[#1A1326] border border-[#231535]/[0.08] dark:border-white/10 space-y-3">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#181326] dark:text-[#FFC83B]">
                  <Star className="w-4 h-4 fill-[#FFC83B] text-[#E59E00]" />
                  <span>{personalization.points.toLocaleString('id-ID')} poin</span>
                </span>
                <span className="inline-flex items-center gap-1 text-xs font-bold text-[#7646E2] dark:text-[#C8B6FF]">
                  <Flame className="w-4 h-4" />
                  <span>{effectiveStreak} hari</span>
                </span>
              </div>
              <p className="text-[11px] leading-relaxed text-[#595270] dark:text-[#AFA8C7]">
                Vote menambah target harian dan streak. Poin didapat dari membaca konteks atau berbagi polling.
              </p>
              {!personalization.accountEmail && (
                <button
                  type="button"
                  disabled={authLoading}
                  onClick={() => void handleGoogleSignIn()}
                  className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-full bg-[#7646E2] text-white text-xs font-bold cursor-pointer min-h-[38px]"
                >
                  <LogIn className="w-3.5 h-3.5" />
                  <span>Masuk Google (+50 poin)</span>
                </button>
              )}
            </div>
          </aside>

          {/* Main Column */}
          <main
            className={
              isBerandaFullScreen
                ? 'flex-1 min-w-0 h-[100dvh] overflow-hidden flex flex-col lg:items-center lg:justify-center lg:py-3 lg:px-4'
                : 'flex-1 min-w-0 pb-[calc(94px+env(safe-area-inset-bottom))] lg:pb-12'
            }
          >
            {/* === TAB 1: BERANDA — FULL-SCREEN SCROLL-SNAP FEED (Desktop 9:16 Stage) === */}
            {isBerandaFullScreen ? (
              <div className="w-full h-full flex flex-col overflow-hidden lg:h-[min(calc(100dvh-24px),800px)] lg:max-w-[440px] lg:aspect-[9/16] lg:rounded-[30px] lg:bg-[#FAF8FF] lg:dark:bg-[#120D1B] lg:border lg:border-[#16131F]/[0.09] lg:dark:border-white/[0.12] lg:shadow-[0_24px_60px_rgba(22,19,31,0.14)]">
                {/* Fixed Header + Category Chip Bar (never hides on scroll so card height stays deterministic) */}
                <header className="shrink-0 z-30 pt-[env(safe-area-inset-top)] bg-[#FAF8FF]/95 dark:bg-[#120D1B]/95 backdrop-blur-sm border-b border-[#16131F]/[0.05] dark:border-white/[0.06]">
                  <div className="h-[44px] px-3 flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setHighlightedSlug(null);
                        setActiveTab('beranda');
                      }}
                      className="flex items-center gap-2 cursor-pointer lg:hidden"
                    >
                      <BrandLogo height={23} variant={darkMode ? 'reverse' : 'primary'} />
                    </button>

                    <div className="hidden lg:block">
                      <span className="font-display text-[15px] font-bold text-[#16131F] dark:text-[#F8F7FB]">
                        Opini Ringan Hari Ini
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5">
                      {savedCards.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setActiveTab('tersimpan')}
                          aria-label="Polling tersimpan"
                          className="kurioz-icon-btn lg:hidden w-8 h-8 rounded-full flex items-center justify-center border bg-white dark:bg-white/[0.08] text-[#2B2340] dark:text-[#DCD6EE] border-[#16131F]/10 dark:border-white/10 cursor-pointer"
                        >
                          <Bookmark className="w-3.5 h-3.5" />
                        </button>
                      )}
                      {(effectiveStreak > 0 || personalization.points > 0) && (
                        <button
                          type="button"
                          onClick={() => setActiveTab('profil')}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white dark:bg-white/[0.08] border border-[#16131F]/10 dark:border-white/10 text-xs font-bold tabular-nums cursor-pointer min-h-[32px]"
                          aria-label="Lihat streak dan poin"
                        >
                          <motion.span
                            key={`streak-flame-${effectiveStreak}`}
                            initial={{ scale: 0.8 }}
                            animate={{ scale: 1 }}
                            transition={SPRING_BOUNCE}
                            className="inline-flex"
                          >
                            <Flame className="w-3.5 h-3.5 text-[#F05A3C]" />
                          </motion.span>
                          <span className="inline-flex items-center overflow-hidden h-[16px]">
                            <AnimatePresence mode="popLayout" initial={false}>
                              <motion.span
                                key={effectiveStreak}
                                initial={{ y: 8, opacity: 0 }}
                                animate={{ y: 0, opacity: 1 }}
                                exit={{ y: -8, opacity: 0 }}
                                transition={{ duration: 0.16, ease: MOTION_EASE.out }}
                                className="inline-block"
                              >
                                {effectiveStreak} hari
                              </motion.span>
                            </AnimatePresence>
                          </span>
                          <span className="opacity-30">|</span>
                          <Star className="w-3.5 h-3.5 text-[#E59E00] fill-[#FFC83B]" />
                          <span>
                            <AnimatedHeaderPoints value={personalization.points} /> poin
                          </span>
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Fixed Horizontal Category Chip Bar (h=38px) */}
                  <div
                    data-home-chip-bar="true"
                    role="tablist"
                    aria-label="Kategori Beranda"
                    className="h-[38px] flex items-center gap-1.5 overflow-x-auto no-scrollbar px-3"
                  >
                    {homeCategoryChips.map((chip) => {
                      const isActive = activeHomeChipSlug === chip.slug;
                      return (
                        <button
                          key={chip.slug}
                          type="button"
                          role="tab"
                          aria-selected={isActive}
                          onClick={() => handleSelectHomeChip(chip.slug)}
                          className={`relative shrink-0 h-[30px] px-3 rounded-full text-[12.5px] font-bold transition-colors cursor-pointer whitespace-nowrap flex items-center ${
                            isActive
                              ? 'text-white'
                              : 'bg-white dark:bg-[#191324] text-[#4A4362] dark:text-[#CFC9E0] border border-[#16131F]/12 dark:border-white/12 hover:border-[#6B4BF5]/40'
                          }`}
                        >
                          {isActive && (
                            <motion.span
                              layoutId="home-category-active-pill"
                              transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                              aria-hidden="true"
                              className="absolute inset-0 rounded-full bg-[#6B4BF5]"
                            />
                          )}
                          <span className="relative z-10">{chip.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </header>

                {/* Optional Compact Top Strips (Notifications / Return from Trending / Share Landing) */}
                {!notifBannerDismissed &&
                  membershipPerks?.notifications?.some((n) => !n.read) &&
                  (() => {
                    const unread = membershipPerks.notifications.find((n) => !n.read)!;
                    const isAcceptedOnly = unread.kind === 'accepted';
                    return (
                      <div className="shrink-0 mx-3 mt-1.5 rounded-2xl bg-[#FFF7E0] dark:bg-amber-950/50 border border-amber-300/80 dark:border-amber-700/60 px-3 py-2 flex items-center justify-between gap-2">
                        <div className="min-w-0 text-[11.5px]">
                          <p className="font-bold text-[#1A1226] dark:text-[#FFF3CC] truncate">
                            {isAcceptedOnly
                              ? 'Usulan pollingmu diterima redaksi!'
                              : 'Usulan pollingmu sudah tayang! +50 poin'}
                          </p>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          {unread.cardSlug && !isAcceptedOnly && (
                            <button
                              type="button"
                              onClick={() => {
                                void handleMarkPublishedNotificationsRead();
                                handleOpenCardBySlug(unread.cardSlug);
                              }}
                              className="px-2.5 py-1 rounded-full bg-[#231535] dark:bg-[#FFC83B] text-white dark:text-[#1A1226] text-[11px] font-bold cursor-pointer"
                            >
                              Lihat
                            </button>
                          )}
                          <button
                            type="button"
                            aria-label="Tutup notifikasi"
                            onClick={() => void handleMarkPublishedNotificationsRead()}
                            className="w-6 h-6 rounded-full flex items-center justify-center text-[#5E4A16] dark:text-amber-200 hover:bg-black/5 cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })()}

                {returnedFromLagiRamai && (
                  <div className="shrink-0 px-3 pt-1.5">
                    <button
                      type="button"
                      onClick={() => handleReturnToLagiRamai()}
                      className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white dark:bg-[#191324] border border-[#16131F]/12 dark:border-white/12 text-[12px] font-bold text-[#6B4BF5] dark:text-[#C5B3FF] cursor-pointer min-h-[32px]"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                      <span>Kembali ke Trending</span>
                    </button>
                  </div>
                )}

                {arrivedFromShareLink && !returnedFromLagiRamai && (
                  <div className="shrink-0 mx-3 mt-1.5 rounded-2xl bg-white/95 dark:bg-[#191324] border border-[#6B4BF5]/20 dark:border-[#9D7BFF]/25 px-3 py-1 flex items-center justify-between gap-2 text-[12px]">
                    <div className="min-w-0 flex items-center gap-2">
                      <img
                        src="/assets/mascot/valo-melambai.webp"
                        alt=""
                        aria-hidden="true"
                        width={24}
                        height={24}
                        decoding="async"
                        referrerPolicy="no-referrer"
                        className="w-6 h-6 object-contain shrink-0 select-none pointer-events-none"
                      />
                      <p className="min-w-0 truncate font-medium text-[#2A233D] dark:text-[#DDD7EE]">
                        Kurioz: pilih jawabanmu, lihat pilihan orang lain.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleOpenWelcomeSheet('share_banner')}
                      className="shrink-0 min-h-[30px] px-1.5 inline-flex items-center font-bold text-[#6B4BF5] dark:text-[#C5B3FF] hover:underline cursor-pointer"
                    >
                      Apa ini?
                    </button>
                  </div>
                )}

                {/* Vertical Full-Screen Scroll-Snap Container (ends cleanly above floating bottom pill nav) */}
                <div
                  ref={berandaScrollRef}
                  data-testid="beranda-snap-feed"
                  className={`flex-1 min-h-0 overflow-y-auto snap-y snap-mandatory overscroll-y-contain no-scrollbar ${
                    showShareInlineFooter
                      ? ''
                      : 'mb-[calc(76px+env(safe-area-inset-bottom))] lg:mb-0'
                  }`}
                >
                  {feedLoading || (Boolean(highlightedSlug) && highlightedLoading && !highlightedCard) ? (
                    <div className="h-full w-full shrink-0 snap-start snap-always flex items-center justify-center px-3">
                      <div className="w-full">
                        <FeedSkeleton />
                      </div>
                    </div>
                  ) : highlightedSlug && highlightedNotFound ? (
                    <div className="h-full w-full shrink-0 snap-start snap-always flex items-center justify-center px-4">
                      <div className="w-full rounded-[26px] bg-white dark:bg-[#191324] p-7 text-center space-y-3.5 border border-[#16131F]/10 dark:border-white/10">
                        <img
                          src="/assets/mascot/valo-berpikir.webp"
                          alt=""
                          width={76}
                          height={76}
                          className="w-[76px] h-[76px] object-contain mx-auto pointer-events-none select-none"
                        />
                        <h1 className="font-display text-lg font-bold text-[#16131F] dark:text-white">
                          Polling tidak ditemukan
                        </h1>
                        <p className="text-xs text-[#6B6679] dark:text-[#AFA8C7] max-w-xs mx-auto leading-relaxed">
                          Tautan polling ini tidak tersedia atau sudah dihapus. Kamu tetap bisa menjawab polling lain di Beranda.
                        </p>
                        <button
                          type="button"
                          onClick={() => {
                            setHighlightedSlug(null);
                            setHighlightedCard(null);
                            setHighlightedNotFound(false);
                            if (window.location.pathname !== '/') {
                              window.history.pushState({}, '', '/');
                            }
                          }}
                          className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-full bg-[#6B4BF5] text-white text-xs font-bold cursor-pointer min-h-[44px]"
                        >
                          <span>Kembali ke Beranda</span>
                        </button>
                      </div>
                    </div>
                  ) : feedError ? (
                    <div className="h-full w-full shrink-0 snap-start snap-always flex items-center justify-center px-4">
                      <div className="w-full rounded-[26px] bg-white dark:bg-[#191324] p-6 text-center space-y-3 border border-[#16131F]/10 dark:border-white/10 shadow-sm">
                        <img
                          src="/assets/mascot/valo-berpikir.webp"
                          alt=""
                          width={76}
                          height={76}
                          className="w-[76px] h-[76px] object-contain mx-auto pointer-events-none select-none"
                        />
                        <p className="text-sm font-semibold">{feedError}</p>
                        <button
                          type="button"
                          onClick={() => void handlePullToRefresh()}
                          className="kurioz-cta inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#6B4BF5] text-white text-xs font-bold cursor-pointer min-h-[42px]"
                        >
                          <RefreshCw className="w-4 h-4" />
                          <span>Muat ulang</span>
                        </button>
                      </div>
                    </div>
                  ) : visibleFeedCards.length === 0 ? (
                    <div className="h-full w-full shrink-0 snap-start snap-always flex items-center justify-center px-4">
                      <div className="w-full rounded-[26px] bg-white dark:bg-[#191324] p-7 text-center space-y-3.5 border border-[#16131F]/10 dark:border-white/10 shadow-sm">
                        <div className="flex justify-center kurioz-empty-float">
                          <MascotBubo pose="greet" size="md" />
                        </div>
                        <h2 className="font-display text-lg font-bold">
                          Belum ada polling di kategori ini
                        </h2>
                        <p className="text-xs text-[#6B6679] dark:text-[#AFA8C7] max-w-xs mx-auto leading-relaxed">
                          Punya ide pertanyaan seru buat topik ini? Usulkan langsung ke tim redaksi Kurioz!
                        </p>
                        <div className="flex items-center justify-center gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() => handleOpenSuggestModal('')}
                            className="px-4 py-2 rounded-full bg-[#6B4BF5] text-white text-xs font-bold cursor-pointer min-h-[38px]"
                          >
                            Usulkan polling
                          </button>
                          {activeHomeChipSlug !== 'untukmu' && (
                            <button
                              type="button"
                              onClick={() => handleSelectHomeChip('untukmu')}
                              className="px-4 py-2 rounded-full bg-white dark:bg-white/10 border border-[#16131F]/12 dark:border-white/15 text-xs font-bold cursor-pointer min-h-[38px]"
                            >
                              Ke Untukmu
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  ) : (
                    visibleFeedCards.map((card, index) => {
                      const hasNextUnvotedAfter = visibleFeedCards
                        .slice(index + 1)
                        .some((c) => !userVotedMap[c.id] && !c.voteSummary.userChoice);
                      const isLastOrAllVoted =
                        index === visibleFeedCards.length - 1 || !hasNextUnvotedAfter;
                      const isCountingThisCard =
                        activeAutoAdvance?.sourceCardId === card.id &&
                        activeAutoAdvance.phase === 'counting';

                      return (
                        <Fragment key={card.id}>
                          {/* One Poll = One Full Snap Screen */}
                          <div
                            id={`poll-snap-${card.id}`}
                            className="h-full w-full shrink-0 snap-start snap-always"
                          >
                            <DebatePollCard
                              card={card}
                              anonymousId={anonymousId}
                              isSaved={personalization.savedIds.includes(card.id)}
                              isHighlighted={
                                Boolean(highlightedSlug) &&
                                (card.slug === highlightedSlug || card.id === highlightedSlug)
                              }
                              titleAsH1={
                                Boolean(highlightedSlug) &&
                                (card.slug === highlightedSlug || card.id === highlightedSlug)
                              }
                              fullScreenMode
                              cardIndex={index}
                              totalUserVotes={totalUserVotesCount}
                              isFirstVisit={totalUserVotesCount === 0}
                              refreshGeneration={feedRefreshGen}
                              onFirstCardSeen={handleFirstCardSeen}
                              showMascotTip={
                                index === 0 &&
                                !mascotTipDismissed &&
                                totalUserVotesCount === 0 &&
                                !welcomeSheetOpen
                              }
                              onDismissMascotTip={handleDismissMascotTip}
                              pulseOptionsNonce={index === 0 ? firstCardPulseNonce : 0}
                              showVoteOptionTooltip={index === 0 && voteOptionTooltipVisible}
                              onDismissVoteOptionTooltip={() => setVoteOptionTooltipVisible(false)}
                              showPhotoSwipeTooltip={photoSwipeTooltipCardId === card.id}
                              onDismissPhotoSwipeTooltip={() => setPhotoSwipeTooltipCardId(null)}
                              onVote={handleVote}
                              onBehaviorVote={handleBehaviorVote}
                              onShare={handleOpenShare}
                              onOpenComments={(c) => {
                                cancelAutoAdvance('open_comments');
                                setCommentingCard(c);
                              }}
                              onToggleSave={handleToggleSave}
                              onImpression={handleImpression}
                              onMoreLikeThis={handleMoreLikeThis}
                              onLessOfThis={handleLessOfThis}
                              onFastSkip={handleFastSkip}
                              onSlideViewed={handleSlideViewed}
                              onResultViewed={handleResultViewed}
                              onFollowUpShown={handleFollowUpShown}
                              hasNextUnvotedCard={hasNextUnvotedAfter}
                              autoAdvanceCounting={isCountingThisCard}
                              autoAdvanceDurationMs={AUTO_ADVANCE_HOLD_MS}
                              autoAdvanceKey={isCountingThisCard ? activeAutoAdvance.runKey : 0}
                              isLastFeedCard={isLastOrAllVoted}
                              onNextDebate={handleNextDebateTap}
                              onExploreMore={() => setActiveTab('jelajah')}
                              onUndoStart={() => cancelAutoAdvance('undo')}
                            />
                          </div>

                          {/* Non-poll card: "Pilih 3 topik favoritmu" fills one full centered snap screen */}
                          {showThirdVoteTopicPicker && card.id === topicPickerAnchorCardId && (
                            <div className="h-full w-full shrink-0 snap-start snap-always flex items-center justify-center px-4">
                              <div className="w-full rounded-[26px] bg-white dark:bg-[#191324] border border-[#6B4BF5]/20 dark:border-[#9D7BFF]/25 p-5 space-y-4 shadow-[0_12px_32px_rgba(79,47,214,0.1)]">
                                <img
                                  src="/assets/mascot/valo-bersorak.webp"
                                  alt=""
                                  width={72}
                                  height={72}
                                  className="w-[72px] h-[72px] object-contain mx-auto pointer-events-none select-none"
                                />
                                <div className="text-center space-y-1">
                                  <div className="inline-flex items-center gap-1.5 text-[11.5px] font-semibold text-[#6B4BF5] dark:text-[#C5B3FF]">
                                    <Sparkles className="w-3.5 h-3.5" />
                                    <span>Biar feed makin pas</span>
                                  </div>
                                  <h2 className="font-display text-[19px] font-semibold text-[#16131F] dark:text-white leading-snug">
                                    Pilih 3 topik favoritmu
                                  </h2>
                                </div>

                                <div className="flex flex-wrap justify-center gap-2">
                                  {homeCategoryChips
                                    .filter((c) => c.kind === 'category' && c.fullCategory)
                                    .map((chip) => {
                                      const cat = chip.fullCategory!;
                                      const selected = onboardingSelectedTopics.includes(cat);
                                      return (
                                        <button
                                          key={chip.slug}
                                          type="button"
                                          onClick={() => {
                                            triggerHapticLight();
                                            setOnboardingSelectedTopics((prev) =>
                                              prev.includes(cat)
                                                ? prev.filter((item) => item !== cat)
                                                : [...prev, cat].slice(0, 6)
                                            );
                                          }}
                                          className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-[13px] font-semibold transition-colors cursor-pointer min-h-[38px] border ${
                                            selected
                                              ? 'bg-[#6B4BF5] text-white border-[#6B4BF5]'
                                              : 'bg-[#FAF8FF] dark:bg-white/[0.06] text-[#2B2340] dark:text-[#DDD7EE] border-[#16131F]/10 dark:border-white/10'
                                          }`}
                                        >
                                          {selected ? (
                                            <Check className="w-3.5 h-3.5" />
                                          ) : (
                                            <DebateCategoryIcon category={cat} className="w-3.5 h-3.5" />
                                          )}
                                          <span>{chip.label}</span>
                                        </button>
                                      );
                                    })}
                                </div>

                                <div className="flex flex-col gap-2 pt-1">
                                  <button
                                    type="button"
                                    disabled={onboardingSelectedTopics.length === 0 || onboardingSaving}
                                    onClick={() => void handleSaveOnboardingTopics()}
                                    className="w-full h-11 rounded-[16px] bg-[#6B4BF5] text-white text-[14px] font-bold disabled:opacity-45 cursor-pointer"
                                  >
                                    {onboardingSaving
                                      ? 'Menyimpan...'
                                      : onboardingSelectedTopics.length > 0
                                        ? `Simpan (${onboardingSelectedTopics.length})`
                                        : 'Pilih topik dulu'}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => void handleDismissOnboarding()}
                                    className="w-full py-2 text-[13px] font-semibold text-[#6B6679] dark:text-[#AFA8C7] cursor-pointer"
                                  >
                                    Lewati
                                  </button>
                                </div>
                              </div>
                            </div>
                          )}

                          {/* Non-poll card: Kartu Kenalan fills one full centered snap screen */}
                          {card.id === lastVotedCardId &&
                            activeKenalanMode &&
                            !(showThirdVoteTopicPicker && card.id === topicPickerAnchorCardId) && (
                              <div className="h-full w-full shrink-0 snap-start snap-always flex items-center justify-center px-4">
                                <KenalanCard
                                  mode={activeKenalanMode}
                                  fullScreenSlide
                                  onConsentDecision={handleKenalanConsent}
                                  onAnswerField={handleKenalanFieldAnswer}
                                  onSkip={() => {
                                    setKenalanDismissedInSession(true);
                                    setPersonalization((prev) => ({
                                      ...prev,
                                      kenalanLastPromptAt: Date.now(),
                                    }));
                                    void trackAnalyticsEvent('kenalan_dismissed', {
                                      cardId: lastVotedCardId ?? undefined,
                                      meta: { mode: activeKenalanMode, reason: 'skip' },
                                    });
                                  }}
                                  onDismissAfterAnswer={() => setKenalanDismissedInSession(true)}
                                />
                              </div>
                            )}
                        </Fragment>
                      );
                    })
                  )}
                </div>

                {/* Single-line legal footer ONLY on /poll/{slug} share landing for new visitors (outside snap feed) */}
                {showShareInlineFooter && (
                  <KuriozInfoFooter
                    variant="share-inline"
                    onNavigate={handleNavigateInfoPage}
                    className="shrink-0 py-1.5 px-3 mb-[calc(74px+env(safe-area-inset-bottom))] lg:mb-1 bg-[#FAF8FF]/95 dark:bg-[#120D1B]/95 border-t border-[#16131F]/[0.05] dark:border-white/[0.06]"
                  />
                )}
              </div>
            ) : (
              <>
                {/* Clean Top Header for non-Beranda tabs & info pages */}
                <header
                  className={`sticky top-0 z-30 pt-[env(safe-area-inset-top)] bg-[#FAF8FF]/95 dark:bg-[#120D1B]/95 backdrop-blur-sm transition-shadow duration-200 ${
                    headerScrolled
                      ? 'shadow-[0_1px_0_rgba(22,19,31,0.06),0_6px_16px_-10px_rgba(22,19,31,0.18)] dark:shadow-[0_1px_0_rgba(255,255,255,0.08)]'
                      : 'shadow-none'
                  }`}
                >
                  <div
                    className={`${
                      activeInfoPage === 'untuk-brand' ? 'max-w-[720px]' : 'max-w-[520px]'
                    } mx-auto px-3 py-2.5 flex items-center justify-between gap-3`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setHighlightedSlug(null);
                        setActiveTab('beranda');
                      }}
                      className="flex items-center gap-2 cursor-pointer lg:hidden"
                    >
                      <BrandLogo height={24} variant={darkMode ? 'reverse' : 'primary'} />
                    </button>

                    <div className="hidden lg:block">
                      <span className="font-display text-[15px] font-bold text-[#16131F] dark:text-[#F8F7FB]">
                        {isNotFoundRoute
                          ? 'Halaman tidak ditemukan'
                          : isInfoTextPage && activeInfoPage
                            ? getInfoPageById(activeInfoPage).label
                            : activeTab === 'jelajah'
                              ? 'Jelajah topik'
                              : activeTab === 'lagi_ramai'
                                ? 'Trending'
                                : activeTab === 'tersimpan'
                                  ? 'Polling tersimpan'
                                  : 'Profil'}
                      </span>
                    </div>

                    {IS_DEV_MODE && !isInfoTextPage && activeTab === 'lagi_ramai' ? (
                      <button
                        type="button"
                        onClick={() => {
                          triggerHapticLight();
                          setLagiRamaiDemoMode((prev) => !prev);
                          setLagiRamaiExpandedId(null);
                        }}
                        aria-pressed={effectiveTrendingDemoMode}
                        title={
                          effectiveTrendingDemoMode
                            ? 'Mode dev: sedang menampilkan data contoh. Ketuk untuk beralih ke data asli.'
                            : 'Mode dev: sedang menampilkan data asli. Ketuk untuk beralih ke data simulasi.'
                        }
                        className={`inline-flex items-center px-3.5 py-1.5 rounded-full text-[12.5px] font-medium whitespace-nowrap transition-colors cursor-pointer min-h-[34px] border ${
                          effectiveTrendingDemoMode
                            ? 'bg-white/85 dark:bg-[#191324] text-[#2A2044] dark:text-[#E2DCF5] border-[#6B4BF5]/30 dark:border-[#9D7BFF]/40'
                            : 'bg-white/60 dark:bg-white/[0.06] text-[#6B6679] dark:text-[#B8B0CE] border-[#16131F]/12 dark:border-white/15'
                        }`}
                      >
                        {effectiveTrendingDemoMode ? 'Data simulasi' : 'Data asli'}
                      </button>
                    ) : activeTab === 'profil' ? (
                      <div aria-hidden="true" />
                    ) : (
                      <div className="flex items-center gap-1.5">
                        {savedCards.length > 0 && (
                          <button
                            type="button"
                            onClick={() => setActiveTab('tersimpan')}
                            aria-label="Polling tersimpan"
                            className={`kurioz-icon-btn lg:hidden w-9 h-9 rounded-full flex items-center justify-center border cursor-pointer ${
                              activeTab === 'tersimpan'
                                ? 'bg-[#6B4BF5] text-white border-[#6B4BF5]'
                                : 'bg-white dark:bg-white/[0.08] text-[#2B2340] dark:text-[#DCD6EE] border-[#16131F]/10 dark:border-white/10'
                            }`}
                          >
                            <Bookmark className="w-4 h-4" />
                          </button>
                        )}
                        {(effectiveStreak > 0 || personalization.points > 0) && (
                          <button
                            type="button"
                            onClick={() => setActiveTab('profil')}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white dark:bg-white/[0.08] border border-[#16131F]/10 dark:border-white/10 text-xs font-bold tabular-nums cursor-pointer min-h-[34px]"
                            aria-label="Lihat streak dan poin"
                          >
                            <Flame className="w-3.5 h-3.5 text-[#F05A3C]" />
                            <span>{effectiveStreak} hari</span>
                            <span className="opacity-30">|</span>
                            <Star className="w-3.5 h-3.5 text-[#E59E00] fill-[#FFC83B]" />
                            <span>
                              <AnimatedHeaderPoints value={personalization.points} /> poin
                            </span>
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </header>

                {/* CONTENT BY ACTIVE ROUTE (Info page OR Jelajah / Trending / Tersimpan / Profil) */}
                <motion.div
                  key={
                    isNotFoundRoute
                      ? 'not-found'
                      : isInfoTextPage
                        ? `info-${activeInfoPage}`
                        : activeTab
                  }
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  transition={{ duration: 0.16, ease: MOTION_EASE.out }}
                  className={`${
                    activeInfoPage === 'untuk-brand' ? 'max-w-[720px]' : 'max-w-[520px]'
                  } mx-auto pt-1.5 sm:pt-2.5 space-y-4 px-4`}
                >
              {isNotFoundRoute ? (
                <div className="py-10">
                  <div className="w-full rounded-[26px] bg-white dark:bg-[#191324] p-7 text-center space-y-3.5 border border-[#16131F]/10 dark:border-white/10">
                    <img
                      src="/assets/mascot/valo-berpikir.webp"
                      alt=""
                      width={84}
                      height={84}
                      className="w-[84px] h-[84px] object-contain mx-auto pointer-events-none select-none"
                    />
                    <h1 className="font-display text-xl font-bold text-[#16131F] dark:text-white">
                      Halaman tidak ditemukan
                    </h1>
                    <p className="text-sm text-[#6B6679] dark:text-[#AFA8C7] max-w-xs mx-auto leading-relaxed">
                      Tautan yang kamu buka tidak tersedia atau sudah dipindahkan. Kamu tetap bisa menjawab polling seru di Beranda.
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setIsNotFoundRoute(false);
                        setHighlightedSlug(null);
                        setHighlightedCard(null);
                        setHighlightedNotFound(false);
                        setActiveInfoPage(null);
                        setActiveHomeChipSlug('untukmu');
                        setActiveTabState('beranda');
                        if (window.location.pathname !== '/') {
                          window.history.pushState({}, '', '/');
                        }
                      }}
                      className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-full bg-[#6B4BF5] text-white text-sm font-bold cursor-pointer min-h-[44px]"
                    >
                      <span>Kembali ke Beranda</span>
                    </button>
                  </div>
                </div>
              ) : isInfoTextPage && activeInfoPage && activeInfoPage !== 'cara-kerja' ? (
                <InfoPageView
                  pageId={activeInfoPage}
                  companyLegalName={companyLegalName}
                  siteInfo={siteInfo}
                  categories={categories}
                  onBackHome={() => setActiveTab('beranda')}
                  onNavigateInfoPage={handleNavigateInfoPage}
                  onBrandContactClick={() =>
                    void trackAnalyticsEvent('brand_contact_click', {
                      meta: { source: 'untuk_brand' },
                    })
                  }
                  onTrackBrandEvent={(event, meta) =>
                    void trackAnalyticsEvent(event, { meta })
                  }
                  onOpenSuggestModal={() => handleOpenSuggestModal('')}
                />
              ) : (
                <>
              {/* TAB 2: JELAJAH (Pencarian fuzzy + kata populer + usulan polling + kategori) */}
              {activeTab === 'jelajah' && (
                <ExploreSearchView
                  cards={allKnownCards}
                  categories={categories}
                  votedPolls={userVotedMap}
                  buildAuthHeaders={getOptionalAuthHeaders}
                  onOpenCardBySlug={handleOpenCardBySlug}
                  onSelectCategory={(category) => {
                    const slug = categoryToSlug(category);
                    handleSelectHomeChip(slug);
                  }}
                  onOpenSuggestModal={handleOpenSuggestModal}
                />
              )}

              {/* TAB 3: LAGI RAMAI */}
              {activeTab === 'lagi_ramai' && (
                <Suspense fallback={<FeedSkeleton />}>
                  <LagiRamaiView
                    demoMode={effectiveTrendingDemoMode}
                    onToggleDemoMode={(nextDemo) => {
                      if (!IS_DEV_MODE) return;
                      setLagiRamaiDemoMode(nextDemo);
                      setLagiRamaiExpandedId(null);
                    }}
                    activeSubTab={lagiRamaiSubTab}
                    onChangeSubTab={(tab) => {
                      setLagiRamaiSubTab(tab);
                      setLagiRamaiExpandedId(null);
                    }}
                    selectedAgeGroup={lagiRamaiAgeGroup}
                    onChangeAgeGroup={(age) => setLagiRamaiAgeGroup(age)}
                    expandedPollId={lagiRamaiExpandedId}
                    onToggleExpandedPollId={(id) => setLagiRamaiExpandedId(id)}
                    revealedOpenCardIds={lagiRamaiRevealedIds}
                    onRevealOpenCard={(cardId) =>
                      setLagiRamaiRevealedIds((prev) =>
                        prev.includes(cardId) ? prev : [...prev, cardId]
                      )
                    }
                    userVotedMap={userVotedMap}
                    publicPayload={publicLagiRamai}
                    publicLoading={publicLagiRamaiLoading}
                    leaderboardOptIn={leaderboardOptIn}
                    leaderboardBusy={leaderboardBusy}
                    currentUserAlias={
                      leaderboardAlias ||
                      commentNickname ||
                      (activeUser?.displayName
                        ? activeUser.displayName.trim().split(/\s+/)[0]
                        : '') ||
                      'Warga Kurioz'
                    }
                    onToggleLeaderboardOptIn={(nextOpt) => void handleToggleLeaderboardOptIn(nextOpt)}
                    onOpenStory={handleOpenStoryFromLagiRamai}
                    onExplorePolls={() => setActiveTab('jelajah')}
                    onShareSummary={(txt) => void handleShareLagiRamaiSummary(txt)}
                  />
                </Suspense>
              )}

              {/* TAB 4: TERSIMPAN */}
              {activeTab === 'tersimpan' && (
                <div className="space-y-5">
                  {savedCards.length === 0 ? (
                    <div className="rounded-[28px] bg-white dark:bg-[#191324] p-8 text-center space-y-3 border border-[#231535]/10 dark:border-white/10">
                      <Bookmark className="w-10 h-10 mx-auto text-[#C8B6FF]" />
                      <h2 className="font-display text-lg font-bold">Belum ada polling tersimpan</h2>
                      <p className="text-xs text-[#625B7A] dark:text-[#AFA8C7]">
                        Ketuk tombol Simpan pada kartu polling untuk mengecek hasilnya lagi nanti.
                      </p>
                      <button
                        type="button"
                        onClick={() => setActiveTab('beranda')}
                        className="px-5 py-2.5 rounded-full bg-[#FFC83B] text-[#1A1226] text-xs font-bold cursor-pointer min-h-[42px]"
                      >
                        Ke Beranda
                      </button>
                    </div>
                  ) : (
                    <div className="space-y-6 -mx-4">
                      {savedCards.map((card, idx) => (
                        <DebatePollCard
                          key={card.id}
                          card={card}
                          anonymousId={anonymousId}
                          isSaved
                          cardIndex={idx}
                          totalUserVotes={totalUserVotesCount}
                          onVote={handleVote}
                          onBehaviorVote={handleBehaviorVote}
                          onShare={handleOpenShare}
                          onOpenComments={(c) => setCommentingCard(c)}
                          onToggleSave={handleToggleSave}
                          onImpression={handleImpression}
                          onSlideViewed={handleSlideViewed}
                          onResultViewed={handleResultViewed}
                          onFollowUpShown={handleFollowUpShown}
                        />
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* TAB 4: PROFIL */}
              {activeTab === 'profil' && (
                <Suspense fallback={<FeedSkeleton />}>
                  <ProfileView
                    cards={allKnownCards}
                    personalization={personalization}
                    darkMode={darkMode}
                    themeMode={themeMode}
                    authLoading={authLoading}
                    onContinueReading={() => setActiveTab('beranda')}
                    onChangeThemeMode={(m) => setThemeMode(m)}
                    onTogglePollNotifications={() =>
                      setPersonalization((p) => ({
                        ...p,
                        pollNotificationsEnabled: !p.pollNotificationsEnabled,
                      }))
                    }
                    onToggleAutoAdvance={() =>
                      setPersonalization((p) => ({
                        ...p,
                        autoAdvanceAfterVote: !p.autoAdvanceAfterVote,
                      }))
                    }
                    onChangeDailyGoal={(goal) =>
                      setPersonalization((p) => ({ ...p, dailyGoal: goal }))
                    }
                    onChangeFontSize={(step: ArticleFontSize) =>
                      setPersonalization((p) => ({ ...p, fontSizeStep: step }))
                    }
                    onUpdateSelectedTopics={handleUpdateSelectedTopicsSynced}
                    onGoogleSignIn={handleGoogleSignIn}
                    onDemoSignIn={handleDemoSignIn}
                    isDemoUser={Boolean(demoUser)}
                    onGoogleSignOut={handleGoogleSignOut}
                    onRedeemShopItem={handleRedeemShopItem}
                    onEquipShopItem={handleEquipShopItem}
                    shopBusyItemId={shopBusyItemId}
                    membershipPerks={membershipPerks}
                    onSubmitTopicSuggestion={handleSubmitTopicSuggestion}
                    onVoteWeeklyCandidate={handleVoteWeeklyCandidate}
                    onTogglePanelOptIn={handleTogglePanelOptIn}
                    onOpenCardBySlug={handleOpenCardBySlug}
                    onShareCard={handleOpenShare}
                    onUpdateKenalan={async (age) => {
                      await handleKenalanFieldAnswer('age', age);
                    }}
                    onUpdateProfession={async (prof) => {
                      await handleKenalanFieldAnswer('profession', prof);
                    }}
                    onUpdateProvince={async (prov) => {
                      await handleKenalanFieldAnswer('province', prov);
                    }}
                    onUpdateGender={async (gen) => {
                      await handleKenalanFieldAnswer('gender', gen);
                    }}
                    onDownloadMyData={() => void handleDownloadMyData()}
                    onOpenPrivacyPolicy={() => handleNavigateInfoPage('/privasi')}
                    onDeleteAllMyData={handleDeleteAllMyData}
                    commentNickname={commentNickname}
                    onUpdateCommentNickname={handleUpdateCommentNickname}
                    onOpenSuggestModal={handleOpenSuggestModal}
                    onOpenWelcomeSheet={() => handleNavigateInfoPage('/cara-kerja')}
                    learnedCategories={learnedCategories}
                    onRemoveLearnedCategory={handleRemoveLearnedCategory}
                    onResetAllLearnedCategories={handleResetAllLearnedCategories}
                    companyLegalName={companyLegalName}
                    onNavigateInfoPage={handleNavigateInfoPage}
                    koleksi={koleksi}
                    koleksiLoading={koleksiLoading}
                    onTapKoleksiCard={handleTapKoleksiCard}
                    onKoleksiShared={handleKoleksiShared}
                    requestedSubPage={profileSubPageRequest}
                  />
                </Suspense>
              )}
                </>
              )}
                </motion.div>
              </>
            )}
          </main>

          {/* Desktop Right Column (>= 1024px): side content + Instagram-desktop-style sticky info footer */}
          <aside className="hidden lg:flex flex-col w-[264px] xl:w-[288px] shrink-0 sticky top-0 h-[100dvh] p-5 justify-between border-l border-[#231535]/[0.08] dark:border-white/[0.08]">
            <div className="space-y-4 overflow-y-auto no-scrollbar pr-0.5">
              {desktopSidePopularPolls.length > 0 && (
                <section
                  aria-label="Polling ramai hari ini"
                  className="rounded-[20px] bg-white/90 dark:bg-[#1A1326] border border-[#231535]/[0.08] dark:border-white/10 p-4 space-y-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-[13px] font-semibold text-[#16131F] dark:text-[#F8F7FB]">
                      Lagi ramai
                    </h2>
                    <button
                      type="button"
                      onClick={() => setActiveTab('lagi_ramai')}
                      className="text-[12px] font-semibold text-[#6B4BF5] dark:text-[#C5B3FF] hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#6B4BF5] rounded cursor-pointer"
                    >
                      Lihat semua
                    </button>
                  </div>

                  <div className="space-y-2.5">
                    {desktopSidePopularPolls.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => handleOpenCardBySlug(item.slug)}
                        className="w-full text-left group rounded-xl p-2 -mx-2 hover:bg-[#FAF8FF] dark:hover:bg-white/[0.05] transition-colors cursor-pointer"
                      >
                        <p className="text-[12.5px] font-semibold text-[#1E192B] dark:text-[#EDE9F7] leading-snug line-clamp-2 group-hover:text-[#6B4BF5] dark:group-hover:text-[#C5B3FF]">
                          {item.question}
                        </p>
                        <p className="text-[11px] text-[#6B6679] dark:text-[#9F98B5] mt-1">
                          {getCategoryShortLabel(item.category)} ·{' '}
                          {(item.voteSummary.totalVotes || 0).toLocaleString('id-ID')} suara
                        </p>
                      </button>
                    ))}
                  </div>
                </section>
              )}

              <section className="rounded-[20px] bg-white/90 dark:bg-[#1A1326] border border-[#231535]/[0.08] dark:border-white/10 p-4 space-y-2.5">
                <h2 className="text-[13px] font-semibold text-[#16131F] dark:text-[#F8F7FB]">
                  Punya ide polling?
                </h2>
                <p className="text-[12px] text-[#6B6679] dark:text-[#AFA8C7] leading-relaxed">
                  Kirim topik ringan sehari-hari untuk ditinjau redaksi dan ditayangkan ke pembaca lain.
                </p>
                <button
                  type="button"
                  onClick={() => handleOpenSuggestModal('')}
                  className="w-full py-2 px-3 rounded-xl bg-[#F1EDFF] dark:bg-[#2A2044] text-[#4F2FD6] dark:text-[#D1C4FF] text-[12.5px] font-semibold hover:bg-[#E6DFFF] dark:hover:bg-[#352855] transition-colors cursor-pointer"
                >
                  Usulkan polling
                </button>
              </section>
            </div>

            <div className="pt-4 mt-4 border-t border-[#231535]/[0.06] dark:border-white/[0.07]">
              <KuriozInfoFooter
                variant="desktop"
                companyLegalName={companyLegalName}
                activePageId={activeInfoPage}
                onNavigate={handleNavigateInfoPage}
              />
            </div>
          </aside>
        </div>

        {/* Mobile Floating Frosted-Glass Pill Bottom Navigation */}
        <nav
          aria-label="Navigasi bawah"
          className="lg:hidden fixed bottom-[max(10px,env(safe-area-inset-bottom))] left-1/2 -translate-x-1/2 z-40 w-[calc(100%-24px)] max-w-[416px] h-[58px] rounded-full bg-white/80 dark:bg-[#191326]/80 backdrop-blur-xl border border-[#16131F]/[0.08] dark:border-white/[0.12] shadow-[0_12px_32px_rgba(22,19,31,0.14)] dark:shadow-[0_14px_36px_rgba(0,0,0,0.52)] px-1.5 flex items-center"
        >
          <div className="w-full grid grid-cols-4 gap-1">
            {mobileNavItems.map((item) => {
              const Icon = item.icon;
              const active =
                !isInfoTextPage &&
                (activeTab === item.id ||
                  (item.id === 'beranda' && activeTab === 'tersimpan'));
              return (
                <button
                  key={item.id}
                  type="button"
                  data-koleksi-profil-tab={item.id === 'profil' ? '1' : undefined}
                  onClick={() => setActiveTab(item.id)}
                  aria-current={active ? 'page' : undefined}
                  className={`relative flex flex-col items-center justify-center gap-0.5 py-1 px-1 rounded-full transition-colors cursor-pointer h-[46px] ${
                    active
                      ? 'text-[#4F2FD6] dark:text-[#C5B3FF]'
                      : 'text-[#6B6679] dark:text-[#9890AE] hover:text-[#16131F] dark:hover:text-white'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="kurioz-bottom-nav-pill"
                      transition={SPRING_SOFT}
                      aria-hidden="true"
                      className="absolute inset-0 rounded-full bg-[#ECE8F7]/90 dark:bg-[#2A2044]/90"
                    />
                  )}
                  <motion.span
                    animate={{ y: active ? -1.5 : 0 }}
                    transition={SPRING_SOFT}
                    className="relative z-10 inline-flex"
                  >
                    <Icon
                      className={`w-[20px] h-[20px] ${active ? 'stroke-[2.3]' : 'stroke-[1.9]'}`}
                    />
                    {item.id === 'profil' && hasUnseenCard && !active && (
                      <span
                        data-testid="profil-tab-unseen-dot-mobile"
                        aria-label="Kartu baru di koleksi"
                        className="absolute -top-0.5 -right-1 w-2 h-2 rounded-full bg-[#6B4BF5] ring-2 ring-white dark:ring-[#191326]"
                      />
                    )}
                  </motion.span>
                  <span
                    className={`relative z-10 text-[11px] whitespace-nowrap leading-tight ${
                      active ? 'font-bold' : 'font-medium'
                    }`}
                  >
                    {item.label}
                  </span>
                </button>
              );
            })}
          </div>
        </nav>

        {/* Share Bottom Sheet (9:16 & 1:1 with AI cover photo + QR code — uses public shareCode, NEVER anonymousId) */}
        {sharingCard && (
          <Suspense fallback={null}>
            <DebateShareBottomSheet
              card={sharingCard}
              shareCode={shareCode}
              isSimulated={Boolean(effectiveTrendingDemoMode && activeTab === 'lagi_ramai')}
              onClose={() => setSharingCard(null)}
              onShared={(c) => handleCardShared(c)}
            />
          </Suspense>
        )}

        {/* Team-Badge Comment Bottom Sheet (Post-vote only, non-sensitive cards only) */}
        {commentingCard && !commentingCard.isSensitive && commentingCard.voteSummary.userChoice && (
          <Suspense fallback={null}>
            <CommentBottomSheet
              card={commentingCard}
              anonymousId={anonymousId}
              firebaseUser={activeUser}
              authLoading={authLoading}
              onGoogleSignIn={handleGoogleSignIn}
              onDemoSignIn={handleDemoSignIn}
              onClose={() => setCommentingCard(null)}
              onApprovedCountChange={handleApprovedCommentCountChange}
            />
          </Suspense>
        )}

        {/* Privacy Policy Modal */}
        {privacyOpen && (
          <Suspense fallback={null}>
            <PrivacyPolicyModal open={privacyOpen} onClose={() => setPrivacyOpen(false)} />
          </Suspense>
        )}

        {/* User Poll Suggestion Modal (single-screen form + live preview + duplicate guard) */}
        <TopicSuggestionModal
          open={suggestModalOpen}
          initialQuestion={suggestModalPrefill}
          categories={categories}
          remainingThisWeek={membershipPerks?.topicSuggestionQuota?.remainingThisWeek ?? 3}
          isPrioritySuggester={Boolean(membershipPerks?.isPrioritySuggester)}
          onClose={() => setSuggestModalOpen(false)}
          onSubmit={handleSubmitTopicSuggestion}
          onOpenExistingPoll={(slug) => {
            setSuggestModalOpen(false);
            handleOpenCardBySlug(slug);
          }}
        />

        {/* Splash Screen (first open: 2.2s + positioning; subsequent: min 400ms / max 1s; tap to skip) */}
        <ValoSplashScreen
          visible={splashVisible}
          isFirstOpen={isFirstOpenSplash}
          onSkip={() => dismissSplash(false)}
        />

        {/* Full-Screen Valo Intro (first visit only, share-link "Apa ini?", and Profil -> Bantuan -> "Cara kerja Kurioz") */}
        <ValoIntroScreen
          open={welcomeSheetOpen && !splashVisible}
          onStart={handleWelcomeStart}
          onSkip={handleWelcomeSkip}
        />

        {/* Level-up celebration modal (respects prefers-reduced-motion) */}
        <LevelUpCelebrationModal
          levelId={levelUpModalLevel}
          lifetimePoints={Math.max(personalization.lifetimePoints ?? 0, personalization.points ?? 0)}
          accessoryId={personalization.equippedAccessoryId}
          onClose={() => setLevelUpModalLevel(null)}
          onOpenProfile={() => setActiveTab('profil')}
        />

        {/* Floating +N points feedback chip */}
        <PointsFloatingChip event={floatingPoints} />

        {/* Koleksi V2 Card Unlock Reveal Modal (600ms flip, max 1/session, strictly after auto-advance) */}
        <CardUnlockRevealModal
          event={activeCardUnlockModal}
          onContinue={() => setActiveCardUnlockModal(null)}
          onViewCollection={() => {
            setActiveCardUnlockModal(null);
            setProfileSubPageRequest({ page: 'koleksi', nonce: Date.now() });
            setActiveTab('profil');
          }}
        />

        {/* Koleksi V2 Card Detail Bottom Sheet (answered polls + latest results + category CTA) */}
        <KoleksiCardSheet
          card={selectedKoleksiCardSheet}
          onClose={() => setSelectedKoleksiCardSheet(null)}
          onOpenPoll={handleOpenKoleksiPoll}
          onExploreCategory={handleExploreKoleksiCategory}
        />

        {/* Toast with crossfade (C10: replaces cleanly, auto-hides 3s) */}
        <AnimatePresence mode="wait">
          {toast && (
            <motion.div
              key={toast}
              role="status"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 4 }}
              transition={{ duration: 0.16, ease: MOTION_EASE.out }}
              className="fixed bottom-20 lg:bottom-6 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded-full bg-[#16131F] text-white dark:bg-[#FFC83B] dark:text-[#16131F] text-xs font-bold shadow-lg max-w-[90vw] text-center"
            >
              {toast}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </MotionConfig>
  );
}

// Re-export type for clean imports if needed
export type { PublicDebatePollCard };
