import { motion } from 'motion/react';
import { BookOpen, Trash2 } from 'lucide-react';
import type { CuratedArticle } from '../../data/curatedArticles';
import { ArticleImage } from '../ArticleImage';
import { isSensitiveArticle } from './design/designTokens';
import { CategoryChip, EmptyErrorState } from './design/UiPrimitives';

interface SavedViewProps {
  savedArticles: CuratedArticle[];
  dataSaverMode?: boolean;
  onSelectArticle: (article: CuratedArticle) => void;
  onRemoveSaved: (article: CuratedArticle) => void;
  onGoHome: () => void;
}

export function SavedView({
  savedArticles,
  dataSaverMode = false,
  onSelectArticle,
  onRemoveSaved,
  onGoHome,
}: SavedViewProps) {
  return (
    <div className="space-y-6 pb-10">
      <div>
        <h1 className="font-display text-[30px] sm:text-[34px] font-normal tracking-tight text-[#12101A] dark:text-[#F8F7FB] leading-tight">
          Bacaan <span className="font-semibold">Tersimpan</span>
        </h1>
        <p className="text-sm text-[#56516B] dark:text-[#A49EB5] mt-1">
          Artikel pilihanmu siap dibuka kapan saja, termasuk saat sedang offline.
        </p>
      </div>

      {savedArticles.length === 0 ? (
        <EmptyErrorState
          pose="read"
          title="Rak bacaanmu masih kosong nih"
          description="Ketuk ikon Simpan di kartu berita favoritmu atau geser kanan di Beranda supaya gampang dibaca lagi nanti."
          actionLabel="Jelajahi Beranda"
          onAction={onGoHome}
        />
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {savedArticles.map((art) => (
            <motion.div
              key={art.id}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.28 }}
              className="paham-card p-4 flex gap-4 items-stretch"
            >
              <button
                type="button"
                onClick={() => onSelectArticle(art)}
                aria-label={`Buka artikel ${art.title}`}
                className="w-24 sm:w-28 aspect-[4/5] rounded-[18px] overflow-hidden shrink-0 cursor-pointer bg-[#EFEDF7] dark:bg-white/[0.06]"
              >
                <ArticleImage
                  src={art.imageUrl}
                  alt={art.imageAlt}
                  category={art.category}
                  dataSaverMode={dataSaverMode}
                  className="w-full h-full object-cover"
                />
              </button>

              <div className="flex-1 min-w-0 flex flex-col justify-between gap-2">
                <div className="space-y-1.5">
                  <div className="flex items-center flex-wrap gap-1.5 text-xs text-[#7B7591] dark:text-[#A49EB5]">
                    <CategoryChip category={art.category} neutral={isSensitiveArticle(art)} />
                    <span className="tabular-nums">{art.readMinutes} mnt</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => onSelectArticle(art)}
                    className="text-left block w-full cursor-pointer group"
                  >
                    <h3 className="font-display text-base font-semibold text-[#12101A] dark:text-[#F8F7FB] leading-snug group-hover:opacity-85 line-clamp-2">
                      {art.title}
                    </h3>
                  </button>
                  <p className="text-[13px] text-[#56516B] dark:text-[#B4AEC4] line-clamp-2">
                    {art.intinya[0]}
                  </p>
                  <p className="text-[13px] text-[#625B7A] dark:text-[#A49EB5]">
                    {art.sourceName} · {art.publishedLabel}
                  </p>
                </div>

                <div className="flex items-center justify-between gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => onSelectArticle(art)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#231535] dark:bg-white text-[13px] font-semibold text-white dark:text-[#12101A] hover:opacity-90 cursor-pointer min-h-[44px]"
                  >
                    <BookOpen className="w-4 h-4" />
                    <span>Baca</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onRemoveSaved(art)}
                    aria-label={`Hapus ${art.title} dari tersimpan`}
                    className="p-2 rounded-full text-[#7B7591] dark:text-[#A49EB5] hover:text-rose-500 dark:hover:text-rose-300 hover:bg-[#12101A]/5 dark:hover:bg-white/10 cursor-pointer w-11 h-11 flex items-center justify-center"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </motion.div>
          ))}
        </div>
      )}
    </div>
  );
}
