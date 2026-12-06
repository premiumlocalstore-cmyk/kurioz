import { DEFAULT_DEBATE_CATEGORIES, type FeedSourceType } from './pollDebateTypes.ts';

export type { FeedSourceType };

export interface HomeCategoryChip {
  id: string;
  slug: string;
  label: string;
  fullCategory: string | null;
  kind: 'untukmu' | 'populer' | 'category';
}

export const HOME_SPECIAL_CHIPS: HomeCategoryChip[] = [
  { id: 'untukmu', slug: 'untukmu', label: 'Untukmu', fullCategory: null, kind: 'untukmu' },
  { id: 'populer', slug: 'populer', label: 'Populer', fullCategory: null, kind: 'populer' },
];

const KNOWN_CATEGORY_META: Record<string, { slug: string; shortLabel: string }> = {
  Makanan: { slug: 'makanan', shortLabel: 'Makanan' },
  Kerja: { slug: 'kerja', shortLabel: 'Kerja' },
  Keuangan: { slug: 'keuangan', shortLabel: 'Keuangan' },
  Belanja: { slug: 'belanja', shortLabel: 'Belanja' },
  Mobilitas: { slug: 'mobilitas', shortLabel: 'Mobilitas' },
  Hiburan: { slug: 'hiburan', shortLabel: 'Hiburan' },
  Keluarga: { slug: 'keluarga', shortLabel: 'Keluarga' },
  Teknologi: { slug: 'teknologi', shortLabel: 'Teknologi' },
  'Gaya Hidup': { slug: 'gaya-hidup', shortLabel: 'Gaya Hidup' },
};

const LEGACY_LONG_TO_CANONICAL: Record<string, string> = {
  'makanan & kebiasaan': 'Makanan',
  'kota & kerja': 'Kerja',
  'uang & etika sosial': 'Keuangan',
  uang: 'Keuangan',
  'harga & belanja': 'Belanja',
  'keuangan & proteksi': 'Keuangan',
  'mobilitas & gaya hidup': 'Mobilitas',
  'budaya internet & hiburan': 'Hiburan',
  'pendidikan & keluarga': 'Keluarga',
  'teknologi & layanan': 'Teknologi',
  'nilai & brand': 'Gaya Hidup',
  brand: 'Gaya Hidup',
  'gaya-hidup': 'Gaya Hidup',
};

const PRIORITY_CATEGORY_ORDER = [
  'Makanan',
  'Kerja',
  'Keuangan',
  'Belanja',
  'Mobilitas',
  'Hiburan',
  'Keluarga',
  'Teknologi',
  'Gaya Hidup',
];

function canonicalizeShortCategory(raw: string): string {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return '';
  if (KNOWN_CATEGORY_META[trimmed]) return trimmed;
  const lower = trimmed.toLowerCase();
  if (LEGACY_LONG_TO_CANONICAL[lower]) return LEGACY_LONG_TO_CANONICAL[lower];
  for (const [key, meta] of Object.entries(KNOWN_CATEGORY_META)) {
    if (key.toLowerCase() === lower || meta.slug === lower) return key;
  }
  return trimmed;
}

