import { useState } from 'react';
import { Image as ImageIcon } from 'lucide-react';

interface ArticleImageProps {
  src: string | null | undefined;
  alt: string;
  category: string;
  className?: string;
  dataSaverMode?: boolean;
  priority?: boolean;
}

export function ArticleImage({
  src,
  alt,
  category,
  className = '',
  dataSaverMode = false,
  priority = false,
}: ArticleImageProps) {
  const [failed, setFailed] = useState(false);
  const [loadedInSaver, setLoadedInSaver] = useState(false);

  const cleanSrc =
    src && !src.includes('/assets/category-illustrations/') ? src.trim() : '';

  if (dataSaverMode && !loadedInSaver && cleanSrc && !failed) {
    return (
      <div
        className={`flex flex-col items-center justify-center gap-2.5 bg-stone-100 dark:bg-[#0D1119] text-stone-600 dark:text-slate-300 p-6 select-none ${className}`}
        role="img"
        aria-label={alt}
      >
        <ImageIcon className="w-7 h-7 opacity-60" strokeWidth={1.6} />
        <p className="text-xs font-medium text-center max-w-[220px] leading-relaxed">
          Mode hemat data aktif · Gambar ditunda
        </p>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setLoadedInSaver(true);
          }}
          className="px-3.5 py-2 rounded-xl border border-stone-300 dark:border-slate-700 bg-white dark:bg-[#121721] text-xs font-semibold text-stone-900 dark:text-slate-100 hover:bg-stone-50 dark:hover:bg-slate-800 cursor-pointer min-h-[44px]"
        >
          Muat gambar
        </button>
      </div>
    );
  }

  if (!cleanSrc || failed) {
    return (
      <div
        className={`flex flex-col items-start justify-between bg-gradient-to-br from-[#231535] via-[#342156] to-[#1D1230] text-white p-4 select-none ${className}`}
        role="img"
        aria-label={alt}
      >
        <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-white/15 text-[10px] font-semibold tracking-tight text-white">
          {category}
        </span>
        <p className="font-display text-xs sm:text-sm font-bold leading-snug text-white/95 line-clamp-2">
          {alt || category}
        </p>
      </div>
    );
  }

  return (
    <img
      src={cleanSrc}
      alt={alt}
      loading={priority ? 'eager' : 'lazy'}
      decoding="async"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}
