import type { DebateCategory } from './pollDebateTypes.ts';

export type WargaCardId =
  | 'makanan'
  | 'kerja'
  | 'uang'
  | 'belanja'
  | 'keuangan'
  | 'mobilitas'
  | 'hiburan'
  | 'keluarga'
  | 'teknologi'
  | 'brand'
  | 'valo'
  | 'si-peta';

export type WargaCardTier = 'locked' | 'regular' | 'gold';

export interface WargaCardDefinition {
  id: WargaCardId;
  order: number;
  name: string;
  /** Official Kurioz category name, or 'Spesial' for special cards */
  categoryLabel: DebateCategory | 'Spesial';
  /** Null for special cards */
  category: DebateCategory | null;
  kind: 'category' | 'special';
  /** Solid saturated background color for regular card */
  bgColor: string;
  /** Gold background color when upgraded to Emas (10 qualifying polls) */
  goldBgColor: string;
  /** Short Indonesian description of visual character for Admin & accessibility */
  visualConcept: string;
  /** English character description fed into the shared Gemini style guide for Admin regeneration */
  aiSubjectPrompt: string;
  /** Base public URL for the transparent 768x768 WebP illustration */
  assetUrl: string;
}

export const REGULAR_CARD_THRESHOLD = 3;
export const GOLD_CARD_THRESHOLD = 10;
export const SI_PETA_CATEGORY_THRESHOLD = 5;
export const QUALIFYING_MIN_DWELL_MS = 8_000;

export const WARGA_GOLD_BG = '#F5C43D';

export const WARGA_KURIOZ_STYLE_GUIDE = [
  'Single flat 2D cartoon mascot character centered on a pure solid bright chroma-green (#00FF00) background with generous empty margin around all sides.',
  'Style: vinyl-toy poster character illustration in bold 2D flat vector cartoon style.',
  'Uniform thick solid black outlines (equivalent to 6px stroke on a 512px canvas) with smooth rounded joins and caps.',
  'Pure flat solid block colors only: NO gradients, NO 3D shading, NO airbrush, NO glossy highlights, NO textures, NO noise.',
  'Large expressive white cartoon eyes with bold black outlines and pupils, simple playful arms, stubby cartoon legs wearing chunky simple sneakers, and a flat solid black horizontal oval ground shadow directly beneath the shoes.',
  'NO text, NO letters, NO numbers, NO watermarks, NO card border, NO background scenery or props floating separately.',
].join(' ');