export function slugifyCategory(input: string): string {
  return String(input || '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
}

export function categoryToSlug(category: string): string {
  const canonical = canonicalizeShortCategory(category);
  if (!canonical) return 'umum';
  if (KNOWN_CATEGORY_META[canonical]) return KNOWN_CATEGORY_META[canonical].slug;
  return slugifyCategory(canonical) || 'umum';
}

export function getCategoryShortLabel(category: string): string {
  const canonical = canonicalizeShortCategory(category);
  if (!canonical) return 'Umum';
  if (KNOWN_CATEGORY_META[canonical]) return KNOWN_CATEGORY_META[canonical].shortLabel;
  const firstPart = canonical.split('&')[0]?.trim() || canonical;
  return firstPart.length <= 16 ? firstPart : `${firstPart.slice(0, 15)}…`;
}

export function slugToCategory(slug: string, availableCategories?: string[]): string | null {
  const clean = slugifyCategory(slug);
  if (!clean) return null;
  if (clean === 'untukmu' || clean === 'populer') return null;

  for (const [canonical, meta] of Object.entries(KNOWN_CATEGORY_META)) {
    if (meta.slug === clean || slugifyCategory(canonical) === clean) {
      return canonical;
    }
  }
  for (const [legacy, canonical] of Object.entries(LEGACY_LONG_TO_CANONICAL)) {
    if (slugifyCategory(legacy) === clean) {
      return canonical;
    }
  }

  const candidates = availableCategories && availableCategories.length > 0
    ? availableCategories
    : [...DEFAULT_DEBATE_CATEGORIES];

  for (const cat of candidates) {
    const canon = canonicalizeShortCategory(cat);
    if (categoryToSlug(canon) === clean || slugifyCategory(canon) === clean) {
      return canon;
    }
  }
  return null;
}

export function buildHomeCategoryChips(availableCategories?: string[]): HomeCategoryChip[] {
  const presentSet = new Set(
    (availableCategories && availableCategories.length > 0
      ? availableCategories
      : [...DEFAULT_DEBATE_CATEGORIES]
    )
      .map((c) => canonicalizeShortCategory(c))
      .filter(Boolean)
  );

  const ordered: string[] = [];
  for (const cat of PRIORITY_CATEGORY_ORDER) {
    if (presentSet.has(cat)) {
      ordered.push(cat);
      presentSet.delete(cat);
    }
  }
  for (const remaining of presentSet) {
    ordered.push(remaining);
  }

  const categoryChips: HomeCategoryChip[] = ordered.map((fullCategory) => ({
    id: `cat:${categoryToSlug(fullCategory)}`,
    slug: categoryToSlug(fullCategory),
    label: getCategoryShortLabel(fullCategory),
    fullCategory,
    kind: 'category',
  }));

  return [...HOME_SPECIAL_CHIPS, ...categoryChips];
}

// Indonesian slang, colloquialisms & synonym groups for tolerant search
export const INDONESIAN_SYNONYM_GROUPS: string[][] = [
  ['kopi', 'ngopi', 'coffee', 'kafe', 'cafe', 'es kopi', 'americano', 'latte', 'kopsu', 'kopi susu', 'cold brew'],
  ['gaji', 'gajian', 'upah', 'penghasilan', 'slip gaji', 'thr', 'bonus', 'umr', 'income'],
  ['uang', 'duit', 'duid', 'cuan', 'dompet', 'tabungan', 'nabung', 'saldo', 'jajan', 'patungan', 'split bill', 'bon'],
  ['kerja', 'kerjaan', 'kantor', 'kantoran', 'lembur', 'wfh', 'wfo', 'hybrid', 'bos', 'atasan', 'rapat', 'meeting', 'rekan kerja', 'resign', 'karir', 'karier'],
  ['makan', 'makanan', 'kuliner', 'jajan', 'jajanan', 'warteg', 'warung', 'resto', 'restoran', 'martabak', 'bubur', 'mie', 'mi', 'bakso', 'nasi', 'sarapan', 'cemilan', 'camilan', 'pedas', 'sambal'],
  ['mudik', 'pulang kampung', 'lebaran', 'liburan', 'libur', 'cuti', 'staycation', 'jalan-jalan', 'traveling', 'wisata', 'vila', 'villa'],
  ['belanja', 'diskon', 'promo', 'ongkir', 'checkout', 'keranjang', 'poin', 'cashback', 'voucher', 'marketplace', 'online shop', 'olshop', 'murah', 'mahal', 'harga'],
  ['utang', 'hutang', 'cicilan', 'kredit', 'paylater', 'pinjol', 'kartu kredit', 'pinjam', 'pinjem'],
  ['kos', 'kost', 'kontrakan', 'rumah', 'kpr', 'apartemen', 'sewa', 'tinggal'],
  ['ojol', 'ojek', 'macet', 'krl', 'mrt', 'tj', 'transjakarta', 'commute', 'kendaraan', 'motor', 'mobil', 'parkir', 'bensin', 'transportasi'],
  ['nikah', 'menikah', 'pacaran', 'keluarga', 'ortu', 'orang tua', 'anak', 'sekolah', 'kuliah', 'kampus', 'pendidikan', 'mertua'],
  ['medsos', 'sosmed', 'viral', 'tiktok', 'ig', 'instagram', 'wa', 'whatsapp', 'chat', 'dm', 'story', 'nonton', 'film', 'musik', 'konser', 'game', 'hiburan'],
  ['ai', 'hp', 'hape', 'gadget', 'laptop', 'aplikasi', 'app', 'langganan', 'subscribe', 'streaming', 'netflix', 'spotify', 'teknologi', 'internet', 'wifi'],
  ['sabun', 'cuci', 'piring', 'bersih', 'beres', 'rumah tangga', 'kebiasaan', 'tidur', 'begadang', 'olahraga', 'gym', 'lari', 'sehat'],
  ['brand', 'merek', 'lokal', 'impor', 'branded', 'kw', 'ori', 'original', 'kualitas'],
];

const SYNONYM_LOOKUP = new Map<string, Set<string>>();
for (const group of INDONESIAN_SYNONYM_GROUPS) {
  const normalizedGroup = group.map((g) => g.toLowerCase().trim());
  for (const term of normalizedGroup) {
    const existing = SYNONYM_LOOKUP.get(term) ?? new Set<string>();
    for (const peer of normalizedGroup) {
      existing.add(peer);
    }
    SYNONYM_LOOKUP.set(term, existing);
  }
}

const STOPWORDS = new Set([
  'yang', 'dan', 'atau', 'di', 'ke', 'dari', 'untuk', 'buat', 'pada', 'dengan', 'tanpa',
  'ini', 'itu', 'jadi', 'kalau', 'kalo', 'biar', 'agar', 'karena', 'karna', 'tapi', 'tetapi',
  'sama', 'lebih', 'paling', 'saja', 'aja', 'dong', 'nih', 'sih', 'kok', 'kan', 'yuk',
  'kamu', 'kita', 'mereka', 'anda', 'aku', 'saya', 'gue', 'gua', 'elo', 'lo', 'lu',
  'tim', 'pilih', 'pilihan', 'mana', 'gimana', 'bagaimana', 'kenapa', 'mengapa', 'kapan',
  'apakah', 'apa', 'siapa', 'berapa', 'bisa', 'harus', 'perlu', 'mau', 'sudah', 'udah',
  'belum', 'lagi', 'masih', 'pas', 'saat', 'waktu', 'tiap', 'setiap', 'semua', 'banyak',
  'tidak', 'nggak', 'enggak', 'gak', 'ga', 'tak', 'bukan', 'ya', 'iya', 'ada', 'punya',
]);

export function normalizeSearchText(input: string): string {
  return String(input || '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function tokenizeSearchText(input: string): string[] {
  const norm = normalizeSearchText(input);
  if (!norm) return [];
  return norm.split(' ').filter((w) => w.length >= 2);
}

export function damerauLevenshtein(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;
  if (Math.abs(m - n) > 3) return Math.abs(m - n);

  const dp: number[][] = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;

  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(
        dp[i - 1][j] + 1,
        dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + cost
      );
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        dp[i][j] = Math.min(dp[i][j], dp[i - 2][j - 2] + 1);
      }
    }
  }
  return dp[m][n];
}

