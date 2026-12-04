/**
 * Shared Lucide icon allowlist & Indonesian semantic inference for poll option buttons.
 * Zero React/DOM imports so both server (AI draft + card backfill) and client can import directly.
 */

export const OPTION_ICON_NAMES = [
  'sun',
  'moon',
  'zap',
  'coffee',
  'utensils',
  'flame',
  'wallet',
  'piggy-bank',
  'credit-card',
  'smartphone',
  'shopping-bag',
  'tag',
  'sparkles',
  'smile',
  'clock',
  'heart',
  'shield',
  'home',
  'briefcase',
  'message-circle',
  'tv',
  'film',
  'music',
  'car',
  'recycle',
  'droplet',
  'package',
  'help-circle',
  'check-circle',
  'sliders',
  'pen-line',
  'split',
  'banknote',
  'gift',
  'cup-soda',
  'store',
  'users',
  'eye-off',
  'bell',
  'map-pin',
] as const;

export type OptionIconName = (typeof OPTION_ICON_NAMES)[number];

const VALID_ICON_SET = new Set<string>(OPTION_ICON_NAMES);

export function normalizeOptionIconName(raw: unknown): OptionIconName | undefined {
  if (typeof raw !== 'string') return undefined;
  const cleaned = raw.trim().toLowerCase().replace(/_/g, '-');
  if (VALID_ICON_SET.has(cleaned)) {
    return cleaned as OptionIconName;
  }
  return undefined;
}

