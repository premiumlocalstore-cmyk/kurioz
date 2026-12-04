import type { AgeRangeOption } from './pointsSystem';

export const MIN_AGE_GROUP_PARTICIPANTS = 30;
export const LAGI_RAMAI_TOP_LIMIT = 10;

export type LagiRamaiTabId = 'top_polling' | 'menurut_usia' | 'top_poin';

export interface LagiRamaiPollOptionStat {
  id: string;
  label: string;
  votes: number;
  percentage: number;
}

export interface LagiRamaiTopPollItem {
  rank: number;
  cardId: string;
  slug: string;
  title: string;
  category: string;
  status: 'open' | 'closed';
  coverImageUrl?: string | null;
  coverIsAiGenerated?: boolean;
  /** Concise phrase for compact card result line, e.g. "pilih tipis kering" */
  shortWinnerPhrase?: string;
  totalParticipants: number;
  options: LagiRamaiPollOptionStat[];
  topOptionIds: string[];
  isTie: boolean;
  userHasVoted: boolean;
  userChoice: string | null;
}

export interface LagiRamaiAgePollItem {
  rank: number;
  cardId: string;
  slug: string;
  title: string;
  category: string;
  coverImageUrl?: string | null;
  coverIsAiGenerated?: boolean;
  ageGroup: AgeRangeOption;
  groupTotalParticipants: number;
  options: LagiRamaiPollOptionStat[];
  topOptionId: string;
  topOptionLabel: string;
  shortTopOptionPhrase?: string;
  topOptionVotes: number;
  topOptionPercentage: number;
  topOptionIds: string[];
  isTie: boolean;
  /** Overall percentage of all participants who picked the age group's top option */
  overallTopOptionPercentage: number | null;
  overallTotalParticipants: number;
}

export interface LagiRamaiTopPointsUser {
  rank: number;
  alias: string;
  avatarInitials: string;
  avatarTone: 'plum' | 'amber' | 'teal' | 'indigo' | 'rose';
  points: number;
  isCurrentUser?: boolean;
}

export interface LagiRamaiPayload {
  periodLabel: string;
  isDemo: boolean;
  topPolls: LagiRamaiTopPollItem[];
  /**
   * Keyed by AgeRangeOption. Every item inside each array is guaranteed
   * to have groupTotalParticipants >= 30. Cohorts with <= 29 participants
   * are stripped before reaching the browser.
   */
  byAgeGroup: Record<AgeRangeOption, LagiRamaiAgePollItem[]>;
  topPoints: LagiRamaiTopPointsUser[];
  currentUserOptedIn?: boolean;
  currentUserAlias?: string;
}

/**
 * Formats a clear, accessible Indonesian summary sentence for Top Polling.
 * Always uses "peserta polling" (never "orang Indonesia").
 */
export function formatTopPollSummarySentence(item: LagiRamaiTopPollItem): string {
  const totalFmt = item.totalParticipants.toLocaleString('id-ID');
  if (item.options.length === 0 || item.totalParticipants === 0) {
    return 'Belum ada suara masuk.';
  }
  const showPct = item.totalParticipants >= 10;

  if (item.isTie && item.topOptionIds.length >= 2) {
    const tied = item.options.filter((o) => item.topOptionIds.includes(o.id));
    if (tied.length >= 2) {
      const first = tied[0];
      const second = tied[1];
      if (!showPct) {
        return `Hasil seri: ${first.votes.toLocaleString('id-ID')} dari ${totalFmt} peserta polling memilih ${first.label} dan ${second.votes.toLocaleString('id-ID')} peserta polling memilih ${second.label}.`;
      }
      return `Hasil seri: ${first.votes.toLocaleString('id-ID')} dari ${totalFmt} peserta polling (${first.percentage}%) memilih ${first.label} dan ${second.votes.toLocaleString('id-ID')} peserta polling (${second.percentage}%) memilih ${second.label}.`;
    }
  }

  const top =
    item.options.find((o) => o.id === item.topOptionIds[0]) ??
    [...item.options].sort((a, b) => b.votes - a.votes)[0];

  if (!showPct) {
    return `${top.votes.toLocaleString('id-ID')} dari ${totalFmt} peserta polling memilih ${top.label}.`;
  }
  return `${top.votes.toLocaleString('id-ID')} dari ${totalFmt} peserta polling (${top.percentage}%) memilih ${top.label}.`;
}

/**
 * Concise compact result phrase for Trending hero & list rows.
 * Example (>=10): { percentage: 78, topVotes: 312, usePeopleCount: false, leadValueLabel: "78%", phrase: "pilih tipis kering" }
 * Example (<10):  { percentage: 100, topVotes: 1, usePeopleCount: true, leadValueLabel: "1 orang", phrase: "pilih tipis kering" }
 */
