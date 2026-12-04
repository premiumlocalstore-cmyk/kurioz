import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Flame,
  Lightbulb,
  Loader2,
  Plus,
  Search,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import type { PublicDebateFeedCard } from './DebatePollCard';
import {
  buildHomeCategoryChips,
  categoryToSlug,
  getCategoryShortLabel,
} from '../../lib/searchAndCategories';
import { DebateCategoryIcon } from '../../lib/topicIcons';

export interface CompactSearchResult {
  id: string;
  slug: string;
  title: string;
  category: string;
  coverImageUrl: string | null;
  totalVotes: number;
  userVoted: boolean;
  publishedAt: string;
  score: number;
}

interface ExploreSearchViewProps {
  cards: PublicDebateFeedCard[];
  categories: string[];
  votedPolls: Record<string, string>;
  buildAuthHeaders: () => Promise<Record<string, string>>;
  onOpenCardBySlug: (slug: string) => void;
  onSelectCategory: (category: string) => void;
  onOpenSuggestModal: (prefillQuestion?: string) => void;
}

const DEFAULT_TRENDING_KEYWORDS = ['kopi', 'gaji', 'kerja', 'belanja', 'martabak', 'uang'];

export function ExploreSearchView({
  cards,
  categories,
  votedPolls,
  buildAuthHeaders,
  onOpenCardBySlug,
  onSelectCategory,
  onOpenSuggestModal,
}: ExploreSearchViewProps) {
  const [query, setQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [focused, setFocused] = useState(false);
  const [loading, setLoading] = useState(false);
  const [results, setResults] = useState<CompactSearchResult[]>([]);
  const [recentSearches, setRecentSearches] = useState<string[]>([]);
  const [trendingTerms, setTrendingTerms] = useState<string[]>(DEFAULT_TRENDING_KEYWORDS);
  const [hasSearched, setHasSearched] = useState(false);

  const inputRef = useRef<HTMLInputElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  // Load initial recent searches & 6 trending keywords
  const loadSearchMetadata = useCallback(async () => {
    try {
      const headers = await buildAuthHeaders();
      const res = await fetch('/api/public/poll-cards/search?q=', { headers });
      if (!res.ok) return;
      const data = (await res.json()) as {
        recentSearches?: string[];
        trendingTerms?: string[];
      };
      if (Array.isArray(data.recentSearches)) setRecentSearches(data.recentSearches.slice(0, 5));
      if (Array.isArray(data.trendingTerms) && data.trendingTerms.length > 0) {
        setTrendingTerms(data.trendingTerms.slice(0, 6));
      }
    } catch {
      // keep defaults
    }
  }, [buildAuthHeaders]);

  useEffect(() => {
    void loadSearchMetadata();
  }, [loadSearchMetadata]);

  // 250ms debounce
  useEffect(() => {
    const trimmed = query.trim();
    if (!trimmed) {
      setDebouncedQuery('');
      setResults([]);
      setHasSearched(false);
      setLoading(false);
      return;
    }
    setLoading(true);
    const timer = window.setTimeout(() => {
      setDebouncedQuery(trimmed);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [query]);

  // Execute search
  useEffect(() => {
    if (!debouncedQuery) return;
    if (abortRef.current) abortRef.current.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    let cancelled = false;
    void (async () => {
      try {
        const headers = await buildAuthHeaders();
        const res = await fetch(
          `/api/public/poll-cards/search?q=${encodeURIComponent(debouncedQuery)}`,
          { headers, signal: controller.signal }
        );
        if (!res.ok || cancelled) return;
        const data = (await res.json()) as {
          results?: CompactSearchResult[];
          recentSearches?: string[];
          trendingTerms?: string[];
        };
        if (cancelled) return;
        setResults(Array.isArray(data.results) ? data.results : []);
        if (Array.isArray(data.recentSearches)) setRecentSearches(data.recentSearches.slice(0, 5));
        if (Array.isArray(data.trendingTerms) && data.trendingTerms.length > 0) {
          setTrendingTerms(data.trendingTerms.slice(0, 6));
        }
        setHasSearched(true);
      } catch (err) {
        if ((err as { name?: string })?.name !== 'AbortError' && !cancelled) {
          setResults([]);
          setHasSearched(true);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [buildAuthHeaders, debouncedQuery]);

  const categoryCards = useMemo(() => {
    const chips = buildHomeCategoryChips(categories).filter((c) => c.kind === 'category');
    const counts = new Map<string, number>();
    for (const c of cards) {
      const slug = categoryToSlug(c.category);
      counts.set(slug, (counts.get(slug) || 0) + 1);
    }
    return chips.map((chip) => ({
      ...chip,
      count: counts.get(chip.slug) || 0,
    }));
  }, [cards, categories]);

  const featuredCards = useMemo(() => {
    return [...cards]
      .sort((a, b) => (b.voteSummary.totalVotes || 0) - (a.voteSummary.totalVotes || 0))
      .slice(0, 6);
  }, [cards]);

  const applySuggestionKeyword = (term: string) => {
    setQuery(term);
    setFocused(true);
    inputRef.current?.focus();
  };

  const isSearching = query.trim().length > 0;

  return (
    <div className="space-y-4 pb-6">
      {/* Header + "Usulkan polling" button */}
      <div className="flex items-center justify-between gap-2 pt-0.5">
        <h1 className="font-display text-[28px] leading-[1.12] font-semibold tracking-[-0.02em] text-[#16131F] dark:text-white">
          Jelajah
        </h1>
        <button
          type="button"
          onClick={() => onOpenSuggestModal('')}
          className="kurioz-cta inline-flex items-center gap-1.5 px-3.5 min-h-[40px] rounded-full bg-[#6B4BF5] hover:bg-[#5B3CE0] text-white text-[13px] font-semibold shrink-0 cursor-pointer"
        >
          <Plus className="w-4 h-4 stroke-[2.5]" />
          <span>Usulkan polling</span>
        </button>
      </div>

      {/* 44px Search Bar */}
      <div className="relative">
        <Search
          className="w-4 h-4 text-[#6B6679] dark:text-[#A9A1BE] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
          aria-hidden="true"
        />
        <input
          ref={inputRef}
          type="search"
          value={query}
          onFocus={() => setFocused(true)}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Cari topik, mis. kopi, gaji, mudik"
          aria-label="Cari topik polling"
          className="w-full h-[44px] pl-10 pr-10 rounded-[14px] bg-white dark:bg-[#191324] border border-[#231535]/[0.12] dark:border-white/[0.12] text-[14.5px] text-[#16131F] dark:text-white placeholder:text-[#8A849A] focus:outline-none focus:ring-2 focus:ring-[#6B4BF5]"
        />
        {query && (
          <button
            type="button"
            onClick={() => {
              setQuery('');
              setDebouncedQuery('');
              setResults([]);
              setHasSearched(false);
              inputRef.current?.focus();
            }}
            aria-label="Hapus kata kunci"
            className="w-8 h-8 rounded-full flex items-center justify-center text-[#6B6679] dark:text-[#B4ADC9] hover:bg-[#231535]/6 dark:hover:bg-white/10 absolute right-1.5 top-1/2 -translate-y-1/2 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Focused & empty: Recent 5 searches + 6 trending keywords */}
      {!isSearching && focused && (
        <section className="rounded-[18px] bg-white dark:bg-[#191324] border border-[#231535]/[0.08] dark:border-white/10 p-4 space-y-4">
          {recentSearches.length > 0 && (
            <div className="space-y-2">
              <p className="text-[12.5px] font-semibold text-[#6B6679] dark:text-[#B4ADC9] flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5" />
                <span>Pencarian terakhir</span>
              </p>
              <div className="flex flex-wrap gap-2">
                {recentSearches.map((term) => (
                  <button
                    key={term}
                    type="button"
                    onClick={() => applySuggestionKeyword(term)}
                    className="px-3 py-1.5 rounded-full bg-[#F4F1FC] dark:bg-white/[0.08] text-[13px] font-semibold text-[#231535] dark:text-[#ECE8F8] hover:bg-[#EAE4FA] cursor-pointer"
                  >
                    {term}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="space-y-2">
            <p className="text-[12.5px] font-semibold text-[#6B6679] dark:text-[#B4ADC9] flex items-center gap-1.5">
              <Flame className="w-3.5 h-3.5 text-[#E85B3C]" />
              <span>Sedang sering dicari</span>
            </p>
            <div className="flex flex-wrap gap-2">
              {trendingTerms.slice(0, 6).map((term) => (
                <button
                  key={term}
                  type="button"
                  onClick={() => applySuggestionKeyword(term)}
                  className="px-3 py-1.5 rounded-full bg-white dark:bg-[#140F20] border border-[#231535]/[0.12] dark:border-white/[0.14] text-[13px] font-semibold text-[#16131F] dark:text-white hover:border-[#6B4BF5] cursor-pointer"
                >
                  {term}
                </button>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* Active Search Results */}
      {isSearching ? (
        <section className="space-y-2.5" aria-label="Hasil pencarian">
          {loading ? (
            <div className="py-10 flex items-center justify-center gap-2 text-[13.5px] text-[#6B6679] dark:text-[#B4ADC9]">
              <Loader2 className="w-4 h-4 animate-spin text-[#6B4BF5]" />
              <span>Mencari polling...</span>
            </div>
          ) : results.length > 0 ? (
            <>
              <p className="text-[12.5px] font-semibold text-[#6B6679] dark:text-[#B4ADC9] px-0.5">
                {results.length} polling ditemukan untuk &ldquo;{debouncedQuery}&rdquo;
              </p>
              <div className="space-y-2">
                {results.map((item) => {
                  const hasVoted = item.userVoted || Boolean(votedPolls[item.id]);
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => onOpenCardBySlug(item.slug)}
                      className="w-full text-left rounded-[16px] bg-white dark:bg-[#191324] border border-[#231535]/[0.08] dark:border-white/[0.10] p-2.5 flex items-center gap-3 hover:border-[#6B4BF5]/40 transition-colors cursor-pointer"
                    >
                      {item.coverImageUrl ? (
                        <img
                          src={item.coverImageUrl}
                          alt={item.title}
                          loading="lazy"
                          referrerPolicy="no-referrer"
                          className="w-[62px] h-[62px] rounded-[12px] object-cover shrink-0 bg-[#EAE6F7] dark:bg-[#241B38]"
                        />
                      ) : (
                        <div className="w-[62px] h-[62px] rounded-[12px] bg-[#EFEAFA] dark:bg-[#241B38] flex items-center justify-center shrink-0 text-[#6B4BF5]">
                          <DebateCategoryIcon category={item.category} className="w-5 h-5" />
                        </div>
                      )}

                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5 text-[11.5px] text-[#6B6679] dark:text-[#B4ADC9]">
                          <span className="font-semibold text-[#6B4BF5] dark:text-[#C5B3FF]">
                            {getCategoryShortLabel(item.category)}
                          </span>
                          {item.totalVotes >= 50 && (
                            <>
                              <span>·</span>
                              <span className="inline-flex items-center gap-1 tabular-nums">
                                <Users className="w-3 h-3" />
                                {item.totalVotes.toLocaleString('id-ID')} suara
                              </span>
                            </>
                          )}
                          {hasVoted && (
                            <>
                              <span>·</span>
                              <span className="inline-flex items-center gap-1 font-semibold text-[#0E8A6C] dark:text-emerald-300">
                                <CheckCircle2 className="w-3 h-3" />
                                Sudah kamu pilih
                              </span>
                            </>
                          )}
                        </div>
                        <p className="text-[14.5px] font-bold leading-snug text-[#16131F] dark:text-white line-clamp-2">
                          {item.title}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </>
          ) : hasSearched ? (
            <div className="rounded-[20px] bg-white dark:bg-[#191324] border border-[#231535]/[0.08] dark:border-white/10 p-6 text-center space-y-3">
              <div className="w-11 h-11 mx-auto rounded-full bg-[#EFEAFA] dark:bg-[#241B38] text-[#6B4BF5] dark:text-[#C5B3FF] flex items-center justify-center">
                <Lightbulb className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <p className="text-[15.5px] font-semibold text-[#16131F] dark:text-white">
                  Belum ada polling soal &lsquo;{debouncedQuery}&rsquo;.
                </p>
                <p className="text-[13px] text-[#6B6679] dark:text-[#B4ADC9]">
                  Punya ide polling seru soal topik ini? Usulkan biar dibahas warga Kurioz!
                </p>
              </div>
              <button
                type="button"
                onClick={() => onOpenSuggestModal(debouncedQuery)}
                className="kurioz-cta inline-flex items-center justify-center gap-1.5 px-5 min-h-[44px] rounded-full bg-[#6B4BF5] hover:bg-[#5B3CE0] text-white text-[14px] font-semibold cursor-pointer"
              >
                <Sparkles className="w-4 h-4" />
                <span>Usulkan topik ini</span>
              </button>
            </div>
          ) : null}
        </section>
      ) : (
        <>
          {/* Category Grid */}
          <section className="space-y-2.5" aria-label="Pilih kategori">
            <h2 className="font-display text-[17px] font-semibold text-[#16131F] dark:text-white">
              Kategori topik
            </h2>
            <div className="grid grid-cols-2 gap-2.5">
              {categoryCards.map((cat) => (
                <button
                  key={cat.slug}
                  type="button"
                  onClick={() => onSelectCategory(cat.fullCategory || cat.label)}
                  className="rounded-[16px] bg-white dark:bg-[#191324] border border-[#231535]/[0.08] dark:border-white/[0.10] px-3.5 py-3 flex items-center gap-2.5 text-left hover:border-[#6B4BF5]/45 transition-colors cursor-pointer"
                >
                  <span className="w-9 h-9 rounded-xl bg-[#F3EFFE] dark:bg-[#261D3D] text-[#6B4BF5] dark:text-[#C5B3FF] flex items-center justify-center shrink-0">
                    <DebateCategoryIcon
                      category={cat.fullCategory || cat.label}
                      className="w-4 h-4"
                    />
                  </span>
                  <div className="min-w-0">
                    <p className="text-[14px] font-semibold text-[#16131F] dark:text-white truncate">
                      {cat.label}
                    </p>
                    <p className="text-[11.5px] text-[#6B6679] dark:text-[#B4ADC9] tabular-nums">
                      {cat.count} polling
                    </p>
                  </div>
                </button>
              ))}
            </div>
          </section>

          {/* Quick Popular Polls */}
          {featuredCards.length > 0 && (
            <section className="space-y-2.5 pt-1" aria-label="Topik ramai dibahas">
              <h2 className="font-display text-[17px] font-semibold text-[#16131F] dark:text-white">
                Ramai dibahas
              </h2>
              <div className="space-y-2">
                {featuredCards.map((card) => {
                  const hasVoted = Boolean(card.voteSummary.userChoice || votedPolls[card.id]);
                  return (
                    <button
                      key={card.id}
                      type="button"
                      onClick={() => onOpenCardBySlug(card.slug)}
                      className="w-full text-left rounded-[16px] bg-white dark:bg-[#191324] border border-[#231535]/[0.08] dark:border-white/[0.10] p-2.5 flex items-center gap-3 hover:border-[#6B4BF5]/40 transition-colors cursor-pointer"
                    >
                      {card.coverImageUrl ? (
                        <img
                          src={card.coverImageUrl}
                          alt={card.title}
                          loading="lazy"
                          referrerPolicy="no-referrer"
                          className="w-[58px] h-[58px] rounded-[12px] object-cover shrink-0 bg-[#EAE6F7] dark:bg-[#241B38]"
                        />
                      ) : (
                        <div className="w-[58px] h-[58px] rounded-[12px] bg-[#EFEAFA] dark:bg-[#241B38] flex items-center justify-center shrink-0 text-[#6B4BF5]">
                          <DebateCategoryIcon category={card.category} className="w-5 h-5" />
                        </div>
                      )}
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="flex flex-wrap items-center gap-1.5 text-[11.5px] text-[#6B6679] dark:text-[#B4ADC9]">
                          <span className="font-semibold text-[#6B4BF5] dark:text-[#C5B3FF]">
                            {getCategoryShortLabel(card.category)}
                          </span>
                          {card.voteSummary.totalVotes >= 50 && (
                            <>
                              <span>·</span>
                              <span className="tabular-nums">
                                {card.voteSummary.totalVotes.toLocaleString('id-ID')} suara
                              </span>
                            </>
                          )}
                          {hasVoted && (
                            <>
                              <span>·</span>
                              <span className="font-semibold text-[#0E8A6C] dark:text-emerald-300">
                                Sudah kamu pilih
                              </span>
                            </>
                          )}
                        </div>
                        <p className="text-[14.5px] font-bold leading-snug text-[#16131F] dark:text-white line-clamp-2">
                          {card.title}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
}
