import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { ArrowDown, Check, ChevronsLeftRight, Compass, Lightbulb, Share2 } from 'lucide-react';
import {
  alignTeamSlidesToOptionOrder,
  isHomepageOnlyUrl,
  isTeamSlideType,
  sanitizeSafeHttpUrl,
  toSentenceCaseTeamName,
  type FeedSourceType,
  type PublicDebatePollCard,
} from '../../lib/pollDebateTypes';
import type { PublicVoteSummary } from '../../admin-server/debatePollStore';
import { DebateCarousel, type CarouselHeroVariant } from './DebateCarousel';
import { triggerHapticVote } from '../../lib/haptics';
import { playResultDing, playSaveTick, playVotePop } from '../../lib/soundEffects';
import { OptionLineIcon } from '../../lib/optionIcons';
import { inferOptionIconName, normalizeOptionIconName } from '../../lib/optionIconNames';
import {
  MOTION_DURATION,
  MOTION_EASE,
  SPRING_SOFT,
  isLowEndDevice,
} from '../../lib/motionTokens';
import {
  MultiOptionLuminousResults,
  TwoOptionLuminousResult,
} from './LuminousSurveyBar';

/**
 * Kurioz 4-color 3D Team Palette (Bagian B2):
 * Shades tuned for crisp bold white text (>= 15px) while preserving exact Kurioz vibrancy:
 * 1. Purple: #9579FF -> #6B4BF5, lip #4F2FD6
 * 2. Coral:  #F87B62 -> #E04B2C, lip #C03A1B
 * 3. Blue:   #52A4FA -> #2B77DE, lip #1D5FBD
 * 4. Mint:   #22B58F -> #0E8A6C, lip #0A6E56
 */
interface Team3DSpec {
  topHex: string;
  bottomHex: string;
  lipHex: string;
  shadowRgba: string;
  glowRgba: string;
  darkIconHex: string;
}

const TEAM_3D_PALETTE: Team3DSpec[] = [
  {
    topHex: '#9579FF',
    bottomHex: '#6B4BF5',
    lipHex: '#4F2FD6',
    shadowRgba: 'rgba(107, 75, 245, 0.28)',
    glowRgba: 'rgba(107, 75, 245, 0.24)',
    darkIconHex: '#4F2FD6',
  },
  {
    topHex: '#F87B62',
    bottomHex: '#E04B2C',
    lipHex: '#C03A1B',
    shadowRgba: 'rgba(224, 75, 44, 0.26)',
    glowRgba: 'rgba(240, 90, 60, 0.24)',
    darkIconHex: '#B8381A',
  },
  {
    topHex: '#52A4FA',
    bottomHex: '#2B77DE',
    lipHex: '#1D5FBD',
    shadowRgba: 'rgba(43, 119, 222, 0.26)',
    glowRgba: 'rgba(47, 127, 232, 0.24)',
    darkIconHex: '#1D5FBD',
  },
  {
    topHex: '#22B58F',
    bottomHex: '#0E8A6C',
    lipHex: '#0A6E56',
    shadowRgba: 'rgba(14, 138, 108, 0.26)',
    glowRgba: 'rgba(20, 160, 127, 0.24)',
    darkIconHex: '#0A6E56',
  },
];

function getTeam3DSpec(idx: number): Team3DSpec {
  return TEAM_3D_PALETTE[idx % TEAM_3D_PALETTE.length];
}

// Track which cards have already played their viewport entrance in this session (C4)
const enteredCardsThisSession = new Set<string>();

function getHoursUntilNextPollResetWib(): number {
  const WIB_OFFSET_MS = 7 * 60 * 60 * 1000;
  const nowWib = new Date(Date.now() + WIB_OFFSET_MS);
  const minutesNow = nowWib.getUTCHours() * 60 + nowWib.getUTCMinutes();
  const resetMinutes = 6 * 60;
  const diffMin =
    minutesNow < resetMinutes ? resetMinutes - minutesNow : 24 * 60 - minutesNow + resetMinutes;
  return Math.max(1, Math.min(24, Math.ceil(diffMin / 60)));
}

