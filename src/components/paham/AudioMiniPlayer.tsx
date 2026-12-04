import { Pause, Play, X, Volume2 } from 'lucide-react';
import type { AudioPlayerState } from '../../hooks/useArticleAudio';
import type { CuratedArticle } from '../../data/curatedArticles';

interface AudioMiniPlayerProps {
  audio: AudioPlayerState;
  onTogglePause: () => void;
  onCycleSpeed: () => void;
  onStop: () => void;
  onOpenArticle: (article: CuratedArticle) => void;
  hasBottomNav?: boolean;
}

export function AudioMiniPlayer({
  audio,
  onTogglePause,
  onCycleSpeed,
  onStop,
  onOpenArticle,
  hasBottomNav = true,
}: AudioMiniPlayerProps) {
  if (!audio.article) return null;

  const progressPct =
    audio.totalChunks > 0
      ? Math.min(
          100,
          Math.round(
            ((audio.currentChunkIndex + (audio.isPlaying ? 0.5 : 0)) / audio.totalChunks) * 100
          )
        )
      : 0;

  return (
    <div
      role="region"
      aria-label="Pemutar audio artikel"
      className={`fixed left-3 right-3 sm:left-auto sm:right-5 sm:w-[390px] z-40 rounded-[26px] bg-[#16111F]/95 backdrop-blur-xl text-[#F8F7FB] border border-white/12 shadow-[0_18px_40px_rgba(0,0,0,0.5)] overflow-hidden ${
        hasBottomNav ? 'bottom-[86px] lg:bottom-5' : 'bottom-[86px]'
      }`}
    >
      <div className="h-[3px] w-full bg-white/12">
        <div
          className="h-full bg-gradient-to-r from-[#C4CEFF] via-[#F9C6EE] to-[#FFE27A] transition-[width] duration-300"
          style={{ width: `${progressPct}%` }}
        />
      </div>

      <div className="px-3.5 py-2.5 flex items-center justify-between gap-2.5">
        <button
          type="button"
          onClick={() => onOpenArticle(audio.article!)}
          className="min-w-0 flex-1 text-left flex items-center gap-2.5 cursor-pointer py-1"
        >
          <span className="w-9 h-9 rounded-full bg-[#F9C6EE] text-[#12101A] flex items-center justify-center shrink-0">
            <Volume2 className="w-4 h-4" />
          </span>
          <div className="min-w-0">
            <p className="font-display text-xs font-semibold text-white truncate">
              {audio.article.title}
            </p>
            <p className="text-[11px] text-[#B8B0C9] font-mono tabular-nums">
              Mode dengar · {audio.article.readMinutes} mnt ·{' '}
              {audio.isPlaying && !audio.isPaused
                ? 'Memutar'
                : audio.isPaused
                  ? 'Dijeda'
                  : 'Selesai'}
            </p>
          </div>
        </button>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={onCycleSpeed}
            aria-label={`Kecepatan putar ${audio.speed} kali`}
            className="px-2 py-1.5 rounded-full text-[11px] font-mono tabular-nums font-bold text-[#F2EFFA] hover:bg-white/10 cursor-pointer min-h-[40px] min-w-[40px] flex items-center justify-center"
          >
            {audio.speed}x
          </button>
          <button
            type="button"
            onClick={onTogglePause}
            aria-label={audio.isPlaying && !audio.isPaused ? 'Jeda audio' : 'Putar audio'}
            className="w-10 h-10 rounded-full bg-white text-[#12101A] hover:bg-[#F3F0FA] flex items-center justify-center cursor-pointer transition-transform active:scale-95"
          >
            {audio.isPlaying && !audio.isPaused ? (
              <Pause className="w-4 h-4" />
            ) : (
              <Play className="w-4 h-4 ml-0.5" />
            )}
          </button>
          <button
            type="button"
            onClick={onStop}
            aria-label="Tutup pemutar audio"
            className="w-10 h-10 rounded-full text-[#B8B0C9] hover:text-white hover:bg-white/10 flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
