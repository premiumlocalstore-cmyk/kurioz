import { useEffect, useMemo, useState } from 'react';
import { motion } from 'motion/react';
import {
  Search,
  X,
  Layers,
  Bookmark,
  Sparkles,
  Compass,
  BookMarked,
  ArrowLeft,
  CheckCircle2,
  ChevronRight,
} from 'lucide-react';
import {
  CORE_CATEGORIES,
  type CoreCategory,
  type CuratedArticle,
} from '../../data/curatedArticles';
import {
  getArticleEnhancement,
  type ThematicCollection,
} from '../../data/articleEnhancements';
import {
  RELATED_CATEGORY_MAP,
  type UserPersonalizationState,
} from '../../lib/personalization';
import { buildArticleCarouselSlides } from '../../lib/carouselSlides';
import { I18N } from '../../lib/i18n';
import { ArticleImage } from '../ArticleImage';
import { CATEGORY_THEME, isSensitiveArticle } from './design/designTokens';
import { CategoryChip, EmptyErrorState, PastelArrowBadge } from './design/UiPrimitives';

interface ExploreViewProps {
  articles: CuratedArticle[];
  personalization: UserPersonalizationState;
  savedIds: string[];
  initialQuery?: string;
  initialCollectionId?: string | null;
  onQueryChange?: (q: string) => void;
  onCollectionChange?: (collectionId: string | null) => void;
  onSelectArticle: (article: CuratedArticle) => void;
  onToggleSave: (article: CuratedArticle) => void;
  onCollectionOpened?: (collectionId: string) => void;
}

interface RelatedItem {
  article: CuratedArticle;
  relationLabel: string;
}

const COLLECTION_PASTEL_CYCLE = [
  'pastel-card-periwinkle',
  'pastel-card-amber',
  'pastel-card-mint',
  'pastel-card-pink',
  'pastel-card-lavender',
];

function isCoreCategory(value: string): value is CoreCategory {
  return (CORE_CATEGORIES as readonly string[]).includes(value);
}

