import { AGE_RANGE_OPTIONS, type AgeRangeOption } from './pointsSystem';
import { toSentenceCaseTitle } from './pollDebateTypes';
import {
  LAGI_RAMAI_TOP_LIMIT,
  MIN_AGE_GROUP_PARTICIPANTS,
  assignTiedRanks,
  computeOptionStats,
  type LagiRamaiAgePollItem,
  type LagiRamaiPayload,
  type LagiRamaiTopPointsUser,
  type LagiRamaiTopPollItem,
} from './lagiRamaiTypes';

export { assignTiedRanks };

type AgeBucketKey = AgeRangeOption | 'no_age';

interface DemoPollSeed {
  cardId: string;
  slug: string;
  title: string;
  category: string;
  status: 'open' | 'closed';
  coverImageUrl: string;
  coverIsAiGenerated: boolean;
  /** Option ID -> concise Indonesian verb/choice phrase shown next to big % */
  shortOptionPhrases?: Record<string, string>;
  options: Array<{ id: string; label: string }>;
  /**
   * Single unified deterministic dataset: exact vote counts per (ageGroup | 'no_age') per option.
   * Overall totals, percentages, age-group totals, and Top 10 rankings are ALL derived
   * mathematically from this exact table.
   */
  votesByAge: Record<AgeBucketKey, Record<string, number>>;
}

export interface DemoProfilePreviewData {
  displayName: string;
  points: number;
  streakDays: number;
  topicsReadCount: number;
  readTodayCount: number;
  dailyGoal: number;
  recentReadItems: Array<{
    cardId: string;
    slug: string;
    title: string;
    coverImageUrl: string;
  }>;
}

export const DEMO_PROFILE_PREVIEW: DemoProfilePreviewData = {
  displayName: 'Bre',
  points: 240,
  streakDays: 4,
  topicsReadCount: 12,
  readTodayCount: 2,
  dailyGoal: 3,
  recentReadItems: [
    {
      cardId: 'poll-k01',
      slug: 'tim-martabak-tebal-atau-tipis-kering-tipker-k01',
      title: 'Martabak tebal atau tipis kering?',
      coverImageUrl: '/uploads/poll-covers/k01.webp',
    },
    {
      cardId: 'poll-k04',
      slug: 'patungan-vila-liburan-kumpulin-uang-kapan-k04',
      title: 'Kapan patungan vila?',
      coverImageUrl: '/uploads/poll-covers/k04.webp',
    },
  ],
};

