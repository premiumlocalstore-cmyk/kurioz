import type { PublicDebateFeedCard } from '../components/paham/DebatePollCard';
import { getEffectiveStreak, getLocalDateKey, shiftDateKey, type UserPersonalizationState } from './personalization';

export interface ParticipatedDebateItem {
  card: PublicDebateFeedCard;
  choice: string;
  optionLabel: string;
  votedAt: number;
  totalVotes: number;
  showPercentages: boolean;
  selectedPct: number;
  selectedCount: number;
  isMajority: boolean;
}

export interface DebateAchievementStatus {
  id:
    | 'debat-pertama'
    | 'rutin-3-hari'
    | 'pekan-konsisten'
    | 'penyebar'
    | 'alasan-terbaik'
    | 'kolektor';
  title: string;
  description: string;
  current: number;
  target: number;
  unlocked: boolean;
  progressLabel: string;
}

export interface WeekDayDot {
  dateKey: string;
  letter: string;
  fullLabel: string;
  isActive: boolean;
  isToday: boolean;
}

export interface UnifiedDebateProfileStats {
  participatedDebates: ParticipatedDebateItem[];
  debatesCount: number;
  evaluatedCount: number;
  matchedMajorityCount: number;
  categoryInterests: Array<{ category: string; count: number }>;
  savedDebateCount: number;
  effectiveStreak: number;
  longestStreak: number;
  weekDays: WeekDayDot[];
  achievements: DebateAchievementStatus[];
  unlockedAchievementsCount: number;
}

const WEEK_LETTERS_MON_SUN: Array<{ letter: string; fullLabel: string }> = [
  { letter: 'S', fullLabel: 'Senin' },
  { letter: 'S', fullLabel: 'Selasa' },
  { letter: 'R', fullLabel: 'Rabu' },
  { letter: 'K', fullLabel: 'Kamis' },
  { letter: 'J', fullLabel: 'Jumat' },
  { letter: 'S', fullLabel: 'Sabtu' },
  { letter: 'M', fullLabel: 'Minggu' },
];

/**
 * Computes Monday..Sunday of the current local week for the "Minggu ini" 7-dot strip.
 */
export function buildCurrentWeekDots(activeDates: string[], todayKey: string = getLocalDateKey()): WeekDayDot[] {
  const [y, m, d] = todayKey.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  // UTC getUTCDay(): 0 = Sun, 1 = Mon, ..., 6 = Sat -> offset back to Monday
  const offsetToMonday = (dt.getUTCDay() + 6) % 7;
  const mondayKey = shiftDateKey(todayKey, -offsetToMonday);
  const activeSet = new Set(activeDates);

  return WEEK_LETTERS_MON_SUN.map((info, idx) => {
    const dateKey = shiftDateKey(mondayKey, idx);
    return {
      dateKey,
      letter: info.letter,
      fullLabel: info.fullLabel,
      isActive: activeSet.has(dateKey),
      isToday: dateKey === todayKey,
    };
  });
}

/**
 * Single source of truth for all Profile & Sub-page debate stats:
 * - "Debat diikuti" count
 * - "Pilihanmu vs mayoritas" summary & 5 latest debates
 * - Badge "Debat pertama"
 * - "Minat otomatis" category distribution
 */
