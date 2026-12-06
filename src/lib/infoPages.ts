export type InfoPageId =
  | 'tentang'
  | 'cara-kerja'
  | 'untuk-brand'
  | 'pedoman-komunitas'
  | 'transparansi'
  | 'privasi'
  | 'ketentuan'
  | 'bantuan';

export interface InfoPageMeta {
  id: InfoPageId;
  path: `/${InfoPageId}`;
  label: string;
  title: string;
  description: string;
  lastModified: string;
}

export const DEFAULT_COMPANY_LEGAL_NAME = 'PT Digitalisasi Bisnis Indonesia';
export const DEFAULT_BRAND_CONTACT_EMAIL = 'brand@kurioz.id';

export const KURIOZ_POSITIONING_SENTENCE =
  'Kurioz adalah tempat berbagi pendapat soal hal sehari-hari dan melihat pilihan orang lain, tanpa perlu daftar.';

export const POINTS_RULE_MANDATORY_SENTENCE =
  'Poin tidak bernilai uang dan tidak bisa ditukar uang, pulsa, voucher, atau hadiah fisik.';

/**
 * Urutan tetap tautan footer Kurioz.
 * Hanya memuat halaman yang benar-benar ada isinya.
 */
export const INFO_FOOTER_LINKS: readonly InfoPageMeta[] = [
  {
    id: 'tentang',
    path: '/tentang',
    label: 'Tentang',
    title: 'Tentang | Kurioz',
    description:
      'Kurioz adalah tempat berbagi pendapat soal hal sehari-hari dan melihat pilihan orang lain, tanpa perlu daftar.',
    lastModified: '2026-12-05',
  },
  {
    id: 'cara-kerja',
    path: '/cara-kerja',
    label: 'Cara kerja',
    title: 'Cara kerja | Kurioz',
    description:
      'Pelajari cara kerja Kurioz bersama Valo: pilih jawabanmu, lihat pilihan orang lain, dan geser foto untuk membaca alasan tiap tim.',
    lastModified: '2026-12-05',
  },
  {
    id: 'untuk-brand',
    path: '/untuk-brand',
    label: 'Untuk brand',
    title: 'Polling bersponsor untuk brand | Kurioz',
    description:
      'Ajukan polling bersponsor di Kurioz dan terima rangkuman pendapat pengguna per usia, provinsi, dan kesibukan. Bayar per jawaban, mulai Rp500.000.',
    lastModified: '2026-12-05',
  },
  {
    id: 'pedoman-komunitas',
    path: '/pedoman-komunitas',
    label: 'Pedoman komunitas',
    title: 'Pedoman komunitas | Kurioz',
    description:
      'Aturan komentar dan usulan polling di Kurioz, proses moderasi setelah 3 laporan, dan cara melaporkan pelanggaran.',
    lastModified: '2026-12-05',
  },
  {
    id: 'transparansi',
    path: '/transparansi',
    label: 'Transparansi data & AI',
    title: 'Transparansi data & AI | Kurioz',
    description:
      'Bagaimana Kurioz memakai bantuan AI dengan tinjauan editor, mencantumkan sumber slide, menjaga data insight anonim, dan memberi label polling bersponsor.',
    lastModified: '2026-12-05',
  },
  {
    id: 'privasi',
    path: '/privasi',
    label: 'Privasi',
    title: 'Privasi | Kurioz',
    description:
      'Kebijakan privasi Kurioz mengenai data yang disimpan, tujuan penggunaan data anonim, hak hapus data, dan kontak privasi@kurioz.id.',
    lastModified: '2026-12-05',
  },
  {
    id: 'ketentuan',
    path: '/ketentuan',
    label: 'Ketentuan',
    title: 'Ketentuan | Kurioz',
    description:
      'Syarat penggunaan layanan Kurioz serta aturan poin dan level keanggotaan.',
    lastModified: '2026-12-05',
  },
  {
    id: 'bantuan',
    path: '/bantuan',
    label: 'Bantuan',
    title: 'Bantuan | Kurioz',
    description:
      'Jawaban singkat seputar penggunaan Kurioz, keamanan data, penghapusan data, dan cara mengusulkan polling baru.',
    lastModified: '2026-12-05',
  },
] as const;

export const SHARE_FOOTER_LINK_IDS: readonly InfoPageId[] = [
  'tentang',
  'privasi',
  'ketentuan',
] as const;

export function getInfoPageById(id: InfoPageId): InfoPageMeta {
  return INFO_FOOTER_LINKS.find((item) => item.id === id) ?? INFO_FOOTER_LINKS[0];
}

export function resolveInfoPageFromPath(pathname: string): InfoPageMeta | null {
  const clean = pathname.replace(/\/+$/, '').toLowerCase() || '/';
  return INFO_FOOTER_LINKS.find((item) => item.path === clean) ?? null;
}

export function formatCopyrightLine(companyLegalName?: string | null): string {
  const clean = String(companyLegalName || '').trim();
  return clean ? `© 2026 Kurioz · ${clean}` : '© 2026 Kurioz';
}