const DEMO_POLL_SEEDS: DemoPollSeed[] = [
  {
    // #1 — 400 total: A=88 (22%), B=312 (78%)
    // 18-24: 120 (A:24, B:96 -> 80%) | 25-34: 110 (A:22, B:88 -> 80%)
    // 35-44: 60 (A:21, B:39 -> 65%) | 45+: 30 EXACT (A:12, B:18 -> 60%)
    // Di bawah 18: 29 EXACT (A:5, B:24 -> HIDDEN!) | no_age: 51 (A:4, B:47)
    cardId: 'poll-k01',
    slug: 'tim-martabak-tebal-atau-tipis-kering-tipker-k01',
    title: 'Martabak tebal atau tipis kering?',
    category: 'Makanan',
    status: 'closed',
    coverImageUrl: '/uploads/poll-covers/k01.webp',
    coverIsAiGenerated: true,
    shortOptionPhrases: {
      A: 'pilih tebal & empuk',
      B: 'pilih tipis kering',
    },
    options: [
      { id: 'A', label: 'Tebal & empuk' },
      { id: 'B', label: 'Tipis kering' },
    ],
    votesByAge: {
      'Di bawah 18': { A: 5, B: 24 }, // 29 -> HIDDEN (< 30)
      '18–24': { A: 24, B: 96 }, // 120 -> 80% B
      '25–34': { A: 22, B: 88 }, // 110 -> 80% B
      '35–44': { A: 21, B: 39 }, // 60 -> 65% B
      '45+': { A: 12, B: 18 }, // 30 -> SHOWN (=== 30), 60% B
      no_age: { A: 4, B: 47 }, // 51 -> overall only
    },
  },
  {
    // #2 — 360 total: A=94 (26%), B=266 (74%)
    cardId: 'poll-k03',
    slug: 'makan-bareng-teman-patungan-bonnya-gimana-k03',
    title: 'Makan bareng, bagi bon gimana?',
    category: 'Uang',
    status: 'closed',
    coverImageUrl: '/uploads/poll-covers/k03.webp',
    coverIsAiGenerated: true,
    shortOptionPhrases: {
      A: 'bagi rata aja',
      B: 'bayar sesuai pesanan',
    },
    options: [
      { id: 'A', label: 'Bagi rata aja' },
      { id: 'B', label: 'Bayar sesuai pesanan' },
    ],
    votesByAge: {
      'Di bawah 18': { A: 4, B: 20 }, // 24 -> hidden
      '18–24': { A: 20, B: 90 }, // 110
      '25–34': { A: 28, B: 72 }, // 100
      '35–44': { A: 18, B: 34 }, // 52
      '45+': { A: 12, B: 22 }, // 34 -> SHOWN (#2 in 45+)
      no_age: { A: 12, B: 28 }, // 40
    },
  },
  {
    // #3 — 320 total: A=224 (70%), B=96 (30%)
    cardId: 'poll-k05',
    slug: 'update-kerjaan-rutin-cukup-chat-atau-perlu-meeting-k05',
    title: 'Update kerja, chat atau rapat?',
    category: 'Kerja',
    status: 'closed',
    coverImageUrl: '/uploads/poll-covers/k05.webp',
    coverIsAiGenerated: true,
    shortOptionPhrases: {
      A: 'pilih chat',
      B: 'pilih rapat singkat',
    },
    options: [
      { id: 'A', label: 'Cukup lewat chat' },
      { id: 'B', label: 'Perlu rapat singkat' },
    ],
    votesByAge: {
      'Di bawah 18': { A: 10, B: 6 }, // 16 -> hidden
      '18–24': { A: 72, B: 18 }, // 90
      '25–34': { A: 78, B: 22 }, // 100
      '35–44': { A: 28, B: 20 }, // 48
      '45+': { A: 14, B: 18 }, // 32 -> SHOWN (#3 in 45+)
      no_age: { A: 22, B: 12 }, // 34
    },
  },
  {
    // #4 — 280 total: EXACT TIE! A=140 (50%), B=140 (50%)
    cardId: 'poll-k04',
    slug: 'patungan-vila-liburan-kumpulin-uang-kapan-k04',
    title: 'Kapan patungan vila?',
    category: 'Uang',
    status: 'closed',
    coverImageUrl: '/uploads/poll-covers/k04.webp',
    coverIsAiGenerated: true,
    shortOptionPhrases: {
      A: 'sebelum di-booking',
      B: 'setelah di-booking',
    },
    options: [
      { id: 'A', label: 'Sebelum di-booking' },
      { id: 'B', label: 'Setelah di-booking' },
    ],
    votesByAge: {
      'Di bawah 18': { A: 10, B: 10 }, // 20 -> hidden
      '18–24': { A: 48, B: 32 }, // 80
      '25–34': { A: 40, B: 44 }, // 84
      '35–44': { A: 16, B: 24 }, // 40
      '45+': { A: 11, B: 15 }, // 26 -> hidden
      no_age: { A: 15, B: 15 }, // 30
    },
  },
  {
    // #5 — 260 total: A=142 (55%), B=78 (30%), C=40 (15%) [OPEN — tests active-poll choice rule]
    cardId: 'poll-k02',
    slug: 'bikin-es-kopi-langsung-jadi-atau-rendam-semalam-k02',
    title: 'Es kopi: langsung jadi atau rendam?',
    category: 'Makanan',
    status: 'open',
    coverImageUrl: '/uploads/poll-covers/k02.webp',
    coverIsAiGenerated: true,
    shortOptionPhrases: {
      A: 'seduh langsung di atas es',
      B: 'rendam semalam',
      C: 'mending beli jadi',
    },
    options: [
      { id: 'A', label: 'Seduh langsung di atas es' },
      { id: 'B', label: 'Rendam dari semalam' },
      { id: 'C', label: 'Beli jadi aja' },
    ],
    votesByAge: {
      'Di bawah 18': { A: 12, B: 4, C: 6 }, // 22 -> hidden
      '18–24': { A: 42, B: 22, C: 16 }, // 80
      '25–34': { A: 46, B: 28, C: 6 }, // 80
      '35–44': { A: 18, B: 12, C: 6 }, // 36
      '45+': { A: 10, B: 4, C: 2 }, // 16 -> hidden
      no_age: { A: 14, B: 8, C: 4 }, // 26
    },
  },
  {
    // #6 — 245 total: A=196 (80%), B=49 (20%)
    cardId: 'poll-k09',
    slug: 'nonton-film-asing-tim-subtitle-atau-dubbing-indo-k09',
    title: 'Film asing: subtitle atau dubbing?',
    category: 'Hiburan',
    status: 'closed',
    coverImageUrl: '/uploads/poll-covers/k09.webp',
    coverIsAiGenerated: true,
    shortOptionPhrases: {
      A: 'pilih subtitle',
      B: 'pilih dubbing Indo',
    },
    options: [
      { id: 'A', label: 'Pakai subtitle' },
      { id: 'B', label: 'Pakai dubbing Indonesia' },
    ],
    votesByAge: {
      'Di bawah 18': { A: 18, B: 7 }, // 25 -> hidden
      '18–24': { A: 66, B: 9 }, // 75
      '25–34': { A: 60, B: 10 }, // 70
      '35–44': { A: 24, B: 10 }, // 34
      '45+': { A: 10, B: 8 }, // 18 -> hidden
      no_age: { A: 18, B: 5 }, // 23
    },
  },
  {
    // #7 — 230 total: A=168 (73%), B=62 (27%) [OPEN]
    cardId: 'poll-k11',
    slug: 'diskon-langsung-vs-poin-belanja-pilih-mana-k11',
    title: 'Diskon langsung vs poin belanja?',
    category: 'Belanja',
    status: 'open',
    coverImageUrl: '/uploads/poll-covers/k11.webp',
    coverIsAiGenerated: true,
    shortOptionPhrases: {
      A: 'pilih diskon langsung',
      B: 'kumpulin poin',
    },
    options: [
      { id: 'A', label: 'Potongan harga langsung' },
      { id: 'B', label: 'Kumpulin poin buat ditukar' },
    ],
    votesByAge: {
      'Di bawah 18': { A: 11, B: 4 }, // 15 -> hidden
      '18–24': { A: 48, B: 17 }, // 65
      '25–34': { A: 54, B: 16 }, // 70
      '35–44': { A: 26, B: 10 }, // 36
      '45+': { A: 14, B: 8 }, // 22 -> hidden
      no_age: { A: 15, B: 7 }, // 22
    },
  },
  {
    // #8 — 215 total: A=82 (38%), B=133 (62%)
    cardId: 'poll-k06',
    slug: 'chat-kerja-pas-jam-pulang-kirim-malam-atau-besok-pagi-k06',
    title: 'Chat kerja jam pulang: malam atau besok?',
    category: 'Kerja',
    status: 'closed',
    coverImageUrl: '/uploads/poll-covers/k06.webp',
    coverIsAiGenerated: true,
    shortOptionPhrases: {
      A: 'kirim malam',
      B: 'kirim besok pagi',
    },
    options: [
      { id: 'A', label: 'Kirim malam biar nggak lupa' },
      { id: 'B', label: 'Jadwalkan besok pagi' },
    ],
    votesByAge: {
      'Di bawah 18': { A: 5, B: 7 }, // 12 -> hidden
      '18–24': { A: 20, B: 40 }, // 60
      '25–34': { A: 25, B: 45 }, // 70
      '35–44': { A: 16, B: 19 }, // 35
      '45+': { A: 8, B: 10 }, // 18 -> hidden
      no_age: { A: 8, B: 12 }, // 20
    },
  },
  {
    // #9 — 200 total: A=128 (64%), B=72 (36%) [OPEN]
    cardId: 'poll-k10',
    slug: 'nonton-video-panjang-speed-normal-atau-dicepetin-k10',
    title: 'Video panjang: speed normal atau 2x?',
    category: 'Hiburan',
    status: 'open',
    coverImageUrl: '/uploads/poll-covers/k10.webp',
    coverIsAiGenerated: true,
    shortOptionPhrases: {
      A: 'pilih speed normal 1x',
      B: 'dicepetin 1,5x atau 2x',
    },
    options: [
      { id: 'A', label: 'Speed normal 1x' },
      { id: 'B', label: 'Dicepetin 1,5x atau 2x' },
    ],
    votesByAge: {
      'Di bawah 18': { A: 10, B: 14 }, // 24 -> hidden
      '18–24': { A: 28, B: 30 }, // 58
      '25–34': { A: 36, B: 16 }, // 52
      '35–44': { A: 26, B: 6 }, // 32
      '45+': { A: 14, B: 2 }, // 16 -> hidden
      no_age: { A: 14, B: 4 }, // 18
    },
  },
  {
    // #10 — 185 total: A=118 (64%), B=67 (36%)
    cardId: 'poll-k15',
    slug: 'naik-transportasi-umum-cepat-tapi-transit-atau-lama-tapi-langsung-k15',
    title: 'Naik umum: transit cepat atau langsung?',
    category: 'Mobilitas',
    status: 'closed',
    coverImageUrl: '/uploads/poll-covers/k15.webp',
    coverIsAiGenerated: true,
    shortOptionPhrases: {
      A: 'pilih langsung walau lama',
      B: 'pilih cepat walau transit',
    },
    options: [
      { id: 'A', label: 'Lama dikit asal langsung' },
      { id: 'B', label: 'Cepat sampai walau transit' },
    ],
    votesByAge: {
      'Di bawah 18': { A: 8, B: 6 }, // 14 -> hidden
      '18–24': { A: 30, B: 22 }, // 52
      '25–34': { A: 34, B: 18 }, // 52
      '35–44': { A: 22, B: 9 }, // 31
      '45+': { A: 12, B: 6 }, // 18 -> hidden
      no_age: { A: 12, B: 6 }, // 18
    },
  },
  {
    // #11 (outside Top 10 overall, verifies Top 10 cap!) — 160 total
    cardId: 'poll-k17',
    slug: 'sabun-cuci-piring-habis-tim-isi-ulang-atau-beli-botol-baru-k17',
    title: 'Sabun piring habis: isi ulang atau botol?',
    category: 'Belanja',
    status: 'open',
    coverImageUrl: '/uploads/poll-covers/k17.webp',
    coverIsAiGenerated: true,
    shortOptionPhrases: {
      A: 'beli kemasan isi ulang',
      B: 'beli botol baru',
    },
    options: [
      { id: 'A', label: 'Beli kemasan isi ulang' },
      { id: 'B', label: 'Beli botol baru sekalian' },
    ],
    votesByAge: {
      'Di bawah 18': { A: 7, B: 3 }, // 10 -> hidden
      '18–24': { A: 30, B: 12 }, // 42
      '25–34': { A: 38, B: 10 }, // 48
      '35–44': { A: 24, B: 6 }, // 30 -> EXACT 30 (shown in 35-44!)
      '45+': { A: 12, B: 4 }, // 16 -> hidden
      no_age: { A: 10, B: 4 }, // 14
    },
  },
  {
    // #12 (outside Top 10 overall, verifies Top 10 cap!) — 140 total
    cardId: 'poll-k19',
    slug: 'paket-salah-kirim-komplain-lewat-telepon-atau-live-chat-k19',
    title: 'Paket salah kirim: telepon atau chat?',
    category: 'Teknologi',
    status: 'open',
    coverImageUrl: '/uploads/poll-covers/k19.webp',
    coverIsAiGenerated: true,
    shortOptionPhrases: {
      A: 'komplain lewat live chat',
      B: 'telepon customer service',
    },
    options: [
      { id: 'A', label: 'Live chat di aplikasi' },
      { id: 'B', label: 'Telepon langsung CS' },
    ],
    votesByAge: {
      'Di bawah 18': { A: 10, B: 2 }, // 12 -> hidden
      '18–24': { A: 34, B: 6 }, // 40
      '25–34': { A: 32, B: 8 }, // 40
      '35–44': { A: 16, B: 8 }, // 24 -> hidden
      '45+': { A: 6, B: 6 }, // 12 -> hidden
      no_age: { A: 8, B: 4 }, // 12
    },
  },
];

