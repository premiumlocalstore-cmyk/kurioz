import { useEffect } from 'react';
import { ChevronRight, Lock, Sparkles, X } from 'lucide-react';
import type {
  DebateCategory,
  KoleksiAnsweredPollItem,
  KoleksiCardItem,
} from '../../lib/pollDebateTypes';
import { WargaCard } from './WargaCard';

interface KoleksiCardSheetProps {
  card: KoleksiCardItem | null;
  onClose: () => void;
  onOpenPoll: (poll: KoleksiAnsweredPollItem, card: KoleksiCardItem) => void;
  onExploreCategory: (category: DebateCategory | null, card: KoleksiCardItem) => void;
}

const OPTION_BAR_COLORS = ['#6B4BF5', '#F05A3C', '#2F7FE8', '#14A07F'];

function formatVotedDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'short',
  });
}

export function KoleksiCardSheet({
  card,
  onClose,
  onOpenPoll,
  onExploreCategory,
}: KoleksiCardSheetProps) {
  useEffect(() => {
    if (!card) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [card, onClose]);

  if (!card) return null;

  const isLocked = card.tier === 'locked';
  const isGold = card.tier === 'gold';
  const target = isLocked
    ? card.targetForRegular
    : card.targetForGold ?? card.targetForRegular;
  const progressValue = Math.min(target, card.qualifyingCount);
  const progressPct = target > 0 ? Math.min(100, Math.round((progressValue / target) * 100)) : 100;

  const exploreLabel = card.category
    ? `Jawab polling ${card.categoryLabel} lainnya`
    : 'Jawab polling lainnya';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Detail kartu ${card.name}`}
      data-testid="koleksi-card-sheet"
      className="fixed inset-0 z-[82] bg-black/50 flex items-end sm:items-center justify-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[460px] max-h-[88dvh] rounded-t-[24px] sm:rounded-[24px] bg-white dark:bg-[#191324] border-t sm:border border-[#231535]/10 dark:border-white/12 flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top bar */}
        <div className="flex items-center justify-between gap-3 px-4 pt-3.5 pb-2.5 border-b border-[#231535]/[0.07] dark:border-white/[0.08] shrink-0">
          <div className="min-w-0">
            <p className="text-[12px] font-medium text-[#595270] dark:text-[#B8B0CE]">
              {card.categoryLabel}
            </p>
            <h3 className="font-display text-[18px] font-bold text-[#181326] dark:text-[#F8F7FB] truncate">
              {card.name}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup detail kartu"
            data-testid="koleksi-sheet-close"
            className="w-9 h-9 rounded-full flex items-center justify-center text-[#595270] dark:text-[#B8B0CE] hover:bg-[#F2EFFA] dark:hover:bg-white/10 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable body */}
        <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4">
          {/* Card preview + status summary */}
          <div className="flex items-start gap-3.5">
            <div className="w-[112px] sm:w-[124px] shrink-0">
              <WargaCard
                name={card.name}
                categoryLabel={card.categoryLabel}
                bgColor={card.bgColor}
                goldBgColor={card.goldBgColor}
                assetUrl={card.assetUrl}
                tier={card.tier}
                compact
              />
            </div>

            <div className="flex-1 min-w-0 space-y-2 pt-0.5">
              {isGold ? (
                <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#FFF4CC] dark:bg-[#F5C43D]/20 text-[#6A4A00] dark:text-[#FFE27A] text-[12px] font-bold">
                  <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Kartu Emas</span>
                </div>
              ) : isLocked ? (
                <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#F2EFFA] dark:bg-white/10 text-[#595270] dark:text-[#C5B3FF] text-[12px] font-semibold">
                  <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Belum terbuka</span>
                </div>
              ) : (
                <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#EDE8FB] dark:bg-[#6B4BF5]/20 text-[#4F2FD6] dark:text-[#C5B3FF] text-[12px] font-semibold">
                  <span>Kartu dimiliki</span>
                </div>
              )}

              {/* Progress toward regular or gold */}
              {isLocked ? (
                <div className="space-y-1.5">
                  <p className="text-[13.5px] font-semibold text-[#181326] dark:text-[#F8F7FB]">
                    {card.lockedRequirementText}
                  </p>
                  <div className="h-2 rounded-full bg-[#EFEAFA] dark:bg-white/10 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[#6B4BF5] transition-all"
                      style={{ width: `${progressPct}%` }}
                    />
                  </div>
                  <p className="text-[12px] leading-relaxed text-[#595270] dark:text-[#B8B0CE]">
                    {card.id === 'si-peta'
                      ? 'Terbuka otomatis setelah kamu memiliki kartu dari 5 kategori berbeda.'
                      : 'Polling dihitung jika kamu baca slide konteks atau berada di kartu minimal 8 detik.'}
                  </p>
                </div>
              ) : isGold ? (
                <p className="text-[13px] leading-relaxed text-[#595270] dark:text-[#B8B0CE]">
                  {card.qualifyingCount} polling {card.categoryLabel} sudah kamu jawab dengan tuntas.
                </p>
              ) : card.targetForGold ? (
                <div className="space-y-1.5">
                  <p className="text-[13px] font-medium text-[#181326] dark:text-[#F8F7FB] tabular-nums">
                    {card.qualifyingCount} dari {card.targetForGold} polling untuk naik ke Emas
                  </p>
                  <div className="h-2 rounded-full bg-[#EFEAFA] dark:bg-white/10 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[#F5C43D] transition-all"
                      style={{ width: `${progressPct}%` }}
                    />
                  </div>
                  <p className="text-[12px] text-[#595270] dark:text-[#B8B0CE]">
                    Jawab {Math.max(0, card.targetForGold - card.qualifyingCount)} polling lagi di {card.categoryLabel}.
                  </p>
                </div>
              ) : (
                <p className="text-[13px] leading-relaxed text-[#595270] dark:text-[#B8B0CE]">
                  {card.id === 'valo'
                    ? 'Kartu spesial pertama karena kamu sudah ikut menjawab polling di Kurioz.'
                    : 'Kartu spesial karena kamu sudah mengumpulkan kartu dari 5 kategori berbeda.'}
                </p>
              )}
            </div>
          </div>

          {/* Answered polls list */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <h4 className="font-display text-[15px] font-bold text-[#181326] dark:text-[#F8F7FB]">
                {card.category
                  ? `Polling ${card.categoryLabel} yang pernah dijawab`
                  : 'Polling yang pernah dijawab'}
              </h4>
              <span className="text-[12px] font-medium tabular-nums text-[#595270] dark:text-[#B8B0CE]">
                {card.answeredPollsCount} polling
              </span>
            </div>

            {card.answeredPolls.length === 0 ? (
              <div className="rounded-[16px] bg-[#FAF8FF] dark:bg-[#221A33] border border-[#231535]/[0.07] dark:border-white/[0.08] p-4 text-center">
                <p className="text-[13px] text-[#595270] dark:text-[#B8B0CE]">
                  {card.category
                    ? `Belum ada polling ${card.categoryLabel} yang kamu jawab.`
                    : 'Belum ada polling yang kamu jawab.'}
                </p>
              </div>
            ) : (
              <div className="space-y-2.5">
                {card.answeredPolls.map((poll) => {
                  const maxCount = Math.max(1, ...poll.options.map((o) => o.count));
                  const votedDate = formatVotedDate(poll.votedAt);
                  return (
                    <button
                      key={poll.pollId}
                      type="button"
                      onClick={() => onOpenPoll(poll, card)}
                      data-testid={`koleksi-sheet-poll-${poll.pollId}`}
                      className="w-full text-left rounded-[16px] bg-[#FAF8FF] dark:bg-[#221A33] border border-[#231535]/[0.08] dark:border-white/[0.10] hover:border-[#6B4BF5]/45 p-3.5 space-y-2.5 transition-colors cursor-pointer"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="font-display text-[14px] font-bold leading-snug text-[#181326] dark:text-[#F8F7FB]">
                            {poll.title}
                          </p>
                          <p className="mt-0.5 text-[11.5px] text-[#595270] dark:text-[#B8B0CE]">
                            {poll.category}
                            {votedDate ? ` · Dijawab ${votedDate}` : ''}
                          </p>
                        </div>
                        <ChevronRight
                          className="w-4 h-4 text-[#595270] dark:text-[#B8B0CE] shrink-0 mt-0.5"
                          aria-hidden="true"
                        />
                      </div>

                      {/* Latest results preview (counts under 10, percentages at 10+) */}
                      <div className="space-y-1.5">
                        {poll.options.map((opt, idx) => {
                          const isUserChoice = opt.id === poll.userChoice;
                          const widthPct = poll.showPercentages
                            ? Math.max(4, opt.percentage)
                            : Math.max(4, Math.round((opt.count / maxCount) * 100));
                          const barColor = OPTION_BAR_COLORS[idx % OPTION_BAR_COLORS.length];

                          return (
                            <div key={opt.id} className="space-y-0.5">
                              <div className="flex items-center justify-between gap-2 text-[12px]">
                                <span
                                  className={[
                                    'truncate',
                                    isUserChoice
                                      ? 'font-bold text-[#181326] dark:text-[#F8F7FB]'
                                      : 'font-medium text-[#595270] dark:text-[#C7C0DB]',
                                  ].join(' ')}
                                >
                                  {opt.label}
                                  {isUserChoice ? ' (pilihanmu)' : ''}
                                </span>
                                <span className="font-semibold tabular-nums text-[#181326] dark:text-[#F8F7FB] shrink-0">
                                  {poll.showPercentages
                                    ? `${opt.percentage}%`
                                    : `${opt.count.toLocaleString('id-ID')} suara`}
                                </span>
                              </div>
                              <div className="h-1.5 rounded-full bg-[#E8E2F6] dark:bg-white/10 overflow-hidden">
                                <div
                                  className="h-full rounded-full"
                                  style={{
                                    width: `${widthPct}%`,
                                    backgroundColor: barColor,
                                    opacity: isUserChoice ? 1 : 0.65,
                                  }}
                                />
                              </div>
                            </div>
                          );
                        })}
                      </div>

                      {/* Growth & total participants */}
                      <div className="flex items-center justify-between gap-2 pt-0.5 text-[11.5px]">
                        <span className="font-semibold text-[#6B4BF5] dark:text-[#C5B3FF] tabular-nums">
                          {poll.newParticipants >= 1
                            ? `+${poll.newParticipants.toLocaleString('id-ID')} peserta sejak kamu jawab`
                            : 'Belum ada peserta baru sejak kamu jawab'}
                        </span>
                        <span className="text-[#595270] dark:text-[#B8B0CE] tabular-nums shrink-0">
                          {poll.totalVotes.toLocaleString('id-ID')} peserta
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Sticky footer CTA */}
        <div className="px-4 py-3 border-t border-[#231535]/[0.07] dark:border-white/[0.08] bg-white dark:bg-[#191324] shrink-0">
          <button
            type="button"
            onClick={() => onExploreCategory(card.category, card)}
            data-testid="koleksi-sheet-explore-cta"
            className="w-full min-h-[46px] px-4 rounded-xl bg-[#6B4BF5] hover:bg-[#5B3CE0] text-white text-[14px] font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
          >
            <span>{exploreLabel}</span>
            <ChevronRight className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>
  );
}