export const WARGA_KURIOZ_CARDS: readonly WargaCardDefinition[] = [
  {
    id: 'makanan',
    order: 1,
    name: 'Si Martabak',
    categoryLabel: 'Makanan',
    category: 'Makanan',
    kind: 'category',
    bgColor: '#FFD23F',
    goldBgColor: WARGA_GOLD_BG,
    visualConcept: 'Potongan martabak manis berkaki dengan topping cokelat keju meleleh',
    aiSubjectPrompt:
      'A chunky folded Indonesian martabak manis pancake slice mascot with golden toasted crust, thick melting dark chocolate and cheddar cheese drips oozing over the top edge, big joyful cartoon eyes, cheerful open smile, playful bent arms, and chunky sneakers',
    assetUrl: '/warga-kurioz/makanan.webp',
  },
  {
    id: 'kerja',
    order: 2,
    name: 'Si Laptop Lembur',
    categoryLabel: 'Kerja',
    category: 'Kerja',
    kind: 'category',
    bgColor: '#1FA2FF',
    goldBgColor: WARGA_GOLD_BG,
    visualConcept: 'Laptop bermata sayu memegang cangkir kopi hangat',
    aiSubjectPrompt:
      'A sleek open flat-2D silver laptop mascot with sleepy half-lidded tired cartoon eyes on the screen, holding a warm steaming ceramic coffee mug in one hand, stubby legs with chunky sneakers',
    assetUrl: '/warga-kurioz/kerja.webp',
  },
  {
    id: 'uang',
    order: 3,
    name: 'Si Celengan',
    categoryLabel: 'Uang',
    category: 'Uang',
    kind: 'category',
    bgColor: '#3FD0A8',
    goldBgColor: WARGA_GOLD_BG,
    visualConcept: 'Celengan ayam tanah liat khas Indonesia dengan koin di atas',
    aiSubjectPrompt:
      'A traditional Indonesian terracotta rooster piggy bank (celengan ayam) mascot in warm clay orange with red comb, coin slot on top holding a shiny flat gold coin, joyful cartoon eyes, chunky sneakers',
    assetUrl: '/warga-kurioz/uang.webp',
  },
  {
    id: 'belanja',
    order: 4,
    name: 'Si Kantong',
    categoryLabel: 'Belanja',
    category: 'Belanja',
    kind: 'category',
    bgColor: '#8B6CFF',
    goldBgColor: WARGA_GOLD_BG,
    visualConcept: 'Kantong belanja penuh dengan senyum lebar ceria',
    aiSubjectPrompt:
      'A plump coral-orange paper shopping bag mascot overflowing with colorful wrapped packages poking out the top, thick rope handles, big joyful cartoon eyes and wide cheerful grin, playful waving arms and chunky sneakers',
    assetUrl: '/warga-kurioz/belanja.webp',
  },
  {
    id: 'keuangan',
    order: 5,
    name: 'Si Kalkulator',
    categoryLabel: 'Keuangan',
    category: 'Keuangan',
    kind: 'category',
    bgColor: '#FFFFFF',
    goldBgColor: WARGA_GOLD_BG,
    visualConcept: 'Kalkulator berkacamata bulat dengan tombol warna-warni',
    aiSubjectPrompt:
      'A smart upright pocket calculator mascot in cool teal-slate with round thick-rimmed black glasses over big alert cartoon eyes, mint LCD display, neat grid of flat colorful buttons, confident smile, chunky sneakers',
    assetUrl: '/warga-kurioz/keuangan.webp',
  },
  {
    id: 'mobilitas',
    order: 6,
    name: 'Si Helm',
    categoryLabel: 'Mobilitas',
    category: 'Mobilitas',
    kind: 'category',
    bgColor: '#8B6CFF',
    goldBgColor: WARGA_GOLD_BG,
    visualConcept: 'Helm motor berkaki dengan kaca visor terbuka',
    aiSubjectPrompt:
      'A sporty round motorcycle helmet mascot in bright tangerine with a flipped-up clear sky-blue visor, bold white racing stripe, cheerful adventurous cartoon eyes peeking from inside the opening, running legs in chunky sneakers',
    assetUrl: '/warga-kurioz/mobilitas.webp',
  },
  {
    id: 'hiburan',
    order: 7,
    name: 'Si Popcorn',
    categoryLabel: 'Hiburan',
    category: 'Hiburan',
    kind: 'category',
    bgColor: '#FFD23F',
    goldBgColor: WARGA_GOLD_BG,
    visualConcept: 'Ember popcorn bergaris merah putih memegang tiket bioskop',
    aiSubjectPrompt:
      'A classic red-and-white striped cinema popcorn bucket mascot overflowing with fluffy cream popcorn puffs on top, holding a bright blue cinema ticket stub in one cartoon hand, excited smiling face, chunky sneakers',
    assetUrl: '/warga-kurioz/hiburan.webp',
  },
  {
    id: 'keluarga',
    order: 8,
    name: 'Si Rantang',
    categoryLabel: 'Keluarga',
    category: 'Keluarga',
    kind: 'category',
    bgColor: '#1FA2FF',
    goldBgColor: WARGA_GOLD_BG,
    visualConcept: 'Rantang susun tiga warna-warni dengan pegangan lengkung',
    aiSubjectPrompt:
      'A charming Indonesian three-tier stacked enamel tiffin lunchbox (rantang susun tiga) mascot with warm coral, butter yellow, and mint tiers held by a black metal side frame and top handle, warm friendly cartoon eyes and cozy smile, chunky sneakers',
    assetUrl: '/warga-kurioz/keluarga.webp',
  },
  {
    id: 'teknologi',
    order: 9,
    name: 'Si Charger',
    categoryLabel: 'Teknologi',
    category: 'Teknologi',
    kind: 'category',
    bgColor: '#BDBDBD',
    goldBgColor: WARGA_GOLD_BG,
    visualConcept: 'Kepala charger listrik ceria dengan kabel melingkar sebagai ekor',
    aiSubjectPrompt:
      'A cute white rounded square USB power adapter wall charger mascot with two metallic prongs on top, a bright electric-yellow lightning emblem, a curving USB cord wagging playfully behind like a tail, big cheerful eyes, chunky sneakers',
    assetUrl: '/warga-kurioz/teknologi.webp',
  },
  {
    id: 'brand',
    order: 10,
    name: 'Si Label Diskon',
    categoryLabel: 'Brand',
    category: 'Brand',
    kind: 'category',
    bgColor: '#FF4D4D',
    goldBgColor: WARGA_GOLD_BG,
    visualConcept: 'Label harga diskon dengan tali melambai penuh semangat',
    aiSubjectPrompt:
      'A bold bright-yellow retail price hang-tag mascot with a circular top hole and playful looping string waving like an antenna, thick black outlines, cheeky smiling cartoon face, energetic waving hand, chunky sneakers',
    assetUrl: '/warga-kurioz/brand.webp',
  },
  {
    id: 'valo',
    order: 11,
    name: 'Valo',
    categoryLabel: 'Spesial',
    category: null,
    kind: 'special',
    bgColor: '#FFFFFF',
    goldBgColor: WARGA_GOLD_BG,
    visualConcept: 'Valo versi 2D datar, didapat setelah vote pertama',
    aiSubjectPrompt:
      'A flat 2D cartoon vector mascot of Valo the cute round lavender purple owl with dark plum ear tufts, a bright yellow eyebrow accent over one big expressive owl eye, small orange diamond beak, lilac scalloped feather belly, waving wing, and chunky sneakers',
    assetUrl: '/warga-kurioz/valo.webp',
  },
  {
    id: 'si-peta',
    order: 12,
    name: 'Si Peta',
    categoryLabel: 'Spesial',
    category: null,
    kind: 'special',
    bgColor: '#3FD0A8',
    goldBgColor: WARGA_GOLD_BG,
    visualConcept: 'Peta lipat berkaki, didapat setelah punya kartu dari 5 kategori berbeda',
    aiSubjectPrompt:
      'A three-panel accordion-folded paper explorer map mascot in warm cream with flat blue river line, green park blocks, red dashed route, and a bright red location pin sticking proudly out the top fold, big curious cartoon eyes, cheerful grin, marching legs with chunky sneakers',
    assetUrl: '/warga-kurioz/si-peta.webp',
  },
];