export function getCompactTopPollResult(item: LagiRamaiTopPollItem): {
  percentage: number;
  topVotes: number;
  usePeopleCount: boolean;
  leadValueLabel: string;
  phrase: string;
  isTie: boolean;
} {
  const usePeopleCount = item.totalParticipants < 10;
  if (item.options.length === 0 || item.totalParticipants === 0) {
    return {
      percentage: 0,
      topVotes: 0,
      usePeopleCount,
      leadValueLabel: '0 orang',
      phrase: 'belum ada suara',
      isTie: false,
    };
  }
  if (item.isTie && item.topOptionIds.length >= 2) {
    const tied = item.options.filter((o) => item.topOptionIds.includes(o.id));
    if (tied.length >= 2) {
      const pct = tied[0].percentage;
      const votes = tied[0].votes;
      return {
        percentage: pct,
        topVotes: votes,
        usePeopleCount,
        leadValueLabel: usePeopleCount ? `${votes.toLocaleString('id-ID')} orang` : `${pct}%`,
        phrase: `seri · ${tied[0].label.toLowerCase()} vs ${tied[1].label.toLowerCase()}`,
        isTie: true,
      };
    }
  }
  const top =
    item.options.find((o) => o.id === item.topOptionIds[0]) ??
    [...item.options].sort((a, b) => b.votes - a.votes)[0];
  const fallbackPhrase = `pilih ${top.label.charAt(0).toLowerCase()}${top.label.slice(1)}`;
  return {
    percentage: top.percentage,
    topVotes: top.votes,
    usePeopleCount,
    leadValueLabel: usePeopleCount
      ? `${top.votes.toLocaleString('id-ID')} orang`
      : `${top.percentage}%`,
    phrase: item.shortWinnerPhrase || fallbackPhrase,
    isTie: false,
  };
}

/**
 * Formats a clear age-group comparison sentence using the group's own denominator,
 * plus an overall comparison when available.
 */
export function formatAgeGroupSummarySentence(item: LagiRamaiAgePollItem): string {
  const groupTotalFmt = item.groupTotalParticipants.toLocaleString('id-ID');
  const agePhrase =
    item.ageGroup === 'Di bawah 18' ? 'usia di bawah 18 tahun' : `usia ${item.ageGroup} tahun`;

  if (item.isTie && item.topOptionIds.length >= 2) {
    const tied = item.options.filter((o) => item.topOptionIds.includes(o.id));
    if (tied.length >= 2) {
      return `Dari ${groupTotalFmt} peserta ${agePhrase}, hasil seri antara ${tied[0].label} (${tied[0].votes.toLocaleString('id-ID')} orang, ${tied[0].percentage}%) dan ${tied[1].label} (${tied[1].votes.toLocaleString('id-ID')} orang, ${tied[1].percentage}%).`;
    }
  }

  const base = `Dari ${groupTotalFmt} peserta ${agePhrase}, ${item.topOptionVotes.toLocaleString('id-ID')} orang (${item.topOptionPercentage}%) memilih ${item.topOptionLabel}.`;
  if (item.overallTopOptionPercentage !== null && item.overallTotalParticipants > 0) {
    return `${base} Di seluruh peserta polling ini, ${item.overallTopOptionPercentage}% memilih opsi tersebut.`;
  }
  return base;
}

/**
 * Computes exact rounded percentages for options using the exact denominator,
 * ensuring deterministic rounding.
 */
export function computeOptionStats(
  options: Array<{ id: string; label: string; votes: number }>,
  denominator: number
): {
  stats: LagiRamaiPollOptionStat[];
  topOptionIds: string[];
  isTie: boolean;
} {
  const safeDenom = Math.max(0, denominator);
  const stats: LagiRamaiPollOptionStat[] = options.map((opt) => ({
    id: opt.id,
    label: opt.label,
    votes: opt.votes,
    percentage: safeDenom > 0 ? Math.round((opt.votes / safeDenom) * 100) : 0,
  }));

  let maxVotes = -1;
  for (const s of stats) {
    if (s.votes > maxVotes) maxVotes = s.votes;
  }
  const topOptionIds =
    maxVotes > 0 ? stats.filter((s) => s.votes === maxVotes).map((s) => s.id) : [];
  const isTie = topOptionIds.length >= 2;

  return { stats, topOptionIds, isTie };
}

/**
 * Standard competition ranking (1, 2, 3, 3, 5...) for tied point totals.
 * Deterministic alphabetical tie-breaker within equal point buckets.
 */
export function assignTiedRanks<T extends { points: number; alias: string }>(
  users: T[],
  limit: number = LAGI_RAMAI_TOP_LIMIT
): Array<T & { rank: number }> {
  const sorted = [...users].sort(
    (a, b) => b.points - a.points || a.alias.localeCompare(b.alias, 'id')
  );
  const ranked: Array<T & { rank: number }> = [];
  let currentRank = 1;
  for (let i = 0; i < sorted.length && ranked.length < limit; i += 1) {
    if (i > 0 && sorted[i].points < sorted[i - 1].points) {
      currentRank = i + 1;
    }
    ranked.push({ ...sorted[i], rank: currentRank });
  }
  return ranked;
}

/**
 * Formats shareable plain text while ALWAYS preserving the "Data simulasi" label
 * whenever sharing from Demo Mode.
 */
export function buildLagiRamaiShareText(params: {
  title: string;
  summarySentence: string;
  isDemo: boolean;
  slug?: string;
}): string {
  const demoHeader = params.isDemo
    ? '[Data simulasi] Angka dan peringkat ini adalah contoh untuk pratinjau Kurioz.\n\n'
    : '';
  const link =
    typeof window !== 'undefined' && params.slug
      ? `\n${window.location.origin}/poll/${encodeURIComponent(params.slug)}`
      : '';
  return `${demoHeader}${params.title}\n${params.summarySentence}\n\nSumber: Kurioz (Sepanjang waktu)${link}`;
}

