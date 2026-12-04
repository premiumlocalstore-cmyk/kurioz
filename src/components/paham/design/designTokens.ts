import type { CoreCategory, CuratedArticle } from '../../../data/curatedArticles';

export type MascotPose =
  | 'greet'
  | 'wave'
  | 'read'
  | 'celebrate'
  | 'cheer'
  | 'think'
  | 'sleepy'
  | 'sorry'
  | 'sleep';

export const VALO_PRELOAD_ASSETS = [
  '/assets/mascot/valo-melambai.webp',
  '/assets/mascot/valo-bersorak.webp',
  '/assets/mascot/valo-berpikir.webp',
  '/assets/intro/demo-bubur-ayam.webp',
] as const;

export const MASCOT_ASSETS: Record<
  MascotPose,
  { src: string; darkSrc: string; alt: string; defaultCaption: string; surfaceClass: string }
> = {
  greet: {
    src: '/assets/mascot/valo-melambai.webp',
    darkSrc: '/assets/mascot/valo-melambai.webp',
    alt: 'Valo maskot burung hantu Kurioz melambai menyapa',
    defaultCaption: 'Hai, aku Valo! Di Kurioz kita berbagi pendapat santai soal hal sehari-hari.',
    surfaceClass: 'bg-transparent',
  },
  wave: {
    src: '/assets/mascot/valo-melambai.webp',
    darkSrc: '/assets/mascot/valo-melambai.webp',
    alt: 'Valo maskot Kurioz melambai ramah',
    defaultCaption: 'Hai, aku Valo! Yuk mulai opini ringan hari ini.',
    surfaceClass: 'bg-transparent',
  },
  read: {
    src: '/assets/mascot/mascot-read.png',
    darkSrc: '/assets/mascot/mascot-read.png',
    alt: 'Valo maskot Kurioz sedang membaca',
    defaultCaption: 'Pelan-pelan saja, baca intinya dulu.',
    surfaceClass: 'bg-transparent',
  },
  celebrate: {
    src: '/assets/mascot/valo-bersorak.webp',
    darkSrc: '/assets/mascot/valo-bersorak.webp',
    alt: 'Valo maskot Kurioz bersorak merayakan pencapaian',
    defaultCaption: 'Keren banget! Kebiasaan berbagi pendapatmu makin mantap.',
    surfaceClass: 'bg-transparent',
  },
  cheer: {
    src: '/assets/mascot/valo-bersorak.webp',
    darkSrc: '/assets/mascot/valo-bersorak.webp',
    alt: 'Valo maskot Kurioz bersorak gembira',
    defaultCaption: 'Mantap! Pilihanmu tercatat.',
    surfaceClass: 'bg-transparent',
  },
  think: {
    src: '/assets/mascot/valo-berpikir.webp',
    darkSrc: '/assets/mascot/valo-berpikir.webp',
    alt: 'Valo maskot Kurioz berpikir melihat hasil polling',
    defaultCaption: 'Menarik juga suara warga hari ini!',
    surfaceClass: 'bg-transparent',
  },
  sleepy: {
    src: '/assets/mascot/mascot-sleepy.png',
    darkSrc: '/assets/mascot/mascot-sleepy.png',
    alt: 'Valo maskot Kurioz mengantuk puas di titik akhir feed',
    defaultCaption: 'Kamu sudah menjawab semua pertanyaan hari ini. Waktunya rehat!',
    surfaceClass: 'bg-transparent',
  },
  sleep: {
    src: '/assets/mascot/mascot-sleepy.png',
    darkSrc: '/assets/mascot/mascot-sleepy.png',
    alt: 'Valo maskot Kurioz mengantuk puas di titik akhir feed',
    defaultCaption: 'Kamu sudah menjawab semua pertanyaan hari ini. Waktunya rehat!',
    surfaceClass: 'bg-transparent',
  },
  sorry: {
    src: '/assets/mascot/mascot-sorry.png',
    darkSrc: '/assets/mascot/mascot-sorry.png',
    alt: 'Valo maskot Kurioz pada tampilan kosong atau gangguan jaringan',
    defaultCaption: 'Maaf ya, belum ketemu yang kamu cari.',
    surfaceClass: 'bg-transparent',
  },
};

export interface CategoryVisualToken {
  chipBg: string;
  chipText: string;
  dotColor: string;
  storyRing: string;
  softPanelBg: string;
  pastelCardClass: string;
  pastelPillBg: string;
  circleIconBg: string;
  accentHex: string;
  iconKey:
    | 'teknologi'
    | 'keuangan'
    | 'kesehatan'
    | 'sains'
    | 'gayahidup'
    | 'olahraga'
    | 'hiburan'
    | 'parenting';
}

