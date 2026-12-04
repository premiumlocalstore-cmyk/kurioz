import { useMemo, useState } from 'react';
import {
  Award,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  Compass,
  ExternalLink,
  History,
  Info,
  Lightbulb,
  Lock,
  Palette,
  Plus,
  Scale,
  Shield,
  Sparkles,
  Star,
  Trash2,
  TrendingUp,
  Users,
  Vote,
} from 'lucide-react';
import {
  DAILY_POINTS_CAP,
  MASCOT_ACCESSORIES,
  MEMBERSHIP_LEVELS,
  PANEL_KURIOZ_CONSENT_TEXT,
  POINTS_EARNING_RULES,
  POINTS_NON_MONETARY_DISCLAIMER,
  POINTS_ZERO_ACTIONS,
  PROFILE_BADGES,
  PROFILE_COLOR_THEMES,
  STREAK_SHIELD_COST,
  TOPIC_SUGGESTION_MAX_OPTION_CHARS,
  TOPIC_SUGGESTION_MAX_PER_WEEK,
  TOPIC_SUGGESTION_MAX_REASON_CHARS,
  TOPIC_SUGGESTION_MAX_TITLE_CHARS,
  getLevelInfo,
  getProfileColorThemeById,
  isAtLeastLevel,
  type PublishedSuggestionNotification,
  type TomorrowPollTeaser,
  type TopicSuggestionPublicItem,
  type WeeklyPollCandidateItem,
} from '../../lib/pointsSystem';
import type { UserPersonalizationState } from '../../lib/personalization';
import { MascotBubo } from './design/MascotBubo';

export interface MembershipPerksData {
  canSuggestTopic: boolean;
  isPrioritySuggester?: boolean;
  canAccessSuaraKurioz: boolean;
  monthlyFreeShieldClaimedMonth: string | null;
  topicSuggestionQuota: {
    weekKey: string;
    usedThisWeek: number;
    remainingThisWeek: number;
    maxPerWeek: number;
    suggestions: TopicSuggestionPublicItem[];
  };
  notifications: PublishedSuggestionNotification[];
  weeklyPoll: {
    weekKey: string;
    candidates: WeeklyPollCandidateItem[];
    totalVotes: number;
    userVoteCandidateId: string | null;
  };
  tomorrowTeaser: TomorrowPollTeaser | null;
}

function BadgeSvgIcon({
  iconKey,
  className = 'w-4 h-4',
}: {
  iconKey: 'scale' | 'trending' | 'compass' | 'pengusul';
  className?: string;
}) {
  if (iconKey === 'trending') return <TrendingUp className={className} aria-hidden="true" />;
  if (iconKey === 'compass') return <Compass className={className} aria-hidden="true" />;
  if (iconKey === 'pengusul') return <Award className={className} aria-hidden="true" />;
  return <Scale className={className} aria-hidden="true" />;
}

interface MembershipLevelCardProps {
  personalization: UserPersonalizationState;
}