export function ExploreView({
  articles,
  personalization,
  savedIds,
  initialQuery = '',
  initialCollectionId = null,
  onQueryChange,
  onCollectionChange,
  onSelectArticle,
  onToggleSave,
  onCollectionOpened,
}: ExploreViewProps) {
  const [query, setQuery] = useState(initialQuery);
  const [activeCategory, setActiveCategory] = useState<'Semua' | CoreCategory>('Semua');
  const [activeCollection, setActiveCollection] = useState<ThematicCollection | null>(null);

  const dataSaverMode = personalization.dataSaverMode;

  // Build Koleksi Tematik dynamically from live RSS articles grouped by category
  const thematicCollections = useMemo<ThematicCollection[]>(() => {
    const subtitles: Record<CoreCategory, { title: string; subtitle: string }> = {
      Teknologi: {
        title: 'Sorotan Teknologi & AI Hari Ini',
        subtitle: 'Perkembangan gadget, AI, dan digital dari sumber media terverifikasi.',
      },
      Keuangan: {
        title: 'Uang, Ekonomi & Kebijakan',
        subtitle: 'Kabar penting seputar bisnis, pasar, dan aturan yang berdampak ke dompet.',
      },
      Kesehatan: {
        title: 'Sehat Fisik & Kebugaran',
        subtitle: 'Info kesehatan, pola hidup, dan olahraga terkini dalam bahasa santai.',
      },
      Sains: {
        title: 'Sains, Iklim & Kabar Dunia',
        subtitle: 'Temuan ilmiah, cuaca, dan isu global yang layak kamu ikuti.',
      },
      'Gaya Hidup': {
        title: 'Gaya Hidup, Hiburan & Tren',
        subtitle: 'Cerita budaya pop, keseharian kota, dan tren terbaru hari ini.',
      },
    };
    const cols: ThematicCollection[] = [];
    for (const cat of CORE_CATEGORIES) {
      const catArticles = articles.filter((a) => a.category === cat);
      if (catArticles.length === 0) continue;
      const first = catArticles[0];
      const meta = subtitles[cat];
      cols.push({
        id: `col-${cat.toLowerCase().replace(/\s+/g, '-')}`,
        title: meta.title,
        subtitle: meta.subtitle,
        categoryLabel: cat,
        estimatedMinutes: catArticles.reduce((sum, a) => sum + (a.readMinutes || 2), 0),
        coverImageUrl: first.imageUrl,
        coverImageAlt: first.imageAlt,
        articleIds: catArticles.slice(0, 6).map((a) => a.id),
      });
    }
    return cols;
  }, [articles]);

  // Sync URL query & deep-linked collection id when browser navigates
  useEffect(() => {
    setQuery(initialQuery);
  }, [initialQuery]);

  useEffect(() => {
    if (!initialCollectionId) {
      setActiveCollection(null);
      return;
    }
    const found = thematicCollections.find((c) => c.id === initialCollectionId) ?? null;
    setActiveCollection(found);
  }, [initialCollectionId, thematicCollections]);

  const updateQuery = (next: string) => {
    setQuery(next);
    onQueryChange?.(next);
  };

  const openCollection = (col: ThematicCollection | null) => {
    setActiveCollection(col);
    onCollectionChange?.(col ? col.id : null);
    if (col) onCollectionOpened?.(col.id);
  };

  const carouselArticles = useMemo(
    () => articles.filter((a) => buildArticleCarouselSlides(a).length > 1).slice(0, 8),
    [articles]
  );

  const { primaryCategory, anchorArticle, relatedForYou } = useMemo(() => {
    const sortedCats = [...CORE_CATEGORIES].sort(
      (a, b) => (personalization.scores[b] ?? 0) - (personalization.scores[a] ?? 0)
    );
    const topCat = sortedCats[0];
    const secondCat = sortedCats[1];

    const lastReadId = personalization.readIds[personalization.readIds.length - 1];
    const lastLikedId = personalization.likedIds[personalization.likedIds.length - 1];
    const lastSavedId = personalization.savedIds[0];
    const votedIds = Object.keys(personalization.votedPolls ?? {});
    const lastVotedId = votedIds[votedIds.length - 1];

    const anchorId = lastReadId || lastLikedId || lastSavedId || lastVotedId;
    const foundAnchor = anchorId ? articles.find((a) => a.id === anchorId) ?? null : null;

    const baseCategory: CoreCategory = foundAnchor?.category ?? topCat;
    const linkedCategories = RELATED_CATEGORY_MAP[baseCategory] ?? [secondCat];

    const items: RelatedItem[] = [];
    const picked = new Set<string>(foundAnchor ? [foundAnchor.id] : []);

    for (const art of articles) {
      if (picked.has(art.id)) continue;
      if (art.category === baseCategory) {
        items.push({
          article: art,
          relationLabel: foundAnchor
            ? `Lanjutan topik ${baseCategory}`
            : `Sesuai minat utama · ${baseCategory}`,
        });
        picked.add(art.id);
      }
      if (items.length >= 2) break;
    }

    for (const relCat of linkedCategories) {
      const catMatches = articles
        .filter((a) => a.category === relCat && !picked.has(a.id))
        .sort((a, b) => b.trendingScore - a.trendingScore);
      for (const art of catMatches.slice(0, 2)) {
        items.push({
          article: art,
          relationLabel: `Terkait ${baseCategory} · ${relCat}`,
        });
        picked.add(art.id);
        if (items.length >= 6) break;
      }
      if (items.length >= 6) break;
    }

    return {
      primaryCategory: baseCategory,
      anchorArticle: foundAnchor,
      relatedForYou: items,
    };
  }, [articles, personalization]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return articles.filter((art) => {
      const catMatch = activeCategory === 'Semua' || art.category === activeCategory;
      if (!catMatch) return false;
      if (!q) return true;
      return (
        art.title.toLowerCase().includes(q) ||
        art.category.toLowerCase().includes(q) ||
        art.intinya.some((p) => p.toLowerCase().includes(q)) ||
        art.sourceName.toLowerCase().includes(q)
      );
    });
  }, [articles, query, activeCategory]);

  const crossCategoryRelated = useMemo<RelatedItem[]>(() => {
    if (activeCategory !== 'Semua') {
      const linked = RELATED_CATEGORY_MAP[activeCategory] ?? [];
      return articles
        .filter((a) => linked.includes(a.category))
        .sort((a, b) => b.trendingScore - a.trendingScore)
        .slice(0, 6)
        .map((art) => ({
          article: art,
          relationLabel: `Terkait ${activeCategory} · ${art.category}`,
        }));
    }

    if (query.trim().length > 0 && filtered.length > 0) {
      const matchedIds = new Set(filtered.map((f) => f.id));
      const matchedCats = new Set(filtered.map((f) => f.category));
      const linkedCats = new Set<CoreCategory>();
      matchedCats.forEach((c) => {
        (RELATED_CATEGORY_MAP[c] ?? []).forEach((rel) => linkedCats.add(rel));
      });
      return articles
        .filter(
          (a) =>
            !matchedIds.has(a.id) &&
            (matchedCats.has(a.category) || linkedCats.has(a.category))
        )
        .sort((a, b) => b.trendingScore - a.trendingScore)
        .slice(0, 6)
        .map((art) => ({
          article: art,
          relationLabel: `Berita terkait pencarianmu · ${art.category}`,
        }));
    }

    return [];
  }, [activeCategory, articles, filtered, query]);

  if (activeCollection) {
    const collectionArticles = activeCollection.articleIds
      .map((id) => articles.find((a) => a.id === id))
      .filter((a): a is CuratedArticle => Boolean(a));
    const readInCol = collectionArticles.filter((a) =>
      personalization.readIds.includes(a.id)
    ).length;
    const colTheme = isCoreCategory(activeCollection.categoryLabel)
      ? CATEGORY_THEME[activeCollection.categoryLabel]
      : undefined;

    return (
      <div className="space-y-6 pb-10">
        <button
          type="button"
          onClick={() => openCollection(null)}
          className="inline-flex items-center gap-2 text-sm font-display font-semibold text-[#12101A] dark:text-[#F8F7FB] hover:opacity-80 cursor-pointer min-h-[44px]"
        >
          <span className="w-11 h-11 rounded-full paham-icon-circle flex items-center justify-center">
            <ArrowLeft className="w-4 h-4" />
          </span>
          <span>Kembali ke Jelajah</span>
        </button>

        {/* Pastel Fluid Hero Banner for Thematic Collection (matches Screen 1 left) */}
        <div
          className={`rounded-[30px] overflow-hidden p-5 sm:p-7 space-y-4 shadow-[0_16px_38px_rgba(0,0,0,0.3)] ${
            colTheme?.pastelCardClass ?? 'pastel-card-pink'
          }`}
        >
          <div className="flex flex-wrap items-center gap-2">
            {isCoreCategory(activeCollection.categoryLabel) ? (
              <CategoryChip category={activeCollection.categoryLabel} onPastel size="md" />
            ) : (
              <span className="inline-flex items-center px-3 py-1 rounded-full bg-[#12101A]/15 text-[#12101A] text-xs font-semibold">
                {activeCollection.categoryLabel}
              </span>
            )}
            <span className="px-3 py-1 rounded-full bg-white/75 text-[#12101A] text-xs font-semibold tabular-nums">
              {collectionArticles.length} kartu · ~{activeCollection.estimatedMinutes} mnt
            </span>
          </div>

          <h1 className="font-display text-[26px] sm:text-[32px] font-semibold text-[#12101A] leading-tight">
            {activeCollection.title}
          </h1>
          <p className="text-sm text-[#12101A]/80 leading-relaxed max-w-2xl">
            {activeCollection.subtitle}
          </p>

          <div className="space-y-1.5 pt-1">
            <div className="flex items-center justify-between text-xs text-[#12101A]/80">
              <span className="font-semibold">Progres koleksimu</span>
              <span className="tabular-nums font-bold text-[#12101A]">
                {readInCol}/{collectionArticles.length} selesai
              </span>
            </div>
            <div className="h-2 w-full rounded-full bg-[#12101A]/15 overflow-hidden">
              <div
                className="h-full rounded-full bg-[#12101A] transition-all duration-300"
                style={{
                  width: `${
                    collectionArticles.length > 0
                      ? Math.round((readInCol / collectionArticles.length) * 100)
                      : 0
                  }%`,
                }}
              />
            </div>
          </div>
        </div>

        {/* Lesson-style Dark Frosted Glass Rows */}
        <ol className="space-y-2.5">
          {collectionArticles.map((art, index) => {
            const read = personalization.readIds.includes(art.id);
            const enhancement = getArticleEnhancement(art.id);
            const artTheme = CATEGORY_THEME[art.category];
            return (
              <li key={art.id}>
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.985 }}
                  onClick={() => onSelectArticle(art)}
                  className="w-full text-left paham-glass-row p-4 flex items-center gap-3.5 group cursor-pointer"
                >
                  <span
                    className={`w-10 h-10 rounded-full font-display tabular-nums text-xs font-bold flex items-center justify-center shrink-0 ${
                      read ? 'bg-[#BCEFE4] text-[#12101A]' : artTheme.circleIconBg
                    }`}
                  >
                    {read ? <CheckCircle2 className="w-4 h-4" /> : `0${index + 1}`}
                  </span>
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center gap-2 text-xs text-[#7B7591] dark:text-[#A49EB5]">
                      <span className="font-semibold">{art.category}</span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">{art.readMinutes} mnt</span>
                      <span aria-hidden="true">·</span>
                      <span className="truncate">{enhancement.curationLabel}</span>
                    </div>
                    <h2 className="font-display text-base font-semibold text-[#12101A] dark:text-[#F8F7FB] leading-snug">
                      {art.title}
                    </h2>
                    <p className="text-xs text-[#56516B] dark:text-[#B4AEC4] line-clamp-1">
                      {art.intinya[0]}
                    </p>
                  </div>
                  <span className="w-8 h-8 rounded-full paham-icon-circle flex items-center justify-center shrink-0 group-hover:translate-x-0.5 transition-transform">
                    <ChevronRight className="w-4 h-4" />
                  </span>
                </motion.button>
              </li>
            );
          })}
        </ol>
      </div>
    );
  }

  return (
    <div className="space-y-8 pb-10">
      {/* Screen 2 Signature Display Header: "Let's explore new fields" */}
      <div className="space-y-4">
        <div>
          <h1 className="font-display text-[30px] sm:text-[36px] font-normal tracking-tight text-[#12101A] dark:text-[#F8F7FB] leading-[1.14]">
            Jelajah topik{' '}
            <span className="font-semibold block sm:inline">dan koleksi baru</span>
          </h1>
          <p className="text-sm text-[#56516B] dark:text-[#A49EB5] mt-1.5">
            Temukan koleksi tematik, kategori pilihan, dan bacaan terkait minatmu.
          </p>
        </div>

        {/* Search bar (K-15: placeholder singkat + enterKeyHint + 44px clear button) */}
        <div className="space-y-2.5">
          <div className="relative">
            <Search className="w-4 h-4 text-[#7B7591] dark:text-[#A49EB5] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              enterKeyHint="search"
              value={query}
              onChange={(e) => updateQuery(e.target.value)}
              placeholder={I18N.search.placeholder}
              aria-label={I18N.search.placeholder}
              className="w-full pl-11 pr-12 py-3 text-[15px] rounded-full border border-[#12101A]/10 dark:border-white/12 bg-white dark:bg-white/[0.07] text-[#12101A] dark:text-[#F8F7FB] placeholder:text-[#6E6884] dark:placeholder:text-[#9D96B2] focus:outline-none focus:ring-2 focus:ring-[#7C5CFF] min-h-[48px]"
            />
            {query && (
              <button
                type="button"
                onClick={() => updateQuery('')}
                aria-label={I18N.search.clearAria}
                className="absolute right-1 top-1/2 -translate-y-1/2 w-11 h-11 rounded-full flex items-center justify-center text-[#7B7591] hover:text-[#12101A] dark:hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          {/* K-15: Chip "Pencarian populer" */}
          {!query && (
            <div className="flex items-center gap-1.5 flex-wrap" aria-label={I18N.search.popularHeading}>
              <span className="text-[13px] font-medium text-[#625B7A] dark:text-[#AFA8C7] mr-1">
                {I18N.search.popularHeading}:
              </span>
              {I18N.search.popularTerms.map((term) => (
                <button
                  key={term}
                  type="button"
                  onClick={() => updateQuery(term)}
                  className="px-3 py-1.5 rounded-full bg-white/85 dark:bg-white/[0.07] border border-[#231535]/10 dark:border-white/12 text-[13px] font-semibold text-[#231535] dark:text-[#E5E0F3] hover:border-[#7C5CFF] transition-colors cursor-pointer min-h-[36px]"
                >
                  {term}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Filter Pills with subtle right-edge scroll fade cue (K-15, K-18) */}
        <div className="relative">
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1 pr-10">
            <motion.button
              type="button"
              whileTap={{ scale: 0.96 }}
              onClick={() => setActiveCategory('Semua')}
              className={`px-5 py-2.5 rounded-full text-[13px] sm:text-sm font-semibold transition-all whitespace-nowrap shrink-0 cursor-pointer min-h-[44px] ${
                activeCategory === 'Semua'
                  ? 'bg-[#231535] dark:bg-white text-white dark:text-[#12101A] shadow-[0_6px_18px_rgba(0,0,0,0.2)]'
                  : 'bg-[#EFEDF7] dark:bg-white/[0.08] text-[#4A4362] dark:text-[#DDD8EB] hover:bg-[#E5E2F2] dark:hover:bg-white/[0.14]'
              }`}
            >
              Semua
            </motion.button>
            {CORE_CATEGORIES.map((cat) => {
              const active = activeCategory === cat;
              return (
                <motion.button
                  key={cat}
                  type="button"
                  whileTap={{ scale: 0.96 }}
                  onClick={() => setActiveCategory(cat)}
                  className={`px-5 py-2.5 rounded-full text-[13px] sm:text-sm font-semibold transition-all whitespace-nowrap shrink-0 cursor-pointer min-h-[44px] ${
                    active
                      ? 'bg-[#231535] dark:bg-white text-white dark:text-[#12101A] shadow-[0_6px_18px_rgba(0,0,0,0.2)]'
                      : 'bg-[#EFEDF7] dark:bg-white/[0.08] text-[#4A4362] dark:text-[#DDD8EB] hover:bg-[#E5E2F2] dark:hover:bg-white/[0.14]'
                  }`}
                >
                  {cat}
                </motion.button>
              );
            })}
          </div>
          <div
            aria-hidden="true"
            className="pointer-events-none absolute right-0 top-0 bottom-1 w-10 bg-gradient-to-l from-[#E6E9FB] via-[#E6E9FB]/75 to-transparent dark:from-[#120D1B] dark:via-[#120D1B]/75"
          />
        </div>
      </div>

      {/* Signature 2x2 / 3-col Iridescent Pastel Fluid-Orb Cards for Koleksi Tematik */}
      {!query && activeCategory === 'Semua' && thematicCollections.length > 0 && (
        <section className="space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-[20px] font-semibold text-[#12101A] dark:text-[#F8F7FB] flex items-center gap-2">
                <BookMarked className="w-5 h-5 text-[#5B45C4] dark:text-[#C4CEFF]" />
                <span>Koleksi Tematik</span>
              </h2>
              <p className="text-[13px] text-[#56516B] dark:text-[#A49EB5] mt-0.5">
                Paket bacaan terstruktur agar kamu cepat paham satu tema utuh.
              </p>
            </div>
            <span className="text-[13px] tabular-nums font-semibold text-[#625B7A] dark:text-[#A49EB5]">
              {thematicCollections.length} koleksi
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {thematicCollections.map((col, idx) => {
              const done = col.articleIds.filter((id) =>
                personalization.readIds.includes(id)
              ).length;
              const pct =
                col.articleIds.length > 0
                  ? Math.max(10, Math.round((done / col.articleIds.length) * 100))
                  : 10;
              const catTheme = isCoreCategory(col.categoryLabel)
                ? CATEGORY_THEME[col.categoryLabel]
                : undefined;
              const cardSurface =
                catTheme?.pastelCardClass ??
                COLLECTION_PASTEL_CYCLE[idx % COLLECTION_PASTEL_CYCLE.length];

              return (
                <motion.button
                  key={col.id}
                  type="button"
                  whileTap={{ scale: 0.97 }}
                  onClick={() => {
                    openCollection(col);
                  }}
                  className={`group text-left rounded-[28px] p-5 min-h-[192px] flex flex-col justify-between gap-4 shadow-[0_14px_32px_rgba(0,0,0,0.24)] transition-transform hover:-translate-y-0.5 cursor-pointer ${cardSurface}`}
                >
                  <div className="flex items-start justify-between gap-2">
                    {isCoreCategory(col.categoryLabel) ? (
                      <CategoryChip category={col.categoryLabel} onPastel size="sm" />
                    ) : (
                      <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-[#12101A]/15 text-[#12101A] text-[11px] font-semibold">
                        {col.categoryLabel}
                      </span>
                    )}
                    <PastelArrowBadge size="md" />
                  </div>

                  <div className="space-y-2.5">
                    <div>
                      <h3 className="font-display text-[20px] font-semibold text-[#12101A] leading-snug">
                        {col.title}
                      </h3>
                      <p className="text-xs text-[#12101A]/75 leading-relaxed line-clamp-2 mt-1">
                        {col.subtitle}
                      </p>
                    </div>

                    <div className="space-y-1.5 pt-1">
                      <div className="flex items-center justify-between text-[11px] font-semibold tabular-nums text-[#12101A]/75">
                        <span>
                          {col.articleIds.length} kartu · ~{col.estimatedMinutes} mnt
                        </span>
                        <span>
                          {done}/{col.articleIds.length} dibaca
                        </span>
                      </div>
                      <div className="h-[3px] w-full rounded-full bg-[#12101A]/15 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-[#12101A] transition-all duration-300"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  </div>
                </motion.button>
              );
            })}
          </div>
        </section>
      )}

      {/* Personalized Related News — Dark Frosted Glass Rows */}
      {!query && activeCategory === 'Semua' && relatedForYou.length > 0 && (
        <section className="space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-2">
            <div>
              <h2 className="font-display text-[20px] font-semibold text-[#12101A] dark:text-[#F8F7FB] flex items-center gap-2">
                <Sparkles className="w-5 h-5 text-[#F9C6EE]" />
                <span>Berita Terkait Minatmu</span>
              </h2>
              <p className="text-xs text-[#56516B] dark:text-[#A49EB5] mt-0.5">
                {anchorArticle
                  ? `Nyambung dengan bacaan terakhirmu: "${anchorArticle.title}"`
                  : `Dipilih dari topik favoritmu (${primaryCategory}) dan topik terkait.`}
              </p>
            </div>
            <span className="text-xs tabular-nums font-semibold text-[#7B7591] dark:text-[#A49EB5]">
              {relatedForYou.length} pilihan
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {relatedForYou.map(({ article, relationLabel }, idx) => {
              const saved = savedIds.includes(article.id);
              return (
                <motion.div
                  key={article.id}
                  initial={{ opacity: 0, y: 12 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.15 }}
                  transition={{
                    duration: 0.28,
                    delay: Math.min(idx * 0.04, 0.16),
                    ease: [0.22, 1, 0.36, 1],
                  }}
                  className="paham-card p-3.5 flex gap-3.5 items-stretch"
                >
                  <button
                    type="button"
                    onClick={() => onSelectArticle(article)}
                    className="w-24 sm:w-28 aspect-[4/5] rounded-[18px] overflow-hidden shrink-0 group cursor-pointer bg-[#EFEDF7] dark:bg-white/[0.06]"
                  >
                    <ArticleImage
                      src={article.imageUrl}
                      alt={article.imageAlt}
                      category={article.category}
                      dataSaverMode={dataSaverMode}
                      className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                    />
                  </button>

                  <div className="min-w-0 flex-1 flex flex-col justify-between gap-2">
                    <div className="space-y-1.5">
                      <p className="text-[11px] font-semibold text-[#5B45C4] dark:text-[#C4CEFF] truncate">
                        {relationLabel}
                      </p>
                      <button
                        type="button"
                        onClick={() => onSelectArticle(article)}
                        className="text-left block w-full group cursor-pointer"
                      >
                        <h3 className="font-display text-base font-semibold text-[#12101A] dark:text-[#F8F7FB] leading-snug line-clamp-2 group-hover:opacity-85 transition-opacity">
                          {article.title}
                        </h3>
                      </button>
                      <p className="text-xs text-[#56516B] dark:text-[#B4AEC4] leading-relaxed line-clamp-2">
                        {article.intinya[0]}
                      </p>
                    </div>

                    <div className="flex items-center justify-between gap-2 text-[13px] text-[#625B7A] dark:text-[#AFA8C7]">
                      <span className="truncate">
                        {article.sourceName} ·{' '}
                        <span className="tabular-nums">{article.readMinutes} mnt</span>
                      </span>
                      <button
                        type="button"
                        onClick={() => onToggleSave(article)}
                        aria-label={saved ? 'Hapus simpanan' : 'Simpan artikel'}
                        className={`p-2 rounded-full transition-colors cursor-pointer w-11 h-11 flex items-center justify-center shrink-0 ${
                          saved
                            ? 'text-[#6A4A00] dark:text-[#FFE27A] bg-[#FFF1BA] dark:bg-[#FFE27A]/18'
                            : 'hover:bg-[#12101A]/5 dark:hover:bg-white/10'
                        }`}
                      >
                        <Bookmark className={`w-4 h-4 ${saved ? 'fill-current' : ''}`} />
                      </button>
                    </div>
                  </div>
                </motion.div>
              );
            })}
          </div>
        </section>
      )}

      {/* Horizontal Carousel Spotlight */}
      {!query && activeCategory === 'Semua' && carouselArticles.length > 0 && (
        <section className="space-y-3.5">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-[20px] font-semibold text-[#12101A] dark:text-[#F8F7FB] flex items-center gap-2">
              <Layers className="w-5 h-5 text-[#9CECE0]" />
              <span>Penjelasan Bertahap (Carousel)</span>
            </h2>
            <span className="text-xs tabular-nums font-semibold text-[#7B7591] dark:text-[#A49EB5]">
              {carouselArticles.length} seri
            </span>
          </div>
          <div className="flex gap-4 overflow-x-auto no-scrollbar pb-2 snap-x snap-mandatory scroll-smooth">
            {carouselArticles.map((art) => (
              <motion.button
                key={art.id}
                type="button"
                whileTap={{ scale: 0.96 }}
                onClick={() => onSelectArticle(art)}
                className="snap-start w-56 sm:w-64 shrink-0 text-left paham-card p-2.5 group cursor-pointer"
              >
                <div className="relative aspect-[4/5] w-full rounded-[20px] overflow-hidden">
                  <ArticleImage
                    src={art.imageUrl}
                    alt={art.imageAlt}
                    category={art.category}
                    dataSaverMode={dataSaverMode}
                    className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                  />
                  <div className="absolute top-2.5 right-2.5">
                    <PastelArrowBadge size="sm" />
                  </div>
                  <div className="absolute inset-0 bg-gradient-to-t from-[#0B090F]/92 via-[#0B090F]/25 to-transparent p-4 flex flex-col justify-end text-white">
                    <span className="text-[11px] font-semibold text-[#F9C6EE]">
                      {art.category} · {buildArticleCarouselSlides(art).length} slide
                    </span>
                    <p className="mt-1 font-display text-base font-semibold leading-snug line-clamp-3">
                      {art.title}
                    </p>
                  </div>
                </div>
              </motion.button>
            ))}
          </div>
        </section>
      )}

      {/* Visual Grid */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-[20px] font-semibold text-[#12101A] dark:text-[#F8F7FB]">
            {activeCategory === 'Semua' ? 'Semua Bacaan Kurasi' : `Kategori ${activeCategory}`}
          </h2>
          <span className="text-xs tabular-nums font-semibold text-[#7B7591] dark:text-[#A49EB5]">
            {filtered.length} artikel
          </span>
        </div>

        {filtered.length === 0 ? (
          <EmptyErrorState
            pose="sorry"
            title={`Belum ketemu bacaan untuk "${query}"`}
            description="Topik yang kamu cari belum ada. Coba kata kunci lain atau lihat semua kategori."
            actionLabel="Tampilkan Semua Bacaan"
            onAction={() => {
              setQuery('');
              setActiveCategory('Semua');
            }}
          />
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {filtered.map((art, idx) => {
              const saved = savedIds.includes(art.id);
              const enhancement = getArticleEnhancement(art.id);
              return (
                <motion.div
                  key={art.id}
                  initial={{ opacity: 0, y: 14 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.1 }}
                  transition={{
                    duration: 0.28,
                    delay: Math.min((idx % 3) * 0.04, 0.12),
                    ease: [0.22, 1, 0.36, 1],
                  }}
                  className="paham-card overflow-hidden flex flex-col justify-between group"
                >
                  <div>
                    <div className="p-3 pb-0">
                      <button
                        type="button"
                        onClick={() => onSelectArticle(art)}
                        className="block w-full aspect-[4/5] rounded-[20px] overflow-hidden relative cursor-pointer bg-[#EFEDF7] dark:bg-white/[0.06]"
                      >
                        <ArticleImage
                          src={art.imageUrl}
                          alt={art.imageAlt}
                          category={art.category}
                          dataSaverMode={dataSaverMode}
                          className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                        />
                        <span className="absolute top-3 right-3 px-2.5 py-0.5 rounded-full bg-[#0B090F]/75 text-white text-[10px] font-semibold tabular-nums">
                          {buildArticleCarouselSlides(art).length} slide
                        </span>
                      </button>
                    </div>

                    <div className="p-4 space-y-2">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-[#7B7591] dark:text-[#A49EB5]">
                        <CategoryChip category={art.category} neutral={isSensitiveArticle(art)} />
                        <span className="tabular-nums">{art.readMinutes} mnt</span>
                      </div>

                      <button
                        type="button"
                        onClick={() => onSelectArticle(art)}
                        className="text-left block w-full cursor-pointer"
                      >
                        <h3 className="font-display text-lg font-semibold text-[#12101A] dark:text-[#F8F7FB] leading-snug group-hover:opacity-85 transition-opacity">
                          {art.title}
                        </h3>
                      </button>

                      <p className="text-xs text-[#56516B] dark:text-[#B4AEC4] leading-relaxed line-clamp-2">
                        {art.intinya[0]}
                      </p>
                    </div>
                  </div>

                  <div className="px-4 py-2.5 border-t border-[#12101A]/6 dark:border-white/[0.08] flex items-center justify-between text-xs text-[#7B7591] dark:text-[#9D96B2]">
                    <span className="truncate">
                      {art.sourceName} · {enhancement.curationLabel}
                    </span>
                    <button
                      type="button"
                      onClick={() => onToggleSave(art)}
                      aria-label={saved ? 'Hapus simpanan' : 'Simpan artikel'}
                      className={`p-2 rounded-full transition-colors cursor-pointer min-w-[40px] min-h-[40px] flex items-center justify-center shrink-0 ${
                        saved
                          ? 'text-[#6A4A00] dark:text-[#FFE27A] bg-[#FFF1BA] dark:bg-[#FFE27A]/18'
                          : 'hover:bg-[#12101A]/5 dark:hover:bg-white/10'
                      }`}
                    >
                      <Bookmark className={`w-4 h-4 ${saved ? 'fill-current' : ''}`} />
                    </button>
                  </div>
                </motion.div>
              );
            })}
          </div>
        )}
      </section>

      {/* Cross-Category Related News */}
      {crossCategoryRelated.length > 0 && (
        <section className="pt-4 border-t border-[#12101A]/8 dark:border-white/10 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-[19px] font-semibold text-[#12101A] dark:text-[#F8F7FB] flex items-center gap-2">
                <Compass className="w-5 h-5 text-[#C4CEFF]" />
                <span>
                  {activeCategory !== 'Semua'
                    ? `Berita Terkait Topik ${activeCategory}`
                    : 'Berita Terkait Pencarianmu'}
                </span>
              </h2>
              <p className="text-xs text-[#56516B] dark:text-[#A49EB5] mt-0.5">
                Bacaan dari topik yang saling nyambung supaya wawasanmu makin lengkap.
              </p>
            </div>
            <span className="text-xs tabular-nums font-semibold text-[#7B7591] dark:text-[#A49EB5]">
              {crossCategoryRelated.length} pilihan
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {crossCategoryRelated.map(({ article, relationLabel }) => (
              <motion.button
                key={`rel-${article.id}`}
                type="button"
                whileTap={{ scale: 0.98 }}
                onClick={() => onSelectArticle(article)}
                className="text-left paham-glass-row p-4 space-y-2 group cursor-pointer"
              >
                <div className="flex items-center justify-between gap-2 text-[11px] text-[#5B45C4] dark:text-[#C4CEFF] font-semibold">
                  <span className="truncate">{relationLabel}</span>
                  <ChevronRight className="w-3.5 h-3.5 shrink-0 opacity-70 group-hover:translate-x-0.5 transition-transform" />
                </div>
                <h3 className="font-display text-base font-semibold text-[#12101A] dark:text-[#F8F7FB] leading-snug line-clamp-2">
                  {article.title}
                </h3>
                <p className="text-xs text-[#56516B] dark:text-[#B4AEC4] leading-relaxed line-clamp-2">
                  {article.intinya[0]}
                </p>
                <div className="text-[11px] text-[#7B7591] dark:text-[#9D96B2] pt-1">
                  {article.sourceName} ·{' '}
                  <span className="tabular-nums">{article.readMinutes} mnt baca</span>
                </div>
              </motion.button>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