function isFuzzyWordMatch(queryWord: string, targetWord: string): { matched: boolean; quality: number } {
  if (!queryWord || !targetWord) return { matched: false, quality: 0 };
  if (targetWord === queryWord) return { matched: true, quality: 1.0 };
  if (targetWord.startsWith(queryWord) && queryWord.length >= 3) return { matched: true, quality: 0.9 };
  if (targetWord.includes(queryWord) && queryWord.length >= 4) return { matched: true, quality: 0.8 };
  if (queryWord.startsWith(targetWord) && targetWord.length >= 4) return { matched: true, quality: 0.78 };

  const maxDist = queryWord.length >= 7 ? 2 : queryWord.length >= 4 ? 1 : 0;
  if (maxDist === 0) return { matched: false, quality: 0 };
  if (Math.abs(queryWord.length - targetWord.length) > maxDist) return { matched: false, quality: 0 };

  const dist = damerauLevenshtein(queryWord, targetWord);
  if (dist <= maxDist) {
    return { matched: true, quality: dist === 1 ? 0.72 : 0.6 };
  }
  return { matched: false, quality: 0 };
}

export function expandQueryTerms(rawQuery: string): {
  rawNormalized: string;
  coreTerms: string[];
  synonymGroupsByTerm: Map<string, string[]>;
} {
  const rawNormalized = normalizeSearchText(rawQuery);
  const rawTokens = rawNormalized ? rawNormalized.split(' ').filter(Boolean) : [];
  const coreTerms = rawTokens.filter((t) => t.length >= 2 && !STOPWORDS.has(t));
  const activeTerms = coreTerms.length > 0 ? coreTerms : rawTokens;

  const synonymGroupsByTerm = new Map<string, string[]>();
  for (const term of activeTerms) {
    const synonyms = new Set<string>([term]);
    const direct = SYNONYM_LOOKUP.get(term);
    if (direct) {
      for (const s of direct) synonyms.add(s);
    } else if (term.length >= 4) {
      // Allow typo-tolerant lookup into the synonym table too (e.g., "ngopii" -> "ngopi" -> "kopi")
      for (const [key, peers] of SYNONYM_LOOKUP.entries()) {
        if (key.includes(' ')) continue;
        if (Math.abs(key.length - term.length) <= 1 && damerauLevenshtein(term, key) <= 1) {
          for (const p of peers) synonyms.add(p);
          break;
        }
      }
    }
    synonymGroupsByTerm.set(term, Array.from(synonyms));
  }

  // Also check whole phrase synonyms (e.g., "es kopi", "split bill", "pulang kampung")
  if (rawNormalized && SYNONYM_LOOKUP.has(rawNormalized)) {
    const phrasePeers = Array.from(SYNONYM_LOOKUP.get(rawNormalized)!);
    synonymGroupsByTerm.set(rawNormalized, phrasePeers);
  }

  return { rawNormalized, coreTerms: activeTerms, synonymGroupsByTerm };
}

