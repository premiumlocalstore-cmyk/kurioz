import { useMemo, useState } from 'react';
import {
  ArrowRight,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Eye,
  Flame,
  Share2,
  Trophy,
  Users,
  Vote,
} from 'lucide-react';
import { AGE_RANGE_OPTIONS, type AgeRangeOption } from '../../lib/pointsSystem';
import {
  buildLagiRamaiShareText,
  formatAgeGroupSummarySentence,
  formatTopPollSummarySentence,
  getCompactTopPollResult,
  type LagiRamaiAgePollItem,
  type LagiRamaiPayload,
  type LagiRamaiTabId,
  type LagiRamaiTopPointsUser,
  type LagiRamaiTopPollItem,
} from '../../lib/lagiRamaiTypes';
import { buildDemoLagiRamaiPayload } from '../../lib/lagiRamaiDemoData';
import { toSentenceCaseTitle } from '../../lib/pollDebateTypes';
import { triggerHapticLight } from '../../lib/haptics';
import { isLowEndDevice } from '../../lib/motionTokens';
import { LuminousCountUpPct, LuminousSurveyTrack } from './LuminousSurveyBar';

interface LagiRamaiViewProps {
  demoMode: boolean;
  onToggleDemoMode: (nextDemo: boolean) => void;
  activeSubTab: LagiRamaiTabId;
  onChangeSubTab: (tab: LagiRamaiTabId) => void;
  selectedAgeGroup: AgeRangeOption;
  onChangeAgeGroup: (age: AgeRangeOption) => void;
  expandedPollId: string | null;
  onToggleExpandedPollId: (id: string | null) => void;
  revealedOpenCardIds: string[];
  onRevealOpenCard: (cardId: string) => void;
  userVotedMap: Record<string, string>;
  publicPayload: LagiRamaiPayload | null;
  publicLoading: boolean;
  leaderboardOptIn: boolean;
  leaderboardBusy: boolean;
  currentUserAlias: string;
  onToggleLeaderboardOptIn: (nextOptIn: boolean) => void;
  onOpenStory: (slug: string) => void;
  onExplorePolls: () => void;
  onShareSummary: (shareText: string) => void;
}

const AVATAR_TONE_CLASSES: Record<LagiRamaiTopPointsUser['avatarTone'], string> = {
  plum: 'bg-[#EDE8FB] text-[#5B35B8] dark:bg-[#332258] dark:text-[#D5C3FF]',
  amber: 'bg-[#FFF0C7] text-[#805000] dark:bg-amber-900/50 dark:text-[#FFC83B]',
  teal: 'bg-[#DEF4EF] text-[#0E5E52] dark:bg-teal-950/70 dark:text-teal-200',
  indigo: 'bg-[#E3E7FC] text-[#3544A5] dark:bg-indigo-950/70 dark:text-indigo-200',
  rose: 'bg-[#FBE4ED] text-[#922550] dark:bg-rose-950/70 dark:text-rose-200',
};

const SUB_TABS: Array<{ id: LagiRamaiTabId; label: string }> = [
  { id: 'top_polling', label: 'Polling teratas' },
  { id: 'menurut_usia', label: 'Menurut usia' },
  { id: 'top_poin', label: 'Poin teratas' },
];

const FLAT_CARD =
  'rounded-[18px] bg-white dark:bg-[#191324] border border-[#231535]/[0.08] dark:border-white/[0.10]';

function getHeroObjectPosition(cardId: string): string {
  // Position K01 martabak box cleanly so both thick & crispy halves fill the 2:1 hero frame
  if (cardId === 'poll-k01') return 'object-[50%_74%]';
  return 'object-center';
}

function PollThumbnail({
  src,
  alt,
  className,
  objectPosition = 'object-center',
}: {
  src?: string | null;
  alt: string;
  className?: string;
  objectPosition?: string;
}) {
  const [failed, setFailed] = useState(false);
  if (!src || failed) {
    return (
      <div
        aria-hidden="true"
        className={`flex items-center justify-center bg-[#ECE8FA] dark:bg-[#281E3E] text-[#7646E2] dark:text-[#C5B2FF] ${className || ''}`}
      >
        <Flame className="w-5 h-5 opacity-70" />
      </div>
    );
  }
  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`w-full h-full object-cover ${objectPosition} ${className || ''}`}
    />
  );
}

