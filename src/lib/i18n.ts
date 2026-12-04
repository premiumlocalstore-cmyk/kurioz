/**
 * Centralized casual Indonesian UI strings for Kurioz (Audit UX K-17).
 * Ensures 100% consistent Indonesian copy across tabs, aria-labels, search, and toasts.
 */
export const I18N = {
  brand: {
    name: 'Kurioz',
    tagline: 'Opini ringan sehari-hari',
    defaultTitle: 'Kurioz: Opini ringan sehari-hari',
    positioning:
      'Kurioz adalah tempat berbagi pendapat soal hal sehari-hari dan melihat pilihan orang lain, tanpa perlu daftar.',
  },
  nav: {
    beranda: 'Beranda',
    jelajah: 'Jelajah',
    tersimpan: 'Tersimpan',
    profil: 'Profil',
    feedTabForYou: 'Untukmu',
    feedTabPopular: 'Lagi Ramai',
    feedPageHeading: 'Beranda Kurioz',
  },
  onboarding: {
    skip: 'Nanti aja',
    minHint: 'Pilih minimal 3 topik',
    selectedCount: (count: number) => `${count} dipilih`,
    continueCta: 'Mulai Baca',
  },
  feed: {
    basedOnTopics: 'Berdasarkan topikmu',
    editTopics: 'Ubah',
    popularBadge: 'Lagi ramai',
    pollOfTheDayBadge: 'Poll Hari Ini',
    emptyTopicsTitle: 'Belum ada kabar terbaru di topik pilihanmu',
    emptyTopicsDesc:
      'Redaksi & mesin konten sedang menyiapkan kabar sesuai minatmu. Kamu bisa ubah pilihan topik atau lihat kabar yang lagi ramai.',
    emptyTopicsEditBtn: 'Ubah topik pilihan',
    emptyTopicsPopularBtn: 'Lihat yang lagi ramai',
  },
  stories: {
    heading: '60 Detik',
    openAria: (label: string) => `Buka ringkasan 60 Detik: ${label}`,
    readFullCta: 'Baca artikel lengkap',
    closeAria: 'Tutup 60 Detik',
    pauseAria: 'Jeda cerita',
    resumeAria: 'Lanjutkan cerita',
    pausedHint: 'Dijeda',
    reducedMotionHint: 'Ketuk kanan/kiri untuk pindah',
  },
  search: {
    placeholder: 'Cari berita atau topik',
    popularHeading: 'Pencarian populer',
    popularTerms: ['Inflasi', 'WFH', 'AI', 'Tarif Ojol', 'Kesehatan', 'Gaji'],
    clearAria: 'Hapus pencarian',
  },
  poll: {
    provisionalCount: (n: number) => `Sementara · ${n.toLocaleString('id-ID')} suara`,
    finalCount: (n: number) => `${n.toLocaleString('id-ID')} suara`,
    sameAsPct: (pct: number) => `Sama dengan ${pct}% pembaca`,
    toastRecorded: 'Suara tercatat · Ubah dalam 10 dtk',
    toastUpdated: 'Pilihan diubah',
    undoLabel: 'Ubah',
  },
  profile: {
    streakAria: (days: number) => `Streak aktif ${days} hari berturut-turut`,
    pointsAria: (pts: number) => `${pts.toLocaleString('id-ID')} poin Kurioz`,
    dailyGoalHeading: 'Beri 3 pendapat hari ini',
    themeLabel: 'Tampilan',
    themeSystem: 'Sistem',
    themeLight: 'Terang',
    themeDark: 'Gelap',
  },
} as const;