export function computeUnifiedDebateProfileStats(
  cards: PublicDebateFeedCard[],
  personalization: UserPersonalizationState
): UnifiedDebateProfileStats {
  const votedPolls = personalization.votedPolls ?? {};
  const votedPollMeta = personalization.votedPollMeta ?? {};
  const participated: ParticipatedDebateItem[] = [];

  for (let idx = 0; idx < cards.length; idx += 1) {
    const card = cards[idx];
    const serverChoice = card.voteSummary?.userChoice ?? null;
    const localChoice = votedPolls[card.id] ?? null;
    const choice = serverChoice || localChoice;
    if (!choice) continue;

    const optionObj = card.options.find((o) => o.id === choice);
    const optionLabel = optionObj?.label ?? choice;
    const summary = card.voteSummary;
    const totalVotes = summary?.totalVotes ?? card.totalVotes ?? 0;
    const showPercentages = Boolean(summary?.showPercentages);
    const pctMap = summary?.optionPercentages ?? {};
    const countsMap = summary?.optionCounts ?? {};
    const selectedPct = showPercentages ? (pctMap[choice] ?? 0) : 0;
    const selectedCount = countsMap[choice] ?? (totalVotes > 0 ? 1 : 0);

    let maxPct = 0;
    if (showPercentages) {
      for (const opt of card.options) {
        const p = pctMap[opt.id] ?? 0;
        if (p > maxPct) maxPct = p;
      }
    }
    const isMajority = showPercentages && maxPct > 0 && selectedPct >= maxPct;

    const votedAt =
      (typeof summary?.votedAt === 'number' && summary.votedAt > 0 ? summary.votedAt : 0) ||
      (typeof votedPollMeta[card.id]?.votedAt === 'number' ? votedPollMeta[card.id].votedAt : 0) ||
      (cards.length - idx);

    participated.push({
      card,
      choice,
      optionLabel,
      votedAt,
      totalVotes,
      showPercentages,
      selectedPct,
      selectedCount,
      isMajority,
    });
  }

  // Sort most recently voted first
  participated.sort((a, b) => b.votedAt - a.votedAt);

  const localOrCardDebateCount = Math.max(
    participated.length,
    Object.keys(votedPolls).length
  );
  const debatesCount =
    typeof personalization.serverVoteCount === 'number' &&
    Number.isFinite(personalization.serverVoteCount)
      ? personalization.serverVoteCount
      : localOrCardDebateCount;
  const evaluated = participated.filter((item) => item.showPercentages);
  const evaluatedCount = evaluated.length;
  const matchedMajorityCount = evaluated.filter((item) => item.isMajority).length;

  // Automatic topic interests computed directly from the exact same participated debates
  const categoryMap = new Map<string, number>();
  for (const item of participated) {
    const cat = item.card.category;
    categoryMap.set(cat, (categoryMap.get(cat) ?? 0) + 1);
  }
  const categoryInterests = Array.from(categoryMap.entries())
    .map(([category, count]) => ({ category, count }))
    .sort((a, b) => b.count - a.count || a.category.localeCompare(b.category));

  const cardIdSet = new Set(cards.map((c) => c.id));
  const savedDebateCount =
    cards.length > 0
      ? (personalization.savedIds ?? []).filter((id) => cardIdSet.has(id)).length
      : (personalization.savedIds ?? []).length;

  const effectiveStreak = getEffectiveStreak(
    personalization.streak,
    personalization.streakShields
  );
  const longestStreak = Math.max(effectiveStreak, personalization.streak.longestStreak ?? 0);
  const bestStreak = Math.max(effectiveStreak, longestStreak);

  const history = personalization.pointsHistory ?? [];
  const shareOpenCount = history.filter((e) => e.kind === 'poll_share_open').length;
  const commentLikesCount = history.filter((e) => e.kind === 'comment_liked').length;

  const achievements: DebateAchievementStatus[] = [
    {
      id: 'debat-pertama',
      title: 'Opini pertama',
      description: 'Beri 1 pendapat di Kurioz',
      current: Math.min(debatesCount, 1),
      target: 1,
      unlocked: debatesCount >= 1,
      progressLabel: debatesCount >= 1 ? 'Tercapai' : `${debatesCount}/1`,
    },
    {
      id: 'rutin-3-hari',
      title: 'Rutin 3 hari',
      description: 'Streak aktif 3 hari berturut-turut',
      current: Math.min(bestStreak, 3),
      target: 3,
      unlocked: bestStreak >= 3,
      progressLabel: bestStreak >= 3 ? 'Tercapai' : `${bestStreak}/3`,
    },
    {
      id: 'pekan-konsisten',
      title: 'Pekan konsisten',
      description: 'Streak aktif 7 hari berturut-turut',
      current: Math.min(bestStreak, 7),
      target: 7,
      unlocked: bestStreak >= 7,
      progressLabel: bestStreak >= 7 ? 'Tercapai' : `${bestStreak}/7`,
    },
    {
      id: 'penyebar',
      title: 'Penyebar',
      description: 'Hasil yang kamu bagikan dibuka 3x',
      current: Math.min(shareOpenCount, 3),
      target: 3,
      unlocked: shareOpenCount >= 3,
      progressLabel: shareOpenCount >= 3 ? 'Tercapai' : `${shareOpenCount}/3`,
    },
    {
      id: 'alasan-terbaik',
      title: 'Alasan terbaik',
      description: 'Komentarmu disukai 5x',
      current: Math.min(commentLikesCount, 5),
      target: 5,
      unlocked: commentLikesCount >= 5,
      progressLabel: commentLikesCount >= 5 ? 'Tercapai' : `${commentLikesCount}/5`,
    },
    {
      id: 'kolektor',
      title: 'Kolektor',
      description: 'Simpan 3 pertanyaan',
      current: Math.min(savedDebateCount, 3),
      target: 3,
      unlocked: savedDebateCount >= 3,
      progressLabel: savedDebateCount >= 3 ? 'Tercapai' : `${savedDebateCount}/3`,
    },
  ];

  const unlockedAchievementsCount = achievements.filter((a) => a.unlocked).length;
  const weekDays = buildCurrentWeekDots(personalization.streak.activeDates ?? []);

  return {
    participatedDebates: participated,
    debatesCount,
    evaluatedCount,
    matchedMajorityCount,
    categoryInterests,
    savedDebateCount,
    effectiveStreak,
    longestStreak,
    weekDays,
    achievements,
    unlockedAchievementsCount,
  };
}
