import { MascotBubo } from './design/MascotBubo';

/**
 * Shimmer skeleton matching the exact 4:3 DebatePollCard geometry (CLS < 0.1).
 */
export function FeedSkeleton() {
  return (
    <div className="space-y-4" aria-busy="true" aria-label="Memuat polling terbaru">
      {/* Mascot reading loading header */}
      <div className="paham-card px-4 py-3.5 flex items-center gap-3.5">
        <MascotBubo pose="read" size="sm" float />
        <div className="min-w-0 space-y-0.5">
          <p className="font-display text-sm font-semibold text-[#1A1226] dark:text-[#F8F7FB]">
            Menyiapkan opini ringan hari ini...
          </p>
          <p className="text-xs text-[#4A4362] dark:text-[#C2BCD6]">
            Mengambil kartu polling dan suara warga Kurioz.
          </p>
        </div>
      </div>

      {[0, 1].map((idx) => (
        <div
          key={idx}
          className="paham-card rounded-[24px] overflow-hidden p-3.5 sm:p-4 space-y-2.5 bg-white dark:bg-[#191324] border border-[#231535]/10 dark:border-white/[0.09]"
        >
          {/* Meta row */}
          <div className="h-4 w-36 rounded-full bg-[#ECE8F6] dark:bg-white/[0.07] kurioz-shimmer" />

          {/* Exact 4:3 cover skeleton (zero CLS) */}
          <div className="aspect-[4/3] w-full rounded-[18px] bg-[#ECE8F6] dark:bg-white/[0.07] kurioz-shimmer" />

          {/* Dots */}
          <div className="flex items-center justify-center gap-2 py-2">
            <div className="h-1.5 w-5 rounded-full bg-[#E3DEF2] dark:bg-white/[0.12]" />
            <div className="h-1.5 w-1.5 rounded-full bg-[#ECE8F6] dark:bg-white/[0.07]" />
            <div className="h-1.5 w-1.5 rounded-full bg-[#ECE8F6] dark:bg-white/[0.07]" />
            <div className="h-1.5 w-1.5 rounded-full bg-[#ECE8F6] dark:bg-white/[0.07]" />
          </div>

          {/* 2-line narrative */}
          <div className="space-y-1.5">
            <div className="h-4 w-full rounded-md bg-[#F1EEF9] dark:bg-white/[0.06] kurioz-shimmer" />
            <div className="h-4 w-4/5 rounded-md bg-[#F1EEF9] dark:bg-white/[0.06] kurioz-shimmer" />
          </div>

          {/* Question */}
          <div className="h-5 w-11/12 rounded-md bg-[#ECE8F6] dark:bg-white/[0.08] kurioz-shimmer pt-0.5" />

          {/* 2 vertical vote buttons (48px each) */}
          <div className="space-y-2">
            <div className="h-12 w-full rounded-2xl bg-[#F3F0FA] dark:bg-white/[0.06] kurioz-shimmer" />
            <div className="h-12 w-full rounded-2xl bg-[#F3F0FA] dark:bg-white/[0.06] kurioz-shimmer" />
          </div>

          {/* Footer action row */}
          <div className="pt-1.5 border-t border-[#231535]/8 dark:border-white/[0.08] flex items-center justify-between">
            <div className="h-7 w-20 rounded-full bg-[#F1EEF9] dark:bg-white/[0.06] kurioz-shimmer" />
            <div className="h-7 w-20 rounded-full bg-[#F1EEF9] dark:bg-white/[0.06] kurioz-shimmer" />
          </div>
        </div>
      ))}
    </div>
  );
}
