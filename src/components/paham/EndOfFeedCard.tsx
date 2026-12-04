import { BarChart3, Compass } from 'lucide-react';
import { MascotBubo } from './design/MascotBubo';
import { FloatingOrnaments } from './design/FloatingOrnaments';
import { PrimaryPillButton } from './design/UiPrimitives';

interface EndOfFeedCardProps {
  todayReadCount: number;
  todayPollCount: number;
  onExploreTopics: () => void;
  onViewTodayPolls: () => void;
  hasPollResults?: boolean;
}

/**
 * Titik akhir feed harian (B2) — memberi batas baca yang sehat tanpa infinite scroll.
 */
export function EndOfFeedCard({
  todayReadCount,
  todayPollCount,
  onExploreTopics,
  onViewTodayPolls,
  hasPollResults = true,
}: EndOfFeedCardProps) {
  return (
    <section
      aria-label="Akhir berita penting hari ini"
      className="relative overflow-hidden paham-card rounded-[26px] px-5 py-7 sm:px-7 sm:py-8 text-center space-y-4"
    >
      <FloatingOrnaments variant="empty" />

      <div className="relative z-10 flex justify-center">
        <MascotBubo pose="sleepy" size="md" float />
      </div>

      <div className="relative z-10 space-y-2 max-w-sm mx-auto">
        <h2 className="font-display text-lg sm:text-xl font-bold text-[#1A1226] dark:text-[#F8F7FB] leading-snug">
          Kamu sudah tahu yang penting hari ini ✓
        </h2>
        <p className="text-sm font-medium text-[#4A4362] dark:text-[#C8C2DC] tabular-nums">
          Hari ini kamu baca{' '}
          <strong className="text-[#1A1226] dark:text-white">{todayReadCount} berita</strong> &amp;
          ikut{' '}
          <strong className="text-[#1A1226] dark:text-white">{todayPollCount} polling</strong>
        </p>
      </div>

      <div className="relative z-10 flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-2.5 pt-1 max-w-sm mx-auto">
        <PrimaryPillButton
          type="button"
          size="md"
          onClick={onExploreTopics}
          className="w-full sm:w-auto"
        >
          <Compass className="w-4 h-4 shrink-0" />
          <span>Jelajahi topik lain</span>
        </PrimaryPillButton>

        {hasPollResults && (
          <button
            type="button"
            onClick={onViewTodayPolls}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-full bg-[#F3F1FA] dark:bg-white/[0.1] border border-[#231535]/12 dark:border-white/15 text-xs sm:text-sm font-semibold text-[#1A1226] dark:text-[#F8F7FB] hover:bg-[#E9E4F8] dark:hover:bg-white/[0.15] transition-colors cursor-pointer min-h-[44px] w-full sm:w-auto active:scale-[0.98]"
          >
            <BarChart3 className="w-4 h-4 shrink-0 text-[#6B54C9] dark:text-[#FFC83B]" />
            <span>Lihat hasil polling hari ini</span>
          </button>
        )}
      </div>

      <p className="relative z-10 text-xs font-medium text-[#7B7591] dark:text-[#9D96B2] pt-1">
        Kabar baru besok jam 07.00
      </p>
    </section>
  );
}