export interface SearchableCardInput {
  title: string;
  question?: string;
  category: string;
  options: Array<{ label: string }>;
  tags?: string[];
  context?: string;
  narrative?: string;
}

export function scoreCardSearchMatch(card: SearchableCardInput, rawQuery: string): number {
  const { rawNormalized, coreTerms, synonymGroupsByTerm } = expandQueryTerms(rawQuery);
  if (!rawNormalized || coreTerms.length === 0) return 0;

  const titleNorm = normalizeSearchText(`${card.title} ${card.question || ''}`);
  const optionsNorm = normalizeSearchText((card.options || []).map((o) => o.label).join(' '));
  const tagsNorm = normalizeSearchText((card.tags || []).join(' '));
  const categoryNorm = normalizeSearchText(`${card.category} ${getCategoryShortLabel(card.category)}`);
  const bodyNorm = normalizeSearchText(`${card.context || ''} ${card.narrative || ''}`);

  const fields = [
    { text: titleNorm, tokens: titleNorm ? titleNorm.split(' ') : [], weight: 10 },
    { text: optionsNorm, tokens: optionsNorm ? optionsNorm.split(' ') : [], weight: 7.5 },
    { text: tagsNorm, tokens: tagsNorm ? tagsNorm.split(' ') : [], weight: 7.0 },
    { text: categoryNorm, tokens: categoryNorm ? categoryNorm.split(' ') : [], weight: 6.0 },
    { text: bodyNorm, tokens: bodyNorm ? bodyNorm.split(' ') : [], weight: 2.5 },
  ];

  let totalScore = 0;

  // Exact full phrase boost
  if (titleNorm.includes(rawNormalized)) totalScore += 18;
  else if (optionsNorm.includes(rawNormalized)) totalScore += 12;
  else if (tagsNorm.includes(rawNormalized)) totalScore += 11;
  else if (categoryNorm.includes(rawNormalized)) totalScore += 9;

  let matchedTermCount = 0;

  for (const term of coreTerms) {
    const variants = synonymGroupsByTerm.get(term) ?? [term];
    let bestTermScore = 0;

    for (const variant of variants) {
      const isDirectVariant = variant === term;
      const variantMultiplier = isDirectVariant ? 1.0 : 0.78;
      const isPhraseVariant = variant.includes(' ');

      for (const field of fields) {
        if (!field.text) continue;
        if (isPhraseVariant) {
          if (field.text.includes(variant)) {
            bestTermScore = Math.max(bestTermScore, field.weight * 0.95 * variantMultiplier);
          }
          continue;
        }

        for (const token of field.tokens) {
          const { matched, quality } = isFuzzyWordMatch(variant, token);
          if (matched) {
            bestTermScore = Math.max(bestTermScore, field.weight * quality * variantMultiplier);
            if (quality === 1.0) break;
          }
        }
      }
    }

    if (bestTermScore > 0) {
      matchedTermCount += 1;
      totalScore += bestTermScore;
    }
  }

  // Require at least half of core terms (rounded up) to match for multi-word queries
  const requiredMatches = coreTerms.length <= 2 ? coreTerms.length : Math.ceil(coreTerms.length * 0.6);
  if (matchedTermCount < requiredMatches) {
    return 0;
  }

  // Bonus when all query terms matched
  if (matchedTermCount === coreTerms.length && coreTerms.length > 1) {
    totalScore += 6;
  }

  return Math.round(totalScore * 100) / 100;
}