export const WARGA_CARD_BY_ID: Record<WargaCardId, WargaCardDefinition> = WARGA_KURIOZ_CARDS.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<WargaCardId, WargaCardDefinition>
);

export const WARGA_CARD_BY_CATEGORY: Partial<Record<DebateCategory, WargaCardDefinition>> =
  WARGA_KURIOZ_CARDS.reduce(
    (acc, item) => {
      if (item.category) {
        acc[item.category] = item;
      }
      return acc;
    },
    {} as Partial<Record<DebateCategory, WargaCardDefinition>>
  );

export function isValidWargaCardId(value: unknown): value is WargaCardId {
  return typeof value === 'string' && value in WARGA_CARD_BY_ID;
}

export function getWargaCardForCategory(
  category: string | null | undefined
): WargaCardDefinition | null {
  if (!category) return null;
  const key = category.trim() as DebateCategory;
  return WARGA_CARD_BY_CATEGORY[key] ?? null;
}

export function getLockedRequirementCopy(
  card: WargaCardDefinition,
  qualifyingCount: number,
  unlockedCategoryCount: number
): string {
  if (card.id === 'valo') {
    return 'Jawab 1 polling pertama';
  }
  if (card.id === 'si-peta') {
    const shown = Math.min(SI_PETA_CATEGORY_THRESHOLD, Math.max(0, unlockedCategoryCount));
    return `${shown} dari ${SI_PETA_CATEGORY_THRESHOLD} kategori`;
  }
  const shown = Math.min(REGULAR_CARD_THRESHOLD, Math.max(0, qualifyingCount));
  return `${shown} dari ${REGULAR_CARD_THRESHOLD} polling ${card.categoryLabel}`;
}