export function MembershipLevelCard({ personalization }: MembershipLevelCardProps) {
  const lifetimePoints = Math.max(
    personalization.lifetimePoints ?? 0,
    personalization.points ?? 0
  );
  const levelInfo = useMemo(() => getLevelInfo(lifetimePoints), [lifetimePoints]);
  const activeTheme = useMemo(
    () => getProfileColorThemeById(personalization.equippedThemeId),
    [personalization.equippedThemeId]
  );

  return (
    <section
      className={`paham-card rounded-[28px] p-5 sm:p-6 space-y-4 border ${
        activeTheme
          ? `${activeTheme.cardBorderClass} ${activeTheme.headerBgClass}`
          : 'border-[#231535]/10 dark:border-white/10'
      }`}
    >
      <div className="flex items-start justify-between gap-4">
        <div className="space-y-1.5 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold border ${levelInfo.current.badgeClasses}`}
            >
              <Award className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{levelInfo.current.name}</span>
            </span>
            <span className="text-[11.5px] font-semibold text-[#5E5673] dark:text-[#B4ADC9] tabular-nums">
              {lifetimePoints.toLocaleString('id-ID')} total poin
            </span>
          </div>
          <h2 className="font-display text-[20px] sm:text-[22px] font-bold text-[#1A1226] dark:text-[#F8F7FB] leading-snug">
            Level {levelInfo.current.name}
          </h2>
          <p className="text-[13px] text-[#56516B] dark:text-[#B4AEC4] leading-relaxed">
            {levelInfo.current.shortTagline}
          </p>
        </div>
        <MascotBubo
          pose={levelInfo.levelIndex >= 2 ? 'celebrate' : 'greet'}
          size="sm"
          accessoryId={personalization.equippedAccessoryId}
        />
      </div>

      {/* Progress bar toward next level */}
      <div className="rounded-[20px] bg-white/80 dark:bg-white/[0.06] border border-[#12101A]/8 dark:border-white/10 p-3.5 space-y-2">
        <div className="flex items-center justify-between gap-2 text-xs">
          <span className="font-semibold text-[#2B2340] dark:text-[#E5E0F5]">
            {levelInfo.next ? (
              <>
                <strong className="tabular-nums">
                  {levelInfo.pointsToNext.toLocaleString('id-ID')} poin lagi
                </strong>{' '}
                ke {levelInfo.next.name}
              </>
            ) : (
              'Level tertinggi Suara Kurioz tercapai'
            )}
          </span>
          <span className="tabular-nums font-bold text-[#5E5673] dark:text-[#B4ADC9]">
            {levelInfo.progressPct}%
          </span>
        </div>

        <div className="h-2 w-full rounded-full bg-[#12101A]/10 dark:bg-white/10 overflow-hidden">
          <div
            className={`h-full rounded-full transition-all duration-300 ${
              activeTheme ? activeTheme.progressBarClass : 'bg-[#6D4CC9] dark:bg-[#FFC83B]'
            }`}
            style={{ width: `${levelInfo.progressPct}%` }}
          />
        </div>

        {/* Tier steps indicator */}
        <div className="grid grid-cols-4 gap-1 pt-1 text-[10.5px]">
          {MEMBERSHIP_LEVELS.map((tier, idx) => {
            const reached = lifetimePoints >= tier.minLifetimePoints;
            return (
              <div key={tier.id} className="min-w-0">
                <p
                  className={`font-semibold truncate ${
                    reached
                      ? 'text-[#1A1226] dark:text-[#F8F7FB]'
                      : 'text-[#847D99] dark:text-[#7E7794]'
                  }`}
                >
                  {tier.name}
                </p>
                <p className="text-[10px] tabular-nums text-[#746D8A] dark:text-[#9890AE]">
                  {idx === 0 ? '0' : tier.minLifetimePoints.toLocaleString('id-ID')}
                </p>
              </div>
            );
          })}
        </div>

        <p className="text-[11px] text-[#625B7A] dark:text-[#A49EB5] pt-0.5">
          Level dihitung dari total poin sepanjang masa dan tidak berkurang saat kamu menukar item di Toko Poin.
        </p>
      </div>

      {/* Perks */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
        <div className="rounded-2xl bg-[#F5F2FC] dark:bg-white/[0.04] border border-[#12101A]/6 dark:border-white/[0.07] p-3 space-y-1.5">
          <p className="text-[11px] font-bold uppercase tracking-wider text-[#5B45C4] dark:text-[#C8B6FF]">
            Keuntungan level saat ini
          </p>
          <ul className="space-y-1">
            {levelInfo.current.perks.map((perk) => (
              <li key={perk} className="flex items-start gap-1.5 text-[#2C2440] dark:text-[#E5E0F5]">
                <Check className="w-3.5 h-3.5 text-[#115950] dark:text-[#BCEFE4] shrink-0 mt-0.5" />
                <span>{perk}</span>
              </li>
            ))}
          </ul>
        </div>

        {levelInfo.next && (
          <div className="rounded-2xl bg-[#FAF8FF] dark:bg-white/[0.03] border border-dashed border-[#12101A]/12 dark:border-white/12 p-3 space-y-1.5">
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#625B7A] dark:text-[#A49EB5]">
              Terbuka di {levelInfo.next.name} ({levelInfo.next.minLifetimePoints.toLocaleString('id-ID')} poin)
            </p>
            <ul className="space-y-1">
              {levelInfo.next.perks.map((perk) => (
                <li key={perk} className="flex items-start gap-1.5 text-[#56516B] dark:text-[#B4AEC4]">
                  <Sparkles className="w-3.5 h-3.5 text-[#D97706] dark:text-[#FFC83B] shrink-0 mt-0.5" />
                  <span>{perk}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </section>
  );
}

interface PointsShopAndHistorySectionProps {
  personalization: UserPersonalizationState;
  dailyPointsEarnedToday: number;
  shopBusyItemId: string | null;
  onRedeemShopItem: (itemType: 'shield' | 'badge' | 'accessory' | 'theme', itemId: string) => Promise<void>;
  onEquipShopItem: (itemType: 'badge' | 'accessory' | 'theme', itemId: string | null) => Promise<void>;
}

export function PointsShopAndHistorySection({
  personalization,
  dailyPointsEarnedToday,
  shopBusyItemId,
  onRedeemShopItem,
  onEquipShopItem,
}: PointsShopAndHistorySectionProps) {
  const [showHistory, setShowHistory] = useState(true);
  const [showRules, setShowRules] = useState(false);

  const lifetimePoints = Math.max(
    personalization.lifetimePoints ?? 0,
    personalization.points ?? 0
  );
  const isJuruDebat = isAtLeastLevel(lifetimePoints, 'juru_debat');

  const historyLast7Days = useMemo(() => {
    const cutoff = Date.now() - 7 * 24 * 60 * 60 * 1000;
    return (personalization.pointsHistory ?? []).filter((entry) => {
      const ts = new Date(entry.timestamp).getTime();
      return Number.isFinite(ts) ? ts >= cutoff : true;
    });
  }, [personalization.pointsHistory]);

  return (
    <section className="paham-card p-5 sm:p-6 space-y-5">
      {/* Header Saldo */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-display text-[20px] font-semibold text-[#12101A] dark:text-[#F8F7FB] flex items-center gap-2">
            <Star className="w-5 h-5 text-[#E59E00] fill-[#FFC83B]" />
            <span>Saldo Poin &amp; Toko Poin</span>
          </h2>
          <p className="text-xs text-[#56516B] dark:text-[#A49EB5] mt-0.5">
            Belanja item memakai saldo poinmu tanpa mengurangi level sepanjang masa.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#FFC83B] text-[#1A1226] text-sm font-bold tabular-nums shadow-xs">
            <Star className="w-4 h-4 fill-[#1A1226]" aria-hidden="true" />
            <span>{personalization.points.toLocaleString('id-ID')} poin</span>
          </span>
        </div>
      </div>

      {/* Daily cap & mandatory non-monetary disclaimer */}
      <div className="rounded-[20px] bg-[#F3F1FA] dark:bg-white/[0.05] border border-[#12101A]/6 dark:border-white/[0.08] p-3.5 space-y-2.5">
        <div className="flex items-center justify-between text-xs">
          <span className="font-semibold text-[#39324D] dark:text-[#CFC9E0]">
            Batas poin harian (di luar bonus sekali-saja)
          </span>
          <span className="tabular-nums font-bold text-[#1A1226] dark:text-[#F8F7FB]">
            {dailyPointsEarnedToday}/{DAILY_POINTS_CAP} poin
          </span>
        </div>
        <div className="h-1.5 w-full rounded-full bg-[#12101A]/10 dark:bg-white/10 overflow-hidden">
          <div
            className="h-full rounded-full bg-[#FFC83B] transition-all duration-300"
            style={{
              width: `${Math.min(100, Math.round((dailyPointsEarnedToday / DAILY_POINTS_CAP) * 100))}%`,
            }}
          />
        </div>
        <p className="text-[11.5px] font-medium text-[#4A4362] dark:text-[#C5BFD9] leading-relaxed">
          {POINTS_NON_MONETARY_DISCLAIMER}
        </p>
      </div>

      {/* Cara Dapat Poin (concise summary table) */}
      <div className="rounded-[20px] border border-[#12101A]/10 dark:border-white/10 overflow-hidden">
        <button
          type="button"
          onClick={() => setShowRules((v) => !v)}
          aria-expanded={showRules}
          className="w-full px-4 py-3 flex items-center justify-between gap-2 bg-[#FAF9FE] dark:bg-white/[0.04] text-xs font-bold text-[#1A1226] dark:text-[#F8F7FB] cursor-pointer"
        >
          <span className="inline-flex items-center gap-1.5">
            <Info className="w-4 h-4 text-[#5B45C4] dark:text-[#C8B6FF]" />
            <span>Cara dapat poin (maks. {DAILY_POINTS_CAP} poin/hari)</span>
          </span>
          {showRules ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
        </button>

        {showRules && (
          <div className="p-3.5 space-y-3 bg-white dark:bg-transparent border-t border-[#12101A]/8 dark:border-white/[0.08]">
            <div className="divide-y divide-[#12101A]/8 dark:divide-white/[0.08] text-xs">
              {POINTS_EARNING_RULES.map((rule) => (
                <div key={rule.id} className="py-2 flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-semibold text-[#1A1226] dark:text-[#F8F7FB]">{rule.action}</p>
                    <p className="text-[11px] text-[#625B7A] dark:text-[#A49EB5]">{rule.limitNote}</p>
                  </div>
                  <span className="shrink-0 font-bold tabular-nums text-[#115950] dark:text-[#BCEFE4]">
                    {rule.pointsLabel}
                  </span>
                </div>
              ))}
            </div>
            <p className="text-[11px] text-[#625B7A] dark:text-[#A49EB5] bg-[#F5F2FC] dark:bg-white/[0.04] rounded-xl px-3 py-2">
              Tidak memberi poin: {POINTS_ZERO_ACTIONS.join(', ')}.
            </p>
          </div>
        )}
      </div>

      {/* TOKO POIN */}
      <div className="space-y-4">
        <p className="text-xs font-bold uppercase tracking-wider text-[#625B7A] dark:text-[#A49EB5]">
          Toko Poin Kurioz
        </p>

        {/* 1. Pelindung Streak (100 poin) */}
        <div className="paham-glass-row p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <span className="w-10 h-10 rounded-full bg-[#BCEFE4] text-[#12101A] flex items-center justify-center shrink-0">
              <Shield className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-[#1A1226] dark:text-[#F8F7FB] flex flex-wrap items-center gap-2">
                <span>Pelindung Streak</span>
                {personalization.streakShields > 0 && (
                  <span className="px-2 py-0.5 rounded-full bg-[#BCEFE4] text-[#12101A] text-[10.5px] font-bold tabular-nums">
                    Dimiliki: {personalization.streakShields}
                  </span>
                )}
              </p>
              <p className="text-xs text-[#56516B] dark:text-[#A49EB5]">
                Otomatis menjaga streak saat bolong 1 hari.
                {isJuruDebat && ' (+1 gratis otomatis tiap bulan untuk Juru Opini+)'}
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={personalization.points < STREAK_SHIELD_COST || shopBusyItemId === 'streak-shield'}
            onClick={() => void onRedeemShopItem('shield', 'streak-shield')}
            className={`px-3.5 py-2 rounded-full text-xs font-bold tabular-nums min-h-[38px] shrink-0 transition-all ${
              personalization.points >= STREAK_SHIELD_COST
                ? 'bg-[#231535] dark:bg-[#FFC83B] text-white dark:text-[#1A1226] cursor-pointer active:scale-95'
                : 'bg-[#12101A]/8 dark:bg-white/10 text-[#7B7591] dark:text-[#8E87A3] cursor-not-allowed'
            }`}
          >
            {shopBusyItemId === 'streak-shield' ? 'Memproses...' : `Tukar ${STREAK_SHIELD_COST} poin`}
          </button>
        </div>

        {/* 2. Aksesoris Maskot Bubo (60, 90, 140 poin) */}
        <div className="space-y-2">
          <p className="text-xs font-bold text-[#1A1226] dark:text-[#F8F7FB]">
            Aksesoris Maskot Bubo
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            {MASCOT_ACCESSORIES.map((acc) => {
              const owned = (personalization.ownedAccessories ?? []).includes(acc.id);
              const equipped = personalization.equippedAccessoryId === acc.id;
              const busy = shopBusyItemId === acc.id;
              return (
                <div
                  key={acc.id}
                  className="rounded-[20px] bg-[#F3F1FA] dark:bg-white/[0.05] border border-[#12101A]/6 dark:border-white/[0.08] p-3.5 flex flex-col justify-between gap-3"
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <MascotBubo pose="greet" size="xs" accessoryId={acc.id} />
                      <span className="text-[11px] font-bold tabular-nums text-[#5B45C4] dark:text-[#C8B6FF]">
                        {owned ? 'Dimiliki' : `${acc.cost} poin`}
                      </span>
                    </div>
                    <p className="text-xs font-bold text-[#1A1226] dark:text-[#F8F7FB]">{acc.name}</p>
                    <p className="text-[11px] text-[#56516B] dark:text-[#A49EB5] leading-snug">
                      {acc.description}
                    </p>
                  </div>
                  {owned ? (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void onEquipShopItem('accessory', equipped ? null : acc.id)}
                      className={`w-full py-1.5 rounded-full text-[11px] font-bold cursor-pointer min-h-[34px] ${
                        equipped
                          ? 'bg-[#BCEFE4] text-[#12101A]'
                          : 'bg-white dark:bg-white/10 text-[#1A1226] dark:text-[#F8F7FB]'
                      }`}
                    >
                      {equipped ? 'Terpasang (Lepas)' : 'Pasang di Bubo'}
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={personalization.points < acc.cost || busy}
                      onClick={() => void onRedeemShopItem('accessory', acc.id)}
                      className={`w-full py-1.5 rounded-full text-[11px] font-bold min-h-[34px] ${
                        personalization.points >= acc.cost
                          ? 'bg-[#231535] dark:bg-[#FFC83B] text-white dark:text-[#1A1226] cursor-pointer'
                          : 'bg-[#12101A]/8 dark:bg-white/10 text-[#7B7591] dark:text-[#8E87A3] cursor-not-allowed'
                      }`}
                    >
                      {busy ? 'Memproses...' : `Tukar ${acc.cost} poin`}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* 3. Tema Warna Tim di Profil (3 x 80 poin) */}
        <div className="space-y-2">
          <p className="text-xs font-bold text-[#1A1226] dark:text-[#F8F7FB] flex items-center gap-1.5">
            <Palette className="w-3.5 h-3.5 text-[#5B45C4] dark:text-[#C8B6FF]" />
            <span>Tema Warna Tim di Profil</span>
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            {PROFILE_COLOR_THEMES.map((theme) => {
              const owned = (personalization.ownedThemes ?? []).includes(theme.id);
              const equipped = personalization.equippedThemeId === theme.id;
              const busy = shopBusyItemId === theme.id;
              return (
                <div
                  key={theme.id}
                  className="rounded-[20px] bg-[#F3F1FA] dark:bg-white/[0.05] border border-[#12101A]/6 dark:border-white/[0.08] p-3.5 flex flex-col justify-between gap-3"
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className="w-8 h-8 rounded-full border-2 border-white dark:border-[#191324] shadow-xs inline-block shrink-0"
                        style={{
                          background: `linear-gradient(135deg, ${theme.swatchHex} 50%, ${theme.swatchSecondaryHex} 50%)`,
                        }}
                        aria-hidden="true"
                      />
                      <span className="text-[11px] font-bold tabular-nums text-[#5B45C4] dark:text-[#C8B6FF]">
                        {owned ? 'Dimiliki' : `${theme.cost} poin`}
                      </span>
                    </div>
                    <p className="text-xs font-bold text-[#1A1226] dark:text-[#F8F7FB]">{theme.name}</p>
                    <p className="text-[11px] text-[#56516B] dark:text-[#A49EB5] leading-snug">
                      {theme.description}
                    </p>
                  </div>
                  {owned ? (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void onEquipShopItem('theme', equipped ? null : theme.id)}
                      className={`w-full py-1.5 rounded-full text-[11px] font-bold cursor-pointer min-h-[34px] ${
                        equipped
                          ? 'bg-[#BCEFE4] text-[#12101A]'
                          : 'bg-white dark:bg-white/10 text-[#1A1226] dark:text-[#F8F7FB]'
                      }`}
                    >
                      {equipped ? 'Tema Aktif (Reset)' : 'Pakai Tema'}
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={personalization.points < theme.cost || busy}
                      onClick={() => void onRedeemShopItem('theme', theme.id)}
                      className={`w-full py-1.5 rounded-full text-[11px] font-bold min-h-[34px] ${
                        personalization.points >= theme.cost
                          ? 'bg-[#231535] dark:bg-[#FFC83B] text-white dark:text-[#1A1226] cursor-pointer'
                          : 'bg-[#12101A]/8 dark:bg-white/10 text-[#7B7591] dark:text-[#8E87A3] cursor-not-allowed'
                      }`}
                    >
                      {busy ? 'Memproses...' : `Tukar ${theme.cost} poin`}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* 4. Badge Profil (60, 70, 80 poin) */}
        <div className="space-y-2">
          <p className="text-xs font-bold text-[#1A1226] dark:text-[#F8F7FB]">Badge Profil</p>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            {PROFILE_BADGES.map((badge) => {
              const owned = personalization.ownedBadges.includes(badge.id);
              const equipped = personalization.equippedBadgeId === badge.id;
              const busy = shopBusyItemId === badge.id;
              return (
                <div
                  key={badge.id}
                  className="rounded-[20px] bg-[#F3F1FA] dark:bg-white/[0.05] border border-[#12101A]/6 dark:border-white/[0.08] p-3.5 flex flex-col justify-between gap-3"
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="w-8 h-8 rounded-full bg-[#DACBFF]/70 dark:bg-[#C8B6FF]/20 text-[#231535] dark:text-[#FFC83B] inline-flex items-center justify-center shrink-0">
                        <BadgeSvgIcon iconKey={badge.iconKey} className="w-4 h-4" />
                      </span>
                      <span className="text-[11px] font-bold tabular-nums text-[#5B45C4] dark:text-[#C8B6FF]">
                        {owned ? 'Dimiliki' : `${badge.cost} poin`}
                      </span>
                    </div>
                    <p className="text-xs font-bold text-[#1A1226] dark:text-[#F8F7FB]">
                      {badge.name}
                    </p>
                    <p className="text-[11px] text-[#56516B] dark:text-[#A49EB5] leading-snug">
                      {badge.description}
                    </p>
                  </div>
                  {owned ? (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void onEquipShopItem('badge', equipped ? null : badge.id)}
                      className={`w-full py-1.5 rounded-full text-[11px] font-bold cursor-pointer min-h-[34px] ${
                        equipped
                          ? 'bg-[#BCEFE4] text-[#12101A]'
                          : 'bg-white dark:bg-white/10 text-[#1A1226] dark:text-[#F8F7FB]'
                      }`}
                    >
                      {equipped ? 'Terpasang' : 'Pasang Badge'}
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={personalization.points < badge.cost || busy}
                      onClick={() => void onRedeemShopItem('badge', badge.id)}
                      className={`w-full py-1.5 rounded-full text-[11px] font-bold min-h-[34px] ${
                        personalization.points >= badge.cost
                          ? 'bg-[#231535] dark:bg-[#FFC83B] text-white dark:text-[#1A1226] cursor-pointer'
                          : 'bg-[#12101A]/8 dark:bg-white/10 text-[#7B7591] dark:text-[#8E87A3] cursor-not-allowed'
                      }`}
                    >
                      {busy ? 'Memproses...' : `Tukar ${badge.cost} poin`}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Riwayat Poin 7 Hari Terakhir */}
      <div className="pt-2 border-t border-[#12101A]/8 dark:border-white/[0.08]">
        <button
          type="button"
          onClick={() => setShowHistory((v) => !v)}
          aria-expanded={showHistory}
          className="w-full flex items-center justify-between gap-2 text-xs font-bold text-[#1A1226] dark:text-[#F8F7FB] py-1 cursor-pointer"
        >
          <span className="inline-flex items-center gap-1.5">
            <History className="w-3.5 h-3.5 text-[#5B45C4] dark:text-[#C8B6FF]" />
            <span>Riwayat poin 7 hari terakhir ({historyLast7Days.length})</span>
          </span>
          {showHistory ? (
            <ChevronUp className="w-4 h-4 text-[#7B7591]" />
          ) : (
            <ChevronDown className="w-4 h-4 text-[#7B7591]" />
          )}
        </button>

        {showHistory && (
          <div className="mt-3 space-y-2 max-h-60 overflow-y-auto pr-1">
            {historyLast7Days.length === 0 ? (
              <p className="text-xs text-[#625B7A] dark:text-[#A49EB5] py-2">
                Belum ada riwayat poin dalam 7 hari terakhir. Selesaikan satu kartu sampai slide terakhir untuk dapat +5 poin.
              </p>
            ) : (
              historyLast7Days.slice(0, 25).map((entry) => (
                <div
                  key={entry.id}
                  className="flex items-center justify-between gap-3 rounded-2xl bg-[#F3F1FA] dark:bg-white/[0.05] px-3.5 py-2.5 text-xs"
                >
                  <div className="min-w-0">
                    <p className="font-semibold text-[#1A1226] dark:text-[#F8F7FB] truncate">
                      {entry.reason}
                    </p>
                    <p className="text-[10.5px] text-[#7B7591] dark:text-[#9D96B2]">
                      {new Date(entry.timestamp).toLocaleString('id-ID', {
                        day: 'numeric',
                        month: 'short',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </p>
                  </div>
                  <span
                    className={`font-bold tabular-nums shrink-0 ${
                      entry.delta >= 0
                        ? 'text-[#115950] dark:text-[#BCEFE4]'
                        : 'text-rose-600 dark:text-rose-300'
                    }`}
                  >
                    {entry.delta >= 0 ? `+${entry.delta}` : entry.delta} poin
                  </span>
                </div>
              ))
            )}
          </div>
        )}
      </div>
    </section>
  );
}

interface JuruDebatTopicSuggestionSectionProps {
  personalization: UserPersonalizationState;
  perks: MembershipPerksData | null;
  onSubmitSuggestion: (payload: {
    title: string;
    options: string[];
    reason: string;
  }) => Promise<{ ok: boolean; error?: string }>;
  onOpenCardBySlug?: (slug: string) => void;
}

const SUGGESTION_STATUS_META: Record<
  TopicSuggestionPublicItem['status'],
  { label: string; cls: string }
> = {
  pending: {
    label: 'Dikirim',
    cls: 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/50 dark:text-amber-200 dark:border-amber-800/60',
  },
  reviewing: {
    label: 'Ditinjau',
    cls: 'bg-indigo-50 text-indigo-800 border-indigo-200 dark:bg-indigo-950/50 dark:text-indigo-200 dark:border-indigo-800/60',
  },
  saved: {
    label: 'Disimpan',
    cls: 'bg-sky-50 text-sky-800 border-sky-200 dark:bg-sky-950/50 dark:text-sky-200 dark:border-sky-800/60',
  },
  accepted: {
    label: 'Diterima',
    cls: 'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-200 dark:border-emerald-800/60',
  },
  published: {
    label: 'Tayang',
    cls: 'bg-violet-50 text-violet-800 border-violet-200 dark:bg-violet-950/50 dark:text-violet-200 dark:border-violet-800/60',
  },
  rejected: {
    label: 'Ditolak',
    cls: 'bg-stone-100 text-stone-700 border-stone-200 dark:bg-stone-800 dark:text-stone-300 dark:border-stone-700',
  },
};

export function JuruDebatTopicSuggestionSection({
  personalization,
  perks,
  onSubmitSuggestion,
  onOpenCardBySlug,
}: JuruDebatTopicSuggestionSectionProps) {
  const lifetimePoints = Math.max(
    personalization.lifetimePoints ?? 0,
    personalization.points ?? 0
  );
  const unlocked = isAtLeastLevel(lifetimePoints, 'juru_debat');
  const pointsRemaining = Math.max(0, 600 - lifetimePoints);

  const [title, setTitle] = useState('');
  const [options, setOptions] = useState<string[]>(['', '']);
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const quota = perks?.topicSuggestionQuota;
  const remaining = quota?.remainingThisWeek ?? TOPIC_SUGGESTION_MAX_PER_WEEK;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!unlocked || submitting) return;
    const cleanedOptions = options.map((o) => o.trim()).filter(Boolean);
    if (title.trim().length < 5) {
      setFeedback({ type: 'err', text: 'Judul topik minimal 5 karakter.' });
      return;
    }
    if (cleanedOptions.length < 2) {
      setFeedback({ type: 'err', text: 'Isi minimal 2 opsi jawaban.' });
      return;
    }
    setSubmitting(true);
    setFeedback(null);
    try {
      const res = await onSubmitSuggestion({
        title: title.trim(),
        options: cleanedOptions,
        reason: reason.trim(),
      });
      if (!res.ok) {
        setFeedback({ type: 'err', text: res.error || 'Gagal mengirim usulan.' });
      } else {
        setTitle('');
        setOptions(['', '']);
        setReason('');
        setFeedback({
          type: 'ok',
          text: 'Usulan topik terkirim ke tim redaksi Kurioz! Kamu akan diberi kabar jika tayang.',
        });
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="paham-card p-5 sm:p-6 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="font-display text-[19px] font-semibold text-[#12101A] dark:text-[#F8F7FB] flex items-center gap-2">
            <Lightbulb className="w-5 h-5 text-[#D97706] dark:text-[#FFC83B]" />
            <span>Usulkan polling</span>
          </h2>
          <p className="text-xs text-[#56516B] dark:text-[#A49EB5] mt-0.5">
            Jika terpilih tayang, namamu akan tampil tipis di kartu sebagai pengusul topik.
          </p>
        </div>
        <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-amber-50 text-amber-900 border border-amber-200 dark:bg-amber-950/50 dark:text-amber-200 dark:border-amber-800/70">
          Level Juru Opini
        </span>
      </div>

      {!unlocked ? (
        <div className="rounded-[20px] bg-[#F5F2FC] dark:bg-white/[0.04] border border-dashed border-[#231535]/15 dark:border-white/15 p-4 flex items-center gap-3">
          <span className="w-10 h-10 rounded-full bg-white dark:bg-white/10 text-[#625B7A] dark:text-[#B4AEC4] flex items-center justify-center shrink-0">
            <Lock className="w-4 h-4" />
          </span>
          <div className="text-xs space-y-0.5">
            <p className="font-bold text-[#1A1226] dark:text-[#F8F7FB]">
              Terbuka di level Juru Opini (600 total poin)
            </p>
            <p className="text-[#56516B] dark:text-[#A49EB5]">
              Kumpulkan <strong className="tabular-nums">{pointsRemaining.toLocaleString('id-ID')} poin lagi</strong> untuk mulai mengusulkan topik polling (maks. 3/minggu) dan dapat 1 pelindung streak gratis tiap bulan.
            </p>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex items-center justify-between text-xs rounded-2xl bg-[#FAF8FF] dark:bg-white/[0.05] px-3.5 py-2.5 border border-[#12101A]/8 dark:border-white/10">
            <span className="text-[#4A4362] dark:text-[#CFC9E0]">Kuota usulan minggu ini</span>
            <span className="font-bold tabular-nums text-[#1A1226] dark:text-[#F8F7FB]">
              Sisa {remaining}/{quota?.maxPerWeek ?? TOPIC_SUGGESTION_MAX_PER_WEEK} usulan
            </span>
          </div>

          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3">
            <div className="space-y-1">
              <div className="flex items-center justify-between text-xs">
                <label htmlFor="topic-suggest-title" className="font-semibold text-[#1A1226] dark:text-[#F8F7FB]">
                  Judul topik
                </label>
                <span className="text-[11px] tabular-nums text-[#6B6384] dark:text-[#9F97B8]">
                  {title.length}/{TOPIC_SUGGESTION_MAX_TITLE_CHARS}
                </span>
              </div>
              <input
                id="topic-suggest-title"
                type="text"
                maxLength={TOPIC_SUGGESTION_MAX_TITLE_CHARS}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Contoh: Gorengan hangat vs dingin, tim mana?"
                disabled={remaining <= 0}
                className="w-full px-3.5 py-2.5 rounded-2xl border border-[#231535]/15 dark:border-white/15 bg-white dark:bg-[#191324] text-sm text-[#1A1226] dark:text-white placeholder:text-[#8A82A3] disabled:opacity-60"
              />
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-[#1A1226] dark:text-[#F8F7FB]">
                  Opsi jawaban (2–4 opsi, maks. {TOPIC_SUGGESTION_MAX_OPTION_CHARS} karakter)
                </span>
                {options.length < 4 && (
                  <button
                    type="button"
                    disabled={remaining <= 0}
                    onClick={() => setOptions((prev) => [...prev, ''])}
                    className="inline-flex items-center gap-1 text-[#5B45C4] dark:text-[#C8B6FF] font-bold cursor-pointer disabled:opacity-50"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Tambah opsi</span>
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
                      setOptions((prev) => prev.map((v, i) => (i === idx ? e.target.value : v)))
                    }
                    placeholder={`Opsi ${idx + 1}`}
                    disabled={remaining <= 0}
                    className="flex-1 min-w-0 px-3.5 py-2 rounded-2xl border border-[#231535]/15 dark:border-white/15 bg-white dark:bg-[#191324] text-xs text-[#1A1226] dark:text-white disabled:opacity-60"
                  />
                  <span className="text-[10.5px] tabular-nums text-[#7B7591] w-9 text-right shrink-0">
                    {opt.length}/{TOPIC_SUGGESTION_MAX_OPTION_CHARS}
                  </span>
                  {options.length > 2 && (
                    <button
                      type="button"
                      aria-label={`Hapus opsi ${idx + 1}`}
                      onClick={() => setOptions((prev) => prev.filter((_, i) => i !== idx))}
                      className="w-8 h-8 rounded-full flex items-center justify-center text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              ))}
            </div>

            <div className="space-y-1">
              <div className="flex items-center justify-between text-xs">
                <label htmlFor="topic-suggest-reason" className="font-semibold text-[#1A1226] dark:text-[#F8F7FB]">
                  Alasan singkat kenapa seru dibahas (opsional)
                </label>
                <span className="text-[11px] tabular-nums text-[#6B6384] dark:text-[#9F97B8]">
                  {reason.length}/{TOPIC_SUGGESTION_MAX_REASON_CHARS}
                </span>
              </div>
              <textarea
                id="topic-suggest-reason"
                rows={2}
                maxLength={TOPIC_SUGGESTION_MAX_REASON_CHARS}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Ceritakan singkat kenapa orang sering beda pendapat soal ini..."
                disabled={remaining <= 0}
                className="w-full px-3.5 py-2 rounded-2xl border border-[#231535]/15 dark:border-white/15 bg-white dark:bg-[#191324] text-xs text-[#1A1226] dark:text-white resize-none disabled:opacity-60"
              />
            </div>

            {feedback && (
              <p
                className={`text-xs font-semibold rounded-xl px-3 py-2 ${
                  feedback.type === 'err'
                    ? 'bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300'
                    : 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200'
                }`}
              >
                {feedback.text}
              </p>
            )}

            <button
              type="submit"
              disabled={submitting || remaining <= 0}
              className="w-full py-2.5 px-4 rounded-full bg-[#231535] dark:bg-[#FFC83B] text-white dark:text-[#1A1226] text-xs font-bold min-h-[42px] cursor-pointer disabled:opacity-50"
            >
              {submitting
                ? 'Mengirim usulan...'
                : remaining <= 0
                  ? 'Kuota 3 usulan minggu ini sudah terpakai'
                  : 'Kirim Usulan Topik'}
            </button>
          </form>

          {/* Past suggestions list */}
          {quota && quota.suggestions.length > 0 && (
            <div className="pt-2 border-t border-[#12101A]/8 dark:border-white/[0.08] space-y-2">
              <p className="text-xs font-bold text-[#4A4362] dark:text-[#CFC9E0]">
                Usulanmu sebelumnya
              </p>
              <div className="space-y-2">
                {quota.suggestions.slice(0, 6).map((item) => {
                  const st = SUGGESTION_STATUS_META[item.status];
                  return (
                    <div
                      key={item.id}
                      className="rounded-2xl bg-[#F3F1FA] dark:bg-white/[0.04] px-3.5 py-2.5 space-y-1 text-xs"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <p className="font-bold text-[#1A1226] dark:text-[#F8F7FB]">{item.title}</p>
                        <span
                          className={`shrink-0 px-2 py-0.5 rounded-full text-[10.5px] font-bold border ${st.cls}`}
                        >
                          {item.publishedCardSlug ? 'Sudah tayang' : st.label}
                        </span>
                      </div>
                      <p className="text-[11px] text-[#625B7A] dark:text-[#A49EB5]">
                        Opsi: {item.options.join(' · ')}
                      </p>
                      {item.publishedCardSlug && onOpenCardBySlug && (
                        <button
                          type="button"
                          onClick={() => onOpenCardBySlug(item.publishedCardSlug!)}
                          className="inline-flex items-center gap-1 text-[11.5px] font-bold text-[#5B45C4] dark:text-[#C8B6FF] hover:underline cursor-pointer pt-0.5"
                        >
                          <span>Lihat kartu yang tayang</span>
                          <ExternalLink className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}

interface SuaraKuriozHubSectionProps {
  personalization: UserPersonalizationState;
  perks: MembershipPerksData | null;
  onVoteWeeklyCandidate: (candidateId: string) => Promise<void>;
  onTogglePanelOptIn: (optIn: boolean) => Promise<void>;
}

export function SuaraKuriozHubSection({
  personalization,
  perks,
  onVoteWeeklyCandidate,
  onTogglePanelOptIn,
}: SuaraKuriozHubSectionProps) {
  const lifetimePoints = Math.max(
    personalization.lifetimePoints ?? 0,
    personalization.points ?? 0
  );
  const unlocked = isAtLeastLevel(lifetimePoints, 'suara_kurioz');
  const pointsRemaining = Math.max(0, 1500 - lifetimePoints);

  const [votingCandidateId, setVotingCandidateId] = useState<string | null>(null);
  const [panelBusy, setPanelBusy] = useState(false);

  const weeklyPoll = perks?.weeklyPoll;
  const teaser = perks?.tomorrowTeaser;

  return (
    <section className="paham-card p-5 sm:p-6 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="font-display text-[19px] font-semibold text-[#12101A] dark:text-[#F8F7FB] flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-[#6D4CC9] dark:text-[#C8B6FF]" />
            <span>Ruang Suara Kurioz</span>
          </h2>
          <p className="text-xs text-[#56516B] dark:text-[#A49EB5] mt-0.5">
            Pilih kandidat Poll Hari Ini minggu depan, intip teaser poll besok, dan atur Panel Kurioz.
          </p>
        </div>
        <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-[#EDE6FF] text-[#4C2FA0] border border-[#C8B6FF] dark:bg-[#4C2FA0]/35 dark:text-[#DFD4FF] dark:border-[#7B5CE0]/70">
          Level Suara Kurioz
        </span>
      </div>

      {!unlocked ? (
        <div className="rounded-[20px] bg-[#F5F2FC] dark:bg-white/[0.04] border border-dashed border-[#231535]/15 dark:border-white/15 p-4 flex items-center gap-3">
          <span className="w-10 h-10 rounded-full bg-white dark:bg-white/10 text-[#625B7A] dark:text-[#B4AEC4] flex items-center justify-center shrink-0">
            <Lock className="w-4 h-4" />
          </span>
          <div className="text-xs space-y-0.5">
            <p className="font-bold text-[#1A1226] dark:text-[#F8F7FB]">
              Terbuka di level Suara Kurioz (1.500 total poin)
            </p>
            <p className="text-[#56516B] dark:text-[#A49EB5]">
              Kumpulkan <strong className="tabular-nums">{pointsRemaining.toLocaleString('id-ID')} poin lagi</strong> untuk ikut memilih kandidat Poll Hari Ini, melihat teaser poll besok, dan menerima undangan opt-in Panel Kurioz.
            </p>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {/* 1. Pilih 1 topik Poll Hari Ini minggu depan dari 3 kandidat */}
          {weeklyPoll && weeklyPoll.candidates.length > 0 && (
            <div className="rounded-[22px] bg-[#FAF8FF] dark:bg-white/[0.04] border border-[#C8B6FF]/50 dark:border-[#7B5CE0]/30 p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-bold text-[#1A1226] dark:text-[#F8F7FB] flex items-center gap-1.5">
                  <Vote className="w-4 h-4 text-[#6D4CC9] dark:text-[#C8B6FF]" />
                  <span>Pilih 1 Topik Poll Hari Ini Minggu Depan</span>
                </p>
                {weeklyPoll.userVoteCandidateId && (
                  <span className="text-[11px] font-bold text-[#115950] dark:text-[#BCEFE4]">
                    Sudah memilih
                  </span>
                )}
              </div>

              <div className="space-y-2">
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
                      disabled={Boolean(votingCandidateId)}
                      onClick={async () => {
                        setVotingCandidateId(cand.id);
                        try {
                          await onVoteWeeklyCandidate(cand.id);
                        } finally {
                          setVotingCandidateId(null);
                        }
                      }}
                      className={`w-full text-left rounded-2xl p-3 border transition-all cursor-pointer space-y-1 ${
                        chosen
                          ? 'bg-[#EDE6FF] dark:bg-[#4C2FA0]/35 border-[#6D4CC9] dark:border-[#A68BFF]'
                          : 'bg-white dark:bg-[#191324] border-[#231535]/10 dark:border-white/10 hover:border-[#6D4CC9]/60'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-semibold text-[#625B7A] dark:text-[#B4ADC9]">
                          {cand.category}
                        </span>
                        {weeklyPoll.userVoteCandidateId && (
                          <span className="text-[11px] font-bold tabular-nums text-[#4C2FA0] dark:text-[#DFD4FF]">
                            {pct}% ({cand.voteCount})
                          </span>
                        )}
                      </div>
                      <p className="text-xs font-bold text-[#1A1226] dark:text-[#F8F7FB] flex items-center gap-1.5">
                        {chosen && <Check className="w-3.5 h-3.5 text-[#4C2FA0] dark:text-[#FFC83B] shrink-0" />}
                        <span>{cand.title}</span>
                      </p>
                      {cand.description && (
                        <p className="text-[11px] text-[#56516B] dark:text-[#A49EB5]">
                          {cand.description}
                        </p>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* 2. Teaser Poll Besok */}
          <div className="rounded-[22px] bg-[#F3F1FA] dark:bg-white/[0.04] border border-[#12101A]/8 dark:border-white/10 p-4 space-y-1.5">
            <p className="text-xs font-bold text-[#1A1226] dark:text-[#F8F7FB] flex items-center gap-1.5">
              <Clock className="w-4 h-4 text-[#D97706] dark:text-[#FFC83B]" />
              <span>Teaser Poll Besok</span>
            </p>
            {teaser ? (
              <div className="space-y-1 pt-0.5">
                <p className="text-[11px] font-semibold text-[#5B45C4] dark:text-[#C8B6FF]">
                  {teaser.category}
                </p>
                <p className="text-sm font-bold text-[#1A1226] dark:text-[#F8F7FB]">{teaser.title}</p>
                <p className="text-xs text-[#4A4362] dark:text-[#CFC9E0]">{teaser.question}</p>
              </div>
            ) : (
              <p className="text-xs text-[#625B7A] dark:text-[#A49EB5]">
                Teaser poll besok muncul otomatis setiap malam (mulai pukul 18.00 WIB) saat kartu berikutnya sudah dijadwalkan redaksi.
              </p>
            )}
          </div>

          {/* 3. Panel Kurioz (Opt-in with exact required consent text; revocable anytime) */}
          <div className="rounded-[22px] bg-white dark:bg-[#191324] border border-[#231535]/12 dark:border-white/12 p-4 space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div className="space-y-0.5">
                <p className="text-sm font-bold text-[#1A1226] dark:text-[#F8F7FB] flex items-center gap-1.5">
                  <Users className="w-4 h-4 text-[#115950] dark:text-[#BCEFE4]" />
                  <span>Panel Kurioz</span>
                </p>
                <p className="text-xs text-[#4A4362] dark:text-[#CFC9E0] leading-relaxed">
                  {PANEL_KURIOZ_CONSENT_TEXT}
                </p>
              </div>
              {personalization.panelKuriozOptIn && (
                <span className="shrink-0 px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-200 text-[10.5px] font-bold">
                  Aktif
                </span>
              )}
            </div>

            {personalization.panelKuriozOptIn ? (
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-[#12101A]/8 dark:border-white/[0.08]">
                <p className="text-[11px] text-[#625B7A] dark:text-[#A49EB5]">
                  Disetujui{' '}
                  {personalization.panelKuriozConsentedAt
                    ? new Date(personalization.panelKuriozConsentedAt).toLocaleDateString('id-ID', {
                        day: 'numeric',
                        month: 'short',
                        year: 'numeric',
                      })
                    : 'aktif'}
                </p>
                <button
                  type="button"
                  disabled={panelBusy}
                  onClick={async () => {
                    setPanelBusy(true);
                    try {
                      await onTogglePanelOptIn(false);
                    } finally {
                      setPanelBusy(false);
                    }
                  }}
                  className="px-3.5 py-1.5 rounded-full border border-rose-300 dark:border-rose-700/70 text-rose-700 dark:text-rose-300 text-xs font-bold hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer min-h-[36px] disabled:opacity-50"
                >
                  {panelBusy ? 'Memproses...' : 'Batalkan keikutsertaan'}
                </button>
              </div>
            ) : (
              <button
                type="button"
                disabled={panelBusy}
                onClick={async () => {
                  setPanelBusy(true);
                  try {
                    await onTogglePanelOptIn(true);
                  } finally {
                    setPanelBusy(false);
                  }
                }}
                className="w-full py-2.5 px-4 rounded-full bg-[#231535] dark:bg-[#FFC83B] text-white dark:text-[#1A1226] text-xs font-bold min-h-[42px] cursor-pointer disabled:opacity-50"
              >
                {panelBusy ? 'Menyimpan persetujuan...' : 'Saya bersedia gabung Panel Kurioz'}
              </button>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