interface DemoUserSeed {
  alias: string;
  avatarInitials: string;
  avatarTone: LagiRamaiTopPointsUser['avatarTone'];
  points: number;
}

const DEMO_USER_SEEDS: DemoUserSeed[] = [
  { alias: 'Nadia K.', avatarInitials: 'NK', avatarTone: 'plum', points: 1320 },
  { alias: 'Bima R.', avatarInitials: 'BR', avatarTone: 'amber', points: 1085 },
  { alias: 'Raka Pratama', avatarInitials: 'RP', avatarTone: 'teal', points: 890 },
  { alias: 'Siti A.', avatarInitials: 'SA', avatarTone: 'indigo', points: 890 },
  { alias: 'Dimas W.', avatarInitials: 'DW', avatarTone: 'rose', points: 760 },
  { alias: 'Ayu Lestari', avatarInitials: 'AL', avatarTone: 'plum', points: 710 },
  { alias: 'Fajar N.', avatarInitials: 'FN', avatarTone: 'teal', points: 640 },
  { alias: 'Tania M.', avatarInitials: 'TM', avatarTone: 'amber', points: 640 },
  { alias: 'Reza P.', avatarInitials: 'RP', avatarTone: 'indigo', points: 590 },
  { alias: 'Laras S.', avatarInitials: 'LS', avatarTone: 'rose', points: 545 },
  // Users 11..15 verify Top 10 cap
  { alias: 'Ilham D.', avatarInitials: 'ID', avatarTone: 'plum', points: 510 },
  { alias: 'Putri H.', avatarInitials: 'PH', avatarTone: 'teal', points: 475 },
  { alias: 'Yoga T.', avatarInitials: 'YT', avatarTone: 'amber', points: 430 },
  { alias: 'Vina C.', avatarInitials: 'VC', avatarTone: 'indigo', points: 390 },
  { alias: 'Bagas A.', avatarInitials: 'BA', avatarTone: 'rose', points: 340 },
];