export const CATEGORY_THEME: Record<CoreCategory, CategoryVisualToken> = {
  Teknologi: {
    chipBg: 'bg-[#E3E9FF] dark:bg-[#BAC5FF]/15',
    chipText: 'text-[#283682] dark:text-[#C9D2FF]',
    dotColor: 'bg-[#6478FF] dark:bg-[#A6B4FF]',
    storyRing: 'from-[#A5B4FF] via-[#D8B8FF] to-[#F9C6EE]',
    softPanelBg: 'bg-[#EEF1FF] dark:bg-[#BAC5FF]/10',
    pastelCardClass: 'pastel-card-periwinkle',
    pastelPillBg: 'bg-[#5465D6]/85 text-white',
    circleIconBg: 'bg-[#C4CEFF] text-[#12101A]',
    accentHex: '#93A4FF',
    iconKey: 'teknologi',
  },
  Keuangan: {
    chipBg: 'bg-[#FFF1BA] dark:bg-[#FFE27A]/15',
    chipText: 'text-[#6A4A00] dark:text-[#FFE48A]',
    dotColor: 'bg-[#F5A81C] dark:bg-[#FFD95C]',
    storyRing: 'from-[#FFE47A] via-[#FFB94A] to-[#F9C6EE]',
    softPanelBg: 'bg-[#FFF8DF] dark:bg-[#FFE27A]/10',
    pastelCardClass: 'pastel-card-amber',
    pastelPillBg: 'bg-[#A66A00]/80 text-white',
    circleIconBg: 'bg-[#FFE382] text-[#12101A]',
    accentHex: '#FFD54F',
    iconKey: 'keuangan',
  },
  Kesehatan: {
    chipBg: 'bg-[#D6F7F0] dark:bg-[#9CECE0]/15',
    chipText: 'text-[#115950] dark:text-[#A4F0E5]',
    dotColor: 'bg-[#35BFB0] dark:bg-[#7DE8DC]',
    storyRing: 'from-[#A2EFE4] via-[#BAC5FF] to-[#F9C6EE]',
    softPanelBg: 'bg-[#E8FAF7] dark:bg-[#9CECE0]/10',
    pastelCardClass: 'pastel-card-mint',
    pastelPillBg: 'bg-[#1D7D74]/85 text-white',
    circleIconBg: 'bg-[#BCEFE4] text-[#12101A]',
    accentHex: '#7DE8DC',
    iconKey: 'kesehatan',
  },
  Sains: {
    chipBg: 'bg-[#EDE4FF] dark:bg-[#D3C1FF]/15',
    chipText: 'text-[#4B2F8F] dark:text-[#DECFFF]',
    dotColor: 'bg-[#8B68F5] dark:bg-[#C3AEFF]',
    storyRing: 'from-[#CBB7FF] via-[#F5A9E5] to-[#BAC5FF]',
    softPanelBg: 'bg-[#F4EEFF] dark:bg-[#D3C1FF]/10',
    pastelCardClass: 'pastel-card-lavender',
    pastelPillBg: 'bg-[#6948C7]/85 text-white',
    circleIconBg: 'bg-[#DACBFF] text-[#12101A]',
    accentHex: '#C5B0FF',
    iconKey: 'sains',
  },
  'Gaya Hidup': {
    chipBg: 'bg-[#FCE0F5] dark:bg-[#F9C6EE]/15',
    chipText: 'text-[#7C266D] dark:text-[#FBCFF2]',
    dotColor: 'bg-[#E66CD3] dark:bg-[#F7A8E8]',
    storyRing: 'from-[#F9C6EE] via-[#EFA0E6] to-[#FFE27A]',
    softPanelBg: 'bg-[#FDF0FA] dark:bg-[#F9C6EE]/10',
    pastelCardClass: 'pastel-card-pink',
    pastelPillBg: 'bg-[#B44A9F]/85 text-white',
    circleIconBg: 'bg-[#F9C6EE] text-[#12101A]',
    accentHex: '#F7A8E8',
    iconKey: 'gayahidup',
  },
};

export const ONBOARDING_TOPIC_VISUALS: Record<
  string,
  {
    bg: string;
    pastelCardClass: string;
    selectedRing: string;
    iconKey:
      | 'teknologi'
      | 'keuangan'
      | 'kesehatan'
      | 'sains'
      | 'gayahidup'
      | 'olahraga'
      | 'hiburan'
      | 'parenting';
  }
