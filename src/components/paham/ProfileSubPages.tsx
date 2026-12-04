import { useMemo, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { MOTION_EASE } from '../../lib/motionTokens';
import {
  ArrowLeft,
  Award,
  Check,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Compass,
  ExternalLink,
  Lightbulb,
  Lock,
  Plus,
  RotateCcw,
  Scale,
  Shield,
  Sparkles,
  Trash2,
  TrendingUp,
  X,
} from 'lucide-react';
import {
  AGE_RANGE_OPTIONS,
  DAILY_POINTS_CAP,
  MASCOT_ACCESSORIES,
  MEMBERSHIP_LEVELS,
  PANEL_KURIOZ_CONSENT_TEXT,
  POINTS_EARNING_RULES,
  POINTS_NON_MONETARY_DISCLAIMER,
  POINTS_ZERO_ACTIONS,
  PROFILE_BADGES,
  PROFILE_COLOR_THEMES,
  PROFESSION_OPTIONS,
  STREAK_SHIELD_COST,
  TOPIC_SUGGESTION_MAX_OPTION_CHARS,
  TOPIC_SUGGESTION_MAX_PER_WEEK,
  TOPIC_SUGGESTION_MAX_REASON_CHARS,
  TOPIC_SUGGESTION_MAX_TITLE_CHARS,
  getLevelInfo,
  isAtLeastLevel,
  type AgeRangeOption,
  type ProfessionOption,
  type TopicSuggestionPublicItem,
} from '../../lib/pointsSystem';
import {
  DEFAULT_DEBATE_CATEGORIES,
  GENDER_OPTIONS,
  INDONESIAN_PROVINCES,
} from '../../lib/pollDebateTypes';
import type { ArticleFontSize, UserPersonalizationState } from '../../lib/personalization';
import type { UnifiedDebateProfileStats } from '../../lib/profileDebateStats';
import type { PublicDebateFeedCard } from './DebatePollCard';
import type { MembershipPerksData } from './MembershipPerksSections';
import { MascotBubo } from './design/MascotBubo';
import { usePWAInstall } from '../../hooks/usePWAInstall';
import { isSoundEnabled, playSaveTick, setSoundEnabled } from '../../lib/soundEffects';

export type ProfileThemeMode = 'system' | 'light' | 'dark';

export type ProfileSubPageId =
  | 'koleksi'
  | 'suggestions'
  | 'level'
  | 'shop'
  | 'achievements'
  | 'majority'
  | 'privacy'
  | 'settings'
  | 'help';

const CARD_SURFACE =
  'rounded-2xl bg-white dark:bg-[#191324] border border-[#231535]/10 dark:border-white/10';
const DIVIDER_CLASS = 'divide-y divide-[#231535]/10 dark:divide-white/10';
const SECTION_TITLE =
  'text-[14px] font-semibold text-[#4F4866] dark:text-[#C2BCD6] px-1';

function BadgeIcon({
  iconKey,
  className = 'w-5 h-5',
}: {
  iconKey: 'scale' | 'trending' | 'compass' | 'pengusul';
  className?: string;
}) {
  if (iconKey === 'trending') return <TrendingUp className={className} aria-hidden="true" />;
  if (iconKey === 'compass') return <Compass className={className} aria-hidden="true" />;
  if (iconKey === 'pengusul') return <Award className={className} aria-hidden="true" />;
  return <Scale className={className} aria-hidden="true" />;
}

export function ProfileSubPageHeader({
  title,
  onBack,
}: {
  title: string;
  onBack: () => void;
}) {
  return (
    <div className="flex items-center gap-2 -mx-1">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-1.5 px-2.5 min-h-[48px] rounded-xl text-[14px] font-semibold text-[#1A1226] dark:text-[#F8F7FB] hover:bg-[#231535]/6 dark:hover:bg-white/10 cursor-pointer shrink-0"
        aria-label="Kembali ke Profil"
      >
        <ArrowLeft className="w-5 h-5" aria-hidden="true" />
        <span>Profil</span>
      </button>
      <h1 className="font-display text-[18px] font-semibold text-[#1A1226] dark:text-[#F8F7FB] truncate">
        {title}
      </h1>
    </div>
  );
}

/* ============================================================================
 * SUB-HALAMAN 1: LEVEL
 * ============================================================================ */

const SUGGESTION_STATUS_TEXT: Record<TopicSuggestionPublicItem['status'], string> = {
  pending: 'Dikirim',
  reviewing: 'Ditinjau',
  saved: 'Disimpan',
  accepted: 'Diterima',
  published: 'Tayang',
  rejected: 'Ditolak',
};

const SUGGESTION_STEP_INDEX: Record<TopicSuggestionPublicItem['status'], number> = {
  pending: 0,
  reviewing: 1,
  saved: 1,
  accepted: 2,
  published: 3,
  rejected: -1,
};

interface MySuggestionsSubPageProps {
  personalization: UserPersonalizationState;
  membershipPerks: MembershipPerksData | null;
  onOpenSuggestModal?: (prefill?: string) => void;
  onOpenCardBySlug?: (slug: string) => void;
  onBack: () => void;
}

export function MySuggestionsSubPage({
  personalization,
  membershipPerks,
  onOpenSuggestModal,
  onOpenCardBySlug,
  onBack,
}: MySuggestionsSubPageProps) {
  const isLoggedIn = Boolean(personalization.accountUid && personalization.accountEmail);
  const lifetimePoints = Math.max(
    personalization.lifetimePoints ?? 0,
    personalization.points ?? 0
  );
  const isPriority = isAtLeastLevel(lifetimePoints, 'juru_debat');
  const quota = membershipPerks?.topicSuggestionQuota;
  const remaining = quota?.remainingThisWeek ?? TOPIC_SUGGESTION_MAX_PER_WEEK;
  const suggestions = quota?.suggestions ?? [];

  return (
    <div className="space-y-5 pb-6 kurioz-tab-crossfade">
      <ProfileSubPageHeader title="Usulanku" onBack={onBack} />

      <section className={`${CARD_SURFACE} p-4 space-y-3`}>
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-1">
            <p className="text-[16px] font-semibold text-[#1A1226] dark:text-[#F8F7FB]">
              Usulkan polling baru
            </p>
            <p className="text-[13.5px] text-[#4F4866] dark:text-[#C2BCD6] leading-snug">
              Punya ide polling seru sehari-hari? Jika usulanmu tayang, kamu dapat +50 poin &amp; badge Pengusul.
            </p>
          </div>
          <span className="w-10 h-10 rounded-full bg-[#EFEAFA] dark:bg-[#271E42] text-[#6B4BF5] dark:text-[#C5B3FF] flex items-center justify-center shrink-0">
            <Lightbulb className="w-5 h-5" />
          </span>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-[12.5px] text-[#4F4866] dark:text-[#C2BCD6]">
          <span className="tabular-nums font-semibold">
            Sisa minggu ini: {remaining}/{TOPIC_SUGGESTION_MAX_PER_WEEK} usulan
          </span>
          {isPriority && (
            <span className="inline-flex items-center gap-1 font-semibold text-[#6B4BF5] dark:text-[#C5B3FF]">
              <Sparkles className="w-3.5 h-3.5" />
              <span>Antrean prioritas</span>
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={() => onOpenSuggestModal?.('')}
          className="kurioz-cta w-full min-h-[46px] px-4 rounded-xl bg-[#6B4BF5] hover:bg-[#5B3CE0] text-white text-[14.5px] font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
        >
          <Plus className="w-4 h-4 stroke-[2.5]" />
          <span>{isLoggedIn ? 'Buat usulan polling' : 'Masuk untuk mengirim usulan'}</span>
        </button>
      </section>

      <section className="space-y-2.5">
        <h2 className={SECTION_TITLE}>Riwayat usulanmu ({suggestions.length})</h2>
        {suggestions.length === 0 ? (
          <div className={`${CARD_SURFACE} p-6 text-center space-y-1.5`}>
            <p className="text-[15px] font-semibold text-[#1A1226] dark:text-[#F8F7FB]">
              Belum ada usulan polling
            </p>
            <p className="text-[13.5px] text-[#4F4866] dark:text-[#C2BCD6]">
              Usulan yang kamu kirim akan tampil di sini lengkap dengan status peninjauannya.
            </p>
          </div>
        ) : (
          <div className="space-y-2.5">
            {suggestions.map((item) => {
              const effectiveStatus: TopicSuggestionPublicItem['status'] = item.publishedCardSlug
                ? 'published'
                : item.status;
              const stepIdx = SUGGESTION_STEP_INDEX[effectiveStatus] ?? 0;
              const isRejected = effectiveStatus === 'rejected';
              return (
                <div key={item.id} className={`${CARD_SURFACE} p-4 space-y-3`}>
                  <div className="flex items-start justify-between gap-2">
                    <div className="space-y-0.5 min-w-0">
                      {item.category && (
                        <p className="text-[11.5px] font-semibold text-[#6B4BF5] dark:text-[#C5B3FF]">
                          {item.category}
                        </p>
                      )}
                      <p className="text-[15.5px] font-bold text-[#1A1226] dark:text-[#F8F7FB] leading-snug">
                        {item.title}
                      </p>
                    </div>
                    <span
                      className={`px-2.5 py-1 rounded-full text-[11.5px] font-semibold shrink-0 ${
                        effectiveStatus === 'published'
                          ? 'bg-[#EFEAFA] text-[#5B3CE0] dark:bg-violet-950/60 dark:text-violet-300'
                          : effectiveStatus === 'accepted'
                            ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                            : isRejected
                              ? 'bg-rose-100 text-rose-800 dark:bg-rose-950/50 dark:text-rose-300'
                              : 'bg-amber-100 text-amber-900 dark:bg-amber-950/50 dark:text-amber-300'
                      }`}
                    >
                      {SUGGESTION_STATUS_TEXT[effectiveStatus]}
                    </span>
                  </div>

                  {/* Options chips */}
                  <div className="flex flex-wrap gap-1.5">
                    {item.options.map((opt, idx) => (
                      <span
                        key={idx}
                        className="px-2.5 py-1 rounded-lg bg-[#F5F3FB] dark:bg-white/[0.06] text-[12px] font-medium text-[#3F3856] dark:text-[#D5CEE8]"
                      >
                        {opt}
                      </span>
                    ))}
                  </div>

                  {/* Status tracker */}
                  {isRejected ? (
                    <div className="rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200/80 dark:border-rose-900/50 px-3 py-2 text-[12.5px] text-rose-800 dark:text-rose-200">
                      <strong>Alasan:</strong>{' '}
                      {item.rejectionReason || 'Belum sesuai jadwal atau tema redaksi saat ini.'}
                    </div>
                  ) : (
                    <div className="grid grid-cols-4 gap-1 pt-1">
                      {(['Dikirim', 'Ditinjau', 'Diterima', 'Tayang'] as const).map(
                        (label, idx) => {
                          const reached = stepIdx >= idx;
                          return (
                            <div key={label} className="space-y-1">
                              <div
                                className={`h-1.5 rounded-full ${
                                  reached
                                    ? 'bg-[#6B4BF5] dark:bg-[#B29AFF]'
                                    : 'bg-[#ECE8F5] dark:bg-white/10'
                                }`}
                              />
                              <p
                                className={`text-[11px] font-semibold ${
                                  reached
                                    ? 'text-[#6B4BF5] dark:text-[#C5B3FF]'
                                    : 'text-[#8A849A]'
                                }`}
                              >
                                {label}
                              </p>
                            </div>
                          );
                        }
                      )}
                    </div>
                  )}

                  {item.publishedCardSlug && onOpenCardBySlug && (
                    <div className="flex items-center justify-between gap-2 pt-1 border-t border-[#231535]/8 dark:border-white/8">
                      <span className="text-[12px] font-semibold text-[#0E8A6C] dark:text-emerald-300">
                        +50 poin diberikan!
                      </span>
                      <button
                        type="button"
                        onClick={() => onOpenCardBySlug(item.publishedCardSlug!)}
                        className="inline-flex items-center gap-1 text-[13px] font-semibold text-[#6B4BF5] dark:text-[#C5B3FF] hover:underline cursor-pointer"
                      >
                        <span>Lihat polling</span>
                        <ExternalLink className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}

interface LevelSubPageProps {
  personalization: UserPersonalizationState;
  membershipPerks: MembershipPerksData | null;
  onSubmitTopicSuggestion?: (payload: {
    title: string;
    options: string[];
    reason: string;
  }) => Promise<{ ok: boolean; error?: string }>;
  onVoteWeeklyCandidate?: (candidateId: string) => Promise<void>;
  onTogglePanelOptIn?: (optIn: boolean) => Promise<void>;
  onOpenCardBySlug?: (slug: string) => void;
  onBack: () => void;
}

export function LevelSubPage({
  personalization,
  membershipPerks,
  onSubmitTopicSuggestion,
  onVoteWeeklyCandidate,
  onTogglePanelOptIn,
  onOpenCardBySlug,
  onBack,
}: LevelSubPageProps) {
  const lifetimePoints = Math.max(
    personalization.lifetimePoints ?? 0,
    personalization.points ?? 0
  );
  const levelInfo = useMemo(() => getLevelInfo(lifetimePoints), [lifetimePoints]);
  const canSuggest = isAtLeastLevel(lifetimePoints, 'juru_debat');
  const canSuara = isAtLeastLevel(lifetimePoints, 'suara_kurioz');
  const pointsToJuru = Math.max(0, 600 - lifetimePoints);
  const pointsToSuara = Math.max(0, 1500 - lifetimePoints);

  const [suggestOpen, setSuggestOpen] = useState(false);
  const [suaraOpen, setSuaraOpen] = useState(false);

  const prefersReducedMotion = Boolean(useReducedMotion());
  // Topic suggestion form state (Juru Debat+)
  const [title, setTitle] = useState('');
  const [options, setOptions] = useState<string[]>(['', '']);
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [formShakeKey, setFormShakeKey] = useState(0);
  const [submitSuccessCheck, setSubmitSuccessCheck] = useState(false);

  // Suara Kurioz controls state
  const [votingCandidateId, setVotingCandidateId] = useState<string | null>(null);
  const [panelBusy, setPanelBusy] = useState(false);

  const historyLast7Days = useMemo(() => {
    const cutoff = Date.now() - 7 * 24 * 60 * 60 * 1000;
    return (personalization.pointsHistory ?? []).filter((entry) => {
      const ts = new Date(entry.timestamp).getTime();
      return Number.isFinite(ts) ? ts >= cutoff : true;
    });
  }, [personalization.pointsHistory]);

  const quota = membershipPerks?.topicSuggestionQuota;
  const remaining = quota?.remainingThisWeek ?? TOPIC_SUGGESTION_MAX_PER_WEEK;
  const weeklyPoll = membershipPerks?.weeklyPoll;
  const teaser = membershipPerks?.tomorrowTeaser;

  const handleSubmitSuggestion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSuggest || submitting || !onSubmitTopicSuggestion) return;
    const cleaned = options.map((o) => o.trim()).filter(Boolean);
    if (title.trim().length < 5) {
      setFeedback({ type: 'err', text: 'Judul topik minimal 5 karakter.' });
      setFormShakeKey((k) => k + 1);
      return;
    }
    if (cleaned.length < 2) {
      setFeedback({ type: 'err', text: 'Isi minimal 2 opsi jawaban.' });
      setFormShakeKey((k) => k + 1);
      return;
    }
    setSubmitting(true);
    setFeedback(null);
    try {
      const res = await onSubmitTopicSuggestion({
        title: title.trim(),
        options: cleaned,
        reason: reason.trim(),
      });
      if (!res.ok) {
        setFeedback({ type: 'err', text: res.error || 'Gagal mengirim usulan.' });
        setFormShakeKey((k) => k + 1);
      } else {
        setTitle('');
        setOptions(['', '']);
        setReason('');
        setSubmitSuccessCheck(true);
        window.setTimeout(() => setSubmitSuccessCheck(false), 1100);
        setFeedback({
          type: 'ok',
          text: 'Usulan topik terkirim ke tim redaksi Kurioz.',
        });
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6 pb-6 kurioz-tab-crossfade">
      <ProfileSubPageHeader title="Level & poin" onBack={onBack} />

      {/* Current Level Progress */}
      <section className={`${CARD_SURFACE} p-4 space-y-3`}>
        <div className="flex items-baseline justify-between gap-3">
          <p className="text-[16px] font-semibold text-[#1A1226] dark:text-[#F8F7FB]">
            {levelInfo.next
              ? `${levelInfo.current.name}, berikutnya ${levelInfo.next.name}`
              : levelInfo.current.name}
          </p>
          <span className="text-[14px] font-semibold tabular-nums text-[#4F4866] dark:text-[#C2BCD6] shrink-0">
            {lifetimePoints.toLocaleString('id-ID')} poin sepanjang masa
          </span>
        </div>

        <div className="h-2 w-full rounded-full bg-[#ECE8F5] dark:bg-white/10 overflow-hidden">
          <motion.div
            initial={prefersReducedMotion ? { width: `${levelInfo.progressPct}%` } : { width: '0%' }}
            animate={{ width: `${levelInfo.progressPct}%` }}
            transition={{
              duration: prefersReducedMotion ? 0.12 : 0.6,
              ease: MOTION_EASE.out,
            }}
            className="h-full rounded-full bg-[#6B4BF5] dark:bg-[#FFC83B]"
          />
        </div>

        <p className="text-[14px] text-[#4F4866] dark:text-[#C2BCD6]">
          {levelInfo.next
            ? `${levelInfo.pointsToNext.toLocaleString('id-ID')} poin lagi ke ${levelInfo.next.name}. Level tidak berkurang saat kamu menukar item di Toko poin.`
            : 'Level tertinggi tercapai. Level tidak berkurang saat kamu menukar item di Toko poin.'}
        </p>
      </section>

      {/* Semua Level & Keuntungannya */}
      <section className="space-y-2">
        <h2 className={SECTION_TITLE}>Semua level</h2>
        <div className={`${CARD_SURFACE} ${DIVIDER_CLASS}`}>
          {MEMBERSHIP_LEVELS.map((tier) => {
            const reached = lifetimePoints >= tier.minLifetimePoints;
            const isCurrent = levelInfo.current.id === tier.id;
            return (
              <div key={tier.id} className="p-4 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[16px] font-semibold text-[#1A1226] dark:text-[#F8F7FB]">
                    {tier.name}
                    {isCurrent && (
                      <span className="ml-1.5 text-[14px] font-normal text-[#4F4866] dark:text-[#C2BCD6]">
                        (saat ini)
                      </span>
                    )}
                  </span>
                  <span className="text-[14px] font-medium tabular-nums text-[#4F4866] dark:text-[#C2BCD6] shrink-0">
                    {tier.minLifetimePoints.toLocaleString('id-ID')} poin
                  </span>
                </div>
                <ul className="space-y-1 text-[14px] text-[#4F4866] dark:text-[#C2BCD6]">
                  {tier.perks.map((perk) => (
                    <li key={perk} className="flex items-start gap-2">
                      {reached ? (
                        <Check
                          className="w-4 h-4 text-[#115950] dark:text-[#BCEFE4] shrink-0 mt-0.5"
                          aria-hidden="true"
                        />
                      ) : (
                        <Lock
                          className="w-4 h-4 text-[#78708E] dark:text-[#8E87A3] shrink-0 mt-0.5"
                          aria-hidden="true"
                        />
                      )}
                      <span>{perk}</span>
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </div>
      </section>

      {/* Fitur Level: Usulkan Topik & Ruang Suara Kurioz (baris ringkas terkunci jika belum terbuka) */}
      <section className="space-y-2">
        <h2 className={SECTION_TITLE}>Fitur khusus level</h2>
        <div className={`${CARD_SURFACE} ${DIVIDER_CLASS}`}>
          {/* Row 1: Usulkan Topik */}
          <div>
            {canSuggest ? (
              <>
                <button
                  type="button"
                  onClick={() => setSuggestOpen((v) => !v)}
                  aria-expanded={suggestOpen}
                  className="w-full px-4 py-3 min-h-[52px] flex items-center justify-between gap-3 text-left cursor-pointer"
                >
                  <span className="text-[16px] font-medium text-[#1A1226] dark:text-[#F8F7FB]">
                    Usulkan topik
                  </span>
                  <span className="inline-flex items-center gap-1.5 text-[14px] text-[#4F4866] dark:text-[#C2BCD6] tabular-nums shrink-0">
                    <span>Sisa {remaining}/{quota?.maxPerWeek ?? TOPIC_SUGGESTION_MAX_PER_WEEK}</span>
                    {suggestOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                  </span>
                </button>
                {suggestOpen && (
                  <div className="px-4 pb-4 pt-1 space-y-4 border-t border-[#231535]/8 dark:border-white/8">
                    <form
                      key={formShakeKey}
                      onSubmit={(e) => void handleSubmitSuggestion(e)}
                      className={`space-y-3 pt-2 ${formShakeKey > 0 ? 'kurioz-error-shake' : ''}`}
                    >
                      <div className="space-y-1">
                        <div className="flex items-center justify-between text-[14px]">
                          <label htmlFor="lvl-suggest-title" className="font-medium text-[#1A1226] dark:text-[#F8F7FB]">
                            Judul topik
                          </label>
                          <span className="tabular-nums text-[#4F4866] dark:text-[#C2BCD6]">
                            {title.length}/{TOPIC_SUGGESTION_MAX_TITLE_CHARS}
                          </span>
                        </div>
                        <input
                          id="lvl-suggest-title"
                          type="text"
                          maxLength={TOPIC_SUGGESTION_MAX_TITLE_CHARS}
                          value={title}
                          onChange={(e) => setTitle(e.target.value)}
                          placeholder="Contoh: Gorengan hangat vs dingin?"
                          disabled={remaining <= 0}
                          className="w-full min-h-[48px] px-3.5 py-2.5 rounded-xl border border-[#231535]/15 dark:border-white/15 bg-white dark:bg-[#120D1B] text-[16px] text-[#1A1226] dark:text-white disabled:opacity-60"
                        />
                      </div>

                      <div className="space-y-2">
                        <div className="flex items-center justify-between text-[14px]">
                          <span className="font-medium text-[#1A1226] dark:text-[#F8F7FB]">
                            Opsi jawaban (2 sampai 4 opsi)
                          </span>
                          {options.length < 4 && (
                            <button
                              type="button"
                              disabled={remaining <= 0}
                              onClick={() => setOptions((prev) => [...prev, ''])}
                              className="inline-flex items-center gap-1 min-h-[44px] px-2 text-[#231535] dark:text-[#FFC83B] font-semibold cursor-pointer disabled:opacity-50"
                            >
                              <Plus className="w-4 h-4" />
                              <span>Tambah</span>
                            </button>
                          )}
                        </div>
                        {options.map((opt, idx) => (
                          <div key={idx} className="flex items-center gap-2">
                            <input
                              type="text"
                              maxLength={TOPIC_SUGGESTION_MAX_OPTION_CHARS}
                              value={opt}
                              onChange={(e) =>
                                setOptions((prev) =>
                                  prev.map((v, i) => (i === idx ? e.target.value : v))
                                )
                              }
                              placeholder={`Opsi ${idx + 1}`}
                              disabled={remaining <= 0}
                              className="flex-1 min-w-0 min-h-[48px] px-3.5 py-2 rounded-xl border border-[#231535]/15 dark:border-white/15 bg-white dark:bg-[#120D1B] text-[16px] text-[#1A1226] dark:text-white disabled:opacity-60"
                            />
                            {options.length > 2 && (
                              <button
                                type="button"
                                aria-label={`Hapus opsi ${idx + 1}`}
                                onClick={() => setOptions((prev) => prev.filter((_, i) => i !== idx))}
                                className="w-12 h-12 rounded-xl flex items-center justify-center text-[#524B68] dark:text-[#C2BCD6] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer shrink-0"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            )}
                          </div>
                        ))}
                      </div>

                      <div className="space-y-1">
                        <div className="flex items-center justify-between text-[14px]">
                          <label htmlFor="lvl-suggest-reason" className="font-medium text-[#1A1226] dark:text-[#F8F7FB]">
                            Alasan singkat (opsional)
                          </label>
                          <span className="tabular-nums text-[#4F4866] dark:text-[#C2BCD6]">
                            {reason.length}/{TOPIC_SUGGESTION_MAX_REASON_CHARS}
                          </span>
                        </div>
                        <textarea
                          id="lvl-suggest-reason"
                          rows={2}
                          maxLength={TOPIC_SUGGESTION_MAX_REASON_CHARS}
                          value={reason}
                          onChange={(e) => setReason(e.target.value)}
                          disabled={remaining <= 0}
                          className="w-full px-3.5 py-2.5 rounded-xl border border-[#231535]/15 dark:border-white/15 bg-white dark:bg-[#120D1B] text-[16px] text-[#1A1226] dark:text-white resize-none disabled:opacity-60"
                        />
                      </div>

                      {feedback && (
                        <p className="text-[14px] font-medium text-[#1A1226] dark:text-[#F8F7FB]">
                          {feedback.text}
                        </p>
                      )}

                      <button
                        type="submit"
                        disabled={submitting || remaining <= 0}
                        className="kurioz-cta w-full min-h-[48px] px-4 rounded-xl bg-[#6B4BF5] dark:bg-[#FFC83B] text-white dark:text-[#1A1226] text-[16px] font-semibold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                      >
                        {submitSuccessCheck ? (
                          <>
                            <Check className="w-4 h-4" />
                            <span>Terkirim</span>
                          </>
                        ) : submitting ? (
                          'Mengirim...'
                        ) : remaining <= 0 ? (
                          'Kuota minggu ini habis'
                        ) : (
                          'Kirim usulan topik'
                        )}
                      </button>
                    </form>

                    {quota && quota.suggestions.length > 0 && (
                      <div className="pt-2 space-y-2 border-t border-[#231535]/8 dark:border-white/8">
                        <p className="text-[14px] font-semibold text-[#4F4866] dark:text-[#C2BCD6]">
                          Usulanmu sebelumnya
                        </p>
                        {quota.suggestions.slice(0, 5).map((item) => (
                          <div key={item.id} className="py-1.5 space-y-0.5">
                            <div className="flex items-start justify-between gap-2">
                              <p className="text-[16px] font-medium text-[#1A1226] dark:text-[#F8F7FB]">
                                {item.title}
                              </p>
                              <span className="text-[14px] text-[#4F4866] dark:text-[#C2BCD6] shrink-0">
                                {item.publishedCardSlug ? 'Sudah tayang' : SUGGESTION_STATUS_TEXT[item.status]}
                              </span>
                            </div>
                            {item.publishedCardSlug && onOpenCardBySlug && (
                              <button
                                type="button"
                                onClick={() => onOpenCardBySlug(item.publishedCardSlug!)}
                                className="text-[14px] font-semibold text-[#5B45C4] dark:text-[#C8B6FF] underline cursor-pointer min-h-[44px] inline-flex items-center"
                              >
                                Lihat kartu
                              </button>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </>
            ) : (
              <div className="px-4 py-3 min-h-[52px] flex items-center justify-between gap-3 text-[#4F4866] dark:text-[#C2BCD6]">
                <span className="inline-flex items-center gap-2.5 text-[16px] font-medium">
                  <Sparkles className="w-4 h-4 text-[#6B4BF5] shrink-0" aria-hidden="true" />
                  <span>Antrean prioritas usulan polling</span>
                </span>
                <span className="text-[14px] tabular-nums shrink-0 text-right">
                  Juru Opini · {pointsToJuru.toLocaleString('id-ID')} poin lagi
                </span>
              </div>
            )}
          </div>

          {/* Row 2: Ruang Suara Kurioz */}
          <div>
            {canSuara ? (
              <>
                <button
                  type="button"
                  onClick={() => setSuaraOpen((v) => !v)}
                  aria-expanded={suaraOpen}
                  className="w-full px-4 py-3 min-h-[52px] flex items-center justify-between gap-3 text-left cursor-pointer"
                >
                  <span className="text-[16px] font-medium text-[#1A1226] dark:text-[#F8F7FB]">
                    Ruang Suara Kurioz
                  </span>
                  <span className="inline-flex items-center gap-1.5 text-[14px] text-[#4F4866] dark:text-[#C2BCD6] shrink-0">
                    <span>Terbuka</span>
                    {suaraOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                  </span>
                </button>
                {suaraOpen && (
                  <div className="px-4 pb-4 pt-3 space-y-4 border-t border-[#231535]/8 dark:border-white/8">
                    {weeklyPoll && weeklyPoll.candidates.length > 0 && (
                      <div className="space-y-2">
                        <p className="text-[14px] font-semibold text-[#1A1226] dark:text-[#F8F7FB]">
                          Pilih topik Poll hari ini minggu depan
                        </p>
                        {weeklyPoll.candidates.map((cand) => {
                          const chosen = weeklyPoll.userVoteCandidateId === cand.id;
                          const pct =
                            weeklyPoll.totalVotes > 0
                              ? Math.round((cand.voteCount / weeklyPoll.totalVotes) * 100)
                              : 0;
                          return (
                            <button
                              key={cand.id}
                              type="button"
                              disabled={Boolean(votingCandidateId) || !onVoteWeeklyCandidate}
                              onClick={async () => {
                                if (!onVoteWeeklyCandidate) return;
                                setVotingCandidateId(cand.id);
                                try {
                                  await onVoteWeeklyCandidate(cand.id);
                                } finally {
                                  setVotingCandidateId(null);
                                }
                              }}
                              className={`w-full text-left p-3.5 rounded-xl border min-h-[52px] cursor-pointer space-y-1 ${
                                chosen
                                  ? 'border-[#231535] dark:border-[#FFC83B] bg-[#F4F1FA] dark:bg-white/10'
                                  : 'border-[#231535]/12 dark:border-white/12'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2 text-[14px] text-[#4F4866] dark:text-[#C2BCD6]">
                                <span>{cand.category}</span>
                                {weeklyPoll.userVoteCandidateId && (
                                  <span className="tabular-nums font-semibold">
                                    {pct}% ({cand.voteCount})
                                  </span>
                                )}
                              </div>
                              <p className="text-[16px] font-medium text-[#1A1226] dark:text-[#F8F7FB]">
                                {cand.title}
                              </p>
                            </button>
                          );
                        })}
                      </div>
                    )}

                    <div className="space-y-1 pt-2 border-t border-[#231535]/8 dark:border-white/8">
                      <p className="text-[14px] font-semibold text-[#1A1226] dark:text-[#F8F7FB]">
                        Teaser poll besok
                      </p>
                      {teaser ? (
                        <p className="text-[16px] text-[#1A1226] dark:text-[#F8F7FB]">
                          {teaser.title} ({teaser.category})
                        </p>
                      ) : (
                        <p className="text-[14px] text-[#4F4866] dark:text-[#C2BCD6]">
                          Tersedia mulai pukul 18.00 WIB saat kartu besok dijadwalkan.
                        </p>
                      )}
                    </div>

                    <div className="space-y-2.5 pt-2 border-t border-[#231535]/8 dark:border-white/8">
                      <p className="text-[14px] font-semibold text-[#1A1226] dark:text-[#F8F7FB]">
                        Panel Kurioz
                      </p>
                      <p className="text-[14px] text-[#4F4866] dark:text-[#C2BCD6]">
                        {PANEL_KURIOZ_CONSENT_TEXT}
                      </p>
                      {onTogglePanelOptIn && (
                        <button
                          type="button"
                          disabled={panelBusy}
                          onClick={async () => {
                            setPanelBusy(true);
                            try {
                              await onTogglePanelOptIn(!personalization.panelKuriozOptIn);
                            } finally {
                              setPanelBusy(false);
                            }
                          }}
                          className="min-h-[48px] px-4 rounded-xl border border-[#231535]/20 dark:border-white/20 text-[14px] font-semibold text-[#1A1226] dark:text-[#F8F7FB] cursor-pointer disabled:opacity-50"
                        >
                          {panelBusy
                            ? 'Memproses...'
                            : personalization.panelKuriozOptIn
                              ? 'Batalkan keikutsertaan Panel Kurioz'
                              : 'Gabung Panel Kurioz'}
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </>
            ) : (
              <div className="px-4 py-3 min-h-[52px] flex items-center justify-between gap-3 text-[#4F4866] dark:text-[#C2BCD6]">
                <span className="inline-flex items-center gap-2.5 text-[16px] font-medium">
                  <Lock className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Ruang Suara Kurioz</span>
                </span>
                <span className="text-[14px] tabular-nums shrink-0 text-right">
                  Suara Kurioz · {pointsToSuara.toLocaleString('id-ID')} poin lagi
                </span>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Cara Dapat Poin (Tabel) */}
      <section className="space-y-2">
        <h2 className={SECTION_TITLE}>Cara dapat poin</h2>
        <div className={`${CARD_SURFACE} overflow-hidden`}>
          <table className="w-full text-left border-collapse">
            <tbody className={DIVIDER_CLASS}>
              {POINTS_EARNING_RULES.map((rule) => (
                <tr key={rule.id}>
                  <td className="px-4 py-3 align-top">
                    <p className="text-[16px] font-medium text-[#1A1226] dark:text-[#F8F7FB]">
                      {rule.action}
                    </p>
                    <p className="text-[14px] text-[#4F4866] dark:text-[#C2BCD6]">
                      {rule.limitNote}
                    </p>
                  </td>
                  <td className="px-4 py-3 align-top text-right whitespace-nowrap text-[16px] font-bold tabular-nums text-[#115950] dark:text-[#BCEFE4]">
                    {rule.pointsLabel}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="px-4 py-3 border-t border-[#231535]/10 dark:border-white/10 space-y-1.5 text-[14px] text-[#4F4866] dark:text-[#C2BCD6]">
            <p>Batas harian: {DAILY_POINTS_CAP} poin per hari (di luar bonus sekali saja).</p>
            <p>Tidak memberi poin: {POINTS_ZERO_ACTIONS.join(', ')}.</p>
          </div>
        </div>
      </section>

      {/* Riwayat Poin 7 Hari */}
      <section className="space-y-2">
        <h2 className={SECTION_TITLE}>Riwayat poin 7 hari</h2>
        <div className={`${CARD_SURFACE} ${DIVIDER_CLASS}`}>
          {historyLast7Days.length === 0 ? (
            <p className="p-4 text-[16px] text-[#4F4866] dark:text-[#C2BCD6]">
              Belum ada riwayat poin dalam 7 hari terakhir.
            </p>
          ) : (
            historyLast7Days.slice(0, 20).map((entry) => (
              <div key={entry.id} className="px-4 py-3 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-[16px] font-medium text-[#1A1226] dark:text-[#F8F7FB] truncate">
                    {entry.reason}
                  </p>
                  <p className="text-[14px] text-[#4F4866] dark:text-[#C2BCD6]">
                    {new Date(entry.timestamp).toLocaleString('id-ID', {
                      day: 'numeric',
                      month: 'short',
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </p>
                </div>
                <span
                  className={`text-[16px] font-bold tabular-nums shrink-0 ${
                    entry.delta >= 0
                      ? 'text-[#115950] dark:text-[#BCEFE4]'
                      : 'text-[#9F1239] dark:text-[#FDA4AF]'
                  }`}
                >
                  {entry.delta >= 0 ? `+${entry.delta}` : entry.delta}
                </span>
              </div>
            ))
          )}
        </div>
      </section>

      <p className="px-1 text-[14px] text-[#4F4866] dark:text-[#C2BCD6] leading-relaxed">
        {POINTS_NON_MONETARY_DISCLAIMER}
      </p>
    </div>
  );
}

/* ============================================================================
 * SUB-HALAMAN 2: TOKO POIN
 * ============================================================================ */

interface ShopSubPageProps {
  personalization: UserPersonalizationState;
  shopBusyItemId: string | null;
  onRedeemShopItem: (
    itemType: 'shield' | 'badge' | 'accessory' | 'theme',
    itemId: string
  ) => Promise<void>;
  onEquipShopItem: (
    itemType: 'badge' | 'accessory' | 'theme',
    itemId: string | null
  ) => Promise<void>;
  onBack: () => void;
}

export function ShopSubPage({
  personalization,
  shopBusyItemId,
  onRedeemShopItem,
  onEquipShopItem,
  onBack,
}: ShopSubPageProps) {
  const balance = personalization.points;
  const shieldAffordable = balance >= STREAK_SHIELD_COST;
  const shieldShortfall = Math.max(0, STREAK_SHIELD_COST - balance);
  const [glintItemId, setGlintItemId] = useState<string | null>(null);

  const handleRedeemWithGlint = async (
    itemType: 'shield' | 'badge' | 'accessory' | 'theme',
    itemId: string
  ) => {
    await onRedeemShopItem(itemType, itemId);
    setGlintItemId(itemId);
    window.setTimeout(() => {
      setGlintItemId((prev) => (prev === itemId ? null : prev));
    }, 950);
  };

  return (
    <div className="space-y-6 pb-6">
      <ProfileSubPageHeader title="Toko poin" onBack={onBack} />

      <div className={`${CARD_SURFACE} p-4 flex items-center justify-between gap-3`}>
        <span className="text-[16px] text-[#4F4866] dark:text-[#C2BCD6]">Saldo poin</span>
        <span className="text-[18px] font-bold tabular-nums text-[#1A1226] dark:text-[#F8F7FB]">
          {balance.toLocaleString('id-ID')} poin
        </span>
      </div>

      {/* 1. Pelindung streak */}
      <section className="space-y-2">
        <h2 className={SECTION_TITLE}>Pelindung streak</h2>
        <div className="grid grid-cols-2 gap-3">
          <div
            className={`${CARD_SURFACE} p-4 flex flex-col justify-between gap-3 ${
              shieldAffordable ? '' : 'opacity-65'
            } ${glintItemId === 'streak-shield' ? 'kurioz-glint-once' : ''}`}
          >
            <div className="space-y-2">
              <Shield className="w-6 h-6 text-[#1A1226] dark:text-[#F8F7FB]" aria-hidden="true" />
              <div>
                <p className="text-[16px] font-semibold text-[#1A1226] dark:text-[#F8F7FB] leading-snug">
                  Pelindung streak
                </p>
                <p className="text-[14px] tabular-nums text-[#4F4866] dark:text-[#C2BCD6]">
                  {STREAK_SHIELD_COST} poin
                  {personalization.streakShields > 0 ? ` · Punya ${personalization.streakShields}` : ''}
                </p>
              </div>
            </div>

            {shieldAffordable ? (
              <button
                type="button"
                disabled={shopBusyItemId === 'streak-shield'}
                onClick={() => void handleRedeemWithGlint('shield', 'streak-shield')}
                className="kurioz-cta w-full min-h-[48px] px-3 rounded-xl bg-[#6B4BF5] dark:bg-[#FFC83B] text-white dark:text-[#1A1226] text-[14px] font-semibold cursor-pointer disabled:opacity-50"
              >
                {shopBusyItemId === 'streak-shield' ? 'Memproses...' : 'Tukar'}
              </button>
            ) : (
              <p className="min-h-[48px] flex items-center text-[14px] tabular-nums text-[#4F4866] dark:text-[#C2BCD6]">
                Butuh {shieldShortfall.toLocaleString('id-ID')} poin lagi
              </p>
            )}
          </div>
        </div>
      </section>

      {/* 2. Aksesoris maskot */}
      <section className="space-y-2">
        <h2 className={SECTION_TITLE}>Aksesoris maskot</h2>
        <div className="grid grid-cols-2 gap-3">
          {MASCOT_ACCESSORIES.map((acc) => {
            const owned = (personalization.ownedAccessories ?? []).includes(acc.id);
            const equipped = personalization.equippedAccessoryId === acc.id;
            const affordable = balance >= acc.cost;
            const shortfall = Math.max(0, acc.cost - balance);
            const busy = shopBusyItemId === acc.id;

            return (
              <div
                key={acc.id}
                className={`${CARD_SURFACE} p-4 flex flex-col justify-between gap-3 ${
                  owned || affordable ? '' : 'opacity-65'
                } ${glintItemId === acc.id ? 'kurioz-glint-once' : ''}`}
              >
                <div className="space-y-2">
                  <MascotBubo pose="greet" size="xs" accessoryId={acc.id} />
                  <div>
                    <p className="text-[16px] font-semibold text-[#1A1226] dark:text-[#F8F7FB] leading-snug">
                      {acc.name}
                    </p>
                    <p className="text-[14px] tabular-nums text-[#4F4866] dark:text-[#C2BCD6]">
                      {owned ? 'Dimiliki' : `${acc.cost} poin`}
                    </p>
                  </div>
                </div>

                {owned ? (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void onEquipShopItem('accessory', equipped ? null : acc.id)}
                    className={`w-full min-h-[48px] px-3 rounded-xl text-[14px] font-semibold cursor-pointer border ${
                      equipped
                        ? 'bg-[#ECE8F5] dark:bg-white/15 border-[#231535]/20 dark:border-white/25 text-[#1A1226] dark:text-[#F8F7FB]'
                        : 'border-[#231535]/15 dark:border-white/15 text-[#1A1226] dark:text-[#F8F7FB]'
                    }`}
                  >
                    {equipped ? 'Terpasang' : 'Pasang'}
                  </button>
                ) : affordable ? (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleRedeemWithGlint('accessory', acc.id)}
                    className="kurioz-cta w-full min-h-[48px] px-3 rounded-xl bg-[#6B4BF5] dark:bg-[#FFC83B] text-white dark:text-[#1A1226] text-[14px] font-semibold cursor-pointer disabled:opacity-50"
                  >
                    {busy ? 'Memproses...' : 'Tukar'}
                  </button>
                ) : (
                  <p className="min-h-[48px] flex items-center text-[14px] tabular-nums text-[#4F4866] dark:text-[#C2BCD6]">
                    Butuh {shortfall.toLocaleString('id-ID')} poin lagi
                  </p>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* 3. Tema tim */}
      <section className="space-y-2">
        <h2 className={SECTION_TITLE}>Tema tim</h2>
        <div className="grid grid-cols-2 gap-3">
          {PROFILE_COLOR_THEMES.map((theme) => {
            const owned = (personalization.ownedThemes ?? []).includes(theme.id);
            const equipped = personalization.equippedThemeId === theme.id;
            const affordable = balance >= theme.cost;
            const shortfall = Math.max(0, theme.cost - balance);
            const busy = shopBusyItemId === theme.id;

            return (
              <div
                key={theme.id}
                className={`${CARD_SURFACE} p-4 flex flex-col justify-between gap-3 ${
                  owned || affordable ? '' : 'opacity-65'
                } ${glintItemId === theme.id ? 'kurioz-glint-once' : ''}`}
              >
                <div className="space-y-2">
                  <span
                    className="w-8 h-8 rounded-lg border border-[#231535]/15 dark:border-white/15 inline-block"
                    style={{ backgroundColor: theme.swatchHex }}
                    aria-hidden="true"
                  />
                  <div>
                    <p className="text-[16px] font-semibold text-[#1A1226] dark:text-[#F8F7FB] leading-snug">
                      {theme.name}
                    </p>
                    <p className="text-[14px] tabular-nums text-[#4F4866] dark:text-[#C2BCD6]">
                      {owned ? 'Dimiliki' : `${theme.cost} poin`}
                    </p>
                  </div>
                </div>

                {owned ? (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void onEquipShopItem('theme', equipped ? null : theme.id)}
                    className={`w-full min-h-[48px] px-3 rounded-xl text-[14px] font-semibold cursor-pointer border ${
                      equipped
                        ? 'bg-[#ECE8F5] dark:bg-white/15 border-[#231535]/20 dark:border-white/25 text-[#1A1226] dark:text-[#F8F7FB]'
                        : 'border-[#231535]/15 dark:border-white/15 text-[#1A1226] dark:text-[#F8F7FB]'
                    }`}
                  >
                    {equipped ? 'Aktif' : 'Pakai'}
                  </button>
                ) : affordable ? (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleRedeemWithGlint('theme', theme.id)}
                    className="kurioz-cta w-full min-h-[48px] px-3 rounded-xl bg-[#6B4BF5] dark:bg-[#FFC83B] text-white dark:text-[#1A1226] text-[14px] font-semibold cursor-pointer disabled:opacity-50"
                  >
                    {busy ? 'Memproses...' : 'Tukar'}
                  </button>
                ) : (
                  <p className="min-h-[48px] flex items-center text-[14px] tabular-nums text-[#4F4866] dark:text-[#C2BCD6]">
                    Butuh {shortfall.toLocaleString('id-ID')} poin lagi
                  </p>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* 4. Badge */}
      <section className="space-y-2">
        <h2 className={SECTION_TITLE}>Badge</h2>
        <div className="grid grid-cols-2 gap-3">
          {PROFILE_BADGES.map((badge) => {
            const owned = (personalization.ownedBadges ?? []).includes(badge.id);
            const equipped = personalization.equippedBadgeId === badge.id;
            const isEarnOnly = Boolean(badge.earnOnly);
            const affordable = !isEarnOnly && balance >= badge.cost;
            const shortfall = Math.max(0, badge.cost - balance);
            const busy = shopBusyItemId === badge.id;

            return (
              <div
                key={badge.id}
                className={`${CARD_SURFACE} p-4 flex flex-col justify-between gap-3 ${
                  owned || affordable ? '' : 'opacity-75'
                } ${glintItemId === badge.id ? 'kurioz-glint-once' : ''}`}
              >
                <div className="space-y-2">
                  <BadgeIcon
                    iconKey={badge.iconKey}
                    className="w-6 h-6 text-[#6B4BF5] dark:text-[#C5B3FF]"
                  />
                  <div>
                    <p className="text-[16px] font-semibold text-[#1A1226] dark:text-[#F8F7FB] leading-snug">
                      {badge.name}
                    </p>
                    <p className="text-[13.5px] tabular-nums text-[#4F4866] dark:text-[#C2BCD6]">
                      {owned
                        ? 'Dimiliki'
                        : isEarnOnly
                          ? 'Khusus kontributor'
                          : `${badge.cost} poin`}
                    </p>
                  </div>
                </div>

                {owned ? (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void onEquipShopItem('badge', equipped ? null : badge.id)}
                    className={`w-full min-h-[48px] px-3 rounded-xl text-[14px] font-semibold cursor-pointer border ${
                      equipped
                        ? 'bg-[#ECE8F5] dark:bg-white/15 border-[#231535]/20 dark:border-white/25 text-[#1A1226] dark:text-[#F8F7FB]'
                        : 'border-[#231535]/15 dark:border-white/15 text-[#1A1226] dark:text-[#F8F7FB]'
                    }`}
                  >
                    {equipped ? 'Terpasang' : 'Pasang'}
                  </button>
                ) : isEarnOnly ? (
                  <p className="text-[12.5px] leading-snug text-[#595270] dark:text-[#B8B0CE]">
                    Otomatis terbuka saat usulan polling pertamamu tayang.
                  </p>
                ) : affordable ? (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleRedeemWithGlint('badge', badge.id)}
                    className="kurioz-cta w-full min-h-[48px] px-3 rounded-xl bg-[#6B4BF5] dark:bg-[#FFC83B] text-white dark:text-[#1A1226] text-[14px] font-semibold cursor-pointer disabled:opacity-50"
                  >
                    {busy ? 'Memproses...' : 'Tukar'}
                  </button>
                ) : (
                  <p className="min-h-[48px] flex items-center text-[14px] tabular-nums text-[#4F4866] dark:text-[#C2BCD6]">
                    Butuh {shortfall.toLocaleString('id-ID')} poin lagi
                  </p>
                )}
              </div>
            );
          })}
        </div>
      </section>

      <p className="px-1 text-[14px] text-[#4F4866] dark:text-[#C2BCD6]">
        {POINTS_NON_MONETARY_DISCLAIMER}
      </p>
    </div>
  );
}

/* ============================================================================
 * SUB-HALAMAN 3: PENCAPAIAN (6 BADGE VERSI DEBAT)
 * ============================================================================ */

export function AchievementsSubPage({
  stats,
  onBack,
}: {
  stats: UnifiedDebateProfileStats;
  onBack: () => void;
}) {
  return (
    <div className="space-y-6 pb-6 kurioz-tab-crossfade">
      <ProfileSubPageHeader title="Pencapaian" onBack={onBack} />

      <div className={`${CARD_SURFACE} ${DIVIDER_CLASS}`}>
        {stats.achievements.map((item) => (
          <div
            key={item.id}
            className={`px-4 py-3.5 min-h-[60px] flex items-center justify-between gap-3 ${
              item.unlocked ? '' : 'opacity-75'
            }`}
          >
            <div className="min-w-0">
              <p className="text-[16px] font-semibold text-[#1A1226] dark:text-[#F8F7FB]">
                {item.title}
              </p>
              <p className="text-[14px] text-[#4F4866] dark:text-[#C2BCD6]">
                {item.description}
              </p>
            </div>
            <span
              className={`text-[14px] font-semibold tabular-nums shrink-0 inline-flex items-center gap-1 ${
                item.unlocked
                  ? 'text-[#115950] dark:text-[#BCEFE4]'
                  : 'text-[#4F4866] dark:text-[#C2BCD6]'
              }`}
            >
              {item.unlocked && <Check className="w-4 h-4" aria-hidden="true" />}
              <span>{item.progressLabel}</span>
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

/* ============================================================================
 * SUB-HALAMAN 4: PILIHANMU VS MAYORITAS
 * ============================================================================ */

export function MajoritySubPage({
  stats,
  onOpenCardBySlug,
  onShareCard,
  onBack,
}: {
  stats: UnifiedDebateProfileStats;
  onOpenCardBySlug?: (slug: string) => void;
  onShareCard?: (card: PublicDebateFeedCard) => void;
  onBack: () => void;
}) {
  const recentFive = stats.participatedDebates.slice(0, 5);

  return (
    <div className="space-y-6 pb-6 kurioz-tab-crossfade">
      <ProfileSubPageHeader title="Pilihanmu vs mayoritas" onBack={onBack} />

      <section className={`${CARD_SURFACE} p-4 space-y-1.5`}>
        {stats.debatesCount === 0 ? (
          <p className="text-[16px] text-[#4F4866] dark:text-[#C2BCD6] leading-relaxed">
            Kamu belum menjawab polling apa pun. Pilih salah satu jawaban di Beranda untuk melihat
            perbandingan pilihanmu dengan mayoritas.
          </p>
        ) : stats.evaluatedCount > 0 ? (
          <>
            <p className="text-[16px] font-semibold text-[#1A1226] dark:text-[#F8F7FB] tabular-nums">
              Pilihanmu sama dengan mayoritas di {stats.matchedMajorityCount} dari{' '}
              {stats.evaluatedCount} polling
            </p>
            <p className="text-[14px] text-[#4F4866] dark:text-[#C2BCD6] tabular-nums">
              Total {stats.debatesCount} polling dijawab
              {stats.debatesCount > stats.evaluatedCount
                ? ` (${stats.debatesCount - stats.evaluatedCount} polling masih hasil sementara)`
                : ''}
            </p>
          </>
        ) : (
          <>
            <p className="text-[16px] font-semibold text-[#1A1226] dark:text-[#F8F7FB] tabular-nums">
              Kamu sudah menjawab {stats.debatesCount} polling
            </p>
            <p className="text-[14px] text-[#4F4866] dark:text-[#C2BCD6]">
              Perbandingan mayoritas tampil setelah sebuah polling mengumpulkan minimal 10 suara.
            </p>
          </>
        )}
      </section>

      {recentFive.length > 0 && (
        <section className="space-y-2">
          <h2 className={SECTION_TITLE}>5 polling terakhir</h2>
          <div className={`${CARD_SURFACE} ${DIVIDER_CLASS}`}>
            {recentFive.map((item) => (
              <div key={item.card.id} className="p-4 space-y-2">
                <div className="flex items-start justify-between gap-3">
                  <p className="text-[16px] font-semibold text-[#1A1226] dark:text-[#F8F7FB] leading-snug">
                    {item.card.title}
                  </p>
                  <span
                    className={`text-[14px] font-medium shrink-0 ${
                      !item.showPercentages
                        ? 'text-[#4F4866] dark:text-[#C2BCD6]'
                        : item.isMajority
                          ? 'text-[#115950] dark:text-[#BCEFE4]'
                          : 'text-[#6D4CC9] dark:text-[#D5C7FF]'
                    }`}
                  >
                    {!item.showPercentages
                      ? 'Hasil sementara'
                      : item.isMajority
                        ? 'Mayoritas'
                        : 'Berbeda'}
                  </span>
                </div>

                <p className="text-[14px] text-[#4F4866] dark:text-[#C2BCD6] tabular-nums">
                  Pilihanmu: <strong className="font-semibold text-[#1A1226] dark:text-[#F8F7FB]">{item.optionLabel}</strong>
                  {item.showPercentages
                    ? ` · ${item.selectedPct}%`
                    : item.selectedCount > 0
                      ? ` · ${item.selectedCount.toLocaleString('id-ID')} orang`
                      : ''}
                </p>

                <div className="flex items-center gap-4 pt-1">
                  {onOpenCardBySlug && (
                    <button
                      type="button"
                      onClick={() => onOpenCardBySlug(item.card.slug)}
                      className="min-h-[44px] inline-flex items-center text-[14px] font-semibold text-[#231535] dark:text-[#FFC83B] underline cursor-pointer"
                    >
                      Lihat polling
                    </button>
                  )}
                  {onShareCard && (
                    <button
                      type="button"
                      onClick={() => onShareCard(item.card)}
                      className="min-h-[44px] inline-flex items-center text-[14px] font-semibold text-[#4F4866] dark:text-[#C2BCD6] underline cursor-pointer"
                    >
                      Bagikan hasil
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

/* ============================================================================
 * SUB-HALAMAN 5: DATA DIRI & PRIVASI
 * ============================================================================ */

interface PrivacyDataSubPageProps {
  personalization: UserPersonalizationState;
  stats: UnifiedDebateProfileStats;
  commentNickname: string;
  onUpdateCommentNickname?: (nickname: string) => Promise<void>;
  onUpdateKenalan: (ageRange: AgeRangeOption | null) => Promise<void>;
  onUpdateProfession?: (profession: ProfessionOption | null) => Promise<void>;
  onUpdateProvince?: (province: string | null) => Promise<void>;
  onUpdateGender?: (gender: string | null) => Promise<void>;
  onDownloadMyData?: () => void;
  onOpenPrivacyPolicy: () => void;
  onDeleteAllMyData: () => Promise<void>;
  onBack: () => void;
}

type KenalanRowField = 'age' | 'profession' | 'province' | 'gender';

export function PrivacyDataSubPage({
  personalization,
  stats,
  commentNickname,
  onUpdateCommentNickname,
  onUpdateKenalan,
  onUpdateProfession,
  onUpdateProvince,
  onUpdateGender,
  onDownloadMyData,
  onOpenPrivacyPolicy,
  onDeleteAllMyData,
  onBack,
}: PrivacyDataSubPageProps) {
  const [editingField, setEditingField] = useState<KenalanRowField | null>(null);
  const [savingField, setSavingField] = useState<KenalanRowField | null>(null);
  const [editingNickname, setEditingNickname] = useState(false);
  const [nicknameDraft, setNicknameDraft] = useState(commentNickname);
  const [savingNickname, setSavingNickname] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [deletingAll, setDeletingAll] = useState(false);

  const isLoggedIn = Boolean(personalization.accountUid && personalization.accountEmail);
  const isUnder18 = personalization.ageRange === 'Di bawah 18';
  const currentNickname =
    commentNickname ||
    (personalization.accountDisplayName || 'Tamu').trim().split(/\s+/)[0];

  const handleSaveField = async (field: KenalanRowField, value: string | null) => {
    setSavingField(field);
    try {
      if (field === 'age') {
        await onUpdateKenalan(value as AgeRangeOption | null);
      } else if (field === 'profession' && onUpdateProfession) {
        await onUpdateProfession(value as ProfessionOption | null);
      } else if (field === 'province' && onUpdateProvince) {
        await onUpdateProvince(value);
      } else if (field === 'gender' && onUpdateGender) {
        await onUpdateGender(value);
      }
      setEditingField(null);
    } finally {
      setSavingField(null);
    }
  };

  const kenalanRows: Array<{
    field: KenalanRowField;
    label: string;
    value: string | null | undefined;
    options: readonly string[];
    disabled?: boolean;
    disabledText?: string;
  }> = [
    {
      field: 'age',
      label: 'Usia',
      value: personalization.ageRange,
      options: AGE_RANGE_OPTIONS,
    },
    {
      field: 'profession',
      label: 'Kesibukan',
      value: personalization.profession,
      options: PROFESSION_OPTIONS,
      disabled: isUnder18,
      disabledText: 'Tidak dikumpulkan (< 18)',
    },
    {
      field: 'province',
      label: 'Provinsi',
      value: personalization.province,
      options: INDONESIAN_PROVINCES,
      disabled: isUnder18,
      disabledText: 'Tidak dikumpulkan (< 18)',
    },
    {
      field: 'gender',
      label: 'Jenis kelamin',
      value: personalization.gender,
      options: GENDER_OPTIONS,
      disabled: isUnder18,
      disabledText: 'Tidak dikumpulkan (< 18)',
    },
  ];

  return (
    <div className="space-y-6 pb-6 kurioz-tab-crossfade">
      <ProfileSubPageHeader title="Data diri & privasi" onBack={onBack} />

      {/* Nama panggilan komentar (jika login) */}
      {isLoggedIn && onUpdateCommentNickname && (
        <section className="space-y-2">
          <h2 className={SECTION_TITLE}>Akun</h2>
          <div className={`${CARD_SURFACE} ${DIVIDER_CLASS}`}>
            <div className="px-4 py-3 space-y-2">
              <div className="flex items-center justify-between gap-3 min-h-[48px]">
                <div className="min-w-0">
                  <p className="text-[14px] text-[#4F4866] dark:text-[#C2BCD6]">Nama panggilan</p>
                  <p className="text-[16px] font-medium text-[#1A1226] dark:text-[#F8F7FB] truncate">
                    {currentNickname}
                  </p>
                </div>
                {!editingNickname && (
                  <button
                    type="button"
                    onClick={() => {
                      setNicknameDraft(currentNickname);
                      setEditingNickname(true);
                    }}
                    className="min-h-[48px] px-3 text-[14px] font-semibold text-[#231535] dark:text-[#FFC83B] cursor-pointer shrink-0"
                  >
                    Ubah
                  </button>
                )}
              </div>

              {editingNickname && (
                <div className="flex items-center gap-2 pb-1">
                  <input
                    type="text"
                    maxLength={24}
                    value={nicknameDraft}
                    onChange={(e) => setNicknameDraft(e.target.value)}
                    placeholder="Nama panggilan"
                    className="flex-1 min-w-0 min-h-[48px] px-3.5 rounded-xl border border-[#231535]/15 dark:border-white/15 bg-white dark:bg-[#120D1B] text-[16px] text-[#1A1226] dark:text-white"
                  />
                  <button
                    type="button"
                    disabled={savingNickname || nicknameDraft.trim().length < 2}
                    onClick={async () => {
                      setSavingNickname(true);
                      try {
                        await onUpdateCommentNickname(nicknameDraft.trim());
                        setEditingNickname(false);
                      } finally {
                        setSavingNickname(false);
                      }
                    }}
                    className="min-h-[48px] px-4 rounded-xl bg-[#231535] dark:bg-[#FFC83B] text-white dark:text-[#1A1226] text-[14px] font-semibold cursor-pointer disabled:opacity-50"
                  >
                    Simpan
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingNickname(false)}
                    className="min-h-[48px] px-2.5 text-[14px] text-[#4F4866] dark:text-[#C2BCD6] cursor-pointer"
                  >
                    Batal
                  </button>
                </div>
              )}
            </div>
            <div className="px-4 py-3 min-h-[52px] flex items-center justify-between gap-3">
              <span className="text-[14px] text-[#4F4866] dark:text-[#C2BCD6]">Email Google</span>
              <span className="text-[14px] font-medium text-[#1A1226] dark:text-[#F8F7FB] truncate">
                {personalization.accountEmail}
              </span>
            </div>
          </div>
        </section>
      )}

      {/* Kartu kenalan */}
      <section className="space-y-2">
        <h2 className={SECTION_TITLE}>Kartu kenalan</h2>
        <div className={`${CARD_SURFACE} ${DIVIDER_CLASS}`}>
          {kenalanRows.map((row) => {
            const isOpen = editingField === row.field;
            const isSaving = savingField === row.field;
            return (
              <div key={row.field} className="px-4 py-2">
                <div className="min-h-[48px] flex items-center justify-between gap-3">
                  <div className="min-w-0 py-1">
                    <p className="text-[16px] font-medium text-[#1A1226] dark:text-[#F8F7FB]">
                      {row.label}
                    </p>
                    <p className="text-[14px] text-[#4F4866] dark:text-[#C2BCD6] truncate">
                      {row.disabled ? row.disabledText : row.value || 'Belum diisi'}
                    </p>
                  </div>
                  {!row.disabled && (
                    <button
                      type="button"
                      onClick={() => setEditingField(isOpen ? null : row.field)}
                      className="min-h-[48px] px-3 text-[14px] font-semibold text-[#231535] dark:text-[#FFC83B] cursor-pointer shrink-0"
                    >
                      {isOpen ? 'Tutup' : row.value ? 'Ubah' : 'Isi'}
                    </button>
                  )}
                </div>

                {isOpen && !row.disabled && (
                  <div className="pb-3 pt-2 space-y-2">
                    {row.field === 'province' ? (
                      <div className="space-y-2">
                        <select
                          value={row.value || ''}
                          disabled={isSaving}
                          onChange={(e) => {
                            const val = e.target.value;
                            if (val) void handleSaveField('province', val);
                          }}
                          className="w-full min-h-[48px] px-3.5 rounded-xl border border-[#231535]/15 dark:border-white/15 bg-white dark:bg-[#120D1B] text-[16px] text-[#1A1226] dark:text-white"
                        >
                          <option value="">Pilih provinsi...</option>
                          {row.options.map((opt) => (
                            <option key={opt} value={opt}>
                              {opt}
                            </option>
                          ))}
                        </select>
                      </div>
                    ) : (
                      <div className="flex flex-wrap gap-2">
                        {row.options.map((opt) => {
                          const selected = row.value === opt;
                          return (
                            <button
                              key={opt}
                              type="button"
                              disabled={isSaving}
                              onClick={() => void handleSaveField(row.field, opt)}
                              className={`min-h-[44px] px-3.5 rounded-xl border text-[14px] font-medium cursor-pointer transition-colors ${
                                selected
                                  ? 'bg-[#231535] dark:bg-[#FFC83B] text-white dark:text-[#1A1226] border-[#231535] dark:border-[#FFC83B]'
                                  : 'border-[#231535]/15 dark:border-white/15 text-[#1A1226] dark:text-[#F8F7FB]'
                              }`}
                            >
                              {opt}
                            </button>
                          );
                        })}
                      </div>
                    )}

                    {row.value && (
                      <button
                        type="button"
                        disabled={isSaving}
                        onClick={() => void handleSaveField(row.field, null)}
                        className="min-h-[44px] text-[14px] font-medium text-[#4F4866] dark:text-[#C2BCD6] underline cursor-pointer"
                      >
                        Hapus jawaban {row.label.toLowerCase()}
                      </button>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* Minat Otomatis (berdasarkan jumlah vote user yang sama) */}
      <section className="space-y-2">
        <h2 className={SECTION_TITLE}>Minat otomatis</h2>
        <div className={`${CARD_SURFACE} ${DIVIDER_CLASS}`}>
          {stats.categoryInterests.length === 0 ? (
            <p className="p-4 text-[16px] text-[#4F4866] dark:text-[#C2BCD6]">
              Minat terbentuk otomatis dari polling yang kamu jawab di Beranda.
            </p>
          ) : (
            stats.categoryInterests.map((item) => (
              <div
                key={item.category}
                className="px-4 py-3 min-h-[48px] flex items-center justify-between gap-3"
              >
                <span className="text-[16px] text-[#1A1226] dark:text-[#F8F7FB]">
                  {item.category}
                </span>
                <span className="text-[14px] tabular-nums text-[#4F4866] dark:text-[#C2BCD6] shrink-0">
                  {item.count} polling
                </span>
              </div>
            ))
          )}
        </div>
      </section>

      {/* Kontrol Data */}
      <section className="space-y-2">
        <h2 className={SECTION_TITLE}>Data & kebijakan</h2>
        <div className={`${CARD_SURFACE} ${DIVIDER_CLASS}`}>
          {onDownloadMyData && (
            <button
              type="button"
              onClick={onDownloadMyData}
              className="w-full px-4 py-3 min-h-[52px] flex items-center justify-between gap-3 text-left cursor-pointer"
            >
              <span className="text-[16px] font-medium text-[#1A1226] dark:text-[#F8F7FB]">
                Unduh data saya
              </span>
              <ChevronRight className="w-4 h-4 text-[#6B6384] dark:text-[#A49EB5]" />
            </button>
          )}
          <button
            type="button"
            onClick={onOpenPrivacyPolicy}
            className="w-full px-4 py-3 min-h-[52px] flex items-center justify-between gap-3 text-left cursor-pointer"
          >
            <span className="text-[16px] font-medium text-[#1A1226] dark:text-[#F8F7FB]">
              Kebijakan privasi
            </span>
            <ChevronRight className="w-4 h-4 text-[#6B6384] dark:text-[#A49EB5]" />
          </button>
        </div>
      </section>

      {/* Hapus semua data saya (terpisah di bawah dengan konfirmasi) */}
      <section className="pt-2">
        <div className={`${CARD_SURFACE} p-4 space-y-3`}>
          {!confirmDeleteOpen ? (
            <button
              type="button"
              onClick={() => setConfirmDeleteOpen(true)}
              className="w-full min-h-[48px] text-left text-[16px] font-semibold text-[#9F1239] dark:text-[#FDA4AF] cursor-pointer"
            >
              Hapus semua data saya
            </button>
          ) : (
            <div className="space-y-3">
              <p className="text-[16px] font-semibold text-[#1A1226] dark:text-[#F8F7FB]">
                Hapus semua datamu secara permanen?
              </p>
              <p className="text-[14px] text-[#4F4866] dark:text-[#C2BCD6]">
                Semua riwayat vote, poin, streak, kartu tersimpan, dan data Kartu Kenalan akan
                dihapus dan tidak bisa dikembalikan.
              </p>
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  disabled={deletingAll}
                  onClick={async () => {
                    setDeletingAll(true);
                    try {
                      await onDeleteAllMyData();
                      setConfirmDeleteOpen(false);
                    } finally {
                      setDeletingAll(false);
                    }
                  }}
                  className="flex-1 min-h-[48px] px-4 rounded-xl bg-[#9F1239] text-white text-[14px] font-semibold cursor-pointer disabled:opacity-50"
                >
                  {deletingAll ? 'Menghapus...' : 'Ya, hapus semua'}
                </button>
                <button
                  type="button"
                  disabled={deletingAll}
                  onClick={() => setConfirmDeleteOpen(false)}
                  className="flex-1 min-h-[48px] px-4 rounded-xl border border-[#231535]/15 dark:border-white/15 text-[14px] font-semibold text-[#1A1226] dark:text-[#F8F7FB] cursor-pointer"
                >
                  Batal
                </button>
              </div>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}

/* ============================================================================
 * SUB-HALAMAN 6: PENGATURAN
 * ============================================================================ */

interface SettingsSubPageProps {
  personalization: UserPersonalizationState;
  themeMode: ProfileThemeMode;
  onChangeThemeMode: (mode: ProfileThemeMode) => void;
  onTogglePollNotifications: () => void;
  onToggleAutoAdvance?: () => void;
  onChangeDailyGoal: (goal: number) => void;
  onChangeFontSize: (step: ArticleFontSize) => void;
  onUpdateSelectedTopics?: (topics: string[]) => void;
  learnedCategories?: Array<{ category: string; score: number }>;
  onRemoveLearnedCategory?: (category: string) => Promise<void>;
  onResetAllLearnedCategories?: () => Promise<void>;
  onBack: () => void;
}

export function SettingsSubPage({
  personalization,
  themeMode,
  onChangeThemeMode,
  onTogglePollNotifications,
  onToggleAutoAdvance,
  onChangeDailyGoal,
  onChangeFontSize,
  onUpdateSelectedTopics,
  learnedCategories = [],
  onRemoveLearnedCategory,
  onResetAllLearnedCategories,
  onBack,
}: SettingsSubPageProps) {
  const [soundOn, setSoundOn] = useState<boolean>(() => isSoundEnabled());
  const [topicsOpen, setTopicsOpen] = useState(false);
  const [installGuideOpen, setInstallGuideOpen] = useState(false);
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();

  const selectedTopics = personalization.selectedTopicIds ?? [];

  const handleToggleSound = () => {
    const next = !soundOn;
    setSoundEnabled(next);
    setSoundOn(next);
    if (next) {
      playSaveTick();
    }
  };

  const handleToggleTopic = (category: string) => {
    if (!onUpdateSelectedTopics) return;
    const exists = selectedTopics.includes(category);
    const next = exists
      ? selectedTopics.filter((c) => c !== category)
      : [...selectedTopics, category];
    onUpdateSelectedTopics(next);
  };

  return (
    <div className="space-y-6 pb-6 kurioz-tab-crossfade">
      <ProfileSubPageHeader title="Pengaturan" onBack={onBack} />

      <div className={`${CARD_SURFACE} ${DIVIDER_CLASS}`}>
        {/* 1. Tampilan */}
        <div className="px-4 py-3.5 space-y-2.5">
          <p className="text-[16px] font-medium text-[#1A1226] dark:text-[#F8F7FB]">Tampilan</p>
          <div className="grid grid-cols-3 gap-2" role="group" aria-label="Pilih tampilan">
            {(
              [
                { id: 'system', label: 'Sistem' },
                { id: 'light', label: 'Terang' },
                { id: 'dark', label: 'Gelap' },
              ] as const
            ).map((opt) => {
              const active = themeMode === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onChangeThemeMode(opt.id)}
                  className={`min-h-[48px] rounded-xl text-[14px] font-semibold cursor-pointer border transition-colors ${
                    active
                      ? 'bg-[#231535] dark:bg-[#FFC83B] text-white dark:text-[#1A1226] border-[#231535] dark:border-[#FFC83B]'
                      : 'border-[#231535]/15 dark:border-white/15 text-[#1A1226] dark:text-[#F8F7FB]'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* 2. Suara */}
        <div className="px-4 py-3 min-h-[56px] flex items-center justify-between gap-3">
          <span className="text-[16px] font-medium text-[#1A1226] dark:text-[#F8F7FB]">Suara</span>
          <button
            type="button"
            role="switch"
            aria-checked={soundOn}
            aria-label="Aktifkan suara"
            onClick={handleToggleSound}
            className={`min-h-[48px] min-w-[64px] px-3.5 rounded-xl text-[14px] font-semibold cursor-pointer border transition-colors ${
              soundOn
                ? 'bg-[#231535] dark:bg-[#FFC83B] text-white dark:text-[#1A1226] border-[#231535] dark:border-[#FFC83B]'
                : 'border-[#231535]/15 dark:border-white/15 text-[#4F4866] dark:text-[#C2BCD6]'
            }`}
          >
            {soundOn ? 'Aktif' : 'Mati'}
          </button>
        </div>

        {/* 3. Notifikasi hasil poll */}
        <div className="px-4 py-3 min-h-[56px] flex items-center justify-between gap-3">
          <span className="text-[16px] font-medium text-[#1A1226] dark:text-[#F8F7FB]">
            Notifikasi hasil poll
          </span>
          <button
            type="button"
            role="switch"
            aria-checked={personalization.pollNotificationsEnabled}
            aria-label="Notifikasi hasil poll"
            onClick={onTogglePollNotifications}
            className={`min-h-[48px] min-w-[64px] px-3.5 rounded-xl text-[14px] font-semibold cursor-pointer border transition-colors ${
              personalization.pollNotificationsEnabled
                ? 'bg-[#231535] dark:bg-[#FFC83B] text-white dark:text-[#1A1226] border-[#231535] dark:border-[#FFC83B]'
                : 'border-[#231535]/15 dark:border-white/15 text-[#4F4866] dark:text-[#C2BCD6]'
            }`}
          >
            {personalization.pollNotificationsEnabled ? 'Aktif' : 'Mati'}
          </button>
        </div>

        {/* 3b. Lanjut otomatis setelah vote (default aktif) */}
        <div className="px-4 py-3 min-h-[56px] flex items-center justify-between gap-3">
          <div className="min-w-0 pr-2">
            <span className="block text-[16px] font-medium text-[#1A1226] dark:text-[#F8F7FB]">
              Lanjut otomatis setelah vote
            </span>
            <span className="block text-[12.5px] text-[#595270] dark:text-[#AFA8C7] leading-snug">
              Pindah halus ke polling berikutnya setelah hasil tampil
            </span>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={personalization.autoAdvanceAfterVote}
            aria-label="Lanjut otomatis setelah vote"
            onClick={() => onToggleAutoAdvance?.()}
            className={`min-h-[48px] min-w-[64px] px-3.5 rounded-xl text-[14px] font-semibold cursor-pointer border transition-colors shrink-0 ${
              personalization.autoAdvanceAfterVote
                ? 'bg-[#231535] dark:bg-[#FFC83B] text-white dark:text-[#1A1226] border-[#231535] dark:border-[#FFC83B]'
                : 'border-[#231535]/15 dark:border-white/15 text-[#4F4866] dark:text-[#C2BCD6]'
            }`}
          >
            {personalization.autoAdvanceAfterVote ? 'Aktif' : 'Mati'}
          </button>
        </div>

        {/* 4. Target harian */}
        <div className="px-4 py-3.5 space-y-2.5">
          <p className="text-[16px] font-medium text-[#1A1226] dark:text-[#F8F7FB]">
            Target harian
          </p>
          <div className="grid grid-cols-3 gap-2" role="group" aria-label="Pilih target harian">
            {[2, 3, 5].map((goal) => {
              const active = personalization.dailyGoal === goal;
              return (
                <button
                  key={goal}
                  type="button"
                  onClick={() => onChangeDailyGoal(goal)}
                  className={`min-h-[48px] rounded-xl text-[14px] font-semibold tabular-nums cursor-pointer border transition-colors ${
                    active
                      ? 'bg-[#231535] dark:bg-[#FFC83B] text-white dark:text-[#1A1226] border-[#231535] dark:border-[#FFC83B]'
                      : 'border-[#231535]/15 dark:border-white/15 text-[#1A1226] dark:text-[#F8F7FB]'
                  }`}
                >
                  {goal} polling
                </button>
              );
            })}
          </div>
        </div>

        {/* 5. Minat topik (pilihan manual + minat otomatis yang dipelajari) */}
        <div>
          <button
            type="button"
            onClick={() => setTopicsOpen((v) => !v)}
            aria-expanded={topicsOpen}
            className="w-full px-4 py-3 min-h-[56px] flex items-center justify-between gap-3 text-left cursor-pointer"
          >
            <span className="text-[16px] font-medium text-[#1A1226] dark:text-[#F8F7FB]">
              Minat topik
            </span>
            <span className="inline-flex items-center gap-1.5 text-[14px] text-[#4F4866] dark:text-[#C2BCD6] tabular-nums shrink-0">
              <span>
                {selectedTopics.length + learnedCategories.length > 0
                  ? `${selectedTopics.length} dipilih · ${learnedCategories.length} otomatis`
                  : 'Semua'}
              </span>
              {topicsOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            </span>
          </button>
          {topicsOpen && (
            <div className="px-4 pb-4 pt-1 space-y-4">
              <div className="space-y-2">
                <p className="text-[12.5px] font-semibold text-[#4F4866] dark:text-[#C2BCD6]">
                  Topik favorit pilihanmu
                </p>
                <div className="flex flex-wrap gap-2">
                  {DEFAULT_DEBATE_CATEGORIES.map((cat) => {
                    const active = selectedTopics.includes(cat);
                    return (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => handleToggleTopic(cat)}
                        className={`min-h-[40px] px-3.5 rounded-xl border text-[13.5px] font-medium cursor-pointer transition-colors ${
                          active
                            ? 'bg-[#6B4BF5] text-white border-[#6B4BF5]'
                            : 'border-[#231535]/15 dark:border-white/15 text-[#1A1226] dark:text-[#F8F7FB]'
                        }`}
                      >
                        {cat}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2 pt-3 border-t border-[#231535]/8 dark:border-white/8">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[12.5px] font-semibold text-[#4F4866] dark:text-[#C2BCD6]">
                    Dipelajari dari aktivitasmu
                  </p>
                  {learnedCategories.length > 0 && onResetAllLearnedCategories && (
                    <button
                      type="button"
                      onClick={() => void onResetAllLearnedCategories()}
                      className="inline-flex items-center gap-1 text-[12px] font-semibold text-[#6B4BF5] dark:text-[#C5B3FF] hover:underline cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>Reset semua</span>
                    </button>
                  )}
                </div>
                {learnedCategories.length === 0 ? (
                  <p className="text-[13px] text-[#6B6679] dark:text-[#B4ADC9]">
                    Belum ada minat otomatis. Vote, simpan, atau selesaikan kartu di Beranda agar feed &ldquo;Untukmu&rdquo; makin pas.
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {learnedCategories.map((item) => (
                      <span
                        key={item.category}
                        className="inline-flex items-center gap-1.5 pl-3 pr-2 py-1.5 rounded-full bg-[#EFEAFA] dark:bg-[#271E42] text-[13px] font-semibold text-[#231535] dark:text-[#ECE8F8]"
                      >
                        <span>{item.category}</span>
                        {onRemoveLearnedCategory && (
                          <button
                            type="button"
                            onClick={() => void onRemoveLearnedCategory(item.category)}
                            aria-label={`Hapus minat ${item.category}`}
                            className="w-5 h-5 rounded-full flex items-center justify-center hover:bg-black/10 dark:hover:bg-white/15 cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* 6. Ukuran teks */}
        <div className="px-4 py-3.5 space-y-2.5">
          <p className="text-[16px] font-medium text-[#1A1226] dark:text-[#F8F7FB]">Ukuran teks</p>
          <div className="grid grid-cols-3 gap-2" role="group" aria-label="Pilih ukuran teks">
            {(
              [
                { id: 'sm', label: 'Kecil' },
                { id: 'md', label: 'Sedang' },
                { id: 'lg', label: 'Besar' },
              ] as const
            ).map((opt) => {
              const active = personalization.fontSizeStep === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onChangeFontSize(opt.id)}
                  className={`min-h-[48px] rounded-xl text-[14px] font-semibold cursor-pointer border transition-colors ${
                    active
                      ? 'bg-[#231535] dark:bg-[#FFC83B] text-white dark:text-[#1A1226] border-[#231535] dark:border-[#FFC83B]'
                      : 'border-[#231535]/15 dark:border-white/15 text-[#1A1226] dark:text-[#F8F7FB]'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* 7. Pasang aplikasi (sembunyikan jika sudah terpasang) */}
        {!isInstalled && (
          <div>
            <button
              type="button"
              onClick={() => {
                if (isInstallable) {
                  void install();
                } else {
                  setInstallGuideOpen((v) => !v);
                }
              }}
              className="w-full px-4 py-3 min-h-[56px] flex items-center justify-between gap-3 text-left cursor-pointer"
            >
              <span className="text-[16px] font-medium text-[#1A1226] dark:text-[#F8F7FB]">
                Pasang aplikasi
              </span>
              <ChevronRight className="w-4 h-4 text-[#6B6384] dark:text-[#A49EB5]" />
            </button>
            {installGuideOpen && (
              <div className="px-4 pb-4 text-[14px] text-[#4F4866] dark:text-[#C2BCD6] space-y-1.5">
                {isIOS ? (
                  <p>
                    Di Safari, ketuk tombol Bagikan lalu pilih Tambah ke Layar Utama.
                  </p>
                ) : (
                  <p>
                    Buka menu browser (titik tiga di kanan atas), lalu pilih Install Kurioz atau
                    Tambahkan ke Layar Utama.
                  </p>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

/* ============================================================================
 * SUB-HALAMAN 7: BANTUAN & KEBIJAKAN
 * ============================================================================ */

export function HelpPolicySubPage({
  onOpenWelcomeSheet,
  onOpenPrivacyPolicy,
  onOpenLevelPage,
  onBack,
}: {
  onOpenWelcomeSheet?: () => void;
  onOpenPrivacyPolicy: () => void;
  onOpenLevelPage: () => void;
  onBack: () => void;
}) {
  const [faqOpen, setFaqOpen] = useState(false);

  return (
    <div className="space-y-6 pb-6 kurioz-tab-crossfade">
      <ProfileSubPageHeader title="Bantuan & kebijakan" onBack={onBack} />

      {/* Tentang & Cara kerja Kurioz (Positioning) */}
      <section className={`${CARD_SURFACE} p-4 space-y-2.5`} aria-label="Cara kerja Kurioz">
        <h2 className="font-display text-[16px] font-semibold text-[#1A1226] dark:text-[#F8F7FB]">
          Cara kerja Kurioz
        </h2>
        <p className="text-[14.5px] text-[#2B2340] dark:text-[#E5E0F5] leading-relaxed font-medium">
          Kurioz adalah tempat berbagi pendapat soal hal sehari-hari dan melihat pilihan orang lain, tanpa perlu daftar.
        </p>
        <p className="text-[13.5px] text-[#4F4866] dark:text-[#C2BCD6] leading-relaxed">
          Setiap polling menyajikan satu pertanyaan ringan sehari-hari. Geser fotonya untuk membaca alasan tiap tim, lalu pilih jawabanmu dan lihat langsung suara orang lain.
        </p>
        {onOpenWelcomeSheet && (
          <button
            type="button"
            onClick={onOpenWelcomeSheet}
            className="inline-flex items-center gap-1.5 pt-1 text-[13.5px] font-semibold text-[#6B4BF5] dark:text-[#C5B3FF] hover:underline cursor-pointer"
          >
            <span>Lihat ulang perkenalan bersama Valo</span>
            <ChevronRight className="w-4 h-4" />
          </button>
        )}
      </section>

      <div className={`${CARD_SURFACE} ${DIVIDER_CLASS}`}>
        {!onOpenWelcomeSheet && (
          <div>
            <button
              type="button"
              onClick={() => setFaqOpen((v) => !v)}
              className="w-full px-4 py-3 min-h-[52px] flex items-center justify-between gap-3 text-left cursor-pointer"
            >
              <span className="text-[16px] font-medium text-[#1A1226] dark:text-[#F8F7FB]">
                Panduan singkat
              </span>
              <ChevronRight className="w-4 h-4 text-[#6B6384] dark:text-[#A49EB5]" />
            </button>
            {faqOpen && (
              <div className="px-4 pb-4 text-[14px] text-[#4F4866] dark:text-[#C2BCD6] leading-relaxed space-y-2">
                <p>
                  Setiap polling menyajikan opini ringan dari dua sisi atau lebih. Geser foto untuk
                  membaca alasan tiap tim, lalu pilih jawabanmu tanpa perlu daftar.
                </p>
                <p>
                  Masuk dengan Google bersifat opsional untuk menyinkronkan poin, streak, mengusulkan
                  polling baru, dan ikut berkomentar.
                </p>
              </div>
            )}
          </div>
        )}

        <button
          type="button"
          onClick={onOpenLevelPage}
          className="w-full px-4 py-3 min-h-[52px] flex items-center justify-between gap-3 text-left cursor-pointer"
        >
          <span className="text-[16px] font-medium text-[#1A1226] dark:text-[#F8F7FB]">
            Aturan poin &amp; level
          </span>
          <ChevronRight className="w-4 h-4 text-[#6B6384] dark:text-[#A49EB5]" />
        </button>

        <button
          type="button"
          onClick={onOpenPrivacyPolicy}
          className="w-full px-4 py-3 min-h-[52px] flex items-center justify-between gap-3 text-left cursor-pointer"
        >
          <span className="text-[16px] font-medium text-[#1A1226] dark:text-[#F8F7FB]">
            Kebijakan privasi
          </span>
          <ChevronRight className="w-4 h-4 text-[#6B6384] dark:text-[#A49EB5]" />
        </button>

        <a
          href="mailto:privasi@kurioz.id"
          className="w-full px-4 py-3 min-h-[52px] flex items-center justify-between gap-3"
        >
          <span className="text-[16px] font-medium text-[#1A1226] dark:text-[#F8F7FB]">
            Hubungi tim Kurioz
          </span>
          <span className="text-[14px] text-[#4F4866] dark:text-[#C2BCD6]">privasi@kurioz.id</span>
        </a>
      </div>

      <p className="px-1 text-[14px] text-[#4F4866] dark:text-[#C2BCD6]">
        {POINTS_NON_MONETARY_DISCLAIMER}
      </p>
    </div>
  );
}