const KEYWORD_RULES: Array<{ pattern: RegExp; icon: OptionIconName }> = [
  // Time / morning / night
  { pattern: /\b(pagi|besok|siang|subuh|terang)\b/i, icon: 'sun' },
  { pattern: /\b(malam|semalam|rendam|tidur|larut|begadang)\b/i, icon: 'moon' },
  { pattern: /\b(langsung|instan|cepat|kilat|sekarang|segera|sat-?set)\b/i, icon: 'zap' },
  { pattern: /\b(tunggu|nanti|jadwal|jam|lama|menit|hari|minggu|bulan|rutin)\b/i, icon: 'clock' },

  // Food & drink
  { pattern: /\b(kopi|espresso|latte|seduh|kafe|ngopi)\b/i, icon: 'coffee' },
  { pattern: /\b(es\b|minum|teh|boba|jus|beli jadi|gelas|botol)\b/i, icon: 'cup-soda' },
  { pattern: /\b(makan|nasi|bubur|aduk|martabak|tebal|tipis|kriuk|empuk|mie|soto|bakso|goreng|pedas|lauk|masak|dapur)\b/i, icon: 'utensils' },
  { pattern: /\b(panas|hangat|pedas|bakar|api|ramai|viral)\b/i, icon: 'flame' },

  // Money / finance / shopping / bills
  { pattern: /\b(gabung|kombinasi|campur|bagi rata|patungan|split)\b/i, icon: 'split' },
  { pattern: /\b(catat|tulis|manual|rekap|spreadsheet|excel|buku)\b/i, icon: 'pen-line' },
  { pattern: /\b(mutasi|hp|aplikasi|app|e-?wallet|qris|online|digital|transfer|chat|wa|whatsapp|pesan)\b/i, icon: 'smartphone' },
  { pattern: /\b(nggak usah|tidak usah|biarin|abaikan|santai|enjoy|tenang|bebas|terserah|relakan)\b/i, icon: 'smile' },
  { pattern: /\b(diskon|promo|potongan|murah|hemat|harga)\b/i, icon: 'tag' },
  { pattern: /\b(poin|hadiah|voucher|bonus|cashback|reward)\b/i, icon: 'gift' },
  { pattern: /\b(tunai|cash|uang|rupiah|bayar|gaji|bon|tagihan)\b/i, icon: 'banknote' },
  { pattern: /\b(kartu|kredit|debit|cicil|paylater)\b/i, icon: 'credit-card' },
  { pattern: /\b(nabung|tabung|investasi|dana darurat|simpan)\b/i, icon: 'piggy-bank' },
  { pattern: /\b(dompet|budget|anggaran|keuangan|jajan)\b/i, icon: 'wallet' },
  { pattern: /\b(belanja|beli|keranjang|toko|warung|minimarket|mall)\b/i, icon: 'shopping-bag' },

  // Household / soap / water / package / brand
  { pattern: /\b(air|kocok|sabun|cuci|tetes|habis|encer)\b/i, icon: 'droplet' },
  { pattern: /\b(refill|isi ulang|daur ulang|botol|plastik|hemat)\b/i, icon: 'recycle' },
  { pattern: /\b(paket|kirim|kurir|cod|ongkir|dus|stok|cadangan)\b/i, icon: 'package' },
  { pattern: /\b(merek|brand|setia|langganan|kualitas)\b/i, icon: 'sparkles' },

  // Work / home / social / commute / media
  { pattern: /\b(kantor|kerja|wfo|rapat|meeting|bos|rekan|karier)\b/i, icon: 'briefcase' },
  { pattern: /\b(rumah|wfh|keluarga|orang tua|kos|kamar)\b/i, icon: 'home' },
  { pattern: /\b(tanya|obrol|komentar|balas|bicara|jujur|komunikasi)\b/i, icon: 'message-circle' },
  { pattern: /\b(teman|bareng|ramai|grup|rombongan|keluarga|orang)\b/i, icon: 'users' },
  { pattern: /\b(mobil|motor|ojol|ojek|kereta|krl|mrt|macet|jalan|parkir|transport)\b/i, icon: 'car' },
  { pattern: /\b(film|bioskop|nonton|drakor|serial|tv|youtube)\b/i, icon: 'film' },
  { pattern: /\b(musik|lagu|podcast|dengar|earphone)\b/i, icon: 'music' },
  { pattern: /\b(aman|asuransi|proteksi|privasi|jaga|lindungi|hati-hati)\b/i, icon: 'shield' },
  { pattern: /\b(suka|cinta|sayang|nyaman|cocok|favorit)\b/i, icon: 'heart' },
  { pattern: /\b(sembunyi|diam|cuek|mute|matikan|skip|tidak cek|nggak cek)\b/i, icon: 'eye-off' },
  { pattern: /\b(notif|alarm|ingat|kabar|update)\b/i, icon: 'bell' },
  { pattern: /\b(tergantung|situasi|fleksibel|sesuaikan|kadang)\b/i, icon: 'sliders' },
  { pattern: /\b(setuju|iya|ya|wajib|pasti|tetap|lanjut)\b/i, icon: 'check-circle' },
  { pattern: /\b(ragu|bingung|tidak tahu|belum)\b/i, icon: 'help-circle' },
  { pattern: /\b(lokasi|dekat|kota|tempat|cabang)\b/i, icon: 'map-pin' },
];

const FALLBACK_BY_INDEX: OptionIconName[] = ['sparkles', 'zap', 'sliders', 'smile'];

/**
 * Deterministically picks a fitting Lucide icon name for an option label.
 * Uses `explicitIcon` if valid, otherwise matches Indonesian keywords with index-unique fallback.
 */
export function inferOptionIconName(
  label: string,
  explicitIcon?: string | null,
  optionIndex = 0,
  usedIcons?: Set<OptionIconName>
): OptionIconName {
  const validExplicit = normalizeOptionIconName(explicitIcon);
  if (validExplicit) return validExplicit;

  const text = String(label || '').trim();
  for (const rule of KEYWORD_RULES) {
    if (rule.pattern.test(text)) {
      if (!usedIcons || !usedIcons.has(rule.icon)) {
        return rule.icon;
      }
    }
  }

  for (let offset = 0; offset < FALLBACK_BY_INDEX.length; offset += 1) {
    const candidate = FALLBACK_BY_INDEX[(optionIndex + offset) % FALLBACK_BY_INDEX.length];
    if (!usedIcons || !usedIcons.has(candidate)) {
      return candidate;
    }
  }
  return FALLBACK_BY_INDEX[optionIndex % FALLBACK_BY_INDEX.length];
}