> = {
  teknologi: {
    bg: 'pastel-card-periwinkle',
    pastelCardClass: 'pastel-card-periwinkle',
    selectedRing: 'ring-white dark:ring-white',
    iconKey: 'teknologi',
  },
  keuangan: {
    bg: 'pastel-card-amber',
    pastelCardClass: 'pastel-card-amber',
    selectedRing: 'ring-white dark:ring-white',
    iconKey: 'keuangan',
  },
  kesehatan: {
    bg: 'pastel-card-mint',
    pastelCardClass: 'pastel-card-mint',
    selectedRing: 'ring-white dark:ring-white',
    iconKey: 'kesehatan',
  },
  olahraga: {
    bg: 'pastel-card-peach',
    pastelCardClass: 'pastel-card-peach',
    selectedRing: 'ring-white dark:ring-white',
    iconKey: 'olahraga',
  },
  hiburan: {
    bg: 'pastel-card-pink',
    pastelCardClass: 'pastel-card-pink',
    selectedRing: 'ring-white dark:ring-white',
    iconKey: 'hiburan',
  },
  sains: {
    bg: 'pastel-card-lavender',
    pastelCardClass: 'pastel-card-lavender',
    selectedRing: 'ring-white dark:ring-white',
    iconKey: 'sains',
  },
  parenting: {
    bg: 'pastel-card-peach',
    pastelCardClass: 'pastel-card-peach',
    selectedRing: 'ring-white dark:ring-white',
    iconKey: 'parenting',
  },
  'gaya-hidup': {
    bg: 'pastel-card-pink',
    pastelCardClass: 'pastel-card-pink',
    selectedRing: 'ring-white dark:ring-white',
    iconKey: 'gayahidup',
  },
};

/**
 * Sensitive News Tone Guard:
 * For disasters, bereavement, crime, or tragedy, strip all playful elements
 * and present a calm, neutral visual tone.
 */
const SENSITIVE_PATTERN =
  /\b(bencana|gempa|tsunami|banjir bandang|longsor|erupsi|kebakaran|duka|wafat|meninggal|tewas|korban jiwa|kriminal|pembunuhan|begal|narkoba|teror|kecelakaan maut|tragedi|perang|konflik bersenjata)\b/i;

export function isSensitiveArticle(article: Pick<CuratedArticle, 'title' | 'intinya' | 'tags' | 'isSensitive'>): boolean {
  if (typeof article.isSensitive === 'boolean') return article.isSensitive;
  const corpus = [article.title, ...(article.intinya || []), ...(article.tags || [])].join(' ');
  return SENSITIVE_PATTERN.test(corpus);
}

export interface AchievementItem {
  id: string;
  title: string;
  subtitle: string;
  iconKey: 'first_read' | 'streak_3' | 'streak_7' | 'quiz_master' | 'stories_60s' | 'curious_saver';
  tintBg: string;
  check: (ctx: {
    readCount: number;
    streak: number;
    quizCount: number;
    pollCount: number;
    savedCount: number;
    storiesCompleted: boolean;
  }) => { unlocked: boolean; progressLabel: string };
}

export const ACHIEVEMENTS: AchievementItem[] = [
  {
    id: 'first_read',
    title: 'Pembaca Perdana',
    subtitle: 'Selesaikan artikel pertamamu',
    iconKey: 'first_read',
    tintBg: 'bg-[#F9C6EE] text-[#12101A]',
    check: ({ readCount }) => ({
      unlocked: readCount >= 1,
      progressLabel: readCount >= 1 ? 'Tercapai' : `${readCount}/1 artikel`,
    }),
  },
  {
    id: 'streak_3',
    title: 'Rutin 3 Hari',
    subtitle: 'Jaga kebiasaan baca 3 hari',
    iconKey: 'streak_3',
    tintBg: 'bg-[#FFE382] text-[#12101A]',
    check: ({ streak }) => ({
      unlocked: streak >= 3,
      progressLabel: streak >= 3 ? 'Tercapai' : `${streak}/3 hari`,
    }),
  },
  {
    id: 'stories_60s',
    title: 'Kilat 60 Detik',
    subtitle: 'Simak Stories hari ini',
    iconKey: 'stories_60s',
    tintBg: 'bg-[#C4CEFF] text-[#12101A]',
    check: ({ storiesCompleted }) => ({
      unlocked: storiesCompleted,
      progressLabel: storiesCompleted ? 'Tercapai' : 'Belum hari ini',
    }),
  },
  {
    id: 'quiz_master',
    title: 'Jago Kurioz',
    subtitle: 'Ikut kuis atau polling',
    iconKey: 'quiz_master',
    tintBg: 'bg-[#BCEFE4] text-[#12101A]',
    check: ({ quizCount, pollCount }) => {
      const total = quizCount + pollCount;
      return {
        unlocked: total >= 2,
        progressLabel: total >= 2 ? 'Tercapai' : `${total}/2 interaksi`,
      };
    },
  },
  {
    id: 'curious_saver',
    title: 'Kolektor Inti',
    subtitle: 'Simpan 3 artikel penting',
    iconKey: 'curious_saver',
    tintBg: 'bg-[#FCD5B8] text-[#12101A]',
    check: ({ savedCount }) => ({
      unlocked: savedCount >= 3,
      progressLabel: savedCount >= 3 ? 'Tercapai' : `${savedCount}/3 simpanan`,
    }),
  },
  {
    id: 'streak_7',
    title: 'Pekan Konsisten',
    subtitle: 'Tembus 7 hari berturut-turut',
    iconKey: 'streak_7',
    tintBg: 'bg-[#DACBFF] text-[#12101A]',
    check: ({ streak }) => ({
      unlocked: streak >= 7,
      progressLabel: streak >= 7 ? 'Tercapai' : `${streak}/7 hari`,
    }),
  },
];