export function LagiRamaiView({
  demoMode,
  activeSubTab,
  onChangeSubTab,
  selectedAgeGroup,
  onChangeAgeGroup,
  expandedPollId,
  onToggleExpandedPollId,
  revealedOpenCardIds,
  onRevealOpenCard,
  userVotedMap,
  publicPayload,
  publicLoading,
  leaderboardOptIn,
  leaderboardBusy,
  currentUserAlias,
  onToggleLeaderboardOptIn,
  onOpenStory,
  onExplorePolls,
  onShareSummary,
}: LagiRamaiViewProps) {
  // Demo payload is strictly isolated to development mode: NEVER active in production!
  const effectiveDemoMode = Boolean(import.meta.env.DEV && demoMode);
  const demoPayload = useMemo(
    () => (effectiveDemoMode ? buildDemoLagiRamaiPayload(userVotedMap) : null),
    [effectiveDemoMode, userVotedMap]
  );

  const activeData: LagiRamaiPayload = useMemo(() => {
    if (effectiveDemoMode && demoPayload) {
      return demoPayload;
    }
    if (publicPayload) {
      return publicPayload;
    }
    const emptyByAge = {} as Record<AgeRangeOption, LagiRamaiAgePollItem[]>;
    for (const age of AGE_RANGE_OPTIONS) emptyByAge[age] = [];
    return {
      periodLabel: 'Sepanjang waktu',
      isDemo: false,
      topPolls: [],
      byAgeGroup: emptyByAge,
      topPoints: [],
      currentUserOptedIn: leaderboardOptIn,
      currentUserAlias,
    };
  }, [currentUserAlias, demoPayload, effectiveDemoMode, leaderboardOptIn, publicPayload]);

  const ageGroupList = activeData.byAgeGroup[selectedAgeGroup] ?? [];
  const heroPoll = activeData.topPolls[0] ?? null;
  const secondaryPolls = activeData.topPolls.slice(1);

  return (
    <section className="space-y-4 kurioz-tab-crossfade" aria-label="Trending">
      {/* A. Header + Single-Row Tabs */}
      <div className="space-y-3.5">
        <div>
          <h1 className="font-display text-[32px] leading-[1.12] font-semibold tracking-[-0.025em] text-[#181326] dark:text-[#F8F7FB]">
            Trending
          </h1>
          <p className="text-[15px] leading-snug text-[#595270] dark:text-[#B8B0CE] mt-0.5">
            {activeData.periodLabel}
          </p>
        </div>

        {/* 3 Single-Row Tabs: prioritize label legibility on 360px / 390px (no cramped icons on mobile) */}
        <div
          role="tablist"
          aria-label="Kategori trending"
          className="grid grid-cols-3 gap-2"
        >
          {SUB_TABS.map((tab) => {
            const active = activeSubTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  triggerHapticLight();
                  onChangeSubTab(tab.id);
                }}
                className={`min-h-[42px] px-2 rounded-full text-[13px] font-semibold whitespace-nowrap transition-colors cursor-pointer border ${
                  active
                    ? 'bg-[#7646E2] text-white border-[#7646E2] dark:bg-[#8B5CF6] dark:border-[#8B5CF6]'
                    : 'bg-white/90 dark:bg-[#191324] text-[#2B2340] dark:text-[#DCD6EE] border-[#231535]/[0.09] dark:border-white/[0.10] hover:bg-white dark:hover:bg-white/[0.08]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Loading skeleton when fetching real public data */}
      {!effectiveDemoMode && publicLoading && (
        <div className="space-y-3" aria-busy="true">
          <div className={`${FLAT_CARD} overflow-hidden animate-pulse`}>
            <div className="aspect-[2/1] w-full bg-[#EAE6F7] dark:bg-white/10" />
            <div className="p-4 space-y-2.5">
              <div className="h-5 w-3/4 rounded bg-[#EAE6F7] dark:bg-white/10" />
              <div className="h-7 w-1/2 rounded bg-[#EAE6F7] dark:bg-white/10" />
              <div className="h-2.5 w-full rounded-full bg-[#EAE6F7] dark:bg-white/10" />
            </div>
          </div>
          {[1, 2].map((i) => (
            <div key={i} className={`${FLAT_CARD} p-3 flex items-center gap-3 animate-pulse`}>
              <div className="w-[84px] h-[60px] rounded-[12px] bg-[#EAE6F7] dark:bg-white/10 shrink-0" />
              <div className="flex-1 space-y-2">
                <div className="h-4 w-4/5 rounded bg-[#EAE6F7] dark:bg-white/10" />
                <div className="h-3.5 w-1/2 rounded bg-[#EAE6F7] dark:bg-white/10" />
              </div>
            </div>
          ))}
        </div>
      )}

      {/* ============================================================== */}
      {/* TAB 1: TOP POLLING                                             */}
      {/* ============================================================== */}
      {activeSubTab === 'top_polling' && !(publicLoading && !effectiveDemoMode) && (
        <div className="space-y-3" role="tabpanel" aria-label="Polling teratas">
          {!heroPoll ? (
            <EmptyPublicState
              title="Belum ada peringkat polling publik"
              description="Begitu suara valid dari peserta polling mulai terkumpul, 10 polling paling ramai akan muncul di sini."
              onExplorePolls={onExplorePolls}
            />
          ) : (
            <>
              {/* B. Polling Peringkat Pertama (#1 Featured Hero Card) */}
              <TopPollHeroCard
                item={heroPoll}
                isDemo={activeData.isDemo}
                isExpanded={expandedPollId === `top:${heroPoll.cardId}`}
                needsVoteChoicePrompt={
                  heroPoll.status === 'open' &&
                  !heroPoll.userHasVoted &&
                  !revealedOpenCardIds.includes(heroPoll.cardId)
                }
                onToggleExpand={() =>
                  onToggleExpandedPollId(
                    expandedPollId === `top:${heroPoll.cardId}` ? null : `top:${heroPoll.cardId}`
                  )
                }
                onRevealResults={() => {
                  triggerHapticLight();
                  onRevealOpenCard(heroPoll.cardId);
                }}
                onOpenStory={() => onOpenStory(heroPoll.slug)}
                onShare={() => {
                  const summary = formatTopPollSummarySentence(heroPoll);
                  onShareSummary(
                    buildLagiRamaiShareText({
                      title: heroPoll.title,
                      summarySentence: summary,
                      isDemo: activeData.isDemo,
                      slug: heroPoll.slug,
                    })
                  );
                }}
              />

              {/* C. Peringkat 2–10 Compact Cards */}
              {secondaryPolls.length > 0 && (
                <div className="space-y-2.5">
                  {secondaryPolls.map((item) => {
                    const needsVoteChoicePrompt =
                      item.status === 'open' &&
                      !item.userHasVoted &&
                      !revealedOpenCardIds.includes(item.cardId);
                    return (
                      <CompactRankRow
                        key={item.cardId}
                        item={item}
                        needsVoteChoicePrompt={needsVoteChoicePrompt}
                        onRevealResults={() => {
                          triggerHapticLight();
                          onRevealOpenCard(item.cardId);
                        }}
                        onOpenStory={() => onOpenStory(item.slug)}
                      />
                    );
                  })}
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* ============================================================== */}
      {/* TAB 2: MENURUT USIA                                            */}
      {/* ============================================================== */}
      {activeSubTab === 'menurut_usia' && !(publicLoading && !effectiveDemoMode) && (
        <div className="space-y-3" role="tabpanel" aria-label="Menurut usia">
          {/* Age Range Selector (Kurioz profile age buckets; freely browsable) */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[13.5px] font-semibold text-[#595270] dark:text-[#B8B0CE]">
                Rentang usia
              </span>
              <span className="text-[12px] text-[#6B6384] dark:text-[#9D95B5]">
                Min. 30 peserta/polling
              </span>
            </div>
            <div
              className="flex items-center gap-1.5 overflow-x-auto pb-0.5 no-scrollbar"
              role="group"
              aria-label="Pilih rentang usia"
            >
              {AGE_RANGE_OPTIONS.map((age) => {
                const selected = selectedAgeGroup === age;
                return (
                  <button
                    key={age}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => {
                      triggerHapticLight();
                      onChangeAgeGroup(age);
                      onToggleExpandedPollId(null);
                    }}
                    className={`shrink-0 min-h-[40px] px-3.5 py-2 rounded-full text-[13px] font-semibold transition-colors cursor-pointer whitespace-nowrap border ${
                      selected
                        ? 'bg-[#7646E2] text-white border-[#7646E2] dark:bg-[#8B5CF6] dark:border-[#8B5CF6]'
                        : 'bg-white/90 dark:bg-[#191324] text-[#2B2340] dark:text-[#DCD6EE] border-[#231535]/[0.09] dark:border-white/[0.10]'
                    }`}
                  >
                    {age === 'Di bawah 18' ? '< 18 thn' : `${age} thn`}
                  </button>
                );
              })}
            </div>
          </div>

          {ageGroupList.length === 0 ? (
            <div className={`${FLAT_CARD} p-6 text-center space-y-2.5`}>
              <Users className="w-8 h-8 mx-auto text-[#A49AC2]" />
              <p className="text-[15px] font-semibold text-[#181326] dark:text-[#F8F7FB] max-w-xs mx-auto leading-snug">
                Hasil muncul setelah 30 peserta di kelompok usia ini menjawab polling yang sama.
              </p>
              <p className="text-[13px] text-[#595270] dark:text-[#B4ADC9] leading-relaxed max-w-xs mx-auto">
                Kelompok usia <span className="font-semibold">{selectedAgeGroup}</span> akan tampil otomatis begitu ambang privasi terpenuhi.
              </p>
              {!effectiveDemoMode && (
                <button
                  type="button"
                  onClick={onExplorePolls}
                  className="mt-1 inline-flex items-center justify-center gap-1.5 px-5 py-2.5 rounded-full bg-[#7646E2] text-white text-[13.5px] font-semibold cursor-pointer min-h-[44px]"
                >
                  <span>Jelajahi polling</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-2.5">
              <p className="text-[13px] text-[#595270] dark:text-[#B4ADC9]">
                <span className="font-bold tabular-nums text-[#181326] dark:text-white">
                  {ageGroupList.length}
                </span>{' '}
                polling populer di usia {selectedAgeGroup} · {activeData.periodLabel}
              </p>
              {ageGroupList.map((item) => {
                const isExpanded = expandedPollId === `age:${selectedAgeGroup}:${item.cardId}`;
                return (
                  <AgePollRow
                    key={`${selectedAgeGroup}-${item.cardId}`}
                    item={item}
                    isDemo={activeData.isDemo}
                    isExpanded={isExpanded}
                    onToggleExpand={() =>
                      onToggleExpandedPollId(
                        isExpanded ? null : `age:${selectedAgeGroup}:${item.cardId}`
                      )
                    }
                    onOpenStory={() => onOpenStory(item.slug)}
                    onShare={() => {
                      const summary = formatAgeGroupSummarySentence(item);
                      onShareSummary(
                        buildLagiRamaiShareText({
                          title: `${item.title} (Usia ${item.ageGroup})`,
                          summarySentence: summary,
                          isDemo: activeData.isDemo,
                          slug: item.slug,
                        })
                      );
                    }}
                  />
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ============================================================== */}
      {/* TAB 3: TOP POIN                                                */}
      {/* ============================================================== */}
      {activeSubTab === 'top_poin' && !(publicLoading && !effectiveDemoMode) && (
        <div className="space-y-3" role="tabpanel" aria-label="Poin teratas">
          {/* Points rule & real-user privacy opt-in */}
          <div className={`${FLAT_CARD} p-4 space-y-3`}>
            <div className="space-y-1">
              <p className="text-[14px] font-semibold text-[#181326] dark:text-[#F8F7FB] leading-snug">
                Poin didapat dari membaca, menjaga streak, dan melengkapi profil.
              </p>
              <p className="text-[13px] text-[#595270] dark:text-[#B4ADC9]">
                Mengirim vote tidak menghasilkan poin. Hanya nama tampilan dan total poin yang tampil.
              </p>
            </div>

            <div className="pt-3 border-t border-[#231535]/[0.08] dark:border-white/10 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[14px] font-semibold text-[#181326] dark:text-[#F8F7FB]">
                  Tampilkan saya di Poin teratas
                </p>
                <p className="text-[12.5px] text-[#595270] dark:text-[#B4ADC9]">
                  {leaderboardOptIn
                    ? `Aktif sebagai "${currentUserAlias || 'Warga Kurioz'}"`
                    : 'Opsional. Akunmu tetap privat sebelum diaktifkan.'}
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={leaderboardOptIn}
                disabled={leaderboardBusy}
                onClick={() => {
                  triggerHapticLight();
                  onToggleLeaderboardOptIn(!leaderboardOptIn);
                }}
                className={`relative shrink-0 w-12 h-7 rounded-full transition-colors cursor-pointer disabled:opacity-60 ${
                  leaderboardOptIn
                    ? 'bg-[#7646E2] dark:bg-[#8B5CF6]'
                    : 'bg-[#DBD6EB] dark:bg-white/15'
                }`}
              >
                <span
                  className={`block w-5 h-5 rounded-full transition-transform bg-white shadow-xs ${
                    leaderboardOptIn ? 'translate-x-6' : 'translate-x-1'
                  }`}
                />
              </button>
            </div>
          </div>

          {activeData.topPoints.length === 0 ? (
            <EmptyPublicState
              title="Belum ada pengguna di peringkat poin publik"
              description="Aktifkan tombol di atas untuk tampil di peringkat publik, atau mulai membaca topik untuk mengumpulkan poin."
              onExplorePolls={onExplorePolls}
            />
          ) : (
            <div
              className={`${FLAT_CARD} divide-y divide-[#231535]/[0.07] dark:divide-white/[0.08] overflow-hidden`}
            >
              {activeData.topPoints.map((user, idx) => (
                <div
                  key={`${user.rank}-${user.alias}-${idx}`}
                  className={`px-4 py-3 flex items-center gap-3 min-h-[58px] ${
                    user.isCurrentUser ? 'bg-[#F5F1FF] dark:bg-[#2A1F47]' : ''
                  }`}
                >
                  <span
                    className={`w-7 text-center text-[14px] font-semibold tabular-nums shrink-0 ${
                      user.rank <= 3
                        ? 'text-[#7646E2] dark:text-[#C0A6FF]'
                        : 'text-[#6A6282] dark:text-[#9D95B5]'
                    }`}
                  >
                    {user.rank}
                  </span>

                  <div
                    aria-hidden="true"
                    className={`w-9 h-9 rounded-full flex items-center justify-center text-[12.5px] font-semibold shrink-0 ${
                      AVATAR_TONE_CLASSES[user.avatarTone]
                    }`}
                  >
                    {user.avatarInitials}
                  </div>

                  <div className="min-w-0 flex-1">
                    <p className="text-[15px] font-semibold text-[#181326] dark:text-[#F8F7FB] truncate">
                      {user.alias}
                      {user.isCurrentUser && (
                        <span className="ml-1.5 text-[12px] font-semibold text-[#7646E2] dark:text-[#C0A6FF]">
                          (Kamu)
                        </span>
                      )}
                    </p>
                  </div>

                  <div className="shrink-0 text-right">
                    <span className="inline-flex items-center gap-1 text-[15px] font-bold tabular-nums text-[#7646E2] dark:text-[#C0A6FF]">
                      {user.rank === 1 && <Trophy className="w-3.5 h-3.5 text-[#E59E00]" />}
                      {user.points.toLocaleString('id-ID')}
                    </span>
                    <span className="block text-[11.5px] text-[#595270] dark:text-[#9D95B5]">
                      poin
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  );
}

/* ===================================================================== */
/* #1 Hero Card — 2:1 photo, #1 badge, Foto ilustrasi AI, single big %   */
/* ===================================================================== */

function TopPollHeroCard({
  item,
  isDemo,
  isExpanded,
  needsVoteChoicePrompt,
  onToggleExpand,
  onRevealResults,
  onOpenStory,
  onShare,
}: {
  item: LagiRamaiTopPollItem;
  isDemo: boolean;
  isExpanded: boolean;
  needsVoteChoicePrompt: boolean;
  onToggleExpand: () => void;
  onRevealResults: () => void;
  onOpenStory: () => void;
  onShare: () => void;
}) {
  const compact = getCompactTopPollResult(item);

  return (
    <article className="rounded-[20px] bg-white dark:bg-[#191324] border border-[#231535]/[0.08] dark:border-white/[0.10] overflow-hidden">
      {/* 2:1 Hero Photo with #1 top-left & Foto ilustrasi AI top-right */}
      <div
        role="button"
        tabIndex={0}
        onClick={onOpenStory}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onOpenStory();
          }
        }}
        className="relative aspect-[2/1] w-full overflow-hidden bg-[#EAE6F7] dark:bg-[#241B38] cursor-pointer"
      >
        <PollThumbnail
          src={item.coverImageUrl}
          alt={item.title}
          objectPosition={getHeroObjectPosition(item.cardId)}
        />
        <span className="absolute top-2.5 left-2.5 inline-flex items-center justify-center rounded-full bg-[#FBE6B2] text-[#231535] text-[13px] font-semibold tabular-nums px-3 py-1">
          {item.rank}
        </span>
        {item.coverIsAiGenerated && (
          <span className="absolute top-2.5 right-2.5 inline-flex items-center rounded-full bg-white/88 text-[#231535] text-[11.5px] font-medium px-2.5 py-1">
            Foto ilustrasi AI
          </span>
        )}
      </div>

      {/* Card Body */}
      <div className="p-4 space-y-2.5">
        <button
          type="button"
          onClick={onOpenStory}
          className="w-full text-left cursor-pointer group"
        >
          <h2 className="font-display text-[19px] leading-[1.28] font-bold text-[#181326] dark:text-[#F8F7FB] group-hover:text-[#7646E2] dark:group-hover:text-[#C0A6FF] transition-colors">
            {toSentenceCaseTitle(item.title)}
          </h2>
        </button>

        {needsVoteChoicePrompt ? (
          <div className="space-y-2.5 pt-0.5">
            <p className="text-[14px] text-[#595270] dark:text-[#B4ADC9] tabular-nums">
              {item.totalParticipants.toLocaleString('id-ID')} peserta
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={onOpenStory}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#7646E2] text-white text-[13.5px] font-semibold cursor-pointer min-h-[42px]"
              >
                <Vote className="w-4 h-4" />
                <span>Ikut polling</span>
              </button>
              <button
                type="button"
                onClick={onRevealResults}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#F2EFFA] dark:bg-white/[0.08] text-[#231535] dark:text-[#ECE8F8] text-[13.5px] font-semibold cursor-pointer min-h-[42px]"
              >
                <Eye className="w-4 h-4" />
                <span>Lihat hasil</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-2">
            {/* Single large purple figure (percentage when >= 10, people count when < 10) + concise label + total participants */}
            <div className="flex items-baseline justify-between gap-2">
              <div className="flex items-baseline gap-1.5 min-w-0">
                <span
                  className={`${
                    compact.usePeopleCount ? 'text-[22px]' : 'text-[28px]'
                  } leading-none font-bold tabular-nums text-[#7646E2] dark:text-[#B79BFF] shrink-0`}
                >
                  {compact.leadValueLabel}
                </span>{' '}
                <span className="text-[15px] text-[#3F3756] dark:text-[#D9D3EC] truncate">
                  {compact.phrase}
                </span>
              </div>
              <span className="text-[14px] tabular-nums text-[#595270] dark:text-[#AFA8C7] shrink-0">
                {item.totalParticipants.toLocaleString('id-ID')} peserta
              </span>
            </div>

            {/* Thin flat purple result bar (no duplicate percentage label!) */}
            <div
              className="h-[10px] w-full rounded-full bg-[#EAE6F7] dark:bg-white/12 overflow-hidden"
              role="progressbar"
              aria-valuenow={compact.percentage}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label={`${compact.leadValueLabel} ${compact.phrase}`}
            >
              <div
                className="h-full rounded-full bg-[#7646E2] dark:bg-[#9D7BFF] transition-all duration-300"
                style={{ width: `${Math.max(4, Math.min(100, compact.percentage))}%` }}
              />
            </div>

            {/* Quiet expandable detail trigger */}
            <div className="flex items-center justify-between pt-1">
              <button
                type="button"
                onClick={onToggleExpand}
                aria-expanded={isExpanded}
                className="inline-flex items-center gap-1 text-[13px] font-semibold text-[#595270] dark:text-[#B8B0CE] hover:text-[#7646E2] dark:hover:text-[#C0A6FF] cursor-pointer py-1"
              >
                <span>{isExpanded ? 'Tutup rincian' : 'Lihat semua opsi'}</span>
                {isExpanded ? (
                  <ChevronUp className="w-3.5 h-3.5" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5" />
                )}
              </button>
              <button
                type="button"
                onClick={onOpenStory}
                className="inline-flex items-center gap-1 text-[13px] font-semibold text-[#7646E2] dark:text-[#C0A6FF] cursor-pointer py-1"
              >
                <span>Lihat cerita</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Expanded full option comparison */}
      {!needsVoteChoicePrompt && isExpanded && (
        <div className="px-4 pb-4 pt-3 border-t border-[#231535]/[0.07] dark:border-white/[0.08] bg-[#FAF9FE] dark:bg-white/[0.02] space-y-3">
          <p className="text-[13.5px] leading-relaxed text-[#3F3756] dark:text-[#D9D3EC]">
            {formatTopPollSummarySentence(item)}
          </p>
          <div className="rounded-[18px] bg-[#161614] border border-white/[0.08] px-3.5 py-3 space-y-2.5 overflow-hidden">
            {item.options.map((opt, optIdx) => {
              const isWinner = item.topOptionIds.includes(opt.id);
              return (
                <div key={opt.id} className="space-y-0.5">
                  <div className="flex items-baseline justify-between gap-2 text-[13px]">
                    <span className={`font-semibold ${isWinner ? 'text-white' : 'text-[#D0D0CB]'}`}>
                      {opt.label}
                    </span>
                    <span className="shrink-0 tabular-nums font-bold text-[#E3FA98]">
                      {compact.usePeopleCount ? (
                        <>{opt.votes.toLocaleString('id-ID')} peserta</>
                      ) : (
                        <>
                          <LuminousCountUpPct
                            target={opt.percentage}
                            animateFromZero
                            delayMs={optIdx * 70}
                          />{' '}
                          <span className="font-normal text-[12px] text-[#9A9A95]">
                            ({opt.votes.toLocaleString('id-ID')})
                          </span>
                        </>
                      )}
                    </span>
                  </div>
                  <LuminousSurveyTrack
                    percentage={opt.percentage}
                    animateFromLeft
                    delaySec={optIdx * 0.07}
                    durationSec={0.8}
                    heightPx={8}
                    dimmed={!isWinner}
                    lowEnd={isLowEndDevice()}
                  />
                </div>
              );
            })}
          </div>
          <div className="flex items-center justify-between gap-2 pt-1">
            {isDemo ? (
              <span className="text-[12px] text-[#595270] dark:text-[#AFA8C7]">
                Data simulasi · Sepanjang waktu
              </span>
            ) : (
              <span />
            )}
            <button
              type="button"
              onClick={onShare}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-white dark:bg-white/[0.08] border border-[#231535]/12 dark:border-white/12 text-[#231535] dark:text-[#ECE8F8] text-[12.5px] font-semibold cursor-pointer min-h-[36px]"
            >
              <Share2 className="w-3.5 h-3.5" />
              <span>Bagikan</span>
            </button>
          </div>
        </div>
      )}
    </article>
  );
}

/* ===================================================================== */
/* Ranks 2–10 Compact Row — Thumbnail + 02 badge | Title + Result | >    */
/* ===================================================================== */

function CompactRankRow({
  item,
  needsVoteChoicePrompt,
  onRevealResults,
  onOpenStory,
}: {
  item: LagiRamaiTopPollItem;
  needsVoteChoicePrompt: boolean;
  onRevealResults: () => void;
  onOpenStory: () => void;
}) {
  const rankLabel = String(item.rank);
  const compact = getCompactTopPollResult(item);

  if (needsVoteChoicePrompt) {
    return (
      <article className={`${FLAT_CARD} p-2.5 flex items-center gap-3`}>
        <div
          onClick={onOpenStory}
          className="relative w-[88px] h-[62px] rounded-[12px] overflow-hidden shrink-0 bg-[#EAE6F7] dark:bg-[#241B38] cursor-pointer"
        >
          <PollThumbnail src={item.coverImageUrl} alt={item.title} />
          <span className="absolute top-1.5 left-1.5 rounded-full bg-white/92 text-[#181326] text-[11px] font-semibold tabular-nums px-2 py-0.5 leading-none">
            {rankLabel}
          </span>
        </div>

        <div className="min-w-0 flex-1 space-y-1.5">
          <button
            type="button"
            onClick={onOpenStory}
            className="text-left block w-full cursor-pointer"
          >
            <h3 className="text-[15.5px] leading-[1.25] font-bold text-[#181326] dark:text-[#F8F7FB] line-clamp-2">
              {toSentenceCaseTitle(item.title)}
            </h3>
          </button>
          <div className="flex items-center flex-wrap gap-x-2.5 gap-y-1 text-[12.5px]">
            <span className="text-[#595270] dark:text-[#B4ADC9] tabular-nums">
              {item.totalParticipants.toLocaleString('id-ID')} peserta
            </span>
            <button
              type="button"
              onClick={onOpenStory}
              className="font-semibold text-[#7646E2] dark:text-[#C0A6FF] hover:underline cursor-pointer"
            >
              Ikut polling
            </button>
            <button
              type="button"
              onClick={onRevealResults}
              className="font-semibold text-[#595270] dark:text-[#B8B0CE] hover:underline cursor-pointer"
            >
              Lihat hasil
            </button>
          </div>
        </div>
      </article>
    );
  }

  return (
    <button
      type="button"
      onClick={onOpenStory}
      className={`${FLAT_CARD} w-full p-2.5 flex items-center gap-3 text-left cursor-pointer hover:border-[#7646E2]/30 dark:hover:border-[#9D7BFF]/40 transition-colors`}
    >
      <div className="relative w-[88px] h-[62px] rounded-[12px] overflow-hidden shrink-0 bg-[#EAE6F7] dark:bg-[#241B38]">
        <PollThumbnail src={item.coverImageUrl} alt={item.title} />
        <span className="absolute top-1.5 left-1.5 rounded-full bg-white/92 text-[#181326] text-[11px] font-semibold tabular-nums px-2 py-0.5 leading-none">
          {rankLabel}
        </span>
      </div>

      <div className="min-w-0 flex-1">
        <h3 className="text-[15.5px] leading-[1.25] font-bold text-[#181326] dark:text-[#F8F7FB] line-clamp-2">
          {toSentenceCaseTitle(item.title)}
        </h3>
        <p className="text-[13.5px] leading-snug mt-1 truncate">
          <span className="font-bold tabular-nums text-[#7646E2] dark:text-[#C0A6FF]">
            {compact.leadValueLabel}
          </span>{' '}
          <span className="text-[#4F4866] dark:text-[#C8C1DC]">{compact.phrase}</span>
        </p>
      </div>

      <ChevronRight
        className="w-5 h-5 text-[#595270] dark:text-[#9D95B5] shrink-0"
        aria-hidden="true"
      />
    </button>
  );
}

/* ===================================================================== */
/* Menurut usia Card                                                     */
/* ===================================================================== */

function AgePollRow({
  item,
  isDemo,
  isExpanded,
  onToggleExpand,
  onOpenStory,
  onShare,
}: {
  item: LagiRamaiAgePollItem;
  isDemo: boolean;
  isExpanded: boolean;
  onToggleExpand: () => void;
  onOpenStory: () => void;
  onShare: () => void;
}) {
  const rankLabel = String(item.rank);
  const phrase = item.isTie
    ? 'hasil seri'
    : item.shortTopOptionPhrase ||
      `pilih ${item.topOptionLabel.charAt(0).toLowerCase()}${item.topOptionLabel.slice(1)}`;

  return (
    <article className={`${FLAT_CARD} overflow-hidden`}>
      <div className="p-3 space-y-2.5">
        <div className="flex items-center gap-3">
          <div
            onClick={onOpenStory}
            className="relative w-[78px] h-[56px] rounded-[12px] overflow-hidden shrink-0 bg-[#EAE6F7] dark:bg-[#241B38] cursor-pointer"
          >
            <PollThumbnail src={item.coverImageUrl} alt={item.title} />
            <span className="absolute top-1 left-1 rounded-full bg-white/92 text-[#181326] text-[10.5px] font-semibold tabular-nums px-1.5 py-0.5 leading-none">
              {rankLabel}
            </span>
          </div>

          <button
            type="button"
            onClick={onToggleExpand}
            aria-expanded={isExpanded}
            className="min-w-0 flex-1 text-left cursor-pointer"
          >
            <h3 className="text-[15px] leading-[1.25] font-bold text-[#181326] dark:text-[#F8F7FB] line-clamp-2">
              {toSentenceCaseTitle(item.title)}
            </h3>
            <p className="text-[13.5px] mt-1 truncate">
              <span className="font-bold tabular-nums text-[#7646E2] dark:text-[#C0A6FF]">
                {item.topOptionPercentage}%
              </span>{' '}
              <span className="text-[#4F4866] dark:text-[#C8C1DC]">{phrase}</span>
            </p>
          </button>

          <button
            type="button"
            onClick={onToggleExpand}
            aria-label={isExpanded ? 'Tutup rincian usia' : 'Lihat rincian usia'}
            className="w-9 h-9 rounded-full flex items-center justify-center text-[#595270] dark:text-[#9D95B5] shrink-0 cursor-pointer"
          >
            {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </button>
        </div>

        {/* Context line + thin purple bar */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2 text-[12.5px] text-[#595270] dark:text-[#B4ADC9] tabular-nums">
            <span>
              {item.groupTotalParticipants.toLocaleString('id-ID')} peserta usia {item.ageGroup}
            </span>
            {item.overallTopOptionPercentage !== null && (
              <span>Keseluruhan {item.overallTopOptionPercentage}%</span>
            )}
          </div>
          <div className="h-[7px] w-full rounded-full bg-[#EAE6F7] dark:bg-white/10 overflow-hidden">
            <div
              className="h-full rounded-full bg-[#7646E2] dark:bg-[#9D7BFF]"
              style={{ width: `${Math.max(4, Math.min(100, item.topOptionPercentage))}%` }}
            />
          </div>
        </div>
      </div>

      {isExpanded && (
        <div className="px-3.5 pb-3.5 pt-2.5 border-t border-[#231535]/[0.07] dark:border-white/[0.08] bg-[#FAF9FE] dark:bg-white/[0.02] space-y-2.5">
          <p className="text-[13px] leading-relaxed text-[#3F3756] dark:text-[#D9D3EC]">
            {formatAgeGroupSummarySentence(item)}
          </p>
          <div className="space-y-2">
            {item.options.map((opt) => (
              <div key={opt.id} className="flex items-baseline justify-between gap-2 text-[13px]">
                <span className="font-semibold text-[#181326] dark:text-[#F8F7FB]">{opt.label}</span>
                <span className="shrink-0 tabular-nums font-bold text-[#7646E2] dark:text-[#C0A6FF]">
                  {opt.percentage}%{' '}
                  <span className="font-normal text-[#595270] dark:text-[#A59EC0]">
                    ({opt.votes.toLocaleString('id-ID')})
                  </span>
                </span>
              </div>
            ))}
          </div>
          <div className="flex items-center gap-2 pt-1">
            <button
              type="button"
              onClick={onOpenStory}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[#7646E2] text-white text-[12.5px] font-semibold cursor-pointer min-h-[38px]"
            >
              <span>Lihat cerita</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={onShare}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-white dark:bg-white/[0.08] border border-[#231535]/12 dark:border-white/12 text-[#231535] dark:text-[#ECE8F8] text-[12.5px] font-semibold cursor-pointer min-h-[38px]"
            >
              <Share2 className="w-3.5 h-3.5" />
              <span>Bagikan</span>
            </button>
            {isDemo && (
              <span className="ml-auto text-[11.5px] text-[#595270] dark:text-[#9D95B5]">
                Data simulasi
              </span>
            )}
          </div>
        </div>
      )}
    </article>
  );
}

function EmptyPublicState({
  title,
  description,
  onExplorePolls,
}: {
  title: string;
  description: string;
  onExplorePolls: () => void;
}) {
  return (
    <div className={`${FLAT_CARD} p-7 text-center space-y-3`}>
      <Flame className="w-9 h-9 mx-auto text-[#B79BFF]" />
      <h2 className="font-display text-[17px] font-semibold text-[#181326] dark:text-[#F8F7FB]">
        {title}
      </h2>
      <p className="text-[14px] text-[#595270] dark:text-[#B4ADC9] leading-relaxed max-w-xs mx-auto">
        {description}
      </p>
      <button
        type="button"
        onClick={onExplorePolls}
        className="inline-flex items-center justify-center gap-1.5 px-5 py-2.5 rounded-full bg-[#7646E2] text-white text-[14px] font-semibold cursor-pointer min-h-[44px]"
      >
        <span>Jelajahi polling</span>
        <ArrowRight className="w-4 h-4" />
      </button>
    </div>
  );
}