export function autoGenerateCardTags(card: SearchableCardInput): string[] {
  const existing = (card.tags || [])
    .map((t) => normalizeSearchText(t))
    .filter((t) => t.length >= 2 && t.length <= 32);

  const tagSet = new Set<string>(existing);

  // Add category short label + slug
  const shortCat = normalizeSearchText(getCategoryShortLabel(card.category));
  if (shortCat) tagSet.add(shortCat);
  for (const word of tokenizeSearchText(card.category)) {
    if (!STOPWORDS.has(word) && word.length >= 3) {
      tagSet.add(word);
    }
  }

  // Extract meaningful words from title, question, and option labels
  const primaryText = `${card.title} ${card.question || ''} ${(card.options || []).map((o) => o.label).join(' ')}`;
  const tokens = tokenizeSearchText(primaryText);
  const normalizedPrimary = normalizeSearchText(primaryText);

  for (const token of tokens) {
    if (STOPWORDS.has(token) || token.length < 3 || /^\d+$/.test(token)) continue;
    tagSet.add(token);

    // Attach top canonical synonym roots so legacy cards match slang immediately
    const peers = SYNONYM_LOOKUP.get(token);
    if (peers) {
      let added = 0;
      for (const peer of peers) {
        if (peer !== token && !peer.includes(' ') && added < 3) {
          tagSet.add(peer);
          added += 1;
        }
      }
    }
  }

  // Also check multi-word synonym phrases present in the card text
  for (const [phrase, peers] of SYNONYM_LOOKUP.entries()) {
    if (phrase.includes(' ') && normalizedPrimary.includes(phrase)) {
      tagSet.add(phrase);
      let added = 0;
      for (const peer of peers) {
        if (!peer.includes(' ') && added < 2) {
          tagSet.add(peer);
          added += 1;
        }
      }
    }
  }

  return Array.from(tagSet).slice(0, 14);
}

export function computeTextSimilarity(a: string, b: string): number {
  const tokensA = new Set(tokenizeSearchText(a).filter((w) => !STOPWORDS.has(w)));
  const tokensB = new Set(tokenizeSearchText(b).filter((w) => !STOPWORDS.has(w)));
  if (tokensA.size === 0 || tokensB.size === 0) return 0;

  let intersection = 0;
  for (const t of tokensA) {
    if (tokensB.has(t)) {
      intersection += 1;
      continue;
    }
    for (const u of tokensB) {
      if (isFuzzyWordMatch(t, u).matched) {
        intersection += 0.85;
        break;
      }
    }
  }
  const union = tokensA.size + tokensB.size - intersection;
  return union > 0 ? intersection / union : 0;
}