function AnimatedCountUpPct({
  target,
  animateFromZero,
  delayMs = 0,
  durationMs = 600,
  reducedMotion = false,
}: {
  target: number;
  animateFromZero: boolean;
  delayMs?: number;
  durationMs?: number;
  reducedMotion?: boolean;
}) {
  const [display, setDisplay] = useState<number>(animateFromZero && !reducedMotion ? 0 : target);

  useEffect(() => {
    if (!animateFromZero || reducedMotion) {
      setDisplay(target);
      return;
    }

    let rafId = 0;
    let startTime = 0;
    const timer = window.setTimeout(() => {
      const step = (ts: number) => {
        if (!startTime) startTime = ts;
        const progress = Math.min(1, (ts - startTime) / durationMs);
        const eased = 1 - Math.pow(1 - progress, 3);
        setDisplay(Math.round(target * eased));
        if (progress < 1) {
          rafId = window.requestAnimationFrame(step);
        } else {
          setDisplay(target);
        }
      };
      rafId = window.requestAnimationFrame(step);
    }, delayMs);

    return () => {
      window.clearTimeout(timer);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [animateFromZero, delayMs, durationMs, reducedMotion, target]);

  return <>{display}%</>;
}

function AutoAdvanceCountdownRing({
  durationMs,
  runKey,
}: {
  durationMs: number;
  runKey: number;
}) {
  const r = 8;
  const circumference = 2 * Math.PI * r;
  return (
    <span
      aria-hidden="true"
      className="relative inline-flex items-center justify-center w-[22px] h-[22px] shrink-0"
    >
      <svg viewBox="0 0 22 22" className="w-[22px] h-[22px] -rotate-90">
        <circle
          cx="11"
          cy="11"
          r={r}
          fill="none"
          stroke="currentColor"
          strokeOpacity={0.22}
          strokeWidth={2.2}
        />
        <motion.circle
          key={runKey}
          cx="11"
          cy="11"
          r={r}
          fill="none"
          stroke="currentColor"
          strokeWidth={2.2}
          strokeLinecap="round"
          strokeDasharray={circumference}
          initial={{ strokeDashoffset: 0 }}
          animate={{ strokeDashoffset: circumference }}
          transition={{ duration: durationMs / 1000, ease: 'linear' }}
        />
      </svg>
      <ArrowDown className="w-2.5 h-2.5 absolute" strokeWidth={2.6} />
    </span>
  );
}

/**
 * Deterministic per-user option shuffle unless isScale === true.
 */
function deterministicShuffleOptions<T extends { id: string }>(
  options: T[],
  seed: string,
  isScale: boolean
): T[] {
  if (isScale || options.length <= 1) return options;
  const arr = [...options];
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  for (let i = arr.length - 1; i > 0; i--) {
    hash ^= hash << 13;
    hash ^= hash >>> 17;
    hash ^= hash << 5;
    const j = Math.abs(hash) % (i + 1);
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

function formatTeamNameShort(rawName: string): string {
  const clean = rawName.trim();
  if (!clean) return 'Tim kamu';
  return toSentenceCaseTeamName(clean);
}

function clampTwoOptionLabel(label: string): string {
  const clean = label.trim().replace(/^tim\s+/i, '').trim();
  return clean || label.trim();
}

export interface PublicDebateFeedCard extends PublicDebatePollCard {
  voteSummary: PublicVoteSummary;
}

interface DebatePollCardProps {
  card: PublicDebateFeedCard;
  anonymousId: string;
  isSaved: boolean;
  isHighlighted?: boolean;
  titleAsH1?: boolean;
  previewMode?: boolean;
  showMascotTip?: boolean;
  onDismissMascotTip?: () => void;
  /** Increment to trigger a subtle 2x pulse on vote option buttons (skipped under reduced motion) */
  pulseOptionsNonce?: number;
  /** Contextual tooltip above options if first vote not done after 6s */
  showVoteOptionTooltip?: boolean;
  onDismissVoteOptionTooltip?: () => void;
  /** Contextual tooltip on cover photo after first vote result appears */
  showPhotoSwipeTooltip?: boolean;
  onDismissPhotoSwipeTooltip?: () => void;
  /** Index in feed for C4 viewport entrance & staggered refresh */
  cardIndex?: number;
  /** Total votes cast by this user so far (B3: show swipe hint only when < 3) */
  totalUserVotes?: number;
  /** True on very first app visit (for carousel peek & mascot tip) */
  isFirstVisit?: boolean;
  /** Incremented after pull-to-refresh or category change for staggered fade-in */
  refreshGeneration?: number;
  onFirstCardSeen?: (cardId: string) => void;
  onVote: (params: {
    cardId: string;
    choice: string;
    displayedOptionOrder: string[];
    timeToVoteMs: number;
    isUndoChange?: boolean;
    voteMethod?: 'swipe' | 'tap';
    feedSource?: FeedSourceType;
    openedContextSlide?: boolean;
  }) => Promise<void>;
  onBehaviorVote?: (cardId: string, behaviorChoice: string) => Promise<void>;
  onShare: (card: PublicDebateFeedCard) => void;
  onOpenComments?: (card: PublicDebateFeedCard) => void;
  onToggleSave: (cardId: string) => void;
  onImpression?: (cardId: string, feedSource?: FeedSourceType) => void;
  onMoreLikeThis?: (card: PublicDebateFeedCard) => void;
  onLessOfThis?: (card: PublicDebateFeedCard) => void;
  onFastSkip?: (cardId: string, category: string) => void;
  onSlideViewed?: (cardId: string, slideNumber: number, totalSlides: number) => void;
  onResultViewed?: (cardId: string) => void;
  onFollowUpShown?: (cardId: string) => void;
  /** Full-screen snap card layout (1 poll = 1 screen, zero height growth post-vote) */
  fullScreenMode?: boolean;
  /** Open follow-up question in a Bottom Sheet instead of expanding card height */
  onOpenFollowUp?: (card: PublicDebateFeedCard) => void;
  /** Auto-advance after vote controls (Beranda feed) */
  hasNextUnvotedCard?: boolean;
  autoAdvanceCounting?: boolean;
  autoAdvanceDurationMs?: number;
  autoAdvanceKey?: number;
  isLastFeedCard?: boolean;
  onNextDebate?: (cardId: string) => void;
  onExploreMore?: () => void;
  onUndoStart?: (cardId: string) => void;
}

export function DebatePollCard({
  card,
  anonymousId,
  isSaved,
  isHighlighted = false,
  titleAsH1 = false,
  previewMode = false,
  showMascotTip = false,
  onDismissMascotTip,
  pulseOptionsNonce = 0,
  showVoteOptionTooltip = false,
  onDismissVoteOptionTooltip,
  showPhotoSwipeTooltip = false,
  onDismissPhotoSwipeTooltip,
  cardIndex = 0,
  totalUserVotes = 0,
  isFirstVisit = false,
  refreshGeneration = 0,
  onFirstCardSeen,
  onVote,
  onBehaviorVote,
  onShare,
  onOpenComments,
  onToggleSave,
  onImpression,
  onMoreLikeThis,
  onLessOfThis,
  onFastSkip,
  onSlideViewed,
  onResultViewed,
  onFollowUpShown,
  fullScreenMode = false,
  onOpenFollowUp,
  hasNextUnvotedCard = false,
  autoAdvanceCounting = false,
  autoAdvanceDurationMs = 1500,
  autoAdvanceKey = 0,
  isLastFeedCard = false,
  onNextDebate,
  onExploreMore,
  onUndoStart,
}: DebatePollCardProps) {
  const prefersReducedMotion = Boolean(useReducedMotion());
  const lowEnd = useMemo(() => isLowEndDevice(), []);
  const [submittingChoice, setSubmittingChoice] = useState<string | null>(null);
  const [freshVoteReveal, setFreshVoteReveal] = useState(false);
  const [submittingBehavior, setSubmittingBehavior] = useState<string | null>(null);
  const [undoMode, setUndoMode] = useState(false);
  const [jumpToSlide, setJumpToSlide] = useState<{ index: number; nonce: number } | null>(null);
  const [savePopNonce, setSavePopNonce] = useState(0);
  const [nowTick, setNowTick] = useState(() => Date.now());
  const [isPulsingOptions, setIsPulsingOptions] = useState(false);
  const openedContextSlideRef = useRef<boolean>(false);

  useEffect(() => {
    openedContextSlideRef.current = false;
  }, [card.id]);

  // Subtle 2-time option button pulse after tapping "Mulai debat pertama" (respects reduced motion)
  useEffect(() => {
    if (!pulseOptionsNonce || prefersReducedMotion) {
      setIsPulsingOptions(false);
      return;
    }
    setIsPulsingOptions(true);
    const timer = window.setTimeout(() => setIsPulsingOptions(false), 1320);
    return () => window.clearTimeout(timer);
  }, [prefersReducedMotion, pulseOptionsNonce]);

  // C4: Entrance animation state (skip card 0 on initial open; stagger on refresh)
  const shouldSkipInitialEntrance =
    previewMode ||
    (cardIndex === 0 && refreshGeneration === 0) ||
    (refreshGeneration === 0 && enteredCardsThisSession.has(card.id));
  const [hasEntered, setHasEntered] = useState<boolean>(shouldSkipInitialEntrance);

  // 2-option swipe track state (B3)
  const trackRef = useRef<HTMLDivElement | null>(null);
  const [swipeDragPx, setSwipeDragPx] = useState(0);
  const [isSwiping, setIsSwiping] = useState(false);
  const [maxSwipeHalfPx, setMaxSwipeHalfPx] = useState(118);
  const swipePointerRef = useRef<{
    pointerId: number;
    startX: number;
    maxHalf: number;
    currentDx: number;
  } | null>(null);

  const cardRef = useRef<HTMLElement | null>(null);
  const viewedAtRef = useRef<number | null>(null);
  const visibleEnterAtRef = useRef<number | null>(null);
  const fastSkipSentRef = useRef(false);
  const impressionSentRef = useRef(false);
  const firstCardSeenSentRef = useRef(false);
  const resultViewedSentRef = useRef(false);
  const followUpShownSentRef = useRef(false);
  const dingPlayedForVoteRef = useRef(false);

  const summary = card.voteSummary;
  const hasVoted = Boolean(summary.userChoice);
  const hasVotedRef = useRef(hasVoted);
  hasVotedRef.current = hasVoted;

  const displayedOptions = useMemo(
    () => deterministicShuffleOptions(card.options, `${anonymousId}:${card.id}`, card.isScale),
    [anonymousId, card.id, card.isScale, card.options]
  );

  const isTwoOptions = displayedOptions.length === 2;
  const isFourOptions = displayedOptions.length >= 4;
  const heroVariant: CarouselHeroVariant = isTwoOptions
    ? 'two_option'
    : isFourOptions
      ? 'multi_4'
      : 'multi_3';

  // Team slides aligned 1:1 with displayedOptions order
  const orderedSlides = useMemo(
    () => alignTeamSlidesToOptionOrder(card.slides, displayedOptions, card.options),
    [card.options, card.slides, displayedOptions]
  );

  // Map optionId -> team display name from aligned team slides
  const optionTeamNames = useMemo(() => {
    const map = new Map<string, string>();
    const teamSlides = orderedSlides.filter((s) => isTeamSlideType(s.type));
    teamSlides.forEach((slide, sIdx) => {
      const rawCamp = (slide.campName || slide.label || '').trim();
      const camp = /^sisi\s+[a-d]$/i.test(rawCamp) ? '' : rawCamp;
      if (!camp) return;
      const linkedIds = Array.isArray(slide.linkedOptionIds) ? slide.linkedOptionIds : [];
      if (linkedIds.length > 0) {
        for (const oid of linkedIds) {
          if (!map.has(oid)) map.set(oid, camp);
        }
      } else if (displayedOptions[sIdx]) {
        const oid = displayedOptions[sIdx].id;
        if (!map.has(oid)) map.set(oid, camp);
      }
    });
    return map;
  }, [displayedOptions, orderedSlides]);

  const clickableCardSources = useMemo(() => {
    const raw = Array.isArray(card.sources) ? card.sources : [];
    const seen = new Set<string>();
    const list: Array<{ nama: string; tahun: string; url: string }> = [];
    for (const s of raw) {
      const safe = sanitizeSafeHttpUrl(s.url);
      const url = safe && !isHomepageOnlyUrl(safe) ? safe : '';
      const nama = (s.nama || s.sumber || '').trim();
      const tahun = (s.tahun || '').trim();
      if (!nama) continue;
      const key = `${nama.toLowerCase()}|${tahun}|${url}`;
      if (seen.has(key)) continue;
      seen.add(key);
      list.push({ nama, tahun, url });
    }
    return list;
  }, [card.sources]);

  const narrativeText = (card.narrative || card.context || '').trim();
  const hoursLeftWib = useMemo(() => getHoursUntilNextPollResetWib(), []);

  // Re-trigger smooth staggered entrance on pull-to-refresh / category switch
  useEffect(() => {
    if (previewMode) {
      setHasEntered(true);
      return;
    }
    if (refreshGeneration > 0) {
      setHasEntered(false);
      const raf = window.requestAnimationFrame(() => {
        enteredCardsThisSession.add(card.id);
        setHasEntered(true);
      });
      return () => window.cancelAnimationFrame(raf);
    }
  }, [card.id, previewMode, refreshGeneration]);

  // Measure swipe track width
  useEffect(() => {
    const el = trackRef.current;
    if (!el || !isTwoOptions) return;
    const measure = () => {
      const w = el.clientWidth;
      if (w > 64) {
        // Thumb is 52px + 5px padding each side -> half travel = (w - 62) / 2
        setMaxSwipeHalfPx(Math.max(48, (w - 62) / 2));
      }
    };
    measure();
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(measure);
      ro.observe(el);
      return () => ro.disconnect();
    }
  }, [isTwoOptions, hasVoted, undoMode]);

  // IntersectionObserver for impression, first_card_seen, and C4 once-per-session viewport entrance
  useEffect(() => {
    if (previewMode) return;
    const el = cardRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      viewedAtRef.current = Date.now();
      enteredCardsThisSession.add(card.id);
      setHasEntered(true);
      if (cardIndex === 0 && !firstCardSeenSentRef.current) {
        firstCardSeenSentRef.current = true;
        onFirstCardSeen?.(card.id);
      }
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            if (!enteredCardsThisSession.has(card.id)) {
              enteredCardsThisSession.add(card.id);
              setHasEntered(true);
            }
            if (!viewedAtRef.current) viewedAtRef.current = Date.now();
            if (entry.intersectionRatio >= 0.35) {
              if (!visibleEnterAtRef.current) {
                visibleEnterAtRef.current = Date.now();
              }
              if (!impressionSentRef.current) {
                impressionSentRef.current = true;
                onImpression?.(card.id, card.feedSource);
              }
            }
            if (cardIndex === 0 && !firstCardSeenSentRef.current) {
              firstCardSeenSentRef.current = true;
              onFirstCardSeen?.(card.id);
            }
          } else if (visibleEnterAtRef.current !== null) {
            const dwellMs = Date.now() - visibleEnterAtRef.current;
            visibleEnterAtRef.current = null;
            if (
              !hasVotedRef.current &&
              !fastSkipSentRef.current &&
              dwellMs >= 250 &&
              dwellMs < 2500
            ) {
              fastSkipSentRef.current = true;
              onFastSkip?.(card.id, card.category);
            }
          }
        }
      },
      { threshold: [0, 0.1, 0.35] }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [card.category, card.feedSource, card.id, cardIndex, onFastSkip, onFirstCardSeen, onImpression, previewMode]);

  const isClosedPoll = Boolean(card.isClosed || summary.isClosed);
  const showingPostVote = (hasVoted && !undoMode) || isClosedPoll;
  const showResultBars = showingPostVote && summary.showPercentages;

  useEffect(() => {
    if (previewMode || !showingPostVote || resultViewedSentRef.current) return;
    resultViewedSentRef.current = true;
    onResultViewed?.(card.id);
  }, [card.id, onResultViewed, previewMode, showingPostVote]);

  // Follow-up ("Satu pertanyaan singkat lagi") is suppressed for this release
  void submittingBehavior;
  void setSubmittingBehavior;
  void followUpShownSentRef;
  void onFollowUpShown;
  void onOpenFollowUp;
  void onBehaviorVote;

  // Play rising "ding" sound when freshly revealed result appears
  useEffect(() => {
    if (freshVoteReveal && showingPostVote && !dingPlayedForVoteRef.current) {
      dingPlayedForVoteRef.current = true;
      playResultDing();
    }
  }, [freshVoteReveal, showingPostVote]);

  // Countdown tick for 10s undo window
  const canUndo =
    !isClosedPoll &&
    hasVoted &&
    !summary.undoUsed &&
    !summary.locked &&
    summary.votedAt !== null &&
    nowTick - summary.votedAt < 10_000;

  useEffect(() => {
    if (!canUndo) return;
    const id = window.setInterval(() => setNowTick(Date.now()), 500);
    return () => window.clearInterval(id);
  }, [canUndo]);

  const castVote = useCallback(
    async (optionId: string, voteMethod?: 'swipe' | 'tap') => {
      if (previewMode || submittingChoice || isClosedPoll) return;
      if (hasVoted && !undoMode) return;

      const timeToVoteMs = viewedAtRef.current ? Math.max(0, Date.now() - viewedAtRef.current) : 1500;
      const displayedOptionOrder = displayedOptions.map((o) => o.id);

      // C3 & C11: Pop sound + 10ms Android vibrate on vote commit
      playVotePop();
      triggerHapticVote();
      setSubmittingChoice(optionId);
      setFreshVoteReveal(true);
      dingPlayedForVoteRef.current = false;

      try {
        await onVote({
          cardId: card.id,
          choice: optionId,
          displayedOptionOrder,
          timeToVoteMs,
          isUndoChange: undoMode,
          voteMethod: isTwoOptions ? voteMethod ?? 'tap' : undefined,
          feedSource: card.feedSource,
          openedContextSlide: openedContextSlideRef.current,
        });
        setUndoMode(false);
      } finally {
        setSubmittingChoice(null);
      }
    },
    [card.id, card.feedSource, displayedOptions, hasVoted, isClosedPoll, isTwoOptions, onVote, previewMode, submittingChoice, undoMode]
  );

  // 2-Option Swipe Track Pointer Handlers (B3)
  const handleSwipePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    if (previewMode || submittingChoice || (hasVoted && !undoMode)) return;
    if (!trackRef.current) return;
    const rect = trackRef.current.getBoundingClientRect();
    const maxHalf = Math.max(48, (rect.width - 62) / 2);
    setMaxSwipeHalfPx(maxHalf);

    e.currentTarget.setPointerCapture(e.pointerId);
    swipePointerRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      maxHalf,
      currentDx: 0,
    };
    setIsSwiping(true);
  };

  const handleSwipePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const st = swipePointerRef.current;
    if (!st || st.pointerId !== e.pointerId) return;
    const dx = Math.max(-st.maxHalf, Math.min(st.maxHalf, e.clientX - st.startX));
    st.currentDx = dx;
    setSwipeDragPx(dx);
  };

  const finishSwipePointer = (e: React.PointerEvent<HTMLDivElement>) => {
    const st = swipePointerRef.current;
    if (!st || st.pointerId !== e.pointerId) return;
    swipePointerRef.current = null;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore if already released
    }
    const ratio = st.maxHalf > 0 ? st.currentDx / st.maxHalf : 0;
    setIsSwiping(false);
    setSwipeDragPx(0);

    // Commit if dragged past 60% of half-track
    if (ratio <= -0.6 && displayedOptions[0]) {
      void castVote(displayedOptions[0].id, 'swipe');
    } else if (ratio >= 0.6 && displayedOptions[1]) {
      void castVote(displayedOptions[1].id, 'swipe');
    }
  };

  const handleSwipeKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (previewMode || submittingChoice || (hasVoted && !undoMode)) return;
    if (e.key === 'ArrowLeft' && displayedOptions[0]) {
      e.preventDefault();
      void castVote(displayedOptions[0].id, 'swipe');
    } else if (e.key === 'ArrowRight' && displayedOptions[1]) {
      e.preventDefault();
      void castVote(displayedOptions[1].id, 'swipe');
    }
  };

  const handleBehaviorClick = async (behaviorOptionId: string) => {
    if (previewMode || !onBehaviorVote || submittingBehavior || summary.userBehaviorChoice) return;
    setSubmittingBehavior(behaviorOptionId);
    try {
      await onBehaviorVote(card.id, behaviorOptionId);
    } finally {
      setSubmittingBehavior(null);
    }
  };

  const handleJumpToReasons = () => {
    setJumpToSlide((prev) => ({ index: 1, nonce: (prev?.nonce ?? 0) + 1 }));
  };

  const handleSaveToggle = () => {
    if (!isSaved) {
      playSaveTick();
      setSavePopNonce((n) => n + 1);
    }
    onToggleSave(card.id);
  };

  const selectedOptIndex = displayedOptions.findIndex((o) => o.id === summary.userChoice);
  const selectedOpt = selectedOptIndex >= 0 ? displayedOptions[selectedOptIndex] : null;
  const selectedTeamDisplayName = selectedOpt
    ? formatTeamNameShort(optionTeamNames.get(selectedOpt.id) || selectedOpt.label)
    : '';

  // Normalized swipe progress (-1 left .. +1 right)
  const swipeRatio = maxSwipeHalfPx > 0 ? swipeDragPx / maxSwipeHalfPx : 0;
  const leftSwipeStrength = Math.max(0, -swipeRatio);
  const rightSwipeStrength = Math.max(0, swipeRatio);

  // Stagger delay for refresh / category switch entrance (capped at 5 cards)
  const entranceDelaySec =
    refreshGeneration > 0 && !prefersReducedMotion ? Math.min(cardIndex, 5) * 0.055 : 0;

  // Crowd signal text: ALWAYS truthful to actual totalVotes
  const preVoteCrowdSignal =
    summary.totalVotes >= 1
      ? `${summary.totalVotes.toLocaleString('id-ID')} peserta sudah memilih${
          !card.isSensitive && (card.commentCount ?? 0) > 0
            ? ` · ${(card.commentCount ?? 0).toLocaleString('id-ID')} komentar`
            : ''
        }`
      : card.isPollOfTheDay
        ? `Tutup dalam ${hoursLeftWib} jam`
        : 'Jadi yang pertama memilih';

  // Helper to resolve option icon name safely
  const getIconName = (opt: PublicDebatePollCard['options'][number], idx: number) =>
    normalizeOptionIconName(opt.optionIcon) ?? inferOptionIconName(opt.label, card.category, idx);

  // Helper for 3D button inline style (selected vs unselected vs pre-vote)
  const build3DStyle = (spec: Team3DSpec, isSelected: boolean, isMutedUnselected: boolean) => {
    const baseShadow = `0 5px 0 ${spec.lipHex}, 0 10px 20px -6px ${spec.shadowRgba}`;
    const selectedRingShadow = `inset 0 0 0 3px #FFFFFF, ${baseShadow}`;
    return {
      background: `linear-gradient(180deg, ${spec.topHex} 0%, ${spec.bottomHex} 100%)`,
      boxShadow: isSelected ? selectedRingShadow : baseShadow,
      filter: isMutedUnselected ? 'saturate(30%)' : undefined,
      opacity: isMutedUnselected ? 0.6 : 1,
    } as React.CSSProperties;
  };

  // Provisional (< 10) natural Indonesian summary sentence
  const provisionalSummarySentence = useMemo(() => {
    const total = summary.totalVotes;
    if (total <= 0) return 'Belum ada suara masuk.';
    if (total === 1) {
      return hasVoted ? 'Kamu yang pertama memilih.' : 'Baru 1 peserta memilih.';
    }
    const entries = displayedOptions.map((opt) => ({
      opt,
      count:
        typeof summary.optionCounts?.[opt.id] === 'number'
          ? summary.optionCounts[opt.id]
          : summary.userChoice === opt.id
            ? 1
            : 0,
    }));
    const maxCount = Math.max(0, ...entries.map((e) => e.count));
    const leaders = entries.filter((e) => e.count === maxCount && maxCount > 0);
    if (summary.isTie || leaders.length > 1) {
      if (leaders.length === 2) {
        return `Seri: ${leaders[0].opt.label} dan ${leaders[1].opt.label} sama-sama ${maxCount.toLocaleString('id-ID')} suara.`;
      }
      return `Seri di ${maxCount.toLocaleString('id-ID')} suara dari ${total.toLocaleString('id-ID')} peserta.`;
    }
    if (leaders.length === 1) {
      return `${maxCount.toLocaleString('id-ID')} dari ${total.toLocaleString('id-ID')} peserta memilih ${leaders[0].opt.label}.`;
    }
    return `${total.toLocaleString('id-ID')} peserta sudah memilih.`;
  }, [displayedOptions, hasVoted, summary.isTie, summary.optionCounts, summary.totalVotes, summary.userChoice]);

  return (
    <motion.article
      ref={cardRef}
      id={`poll-card-${card.id}`}
      initial={
        shouldSkipInitialEntrance
          ? false
          : prefersReducedMotion
            ? { opacity: 0 }
            : { opacity: 0, y: 12 }
      }
      animate={
        hasEntered
          ? { opacity: 1, y: 0 }
          : prefersReducedMotion
            ? { opacity: 0 }
            : { opacity: 0, y: 12 }
      }
      transition={{
        duration: prefersReducedMotion ? 0.12 : MOTION_DURATION.base / 1000,
        delay: entranceDelaySec,
        ease: MOTION_EASE.out,
      }}
      className={
        fullScreenMode
          ? `h-full w-full flex flex-col justify-center gap-2.5 px-3 py-1.5 overflow-hidden ${
              isHighlighted
                ? 'rounded-[28px] bg-[#6B4BF5]/[0.06] ring-2 ring-[#6B4BF5]/40'
                : ''
            }`
          : `paham-card px-3 pb-6 border-b border-[#16131F]/[0.07] dark:border-white/[0.08] ${
              isHighlighted
                ? 'pt-3 rounded-[28px] bg-[#6B4BF5]/[0.06] ring-2 ring-[#6B4BF5]/40'
                : ''
            }`
      }
    >
      {/* 1. Cover Photo & Carousel (in fullScreenMode: fills remaining height, min 160px, max 60%) */}
      <div
        data-poll-cover-id={card.id}
        className={
          fullScreenMode ? 'flex-1 min-h-[160px] max-h-[60%] w-full flex flex-col' : 'w-full'
        }
      >
        <DebateCarousel
          title={card.title}
          category={card.category}
          coverImageUrl={card.coverImageUrl}
          coverImageAlt={card.coverImageAlt}
          coverIsAiGenerated={card.coverIsAiGenerated}
          isPollOfTheDay={card.isPollOfTheDay}
          suggestedByNickname={card.suggestedByNickname}
          isSponsored={card.isSponsored}
          sponsorName={card.sponsorName}
          narrativeText={narrativeText}
          cardSources={clickableCardSources}
          slides={orderedSlides}
          options={displayedOptions}
          heroVariant={heroVariant}
          compact={previewMode}
          titleAsH1={titleAsH1}
          fullScreenMode={fullScreenMode}
          jumpToSlide={jumpToSlide}
          showMascotTip={showMascotTip && !hasVoted}
          onDismissMascotTip={onDismissMascotTip}
          photoHintTooltip={
            showPhotoSwipeTooltip && showingPostVote
              ? 'Geser foto untuk baca alasan tiap tim'
              : null
          }
          onDismissPhotoHint={onDismissPhotoSwipeTooltip}
          enableFirstVisitPeek={isFirstVisit && cardIndex === 0 && !previewMode}
          isSaved={isSaved}
          savePopNonce={savePopNonce}
          onToggleSave={previewMode ? undefined : handleSaveToggle}
          onShare={previewMode ? undefined : () => onShare(card)}
          onMoreLikeThis={
            previewMode || !onMoreLikeThis ? undefined : () => onMoreLikeThis(card)
          }
          onLessOfThis={
            previewMode || !onLessOfThis ? undefined : () => onLessOfThis(card)
          }
          onSlideChange={(slideNumber, totalSlides) => {
            if (slideNumber > 1) {
              openedContextSlideRef.current = true;
            }
            if (slideNumber > 1 && showPhotoSwipeTooltip) {
              onDismissPhotoSwipeTooltip?.();
            }
            if (!previewMode) {
              onSlideViewed?.(card.id, slideNumber, totalSlides);
            }
          }}
        />
      </div>

      {/* 2. Vote Options & Results Zone */}
      <div className={fullScreenMode ? 'shrink-0 space-y-2' : 'mt-3.5 space-y-3'}>
        {/* Contextual 6s idle tooltip above options (shown once before first vote) */}
        {showVoteOptionTooltip && !showingPostVote && (
          <div className="flex justify-center -mb-1">
            <button
              type="button"
              onClick={() => onDismissVoteOptionTooltip?.()}
              className="relative inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#16131F] dark:bg-[#F8F7FB] text-white dark:text-[#16131F] text-[12px] font-semibold shadow-md cursor-pointer"
            >
              <span>Ketuk atau geser untuk memilih</span>
              <span
                aria-hidden="true"
                className="absolute left-1/2 -bottom-1 -translate-x-1/2 w-2.5 h-2.5 rotate-45 bg-[#16131F] dark:bg-[#F8F7FB]"
              />
            </button>
          </div>
        )}

        {/* === MODE A: 2 OPTIONS (Side-by-side 3D buttons + Swipe Track / Tug-of-War Bar) === */}
        {isTwoOptions && (
          <div className={fullScreenMode ? 'space-y-2' : 'space-y-3'} role="group" aria-label={card.question}>
            <div className={fullScreenMode ? 'grid grid-cols-2 gap-2.5' : 'grid grid-cols-2 gap-3'}>
              {displayedOptions.map((opt, idx) => {
                const spec = getTeam3DSpec(idx);
                const isSelected = showingPostVote && summary.userChoice === opt.id;
                const isMutedUnselected = showingPostVote && summary.userChoice !== opt.id;
                const isRightOption = idx === 1;
                const iconName = getIconName(opt, idx);
                const shortLabel = clampTwoOptionLabel(opt.label);
                const dragScale =
                  !showingPostVote && !prefersReducedMotion
                    ? 1 + (idx === 0 ? leftSwipeStrength : rightSwipeStrength) * 0.04
                    : 1;

                return (
                  <motion.button
                    key={opt.id}
                    type="button"
                    disabled={Boolean(submittingChoice) || showingPostVote}
                    onClick={() => void castVote(opt.id, 'tap')}
                    animate={{ scale: dragScale }}
                    transition={isSwiping ? { duration: 0.04 } : SPRING_SOFT}
                    style={build3DStyle(spec, isSelected, isMutedUnselected)}
                    className={`kurioz-btn-3d relative ${
                      fullScreenMode
                        ? showingPostVote
                          ? 'kurioz-fs-2opt-btn min-h-[46px] py-1.5 rounded-[17px]'
                          : 'kurioz-fs-2opt-btn min-h-[50px] py-2 rounded-[18px]'
                        : 'min-h-[54px] py-2 rounded-[20px]'
                    } h-auto w-full px-2.5 flex items-center gap-2 text-white cursor-pointer disabled:cursor-default focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#6B4BF5] ${
                      isRightOption ? 'flex-row-reverse justify-between' : 'justify-start'
                    } ${isPulsingOptions && !showingPostVote ? 'kurioz-option-pulse-2x' : ''}`}
                  >
                    <motion.span
                      animate={
                        isSelected && freshVoteReveal && !prefersReducedMotion
                          ? { scale: [0.85, 1.08, 1] }
                          : { scale: 1 }
                      }
                      transition={{ type: 'tween', duration: 0.28, times: [0, 0.55, 1], ease: MOTION_EASE.out }}
                      style={
                        isSelected
                          ? { backgroundColor: '#FFFFFF', color: spec.darkIconHex }
                          : { backgroundColor: 'rgba(255, 255, 255, 0.24)', color: '#FFFFFF' }
                      }
                      className="w-[30px] h-[30px] rounded-[9px] flex items-center justify-center shrink-0"
                    >
                      {isSelected ? (
                        <Check className="w-[16px] h-[16px]" strokeWidth={2.8} aria-hidden="true" />
                      ) : (
                        <OptionLineIcon name={iconName} className="w-[16px] h-[16px]" strokeWidth={2.2} />
                      )}
                    </motion.span>
                    <span
                      className={`flex-1 min-w-0 text-[13.5px] font-semibold leading-[1.2] tracking-[-0.01em] text-white break-words ${
                        isRightOption ? 'text-right pl-0.5' : 'text-left pr-0.5'
                      }`}
                    >
                      {shortLabel}
                    </span>
                  </motion.button>
                );
              })}
            </div>

            {/* Below 2-opt buttons: Swipe Track (pre-vote) OR Dark Luminous Left-to-Right Result Bar (post-vote) */}
            {showResultBars ? (
              (() => {
                const opt1 = displayedOptions[0];
                const opt2 = displayedOptions[1];
                const pct1 = summary.optionPercentages[opt1.id] ?? 50;
                const pct2 = summary.optionPercentages[opt2.id] ?? 100 - pct1;
                const opt1Selected = summary.userChoice === opt1.id;
                const opt2Selected = summary.userChoice === opt2.id;

                return (
                  <TwoOptionLuminousResult
                    leftLabel={opt1.label}
                    rightLabel={opt2.label}
                    leftPct={pct1}
                    rightPct={pct2}
                    leftSelected={opt1Selected}
                    rightSelected={opt2Selected}
                    totalVotes={summary.totalVotes}
                    isTie={Boolean(summary.isTie || pct1 === pct2)}
                    animateFromLeft
                    reducedMotion={prefersReducedMotion}
                    lowEnd={lowEnd}
                    compact={fullScreenMode}
                  />
                );
              })()
            ) : !showingPostVote ? (
              <div className="space-y-1.5">
                {/* Swipe Track (isolated horizontal gesture; never triggers carousel) */}
                <div
                  ref={trackRef}
                  role="slider"
                  tabIndex={0}
                  aria-label={`Geser ke kiri untuk memilih ${displayedOptions[0]?.label}, atau ke kanan untuk memilih ${displayedOptions[1]?.label}`}
                  aria-valuemin={-100}
                  aria-valuemax={100}
                  aria-valuenow={Math.round(swipeRatio * 100)}
                  onKeyDown={handleSwipeKeyDown}
                  onPointerDown={handleSwipePointerDown}
                  onPointerMove={handleSwipePointerMove}
                  onPointerUp={finishSwipePointer}
                  onPointerCancel={finishSwipePointer}
                  onTouchStart={(e) => e.stopPropagation()}
                  className={`relative ${
                    fullScreenMode ? 'kurioz-fs-swipe-track h-[52px]' : 'h-[62px]'
                  } w-full rounded-full bg-[#ECE8F7] dark:bg-[#261F38] flex items-center justify-center overflow-hidden touch-none select-none cursor-grab active:cursor-grabbing focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#6B4BF5]`}
                >
                  {/* Directional Color Glow while dragging (disabled on low-end / reduced motion) */}
                  {!lowEnd && !prefersReducedMotion && leftSwipeStrength > 0.02 && (
                    <div
                      aria-hidden="true"
                      style={{
                        opacity: Math.min(0.85, leftSwipeStrength * 0.9),
                        background: `linear-gradient(90deg, ${TEAM_3D_PALETTE[0].glowRgba} 0%, transparent 72%)`,
                      }}
                      className="absolute inset-0 pointer-events-none"
                    />
                  )}
                  {!lowEnd && !prefersReducedMotion && rightSwipeStrength > 0.02 && (
                    <div
                      aria-hidden="true"
                      style={{
                        opacity: Math.min(0.85, rightSwipeStrength * 0.9),
                        background: `linear-gradient(270deg, ${TEAM_3D_PALETTE[1].glowRgba} 0%, transparent 72%)`,
                      }}
                      className="absolute inset-0 pointer-events-none"
                    />
                  )}

                  {/* Center White Circular Thumb */}
                  <motion.div
                    animate={{
                      x: swipeDragPx,
                      scale: isSwiping ? 1.05 : 1,
                    }}
                    transition={
                      isSwiping
                        ? { duration: 0 }
                        : prefersReducedMotion
                          ? { duration: 0.12 }
                          : SPRING_SOFT
                    }
                    className={`relative z-10 ${
                      fullScreenMode ? 'w-[44px] h-[44px]' : 'w-[52px] h-[52px]'
                    } rounded-full bg-white dark:bg-[#F8F7FB] text-[#16131F] flex items-center justify-center shadow-[0_3px_0_#D6D0E8,0_6px_14px_rgba(22,19,31,0.12)]`}
                  >
                    <ChevronsLeftRight className="w-5 h-5" strokeWidth={2.2} />
                  </motion.div>
                </div>

                {/* B3: Hint text shown ONLY while user has < 3 total votes */}
                {totalUserVotes < 3 && (
                  <p className="text-center text-[12px] font-medium text-[#6B6679] dark:text-[#A9A2BD]">
                    Geser ke pilihanmu, atau ketuk salah satu tim
                  </p>
                )}
              </div>
            ) : null}
          </div>
        )}

        {/* === MODE B: 3 OPTIONS (Pre-vote 3D Stack -> Post-vote Dark Luminous Result Meter) === */}
        {!isTwoOptions && !isFourOptions && (
          showResultBars ? (
            (() => {
              const maxPct = Math.max(
                0,
                ...displayedOptions.map((o) => summary.optionPercentages[o.id] ?? 0)
              );
              return (
                <MultiOptionLuminousResults
                  items={displayedOptions.map((opt, idx) => ({
                    id: opt.id,
                    label: opt.label,
                    pct: summary.optionPercentages[opt.id] ?? 0,
                    iconName: getIconName(opt, idx),
                    isSelected: summary.userChoice === opt.id,
                    isLeader: (summary.optionPercentages[opt.id] ?? 0) === maxPct && maxPct > 0,
                  }))}
                  totalVotes={summary.totalVotes}
                  isTie={Boolean(summary.isTie)}
                  animateFromLeft
                  reducedMotion={prefersReducedMotion}
                  lowEnd={lowEnd}
                  compact={fullScreenMode}
                />
              );
            })()
          ) : fullScreenMode && showingPostVote ? null : (
            <div className={fullScreenMode ? 'flex flex-col gap-2' : 'flex flex-col gap-3'} role="group" aria-label={card.question}>
              {displayedOptions.map((opt, idx) => {
                const spec = getTeam3DSpec(idx);
                const isSelected = showingPostVote && summary.userChoice === opt.id;
                const isMutedUnselected = showingPostVote && summary.userChoice !== opt.id;
                const iconName = getIconName(opt, idx);

                return (
                  <button
                    key={opt.id}
                    type="button"
                    disabled={Boolean(submittingChoice) || showingPostVote}
                    onClick={() => void castVote(opt.id, 'tap')}
                    style={build3DStyle(spec, isSelected, isMutedUnselected)}
                    className={`kurioz-btn-3d relative ${
                      fullScreenMode
                        ? 'kurioz-fs-3opt-btn min-h-[48px] py-2 rounded-[17px]'
                        : 'min-h-[56px] py-2.5 rounded-[20px]'
                    } h-auto w-full px-3.5 flex items-center gap-3 text-left text-white cursor-pointer disabled:cursor-default focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#6B4BF5] ${
                      isPulsingOptions && !showingPostVote ? 'kurioz-option-pulse-2x' : ''
                    }`}
                  >
                    <motion.span
                      animate={
                        isSelected && freshVoteReveal && !prefersReducedMotion
                          ? { scale: [0.85, 1.08, 1] }
                          : { scale: 1 }
                      }
                      transition={{ type: 'tween', duration: 0.28, times: [0, 0.55, 1], ease: MOTION_EASE.out }}
                      style={
                        isSelected
                          ? { backgroundColor: '#FFFFFF', color: spec.darkIconHex }
                          : { backgroundColor: 'rgba(255, 255, 255, 0.24)', color: '#FFFFFF' }
                      }
                      className="w-[32px] h-[32px] rounded-[10px] flex items-center justify-center shrink-0"
                    >
                      {isSelected ? (
                        <Check className="w-[17px] h-[17px]" strokeWidth={2.8} aria-hidden="true" />
                      ) : (
                        <OptionLineIcon name={iconName} className="w-[17px] h-[17px]" strokeWidth={2.2} />
                      )}
                    </motion.span>

                    <span className="flex-1 min-w-0 text-[14px] font-semibold leading-[1.22] text-white break-words">
                      {opt.label}
                    </span>
                  </button>
                );
              })}
            </div>
          )
        )}

        {/* === MODE C: 4 OPTIONS (Pre-vote 2×2 3D Grid -> Post-vote Dark Luminous Result Meter) === */}
        {isFourOptions && (
          showResultBars ? (
            (() => {
              const maxPct = Math.max(
                0,
                ...displayedOptions.map((o) => summary.optionPercentages[o.id] ?? 0)
              );
              return (
                <MultiOptionLuminousResults
                  items={displayedOptions.map((opt, idx) => ({
                    id: opt.id,
                    label: opt.label,
                    pct: summary.optionPercentages[opt.id] ?? 0,
                    iconName: getIconName(opt, idx),
                    isSelected: summary.userChoice === opt.id,
                    isLeader: (summary.optionPercentages[opt.id] ?? 0) === maxPct && maxPct > 0,
                  }))}
                  totalVotes={summary.totalVotes}
                  isTie={Boolean(summary.isTie)}
                  animateFromLeft
                  reducedMotion={prefersReducedMotion}
                  lowEnd={lowEnd}
                  compact={fullScreenMode}
                />
              );
            })()
          ) : fullScreenMode && showingPostVote ? null : (
            <div className={fullScreenMode ? 'grid grid-cols-2 gap-2' : 'grid grid-cols-2 gap-3'} role="group" aria-label={card.question}>
              {displayedOptions.map((opt, idx) => {
                const spec = getTeam3DSpec(idx);
                const isSelected = showingPostVote && summary.userChoice === opt.id;
                const isMutedUnselected = showingPostVote && summary.userChoice !== opt.id;
                const iconName = getIconName(opt, idx);

                return (
                  <button
                    key={opt.id}
                    type="button"
                    disabled={Boolean(submittingChoice) || showingPostVote}
                    onClick={() => void castVote(opt.id, 'tap')}
                    style={build3DStyle(spec, isSelected, isMutedUnselected)}
                    className={`kurioz-btn-3d relative ${
                      fullScreenMode
                        ? 'kurioz-fs-4opt-tile min-h-[82px] h-auto rounded-[17px] p-2.5 pb-3'
                        : 'min-h-[104px] h-auto rounded-[20px] p-3.5 pb-4'
                    } w-full flex flex-col justify-between gap-2 text-left text-white cursor-pointer disabled:cursor-default focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#6B4BF5] ${
                      isPulsingOptions && !showingPostVote ? 'kurioz-option-pulse-2x' : ''
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <motion.span
                        animate={
                          isSelected && freshVoteReveal && !prefersReducedMotion
                            ? { scale: [0.85, 1.08, 1] }
                            : { scale: 1 }
                        }
                        transition={{ type: 'tween', duration: 0.28, times: [0, 0.55, 1], ease: MOTION_EASE.out }}
                        style={
                          isSelected
                            ? { backgroundColor: '#FFFFFF', color: spec.darkIconHex }
                            : { backgroundColor: 'rgba(255, 255, 255, 0.24)', color: '#FFFFFF' }
                        }
                        className={`${
                          fullScreenMode ? 'w-[28px] h-[28px] rounded-[8px]' : 'w-[34px] h-[34px] rounded-[11px]'
                        } flex items-center justify-center shrink-0`}
                      >
                        {isSelected ? (
                          <Check
                            className={fullScreenMode ? 'w-[15px] h-[15px]' : 'w-[18px] h-[18px]'}
                            strokeWidth={2.8}
                            aria-hidden="true"
                          />
                        ) : (
                          <OptionLineIcon
                            name={iconName}
                            className={fullScreenMode ? 'w-[15px] h-[15px]' : 'w-[18px] h-[18px]'}
                            strokeWidth={2.2}
                          />
                        )}
                      </motion.span>
                    </div>

                    <span
                      className={`${
                        fullScreenMode ? 'text-[12.5px]' : 'text-[13.5px]'
                      } font-semibold leading-[1.2] tracking-[-0.01em] text-white break-words`}
                    >
                      {opt.label}
                    </span>
                  </button>
                );
              })}
            </div>
          )
        )}

        {/* === FOOTER ROW: PRE-VOTE (A1 & A2) === */}
        {!showingPostVote && (
          <div className="pt-0.5 flex items-center justify-between gap-2 text-[13px]">
            <span className="min-w-0 truncate text-[#6B6679] dark:text-[#A9A2BD] tabular-nums">
              {preVoteCrowdSignal}
            </span>
            <button
              type="button"
              onClick={handleJumpToReasons}
              className="shrink-0 font-semibold text-[#4F2FD6] dark:text-[#C5B3FF] hover:underline cursor-pointer py-1"
            >
              Alasan tiap tim
            </button>
          </div>
        )}

        {/* === FOOTER ROW & DETAILS: POST-VOTE (Zero height growth in fullScreenMode) === */}
        {showingPostVote && (
          <motion.div
            initial={
              freshVoteReveal && !prefersReducedMotion
                ? { opacity: 0, y: 6 }
                : { opacity: 1, y: 0 }
            }
            animate={{ opacity: 1, y: 0 }}
            transition={{
              duration: prefersReducedMotion ? 0.12 : MOTION_DURATION.base / 1000,
              delay: freshVoteReveal && !prefersReducedMotion ? 0.24 : 0,
              ease: MOTION_EASE.out,
            }}
            className={fullScreenMode ? 'space-y-2' : 'space-y-2.5 pt-0.5'}
          >
            {/* Provisional results (< 10 suara): ALWAYS show count per option with "Hasil sementara" label */}
            {!summary.showPercentages && (
              <div
                data-testid="provisional-vote-results"
                className={`${
                  fullScreenMode
                    ? 'rounded-[18px] px-3 py-2 space-y-1.5'
                    : 'rounded-2xl px-3.5 py-3 space-y-2'
                } bg-[#161614] border border-white/[0.08]`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11.5px] font-semibold text-[#E3FA98]">
                    {isClosedPoll ? 'Polling ditutup' : 'Hasil sementara'}
                  </span>
                  <span className="text-[11px] font-medium tabular-nums text-[#B4B4AE]">
                    {summary.totalVotes.toLocaleString('id-ID')} peserta
                  </span>
                </div>
                <p className="text-[12px] leading-snug text-[#E5E3EE]">
                  {provisionalSummarySentence}
                </p>
                <div className={fullScreenMode ? 'space-y-1' : 'space-y-2'}>
                  {displayedOptions.map((opt) => {
                    const isMine = summary.userChoice === opt.id;
                    const rawCount = summary.optionCounts?.[opt.id];
                    const count =
                      typeof rawCount === 'number'
                        ? rawCount
                        : isMine
                          ? Math.max(1, summary.totalVotes === 1 ? 1 : 0)
                          : 0;
                    const denom = Math.max(1, summary.totalVotes);
                    const widthPct = count > 0 ? Math.max(8, Math.round((count / denom) * 100)) : 0;

                    return (
                      <div key={opt.id} className="space-y-0.5">
                        <div className="flex items-baseline justify-between gap-2 text-[12.5px]">
                          <span
                            className={`min-w-0 break-words leading-snug ${
                              isMine ? 'font-semibold text-white' : 'font-medium text-[#D0D0CB]'
                            }`}
                          >
                            {opt.label}
                          </span>
                          <span
                            className={`shrink-0 tabular-nums text-[12px] font-bold ${
                              isMine ? 'text-[#E3FA98]' : 'text-[#A8A8A2]'
                            }`}
                          >
                            {count.toLocaleString('id-ID')} peserta
                          </span>
                        </div>
                        <div className="h-[5px] w-full rounded-full bg-white/[0.1] overflow-hidden">
                          <motion.div
                            initial={prefersReducedMotion ? false : { width: 0 }}
                            animate={{ width: `${widthPct}%` }}
                            transition={{
                              duration: prefersReducedMotion ? 0.12 : 0.45,
                              ease: MOTION_EASE.out,
                            }}
                            className={`h-full rounded-full ${
                              isMine ? 'bg-[#C9F763]' : 'bg-white/35'
                            }`}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Main Bottom Row: "Kamu Tim X" (or "Polling sudah ditutup") left · "Lihat obrolan (n)" right */}
            <div className="flex items-center justify-between gap-2 text-[13px]">
              <p className="min-w-0 truncate text-[#6B6679] dark:text-[#A9A2BD]">
                {isClosedPoll && !hasVoted ? (
                  <strong className="font-semibold text-[#595270] dark:text-[#C5BED8]">
                    Polling sudah ditutup
                  </strong>
                ) : (
                  <>
                    <span>Kamu </span>
                    <strong className="font-semibold text-[#4F2FD6] dark:text-[#C5B3FF]">
                      {selectedTeamDisplayName}
                    </strong>
                    {isClosedPoll && (
                      <span className="ml-1.5 text-[11.5px] text-[#6B6679] dark:text-[#A9A2BD]">
                        · Ditutup
                      </span>
                    )}
                  </>
                )}
              </p>

              <div className="flex items-center gap-2 shrink-0">
                {canUndo && (
                  <button
                    type="button"
                    data-auto-advance-action="undo"
                    onClick={() => {
                      onUndoStart?.(card.id);
                      setUndoMode(true);
                    }}
                    className="px-2 py-0.5 rounded-full border border-[#16131F]/15 dark:border-white/20 text-[11.5px] font-semibold text-[#6B6679] dark:text-[#C5BED8] hover:bg-black/5 dark:hover:bg-white/10 transition-colors cursor-pointer"
                  >
                    Ulangi
                  </button>
                )}

                {!card.isSensitive && !previewMode && onOpenComments && hasVoted ? (
                  <button
                    type="button"
                    data-auto-advance-action="open_comments"
                    onClick={() => onOpenComments(card)}
                    className="font-semibold text-[#4F2FD6] dark:text-[#C5B3FF] hover:underline cursor-pointer py-0.5"
                  >
                    {(card.commentCount ?? 0) > 0
                      ? `Lihat obrolan (${(card.commentCount ?? 0).toLocaleString('id-ID')})`
                      : 'Lihat obrolan'}
                  </button>
                ) : (
                  <button
                    type="button"
                    data-auto-advance-action="carousel_swipe"
                    onClick={handleJumpToReasons}
                    className="font-semibold text-[#4F2FD6] dark:text-[#C5B3FF] hover:underline cursor-pointer py-0.5"
                  >
                    Alasan tiap tim
                  </button>
                )}
              </div>
            </div>

            {/* Extra detail blocks only in non-fullscreen (Explore / Tersimpan) views */}
            {!fullScreenMode && summary.segmentHighlight && (
              <p className="text-[12.5px] font-medium text-[#4F2FD6] dark:text-[#C5B3FF]">
                {summary.segmentHighlight}
              </p>
            )}

            {!fullScreenMode && card.takeawayOneLiner && (
              <div className="rounded-2xl bg-[#FFF8E6] dark:bg-[#2E2514] border border-[#FFC83B]/40 dark:border-[#FFC83B]/20 px-3 py-2 flex items-start gap-2">
                <Lightbulb className="w-4 h-4 text-[#B87A00] dark:text-[#FFC83B] shrink-0 mt-0.5" />
                <p className="text-[12.5px] leading-snug text-[#3B2A06] dark:text-[#FFF0C2]">
                  <strong className="font-semibold">Tahukah kamu:</strong> {card.takeawayOneLiner}
                </p>
              </div>
            )}

            {!fullScreenMode && !previewMode && (
              <div className="flex items-center justify-between gap-2 pt-0.5">
                <button
                  type="button"
                  data-auto-advance-action="share"
                  onClick={() => onShare(card)}
                  className="kurioz-cta inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#ECE8F7] hover:bg-[#E1DAF5] dark:bg-white/10 dark:hover:bg-white/15 text-[#4F2FD6] dark:text-[#DFD5FF] text-[12.5px] font-semibold transition-colors cursor-pointer"
                >
                  <Share2 className="w-3.5 h-3.5" />
                  <span>Bagikan hasil</span>
                </button>
                {summary.totalVotes >= 10 && (
                  <span className="text-[12px] tabular-nums text-[#6B6679] dark:text-[#9F97B8]">
                    {summary.totalVotes.toLocaleString('id-ID')} peserta
                  </span>
                )}
              </div>
            )}

            {/* Single compact post-vote action bar (First voter OR Next unvoted question OR End of feed) */}
            {!previewMode && !isClosedPoll && hasVoted && summary.totalVotes <= 1 ? (
              <div className="rounded-2xl bg-[#EFEAFA] dark:bg-[#241B38] border border-[#6B4BF5]/20 dark:border-[#9D7BFF]/25 px-3 py-2 flex items-center justify-between gap-2">
                <p className="text-[12px] font-semibold text-[#2A1D4D] dark:text-[#E5DCFF] leading-snug">
                  Kamu yang pertama memilih
                </p>
                <button
                  type="button"
                  data-auto-advance-action="share"
                  onClick={() => onShare(card)}
                  className="kurioz-cta shrink-0 inline-flex items-center gap-1 px-3 py-1 rounded-full bg-[#6B4BF5] hover:bg-[#5B3CE0] text-white text-[12px] font-semibold cursor-pointer min-h-[34px]"
                >
                  <Share2 className="w-3 h-3" />
                  <span>Ajak teman menjawab</span>
                </button>
              </div>
            ) : !previewMode && hasNextUnvotedCard && onNextDebate ? (
              <button
                type="button"
                data-auto-advance-next-btn="true"
                onClick={() => onNextDebate(card.id)}
                className={`kurioz-cta w-full ${
                  fullScreenMode ? 'min-h-[38px] rounded-[14px] text-[13px]' : 'min-h-[44px] rounded-2xl text-[13.5px]'
                } px-4 bg-white dark:bg-[#1E172C] border border-[#6B4BF5]/25 dark:border-[#9D7BFF]/30 hover:border-[#6B4BF5]/55 text-[#4F2FD6] dark:text-[#D5C6FF] font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer shadow-[0_2px_8px_rgba(107,75,245,0.08)]`}
              >
                <span>Polling berikutnya</span>
                {autoAdvanceCounting && !prefersReducedMotion ? (
                  <AutoAdvanceCountdownRing
                    durationMs={autoAdvanceDurationMs}
                    runKey={autoAdvanceKey}
                  />
                ) : (
                  <ArrowDown className="w-4 h-4 shrink-0" strokeWidth={2.4} />
                )}
              </button>
            ) : !previewMode && !hasNextUnvotedCard && isLastFeedCard ? (
              <div className="rounded-2xl bg-white dark:bg-[#1E172C] border border-[#16131F]/10 dark:border-white/12 px-3 py-2 flex items-center justify-between gap-2.5">
                <p className="text-[12.5px] font-semibold text-[#16131F] dark:text-[#F8F7FB] leading-snug">
                  Kamu sudah menjawab semua polling hari ini
                </p>
                {onExploreMore && (
                  <button
                    type="button"
                    onClick={onExploreMore}
                    className="kurioz-cta shrink-0 inline-flex items-center gap-1 px-3 py-1 rounded-full bg-[#6B4BF5] hover:bg-[#5B3CE0] text-white text-[12px] font-semibold cursor-pointer min-h-[32px]"
                  >
                    <Compass className="w-3.5 h-3.5" />
                    <span>Jelajah</span>
                  </button>
                )}
              </div>
            ) : null}
          </motion.div>
        )}
      </div>
    </motion.article>
  );
}