export function buildDemoLagiRamaiPayload(
  userVotedMap: Record<string, string> = {}
): LagiRamaiPayload {
  const aggregated = DEMO_POLL_SEEDS.map((poll) => {
    const overallCounts: Record<string, number> = {};
    for (const opt of poll.options) overallCounts[opt.id] = 0;

    let overallTotal = 0;
    const allBuckets = Object.values(poll.votesByAge);
    for (const bucket of allBuckets) {
      for (const opt of poll.options) {
        const count = bucket[opt.id] ?? 0;
        overallCounts[opt.id] += count;
        overallTotal += count;
      }
    }

    const overallStats = computeOptionStats(
      poll.options.map((o) => ({ id: o.id, label: o.label, votes: overallCounts[o.id] })),
      overallTotal
    );

    const userChoice = userVotedMap[poll.cardId] ?? null;

    return {
      poll,
      overallTotal,
      overallStats,
      userChoice,
    };
  });

  // 1. Top Polling (max 10, sorted by totalParticipants desc, deterministic tie-break)
  const sortedTop = [...aggregated].sort(
    (a, b) =>
      b.overallTotal - a.overallTotal || a.poll.cardId.localeCompare(b.poll.cardId, 'id')
  );

  const topPolls: LagiRamaiTopPollItem[] = sortedTop
    .slice(0, LAGI_RAMAI_TOP_LIMIT)
    .map((entry, idx) => {
      const winnerId = entry.overallStats.topOptionIds[0];
      const shortWinnerPhrase =
        !entry.overallStats.isTie && winnerId
          ? entry.poll.shortOptionPhrases?.[winnerId]
          : undefined;
      return {
        rank: idx + 1,
        cardId: entry.poll.cardId,
        slug: entry.poll.slug,
        title: toSentenceCaseTitle(entry.poll.title),
        category: entry.poll.category,
        status: entry.poll.status,
        coverImageUrl: entry.poll.coverImageUrl,
        coverIsAiGenerated: entry.poll.coverIsAiGenerated,
        shortWinnerPhrase,
        totalParticipants: entry.overallTotal,
        options: entry.overallStats.stats,
        topOptionIds: entry.overallStats.topOptionIds,
        isTie: entry.overallStats.isTie,
        userHasVoted: Boolean(entry.userChoice),
        userChoice: entry.userChoice,
      };
    });

  // 2. Menurut Usia (max 10 per age group, STRICTLY filtering out < 30 participants!)
  const byAgeGroup = {} as Record<AgeRangeOption, LagiRamaiAgePollItem[]>;

  for (const ageGroup of AGE_RANGE_OPTIONS) {
    const qualifying: Array<Omit<LagiRamaiAgePollItem, 'rank'>> = [];

    for (const entry of aggregated) {
      const bucket = entry.poll.votesByAge[ageGroup];
      if (!bucket) continue;

      let groupTotal = 0;
      const optionVotes = entry.poll.options.map((opt) => {
        const v = bucket[opt.id] ?? 0;
        groupTotal += v;
        return { id: opt.id, label: opt.label, votes: v };
      });

      if (groupTotal < MIN_AGE_GROUP_PARTICIPANTS) {
        continue;
      }

      const groupComputed = computeOptionStats(optionVotes, groupTotal);
      const topOpt =
        groupComputed.stats.find((s) => s.id === groupComputed.topOptionIds[0]) ??
        groupComputed.stats[0];
      const overallMatching = entry.overallStats.stats.find((s) => s.id === topOpt.id);

      qualifying.push({
        cardId: entry.poll.cardId,
        slug: entry.poll.slug,
        title: toSentenceCaseTitle(entry.poll.title),
        category: entry.poll.category,
        coverImageUrl: entry.poll.coverImageUrl,
        coverIsAiGenerated: entry.poll.coverIsAiGenerated,
        ageGroup,
        groupTotalParticipants: groupTotal,
        options: groupComputed.stats,
        topOptionId: topOpt.id,
        topOptionLabel: topOpt.label,
        shortTopOptionPhrase: !groupComputed.isTie
          ? entry.poll.shortOptionPhrases?.[topOpt.id]
          : undefined,
        topOptionVotes: topOpt.votes,
        topOptionPercentage: topOpt.percentage,
        topOptionIds: groupComputed.topOptionIds,
        isTie: groupComputed.isTie,
        overallTopOptionPercentage: overallMatching ? overallMatching.percentage : null,
        overallTotalParticipants: entry.overallTotal,
      });
    }

    qualifying.sort(
      (a, b) =>
        b.groupTotalParticipants - a.groupTotalParticipants ||
        b.overallTotalParticipants - a.overallTotalParticipants ||
        a.cardId.localeCompare(b.cardId, 'id')
    );

    byAgeGroup[ageGroup] = qualifying
      .slice(0, LAGI_RAMAI_TOP_LIMIT)
      .map((item, idx) => ({ ...item, rank: idx + 1 }));
  }

  // 3. Top Poin (max 10 from 15 fictional users, tied ranks preserved)
  const topPoints: LagiRamaiTopPointsUser[] = assignTiedRanks(
    DEMO_USER_SEEDS,
    LAGI_RAMAI_TOP_LIMIT
  );

  return {
    periodLabel: 'Sepanjang waktu',
    isDemo: true,
    topPolls,
    byAgeGroup,
    topPoints,
  };
}
