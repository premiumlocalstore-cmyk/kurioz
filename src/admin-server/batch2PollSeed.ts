import {
  buildSlidesFromResearch,
  type DebateCardKind,
  type DebateCardResearch,
  type DebatePairRole,
  type DebatePollOption,
  type IndustryCategory,
} from '../lib/pollDebateTypes.ts';
import type { SaveDebateCardInput } from './debatePollStore.ts';

export interface Batch2SeedPollEntry {
  code: string; // K21 .. K40
  pairedCardCode?: string;
  pairRole?: DebatePairRole | null;
  payload: SaveDebateCardInput;
}

interface RawBatch2Spec {
  code: string;
  pairedCardCode?: string;
  pairRole?: DebatePairRole;
  category: string;
  jenisKartu: DebateCardKind;
  kategoriIndustri: IndustryCategory;
  tujuanInsight: string;
  title: string;
  narrative: string;
  question: string;
  options: DebatePollOption[];
  research: DebateCardResearch;
  coverImageAlt: string;
  coverPrompt: string;
}

const RAW_BATCH2_SPECS: RawBatch2Spec[] = [
  // 01 (K21) — Makanan & Kebiasaan (Ringan)
  {
    code: 'K21',
    category: 'Makanan',
    jenisKartu: 'RINGAN',
    kategoriIndustri: 'F&B',
    tujuanInsight: '',
    title: 'Masak mie kuah: telur diaduk atau dibiarkan utuh?',
    narrative:
      'Lagi bikin mie instan kuah malam-malam. Ada yang suka telurnya diaduk biar kuahnya kental dan gurih, ada juga yang maunya kuning telurnya tetap utuh biar bisa dipecahin pas makan.',
    question: 'Kalau lagi masak mie kuah pakai telur, kamu tim yang mana?',
    options: [
      { id: 'A', label: 'Diaduk nyampur ke kuah' },
      { id: 'B', label: 'Dibiarkan utuh' },
    ],
    research: {
      pemicuTerkini:
        'Cara masukin telur ke mie kuah hampir selalu bikin dua kubu di rumah atau kosan, soalnya hasil tekstur kuah dan sensasi makannya beda jauh.',
      fakta: [],
      argumenPerOpsi: [
        {
          optionId: 'A',
          teamName: 'Tim kuah kental',
          alasan: [
            'Kuah jadi lebih gurih, kental, dan rasa telur merata di tiap suapan.',
            'Nggak perlu hati-hati saat menuang ke mangkuk biar kuningnya nggak pecah.',
          ],
        },
        {
          optionId: 'B',
          teamName: 'Tim telur utuh',
          alasan: [
            'Kuah tetap bening dan rasa bumbu asli mie kuah nggak berubah.',
            'Sensasi memecahkan kuning telur setengah matang pas suapan pertama paling juara.',
          ],
        },
      ],
      takeaway: [
        'Mengaduk telur saat kuah mendidih bikin protein telur mengikat kuah jadi lebih creamy, sedangkan merebus utuh menjaga rasa asli kaldu mie tetap bening.',
        'Kalau mau telur tetap utuh rapi, kecilkan api dulu sebelum memecahkan telur ke panci.',
      ],
      researchedAt: '2026-12-03T00:00:00.000Z',
    },
    coverImageAlt:
      'Semangkuk mie kuah hangat mengepul dengan telur rebus di atas meja dapur rumah Indonesia',
    coverPrompt:
      'Realistic everyday Indonesian editorial food photography, 1:1 square framing, warm overhead close-up of two steaming ceramic bowls of instant noodle soup side by side on a home kitchen table, one with creamy egg-drop broth and one with a whole soft-boiled poached egg, green chili slices and chopsticks, cozy evening lighting, no text, no logos, no human faces',
  },

  // 02 (K22) — Makanan & Kebiasaan (Ringan)
  {
    code: 'K22',
    category: 'Makanan',
    jenisKartu: 'RINGAN',
    kategoriIndustri: 'F&B',
    tujuanInsight: '',
    title: 'Makan nasi padang: dibungkus atau makan di tempat?',
    narrative:
      'Sudah jadi rahasia umum kalau nasi padang yang dibungkus porsinya sering terasa lebih banyak. Tapi makan langsung di tempat juga nikmat karena lauknya masih hangat dan bebas tambah kuah.',
    question: 'Kalau lagi pengin nasi padang, kamu lebih sering pilih yang mana?',
    options: [
      { id: 'A', label: 'Dibungkus bawa pulang' },
      { id: 'B', label: 'Makan langsung di tempat' },
    ],
    research: {
      pemicuTerkini:
        'Porsi bungkus yang melimpah versus nikmatnya lauk hangat dan kuah bebas di meja makan bikin pilihan bungkus atau dine-in selalu menarik.',
      fakta: [],
      argumenPerOpsi: [
        {
          optionId: 'A',
          teamName: 'Tim bungkus karet dua',
          alasan: [
            'Porsi nasinya sering lebih penuh dan bumbu meresap selama perjalanan pulang.',
            'Bisa makan santai di rumah sambil nonton tanpa buru-buru.',
          ],
        },
        {
          optionId: 'B',
          teamName: 'Tim makan di tempat',
          alasan: [
            'Lauk masih hangat, sambal ijo segar, dan gampang minta tambah kuah gulai.',
            'Bisa lihat langsung pilihan lauk di etalase sebelum memutuskan.',
          ],
        },
      ],
      takeaway: [
        'Penjual nasi padang biasanya memberi porsi nasi lebih banyak saat dibungkus karena bungkus kertas tidak menyediakan kuah dan sambal tambahan seperti makan di meja.',
        'Kalau pesan bungkus, minta kuah dipisah di plastik kecil biar nasi nggak terlalu lembek.',
      ],
      researchedAt: '2026-12-03T00:00:00.000Z',
    },
    coverImageAlt:
      'Sepiring nasi padang dengan rendang dan sambal hijau di samping bungkusan kertas nasi padang',
    coverPrompt:
      'Realistic everyday Indonesian editorial food photography, 1:1 square framing, a folded brown paper nasi padang takeaway wrap tied with rubber bands next to a white ceramic plate of nasi padang with rendang, green chili sambal, and cassava leaves on a simple wooden table, warm natural daylight, no text, no logos, no human faces',
  },

  // 03 (K23) — Uang & Etika Sosial (Ringan)
  {
    code: 'K23',
    category: 'Uang',
    jenisKartu: 'RINGAN',
    kategoriIndustri: 'Lainnya',
    tujuanInsight: '',
    title: 'Kado nikahan teman: amplop uang atau barang kebutuhan?',
    narrative:
      'Sahabat dekat mau menikah. Kasih amplop memang paling praktis dan pasti kepakai, tapi ngasih kado barang dari wishlist mereka rasanya lebih berkesan.',
    question: 'Kalau teman dekatmu nikah, kamu lebih suka kasih apa?',
    options: [
      { id: 'A', label: 'Amplop uang aja' },
      { id: 'B', label: 'Kado barang' },
    ],
    research: {
      pemicuTerkini:
        'Saat sahabat dekat menikah, pilihan antara memberi amplop yang fleksibel atau kado barang yang personal sering bikin bingung.',
      fakta: [],
      argumenPerOpsi: [
        {
          optionId: 'A',
          teamName: 'Tim praktis',
          alasan: [
            'Pengantin bebas memakai uangnya sesuai kebutuhan paling mendesak setelah resepsi.',
            'Ringkas dibawa ke lokasi acara tanpa risiko kadonya kembar dengan tamu lain.',
          ],
        },
        {
          optionId: 'B',
          teamName: 'Tim kado fisik',
          alasan: [
            'Terasa lebih personal dan bakal terus diingat tiap kali barangnya dipakai di rumah baru.',
            'Cocok buat sahabat dekat apalagi kalau mereka sudah membagikan daftar wishlist.',
          ],
        },
      ],
      takeaway: [
        'Kalau mau kasih kado barang, patungan bareng teman segrup bisa jadi solusi biar bisa beli barang yang lebih besar dan pasti terpakai.',
        'Kalau memberi barang, simpan struk tukar atau koordinasi dengan teman lain agar tidak dobel.',
      ],
      researchedAt: '2026-12-03T00:00:00.000Z',
    },
    coverImageAlt:
      'Amplop putih rapi bersebelahan dengan kotak kado berbungkus pita di atas meja kayu',
    coverPrompt:
      'Realistic everyday Indonesian lifestyle photography, 1:1 square framing, a neat cream wedding gift envelope next to a kraft-paper wrapped gift box tied with a linen ribbon on a warm wooden table with soft dried flowers, natural window light, no text, no logos, no human faces',
  },

  // 04 (K24) — Uang & Etika Sosial (Ringan)
  {
    code: 'K24',
    category: 'Uang',
    jenisKartu: 'RINGAN',
    kategoriIndustri: 'Fintech',
    tujuanInsight: '',
    title: 'Teman pinjam uang receh: ditagih atau diikhlasin?',
    narrative:
      'Temanmu pernah pinjam uang buat bayar parkir atau beli minum, nominalnya kecil sekitar Rp15.000-an, tapi sudah lewat seminggu belum diganti juga.',
    question: 'Kalau nominalnya kecil dan temanmu kelihatan lupa, kamu bakal ngapain?',
    options: [
      { id: 'A', label: 'Ingetin baik-baik' },
      { id: 'B', label: 'Biarin aja, anggap traktir' },
    ],
    research: {
      pemicuTerkini:
        'Uang talangan kecil sering jadi dilema pertemanan: ditagih terasa sungkan, tapi dibiarkan kadang bikin ganjalan kalau kejadian berulang.',
      fakta: [],
      argumenPerOpsi: [
        {
          optionId: 'A',
          teamName: 'Tim tetap catat',
          alasan: [
            'Nominal kecil tetap soal komitmen, dan teman yang lupa biasanya justru bersyukur diingatkan.',
            'Mencegah kebiasaan lupa bayar terulang di nominal yang lebih besar nanti.',
          ],
        },
        {
          optionId: 'B',
          teamName: 'Tim ikhlasin aja',
          alasan: [
            'Nominalnya masih ringan dan menjaga kenyamanan pertemanan terasa lebih penting.',
            'Biasanya nanti terbalas alami pas gantian ditraktir makan atau minum.',
          ],
        },
      ],
      takeaway: [
        'Mengingatkan lewat chat santai sambil bahas hal lain biasanya bikin suasana tetap enak tanpa terasa menagih.',
        'Kalau sering talangin ramean, kirim rincian di hari yang sama biar semua orang ingat.',
      ],
      researchedAt: '2026-12-03T00:00:00.000Z',
    },
    coverImageAlt:
      'Dua gelas es minuman dan selembar uang tunai pecahan kecil di atas meja kafe santai',
    coverPrompt:
      'Realistic everyday Indonesian lifestyle photography, 1:1 square framing, two iced drinks in plastic takeaway cups beside a small leather wallet and a few folded small-denomination Indonesian rupiah notes on an outdoor wooden cafe table, soft afternoon daylight, no text, no logos, no human faces',
  },

  // 05 (K25) — Kota & Kerja (Ringan)
  {
    code: 'K25',
    category: 'Kerja',
    jenisKartu: 'RINGAN',
    kategoriIndustri: 'Teknologi',
    tujuanInsight: '',
    title: 'Kerja butuh fokus: sambil dengerin musik atau hening total?',
    narrative:
      'Lagi ngejar kerjaan yang butuh konsentrasi penuh. Ada yang otaknya makin jalan kalau pasang headset sambil muter lagu, ada juga yang butuh ruangan sepi tanpa suara apa-apa.',
    question: 'Biar kerjaanmu cepat kelar, suasana kayak gimana yang paling cocok buatmu?',
    options: [
      { id: 'A', label: 'Sambil dengerin musik' },
      { id: 'B', label: 'Hening tanpa suara' },
    ],
    research: {
      pemicuTerkini:
        'Kerja di kantor terbuka, kafe, atau rumah bikin tiap orang punya strategi sendiri buat menjaga konsentrasi dari suara sekitar.',
      fakta: [],
      argumenPerOpsi: [
        {
          optionId: 'A',
          teamName: 'Tim pakai headset',
          alasan: [
            'Musik menjaga mood tetap semangat dan meredam obrolan sekitar yang memecah fokus.',
            'Ritme lagu yang pas bikin kerjaan repetitif atau lembur terasa lebih cepat lewat.',
          ],
        },
        {
          optionId: 'B',
          teamName: 'Tim fokus sunyi',
          alasan: [
            'Lirik atau ketukan lagu malah bikin susah konsentrasi saat baca data atau nulis detail.',
            'Ruangan hening bikin pikiran lebih jernih dan telinga nggak cepat lelah.',
          ],
        },
      ],
      takeaway: [
        'Musik instrumental tanpa lirik sering dipakai untuk menutup suara bising sekitar tanpa mengganggu fokus membaca atau menulis.',
        'Atur volume sedang dan beri jeda lepas headset tiap satu jam biar telinga tetap nyaman.',
      ],
      researchedAt: '2026-12-03T00:00:00.000Z',
    },
    coverImageAlt:
      'Laptop terbuka di meja kerja kayu dengan headphone di samping buku catatan dan cangkir kopi',
    coverPrompt:
      'Realistic everyday Indonesian workspace photography, 1:1 square framing, an open unbranded laptop on a wooden desk beside matte headphones, a paper notebook, pen, and a ceramic coffee mug near a sunlit window with soft curtains, calm focus atmosphere, no text, no logos, no human faces',
  },

  // 06 (K26) — Kota & Kerja (Ringan)
  {
    code: 'K26',
    category: 'Kerja',
    jenisKartu: 'RINGAN',
    kategoriIndustri: 'Lainnya',
    tujuanInsight: '',
    title: 'Meja kerja di rumah: rapi bersih atau berantakan terkendali?',
    narrative:
      'Tiap orang punya gaya beda soal meja kerja. Ada yang nggak bisa mikir kalau lihat barang berantakan, ada juga yang mejanya penuh barang tapi hafal persis letak semuanya.',
    question: 'Kondisi meja kerjamu sehari-hari lebih mirip yang mana?',
    options: [
      { id: 'A', label: 'Rapi, cuma ada barang yang dipakai' },
      { id: 'B', label: 'Penuh barang, tapi tahu letaknya' },
    ],
    research: {
      pemicuTerkini:
        'Kebiasaan kerja dari rumah bikin meja pribadi jadi cerminan cara kerja masing-masing, dari minimalis bersih sampai penuh catatan tempel.',
      fakta: [],
      argumenPerOpsi: [
        {
          optionId: 'A',
          teamName: 'Tim meja bersih',
          alasan: [
            'Meja lapang bikin pikiran terasa lebih tenang dan bebas distraksi visual.',
            'Gampang dibersihkan dan selalu siap kalau tiba-tiba harus video call.',
          ],
        },
        {
          optionId: 'B',
          teamName: 'Tim berantakan terkendali',
          alasan: [
            'Barang yang sering dipakai langsung terjangkau tangan tanpa bolak-balik buka laci.',
            'Tumpukan catatan dan alat kerja justru membantu mengingat tugas yang sedang jalan.',
          ],
        },
      ],
      takeaway: [
        'Merapikan meja 5 menit sebelum selesai kerja bisa membantu otak lebih cepat siap saat mulai bekerja keesokan harinya.',
        'Sediakan satu wadah kecil untuk kabel dan pulpen agar barang kecil nggak gampang hilang.',
      ],
      researchedAt: '2026-12-03T00:00:00.000Z',
    },
    coverImageAlt:
      'Meja kerja rumah dengan laptop, catatan tempel, cangkir, dan alat tulis tersusun di dekat jendela',
    coverPrompt:
      'Realistic everyday Indonesian home office photography, 1:1 square framing, split-style natural view of a wooden home desk with an unbranded laptop, stacked notebooks, sticky notes, pens, coiled cable, and ceramic mug in warm natural indoor daylight, lived-in authentic feel, no text, no logos, no human faces',
  },

  // 07 (K27) — Pendidikan & Keluarga (Ringan)
  {
    code: 'K27',
    category: 'Keluarga',
    jenisKartu: 'RINGAN',
    kategoriIndustri: 'Lainnya',
    tujuanInsight: '',
    title: 'Baca buku: buku kertas atau e-book di layar?',
    narrative:
      'Lagi nemu buku bagus yang pengin banget dibaca. Buku fisik enak dipegang dan nggak bikin mata cepat lelah, tapi e-book bisa dibawa ke mana-mana lewat HP.',
    question: 'Untuk bacaan sehari-hari, kamu lebih nyaman pakai format apa?',
    options: [
      { id: 'A', label: 'Buku fisik kertas' },
      { id: 'B', label: 'E-book di HP / tablet' },
    ],
    research: {
      pemicuTerkini:
        'Akses bacaan digital makin mudah lewat aplikasi perpustakaan dan toko buku online, tapi sensasi membalik halaman kertas tetap punya penggemar setia.',
      fakta: [],
      argumenPerOpsi: [
        {
          optionId: 'A',
          teamName: 'Tim bau kertas',
          alasan: [
            'Mata lebih santai tanpa cahaya layar dan nggak tergoda buka notifikasi chat.',
            'Enak dicoret, ditempel penanda halaman, dan dipajang di rak rumah.',
          ],
        },
        {
          optionId: 'B',
          teamName: 'Tim praktis digital',
          alasan: [
            'Ringan dibawa di tas dan bisa langsung dibaca saat antre atau di perjalanan.',
            'Ukuran huruf bisa diatur dan gampang mencari ulang kutipan penting.',
          ],
        },
      ],
      takeaway: [
        'Mengatur layar ke mode hangat (night light) saat membaca e-book di malam hari membantu mengurangi ketegangan pada mata.',
        'Kamu bisa pakai buku fisik di rumah dan e-book khusus untuk bacaan singkat di perjalanan.',
      ],
      researchedAt: '2026-12-03T00:00:00.000Z',
    },
    coverImageAlt:
      'Buku kertas terbuka dengan pembatas pita di samping tablet di atas meja santai ruang keluarga',
    coverPrompt:
      'Realistic everyday Indonesian home lifestyle photography, 1:1 square framing, an open printed paperback book with a fabric bookmark resting beside a sleek unbranded tablet on a woven table mat next to a warm cup of tea, soft afternoon sunlight, no readable text, no logos, no human faces',
  },

  // 08 (K28) — Pendidikan & Keluarga (Ringan)
  {
    code: 'K28',
    category: 'Keluarga',
    jenisKartu: 'RINGAN',
    kategoriIndustri: 'FMCG',
    tujuanInsight: '',
    title: 'Beresin rumah: cicil tiap hari atau sekalian akhir pekan?',
    narrative:
      'Urusan nyapu, ngepel, dan beresin kamar memang nggak ada habisnya. Kamu tipe yang nyicil 15 menit tiap hari biar nggak numpuk, atau sekalian beres-beres besar pas libur?',
    question: 'Gaya beres-beres rumah mana yang paling sesuai sama kebiasaanmu?',
    options: [
      { id: 'A', label: 'Cicil sedikit tiap hari' },
      { id: 'B', label: 'Sekalian di akhir pekan' },
    ],
    research: {
      pemicuTerkini:
        'Kesibukan hari kerja bikin rutinitas beres-beres rumah terbagi dua: sedikit demi sedikit tiap hari atau kerja bakti tuntas pas libur.',
      fakta: [],
      argumenPerOpsi: [
        {
          optionId: 'A',
          teamName: 'Tim cicil harian',
          alasan: [
            'Rumah selalu kelihatan rapi dan akhir pekan jadi benar-benar bebas buat istirahat.',
            'Tenaga nggak habis sekaligus karena tiap hari cuma butuh waktu singkat.',
          ],
        },
        {
          optionId: 'B',
          teamName: 'Tim kerja bakti libur',
          alasan: [
            'Hari kerja sudah capek urus kantor atau kuliah, jadi lebih fokus beberes pas waktu luang.',
            'Sekali gerak langsung tuntas dari sudut ke sudut dan hasilnya lebih terasa puas.',
          ],
        },
      ],
      takeaway: [
        'Aturan "simpan balik setelah dipakai" untuk barang kecil bisa memangkas waktu beres-beres akhir pekan secara drastis.',
        'Pasang timer 15 menit saat beberes biar terasa ringan dan nggak gampang ketunda.',
      ],
      researchedAt: '2026-12-03T00:00:00.000Z',
    },
    coverImageAlt:
      'Sudut ruang tamu rumah Indonesia yang rapi dengan sapu ijuk, keranjang lipat, dan bantal sofa',
    coverPrompt:
      'Realistic everyday Indonesian home interior photography, 1:1 square framing, a bright tidy living room corner with a folded laundry basket, clean broom leaning neatly against a cream wall, and neatly arranged sofa cushions on tiled floor, fresh morning sunlight, no text, no logos, no human faces',
  },

  // 09 (K29) — Budaya Internet & Hiburan (Ringan)
  {
    code: 'K29',
    category: 'Hiburan',
    jenisKartu: 'RINGAN',
    kategoriIndustri: 'Teknologi',
    tujuanInsight: '',
    title: 'Dapat voice note panjang: langsung dengerin atau tunggu sepi?',
    narrative:
      'Lagi di tempat umum atau kantor, tiba-tiba teman kirim voice note durasi 2 menit lebih. Kamu bakal langsung tempel HP ke kuping, atau nunggu sampai di tempat tenang baru diputar?',
    question: 'Pas dapat voice note panjang di luar rumah, apa yang biasanya kamu lakukan?',
    options: [
      { id: 'A', label: 'Langsung dengerin saat itu juga' },
      { id: 'B', label: 'Tunggu di tempat sepi dulu' },
    ],
    research: {
      pemicuTerkini:
        'Voice note makin sering dipakai saat malas mengetik panjang, tapi bagi penerima di tempat ramai kadang bikin serba salah.',
      fakta: [],
      argumenPerOpsi: [
        {
          optionId: 'A',
          teamName: 'Tim penasaran',
          alasan: [
            'Takut isinya penting atau darurat, jadi mending langsung tahu intinya saat itu juga.',
            'Kalau ditunda malah sering lupa dibalas sampai berjam-jam kemudian.',
          ],
        },
        {
          optionId: 'B',
          teamName: 'Tim nanti aja',
          alasan: [
            'Suara di tempat ramai bikin susah menangkap isi obrolan tanpa earphone.',
            'Khawatir suara bocor ke orang sebelah atau ada bagian cerita yang sifatnya pribadi.',
          ],
        },
      ],
      takeaway: [
        'Menempelkan ponsel ke telinga saat memutar voice note di WhatsApp otomatis memindahkan suara dari speaker luar ke earpiece atas.',
        'Kalau kirim voice note panjang, tambahkan satu baris teks singkat di atasnya biar penerima tahu urgensinya.',
      ],
      researchedAt: '2026-12-03T00:00:00.000Z',
    },
    coverImageAlt:
      'Ponsel dan earphone nirkabel tergeletak di atas meja kafe dengan latar suasana santai',
    coverPrompt:
      'Realistic everyday Indonesian lifestyle photography, 1:1 square framing, an unbranded smartphone screen facing down beside wireless earbuds in an open charging case and a glass of iced coffee on a cafe table with softly blurred indoor background, natural daylight, no text, no logos, no human faces',
  },

  // 10 (K30) — Budaya Internet & Hiburan (Ringan)
  {
    code: 'K30',
    category: 'Hiburan',
    jenisKartu: 'RINGAN',
    kategoriIndustri: 'Teknologi',
    tujuanInsight: '',
    title: 'Nonton serial baru: langsung maraton atau dicicil?',
    narrative:
      'Serial yang kamu tunggu akhirnya tayang semua episodenya sekaligus. Kamu tipe yang rela begadang buat namatin langsung, atau dinikmati pelan-pelan biar nggak cepat habis?',
    question: 'Kalau semua episode langsung rilis, cara nonton mana yang kamu pilih?',
    options: [
      { id: 'A', label: 'Maraton sampai tamat' },
      { id: 'B', label: 'Dicicil 1–2 episode sehari' },
    ],
    research: {
      pemicuTerkini:
        'Platform streaming yang merilis satu musim penuh sekaligus bikin penonton terbelah antara maraton anti-spoiler atau dicicil santai.',
      fakta: [],
      argumenPerOpsi: [
        {
          optionId: 'A',
          teamName: 'Tim begadang',
          alasan: [
            'Aman dari bocoran cerita di media sosial dan emosi ceritanya langsung nyambung.',
            'Susah berhenti kalau akhir episode selalu bikin penasaran.',
          ],
        },
        {
          optionId: 'B',
          teamName: 'Tim nikmati pelan',
          alasan: [
            'Jam tidur tetap terjaga dan punya hiburan rutin yang ditunggu tiap malam.',
            'Detail cerita lebih terasa dan nggak cepat sedih karena serialnya keburu tamat.',
          ],
        },
      ],
      takeaway: [
        'Menonton maraton memang seru, tapi memberi jeda sehari antar-episode sering bikin alur cerita lebih mudah diingat.',
        'Matikan fitur putar otomatis episode berikutnya kalau mau tidur tepat waktu.',
      ],
      researchedAt: '2026-12-03T00:00:00.000Z',
    },
    coverImageAlt:
      'Suasana ruang santai malam hari dengan bantal sofa, semangkuk camilan, dan remote di meja',
    coverPrompt:
      'Realistic everyday Indonesian home evening lifestyle photography, 1:1 square framing, a cozy living room coffee table with a bowl of popcorn, two mugs of warm tea, a TV remote, and a folded throw blanket on a sofa under warm ambient lamp light, no text, no logos, no human faces',
  },

  // 11 (K31) — Harga & Belanja (INSIGHT — Sikap, pasangan K32)
  {
    code: 'K31',
    pairedCardCode: 'K32',
    pairRole: 'attitude',
    category: 'Belanja',
    jenisKartu: 'INSIGHT',
    kategoriIndustri: 'Ritel',
    tujuanInsight:
      'Mengukur preferensi sikap (attitude) pembeli terhadap bingkai promo bernilai rupiah setara: gratis ongkir vs diskon harga barang',
    title: 'Belanja online: pilih gratis ongkir atau diskon harga barang?',
    narrative:
      'Anggap kamu mau beli barang Rp80.000 dengan ongkir Rp15.000. Ada dua voucher yang nggak bisa digabung: gratis ongkir Rp15.000, atau diskon harga barang Rp15.000. Total bayarnya sama-sama Rp80.000.',
    question: 'Kalau total bayarnya sama persis, voucher mana yang rasanya lebih bikin puas?',
    options: [
      { id: 'A', label: 'Voucher gratis ongkir' },
      { id: 'B', label: 'Voucher diskon harga barang' },
      { id: 'C', label: 'Sama aja, yang penting totalnya turun' },
    ],
    research: {
      pemicuTerkini:
        'Meski nilai potongannya sama persis, ongkos kirim dan harga barang sering memicu rasa puas yang berbeda saat belanja online.',
      fakta: [
        {
          teks: 'Survei Jakpat mencatat gratis ongkir dan diskon langsung tetap menjadi dua promo paling menentukan saat konsumen Indonesia belanja online.',
          sumber: 'Jakpat via Katadata',
          tahun: '2025',
          url: 'https://katadata.co.id',
        },
      ],
      argumenPerOpsi: [
        {
          optionId: 'A',
          teamName: 'Tim anti bayar ongkir',
          alasan: [
            'Ongkir terasa seperti biaya ekstra tanpa barang, jadi pas nol rupiah rasanya paling lega.',
            'Sudah terbiasa langsung klaim voucher gratis ongkir sebelum lihat promo lain.',
          ],
        },
        {
          optionId: 'B',
          teamName: 'Tim potong harga',
          alasan: [
            'Harga barang yang turun terasa seperti dapat penawaran lebih murah dari toko.',
            'Lebih masuk akal karena ongkir memang jasa kirim, sedangkan barangnya jadi lebih hemat.',
          ],
        },
        {
          optionId: 'C',
          teamName: 'Tim santai',
          alasan: [
            'Yang dilihat cuma angka total akhir di halaman pembayaran, bukan nama vouchernya.',
            'Mana saja yang langsung terpasang otomatis dan paling cepat checkout.',
          ],
        },
      ],
      takeaway: [
        'Secara hitungan uang keluar keduanya sama persis, tapi banyak pembeli merasa ongkir adalah biaya tambahan sehingga gratis ongkir terasa lebih menguntungkan.',
        'Selalu cek angka total bayar akhir karena kadang ada biaya layanan tambahan di luar voucher.',
      ],
      researchedAt: '2026-12-03T00:00:00.000Z',
    },
    coverImageAlt:
      'Paket kardus belanja online siap dibuka di atas meja rumah dekat gunting dan ponsel',
    coverPrompt:
      'Realistic everyday Indonesian lifestyle photography, 1:1 square framing, a sealed brown cardboard delivery parcel with bubble wrap peeking out beside small scissors and a plain smartphone on a wooden home table, clean morning daylight, no text, no logos, no human faces',
  },

  // 12 (K32) — Harga & Belanja (INSIGHT — Perilaku, pasangan K31)
  {
    code: 'K32',
    pairedCardCode: 'K31',
    pairRole: 'behavior',
    category: 'Belanja',
    jenisKartu: 'INSIGHT',
    kategoriIndustri: 'Ritel',
    tujuanInsight:
      'Validasi perilaku nyata (behavior) pemakaian voucher pada transaksi belanja online terakhir 30 hari dibanding preferensi sikap di K31',
    title: 'Checkout terakhir: voucher apa yang beneran kamu pakai?',
    narrative:
      'Kadang pilihan ideal beda sama yang akhirnya diklik pas lagi buru-buru checkout. Coba ingat belanja online terakhirmu dalam 30 hari ini.',
    question: 'Di transaksi online terakhir itu, jenis promo mana yang kamu pakai?',
    options: [
      { id: 'A', label: 'Voucher gratis ongkir' },
      { id: 'B', label: 'Voucher diskon harga barang' },
      { id: 'C', label: 'Nggak pakai voucher sama sekali' },
      { id: 'D', label: 'Lupa / belum belanja online' },
    ],
    research: {
      pemicuTerkini:
        'Syarat minimal belanja, metode pembayaran, atau voucher otomatis sering membuat promo yang dipakai saat checkout berbeda dari preferensi awal.',
      fakta: [
        {
          teks: 'Laporan perilaku e-commerce Indonesia menunjukkan kuota dan syarat minimal belanja sering mengubah jenis voucher yang dipakai saat checkout.',
          sumber: 'Katadata & Jakpat',
          tahun: '2025',
          url: 'https://katadata.co.id',
        },
      ],
      argumenPerOpsi: [
        {
          optionId: 'A',
          teamName: 'Tim pakai gratis ongkir',
          alasan: [
            'Voucher gratis ongkir paling sering tersedia dan langsung terpasang di keranjang.',
            'Paling kerasa potongannya saat beli barang harian dari luar kota.',
          ],
        },
        {
          optionId: 'B',
          teamName: 'Tim pakai diskon',
          alasan: [
            'Lagi kebagian potongan harga toko atau promo tanggal kembar yang lebih besar.',
            'Beli barang bernilai tinggi sehingga diskon persentase lebih menguntungkan.',
          ],
        },
        {
          optionId: 'C',
          teamName: 'Tim tanpa voucher',
          alasan: [
            'Belanja mendesak atau nominal kecil yang belum memenuhi syarat minimal voucher.',
            'Langsung bayar cepat tanpa sempat cari-cari kupon tambahan.',
          ],
        },
        {
          optionId: 'D',
          teamName: 'Tim lewati',
          alasan: [
            'Sebulan terakhir lebih banyak belanja langsung ke toko fisik daripada online.',
            'Checkout sudah otomatis memotong sehingga nggak perhatikan jenis vouchernya.',
          ],
        },
      ],
      takeaway: [
        'Membandingkan total akhir di halaman pembayaran membantu memastikan mana kombinasi promo yang paling hemat sebelum klik bayar.',
        'Cek apakah voucher toko bisa digabung dengan voucher platform sebelum menyelesaikan pembayaran.',
      ],
      researchedAt: '2026-12-03T00:00:00.000Z',
    },
    coverImageAlt:
      'Beberapa paket kiriman kardus di dekat pintu rumah Indonesia pada sore hari',
    coverPrompt:
      'Realistic everyday Indonesian home photography, 1:1 square framing, two neat brown cardboard courier boxes resting on a wooden bench near a front home doorway with potted plants, warm afternoon daylight, no text, no shipping labels, no logos, no human faces',
  },

  // 13 (K33) — Keuangan & Proteksi (INSIGHT — Sikap, pasangan K34)
  {
    code: 'K33',
    pairedCardCode: 'K34',
    pairRole: 'attitude',
    category: 'Keuangan',
    jenisKartu: 'INSIGHT',
    kategoriIndustri: 'Fintech',
    tujuanInsight:
      'Mengukur sikap (attitude) terhadap strategi menjaga dana tabungan dari belanja impulsif: pisah rekening, satu rekening, atau alihkan ke aset',
    title: 'Biar tabungan aman dari jajan: pisah rekening atau cukup niat?',
    narrative:
      'Niatnya mau nyisihin uang buat tabungan, tapi sering tergoda pas lihat saldo masih banyak. Ada yang sengaja pisah ke rekening khusus, ada juga yang cukup nahan diri di satu rekening aja.',
    question: 'Menurutmu, cara mana yang paling ampuh biar uang tabunganmu nggak kepakai?',
    options: [
      { id: 'A', label: 'Pisah ke rekening atau kantong khusus' },
      { id: 'B', label: 'Gabung di satu rekening aja' },
      { id: 'C', label: 'Langsung beliin emas / investasi' },
      { id: 'D', label: 'Belum kepikiran nabung rutin' },
    ],
    research: {
      pemicuTerkini:
        'Kemudahan transfer dan scan QRIS bikin batas antara uang belanja harian dan dana tabungan makin tipis kalau semua masih terlihat di satu saldo.',
      fakta: [
        {
          teks: 'Survei Populix mencatat 42% anak muda Indonesia sudah memisahkan pos tabungan, namun 31% masih sering tergoda belanja impulsif.',
          sumber: 'Populix via Katadata',
          tahun: '2025',
          url: 'https://katadata.co.id',
        },
      ],
      argumenPerOpsi: [
        {
          optionId: 'A',
          teamName: 'Tim pisah rekening',
          alasan: [
            'Saldo utama langsung mencerminkan uang yang boleh dipakai, jadi lebih aman dari godaan.',
            'Fitur kantong terpisah bikin progres target tabungan lebih mudah dipantau.',
          ],
        },
        {
          optionId: 'B',
          teamName: 'Tim satu rekening',
          alasan: [
            'Lebih ringkas tanpa repot pindah-pindah aplikasi atau kena biaya admin tambahan.',
            'Cukup disiplin berpatokan pada batas pengeluaran bulanan di kepala atau catatan.',
          ],
        },
        {
          optionId: 'C',
          teamName: 'Tim ubah bentuk',
          alasan: [
            'Begitu jadi emas atau reksa dana, uang nggak gampang langsung kepakai buat jajan.',
            'Sekalian menjaga nilai uang dalam jangka panjang daripada diam di saldo biasa.',
          ],
        },
        {
          optionId: 'D',
          teamName: 'Tim nanti dulu',
          alasan: [
            'Pemasukan saat ini masih difokuskan penuh untuk kebutuhan pokok bulanan.',
            'Masih mencari ritme keuangan yang pas sebelum mulai menyisihkan rutin.',
          ],
        },
      ],
      takeaway: [
        'Memisahkan uang tabungan di awal gajian ("bayar diri sendiri dulu") terbukti lebih efektif dibanding menabung dari sisa uang akhir bulan.',
        'Mulai dari nominal kecil yang konsisten lebih mudah dipertahankan daripada target terlalu besar.',
      ],
      researchedAt: '2026-12-03T00:00:00.000Z',
    },
    coverImageAlt:
      'Buku catatan anggaran, pena, dan celengan keramik minimalis di atas meja kayu hangat',
    coverPrompt:
      'Realistic everyday Indonesian personal finance lifestyle photography, 1:1 square framing, a clean ceramic coin jar beside a small open budget notebook, pen, and two plain minimalist cards on a warm wooden desk in soft daylight, no text, no numbers, no logos, no human faces',
  },

  // 14 (K34) — Keuangan & Proteksi (INSIGHT — Perilaku, pasangan K33)
  {
    code: 'K34',
    pairedCardCode: 'K33',
    pairRole: 'behavior',
    category: 'Keuangan',
    jenisKartu: 'INSIGHT',
    kategoriIndustri: 'Fintech',
    tujuanInsight:
      'Validasi perilaku aktual (behavior) penempatan dana tabungan dari pemasukan terakhir dibanding strategi ideal pada K33',
    title: 'Pemasukan terakhir: uang tabunganmu sekarang ada di mana?',
    narrative:
      'Rencana di awal bulan kadang beda sama kenyataannya pas sudah masuk minggu ketiga. Coba cek kondisi sisa uang dari gajian atau pemasukan terakhirmu.',
    question: 'Saat ini, uang yang niatnya mau kamu tabung itu posisinya ada di mana?',
    options: [
      { id: 'A', label: 'Sudah pindah ke rekening/kantong khusus' },
      { id: 'B', label: 'Masih nyampur di rekening utama' },
      { id: 'C', label: 'Sudah jadi emas / produk investasi' },
      { id: 'D', label: 'Habis kepakai / belum sempat nyisihin' },
    ],
    research: {
      pemicuTerkini:
        'Pengeluaran tak terduga di tengah bulan sering menguji apakah rencana pemisahan tabungan benar-benar berjalan setelah hari gajian.',
      fakta: [
        {
          teks: 'Survei Nasional OJK dan BPS mencatat tingkat inklusi keuangan Indonesia sudah tinggi, namun kedisiplinan menabung rutin masih beragam.',
          sumber: 'OJK & BPS',
          tahun: '2025',
          url: 'https://ojk.go.id',
        },
      ],
      argumenPerOpsi: [
        {
          optionId: 'A',
          teamName: 'Tim sudah dipisah',
          alasan: [
            'Begitu pemasukan masuk, porsi tabungan langsung dipindahkan sebelum bayar kebutuhan lain.',
            'Lebih tenang melihat saldo harian terpisah dari dana cadangan.',
          ],
        },
        {
          optionId: 'B',
          teamName: 'Tim masih nyampur',
          alasan: [
            'Belum sempat memindahkan atau sengaja ditahan dulu buat jaga-jaga pengeluaran mendadak.',
            'Merasa lebih fleksibel kalau semua dana masih siap pakai di satu tempat.',
          ],
        },
        {
          optionId: 'C',
          teamName: 'Tim sudah dialihkan',
          alasan: [
            'Langsung beli aset rutin di tanggal gajian biar nggak tergoda belanja konsumtif.',
            'Sudah terbiasa mengalokasikan porsi tetap ke instrumen pilihan.',
          ],
        },
        {
          optionId: 'D',
          teamName: 'Tim terpakai',
          alasan: [
            'Bulan ini ada kebutuhan mendadak yang lebih mendesak daripada target tabungan.',
            'Pengeluaran harian ternyata lebih besar dari perkiraan awal bulan.',
          ],
        },
      ],
      takeaway: [
        'Fitur auto-debit atau pemindahan otomatis di tanggal gajian bisa membantu menjalankan rencana tabungan tanpa perlu diingat setiap bulan.',
        'Kalau sempat terpakai bulan ini, evaluasi satu pos pengeluaran terbesar sebelum gajian berikutnya.',
      ],
      researchedAt: '2026-12-03T00:00:00.000Z',
    },
    coverImageAlt:
      'Dompet kulit, buku catatan keuangan, dan secangkir kopi di atas meja rumah saat evaluasi bulanan',
    coverPrompt:
      'Realistic everyday Indonesian lifestyle photography, 1:1 square framing, a neatly closed leather wallet next to a pocket planner, wooden pen, and a ceramic cup of black coffee on a sunlit wooden dining table, calm reflective mood, no text, no logos, no human faces',
  },

  // 15 (K35) — Mobilitas & Gaya Hidup (Ringan)
  {
    code: 'K35',
    category: 'Mobilitas',
    jenisKartu: 'RINGAN',
    kategoriIndustri: 'Otomotif',
    tujuanInsight: '',
    title: 'Cari alamat baru: ikutin maps terus atau tanya warga sekitar?',
    narrative:
      'Lagi menuju tempat yang belum pernah kamu datangi. Aplikasi peta ngarahin masuk ke jalan kecil yang bikin ragu. Kamu tetap percaya penuh sama maps, atau berhenti buat nanya orang sekitar?',
    question: 'Kalau lagi ragu sama arah jalan, kamu lebih percaya yang mana?',
    options: [
      { id: 'A', label: 'Ikutin arahan maps aja' },
      { id: 'B', label: 'Berhenti dan tanya warga sekitar' },
    ],
    research: {
      pemicuTerkini:
        'Rute pintas aplikasi peta kadang masuk gang sempit atau portal tertutup, bikin pengendara menimbang antara ikut GPS atau tanya warga setempat.',
      fakta: [],
      argumenPerOpsi: [
        {
          optionId: 'A',
          teamName: 'Tim percaya GPS',
          alasan: [
            'Praktis tanpa harus menepi dan langsung kelihatan estimasi macet atau jalan buntu.',
            'Cocok buat yang kurang pede bertanya arah atau sedang buru-buru.',
          ],
        },
        {
          optionId: 'B',
          teamName: 'Tim GPS warga',
          alasan: [
            'Warga lokal tahu kondisi terbaru seperti portal terkunci, jalan rusak, atau pasar kaget.',
            'Lebih aman biar kendaraan nggak telanjur masuk gang sempit susah putar balik.',
          ],
        },
      ],
      takeaway: [
        'Mengecek tampilan jalan lewat fitur Street View sebelum berangkat bisa membantu memastikan apakah rute yang diarahkan aplikasi bisa dilewati kendaraanmu.',
        'Atur mode kendaraan di aplikasi peta (mobil vs motor) supaya rute nggak keliru masuk gang kecil.',
      ],
      researchedAt: '2026-12-03T00:00:00.000Z',
    },
    coverImageAlt:
      'Jalan lingkungan perumahan Indonesia yang teduh dengan pepohonan dan cahaya matahari pagi',
    coverPrompt:
      'Realistic everyday Indonesian street lifestyle photography, 1:1 square framing, a quiet narrow paved Indonesian neighborhood street branching off a wider road lined with tropical trees and tiled-roof houses, warm morning sunlight, peaceful travel mood, no text, no street signs with text, no logos, no human faces',
  },

  // 16 (K36) — Mobilitas & Gaya Hidup (Ringan)
  {
    code: 'K36',
    category: 'Mobilitas',
    jenisKartu: 'RINGAN',
    kategoriIndustri: 'Travel',
    tujuanInsight: '',
    title: 'Packing liburan: nyicil jauh hari atau ngebut malam sebelumnya?',
    narrative:
      'Besok pagi sudah jadwal berangkat liburan. Ada yang kopernya sudah rapi dan terkunci dari tiga hari sebelumnya, ada juga yang baru mulai milih baju pas tengah malam.',
    question: 'Gaya packing mana yang paling menggambarkan dirimu?',
    options: [
      { id: 'A', label: 'Nyicil dari beberapa hari sebelumnya' },
      { id: 'B', label: 'Ngebut malam sebelum berangkat' },
    ],
    research: {
      pemicuTerkini:
        'Persiapan sebelum mudik atau liburan selalu memunculkan dua gaya kontras: tenang jauh-jauh hari atau penuh adrenalin malam sebelum berangkat.',
      fakta: [],
      argumenPerOpsi: [
        {
          optionId: 'A',
          teamName: 'Tim siap awal',
          alasan: [
            'Minim risiko barang ketinggalan dan malam sebelum berangkat bisa tidur nyenyak.',
            'Masih ada waktu kalau baju favorit belum dicuci atau perlu beli perlengkapan.',
          ],
        },
        {
          optionId: 'B',
          teamName: 'Tim sistem kebut semalam',
          alasan: [
            'Pilihan baju dan cuaca tujuan sudah lebih pasti, plus barang harian masih dipakai sampai malam.',
            'Justru lebih cepat selesai karena dikejar waktu tanpa kebanyakan mikir.',
          ],
        },
      ],
      takeaway: [
        'Menyimpan daftar barang bawaan standar di catatan HP bikin packing mendadak jauh lebih cepat tanpa takut ada barang penting yang ketinggalan.',
        'Siapkan dokumen perjalanan dan charger di kantong paling luar biar gampang dicek terakhir kali.',
      ],
      researchedAt: '2026-12-03T00:00:00.000Z',
    },
    coverImageAlt:
      'Koper terbuka di atas tempat tidur dengan lipatan pakaian rapi, kacamata hitam, dan tas kecil',
    coverPrompt:
      'Realistic everyday Indonesian travel lifestyle photography, 1:1 square framing, an open soft-shell suitcase on a neatly made bed filled with folded casual clothes, a small toiletry pouch, sandals, and sunglasses under warm bedroom lamp light, no text, no logos, no human faces',
  },

  // 17 (K37) — Nilai & Brand (INSIGHT — Sikap, pasangan K38)
  {
    code: 'K37',
    pairedCardCode: 'K38',
    pairRole: 'attitude',
    category: 'Brand',
    jenisKartu: 'INSIGHT',
    kategoriIndustri: 'Ritel',
    tujuanInsight:
      'Mengukur preferensi sikap (attitude) konsumen saat memilih pakaian di bujet setara: ketahanan bahan dasar vs kesesuaian tren model terbaru',
    title: 'Beli baju baru: pilih bahan awet atau model yang lagi tren?',
    narrative:
      'Anggap bujet belanjamu Rp200.000. Di toko, ada dua pilihan: pakaian model dasar yang bahannya tebal dan awet bertahun-tahun, atau baju model terbaru yang lagi ramai tapi bahannya standar.',
    question: 'Kalau harganya sama, mana yang lebih kamu utamakan saat beli pakaian?',
    options: [
      { id: 'A', label: 'Bahan awet dan nyaman dipakai lama' },
      { id: 'B', label: 'Model yang lagi tren dan stylish' },
      { id: 'C', label: 'Cari yang tengah-tengah aja' },
    ],
    research: {
      pemicuTerkini:
        'Tren fashion berganti makin cepat di media sosial, sementara harga pakaian yang awet bikin pembeli makin selektif membagi bujet.',
      fakta: [
        {
          teks: 'Riset konsumen ritel mencatat kualitas bahan dan kenyamanan masih menjadi pertimbangan utama pembeli pakaian di Indonesia selain harga.',
          sumber: 'Katadata Insight Center',
          tahun: '2025',
          url: 'https://katadata.co.id',
        },
      ],
      argumenPerOpsi: [
        {
          optionId: 'A',
          teamName: 'Tim awet dipakai',
          alasan: [
            'Nyaman dipakai berulang kali di cuaca tropis tanpa cepat melar atau pudar.',
            'Model dasar nggak gampang ketinggalan zaman dan lebih hemat dalam jangka panjang.',
          ],
        },
        {
          optionId: 'B',
          teamName: 'Tim ikut tren',
          alasan: [
            'Bikin tampilan terasa segar, percaya diri, dan pas dipakai buat acara atau foto terbaru.',
            'Baju model dasar sudah banyak di lemari, jadi sesekali ingin potongan yang beda.',
          ],
        },
        {
          optionId: 'C',
          teamName: 'Tim fleksibel',
          alasan: [
            'Tergantung kebutuhan: bahan awet untuk baju harian, model tren untuk acara khusus.',
            'Lebih suka cari model modern yang potongannya tetap aman dipakai beberapa tahun.',
          ],
        },
      ],
      takeaway: [
        'Pakaian model polos dengan bahan berkualitas biasanya lebih mudah dipadupadankan sehingga biaya per pemakaiannya jauh lebih hemat.',
        'Periksa jahitan kerah dan ketebalan kain saat memilih pakaian agar tidak cepat berubah bentuk.',
      ],
      researchedAt: '2026-12-03T00:00:00.000Z',
    },
    coverImageAlt:
      'Deretan pakaian katun polos warna netral tergantung rapi di rak kayu toko baju',
    coverPrompt:
      'Realistic everyday Indonesian retail lifestyle photography, 1:1 square framing, a wooden clothing rack with folded and hung cotton basic shirts in neutral earth tones beside textured modern patterned garments, warm natural boutique lighting, no price tags with text, no logos, no human faces',
  },

  // 18 (K38) — Nilai & Brand (INSIGHT — Perilaku, pasangan K37)
  {
    code: 'K38',
    pairedCardCode: 'K37',
    pairRole: 'behavior',
    category: 'Brand',
    jenisKartu: 'INSIGHT',
    kategoriIndustri: 'Ritel',
    tujuanInsight:
      'Validasi perilaku nyata (behavior) pembelian pakaian terakhir konsumen dibanding preferensi awet vs tren pada K37',
    title: 'Baju terakhir yang kamu beli: lebih ke awet atau ikut tren?',
    narrative:
      'Pas lagi jalan di mal atau scroll toko online, keputusan beli sering dipengaruhi diskon atau lapar mata. Coba ingat satu pakaian yang terakhir kali kamu beli buat diri sendiri.',
    question: 'Pakaian terakhir yang kamu beli itu lebih masuk ke kategori mana?',
    options: [
      { id: 'A', label: 'Pakaian polos / dasar yang awet' },
      { id: 'B', label: 'Pakaian model kekinian / lagi tren' },
      { id: 'C', label: 'Gabungan keduanya' },
      { id: 'D', label: 'Lupa / sudah lama nggak beli baju' },
    ],
    research: {
      pemicuTerkini:
        'Antara niat beli baju awet dan godaan potongan lucu saat diskon sering kali menghasilkan isi keranjang belanja yang berbeda.',
      fakta: [
        {
          teks: 'Laporan belanja fashion lokal menunjukkan promo ritel dan media sosial sering memengaruhi keputusan akhir pembeli di luar rencana awal.',
          sumber: 'GoodStats',
          tahun: '2025',
          url: 'https://goodstats.id',
        },
      ],
      argumenPerOpsi: [
        {
          optionId: 'A',
          teamName: 'Tim beli awet',
          alasan: [
            'Beli kaus, kemeja, atau celana dasar pengganti baju harian yang sudah usang.',
            'Sengaja pilih warna netral dan kain adem biar sering kepakai.',
          ],
        },
        {
          optionId: 'B',
          teamName: 'Tim beli tren',
          alasan: [
            'Tertarik model yang lagi ramai di media sosial atau dipakai buat acara tertentu.',
            'Harga promonya menarik jadi langsung beli buat ganti suasana lemari.',
          ],
        },
        {
          optionId: 'C',
          teamName: 'Tim tengah-tengah',
          alasan: [
            'Cari potongan yang lagi disukai tapi tetap cek ketebalan dan kenyamanan bahannya.',
            'Cocok dipakai santai sekaligus tetap rapi buat kerja atau nongkrong.',
          ],
        },
        {
          optionId: 'D',
          teamName: 'Tim lewati',
          alasan: [
            'Masih memakai koleksi lemari yang ada dan belum berencana belanja baju baru.',
            'Terakhir belanja pakaian bukan buat diri sendiri, melainkan kado atau keluarga.',
          ],
        },
      ],
      takeaway: [
        'Mengecek label bahan kain sebelum membeli membantu memperkirakan apakah pakaian tersebut nyaman dipakai di cuaca panas dan tahan lama setelah dicuci.',
        'Coba bayangkan minimal tiga pasang bawahan atau atasan yang sudah ada sebelum membeli baju baru.',
      ],
      researchedAt: '2026-12-03T00:00:00.000Z',
    },
    coverImageAlt:
      'Tumpukan baju baru terlipat rapi di atas tempat tidur dekat tas belanja kertas polos',
    coverPrompt:
      'Realistic everyday Indonesian home lifestyle photography, 1:1 square framing, neatly folded casual cotton t-shirts and a stylish jacket stacked next to a plain kraft paper shopping bag on a light linen bedsheet, soft natural daylight, no text, no logos, no human faces',
  },

  // 19 (K39) — Teknologi & Layanan (Ringan)
  {
    code: 'K39',
    category: 'Teknologi',
    jenisKartu: 'RINGAN',
    kategoriIndustri: 'Teknologi',
    tujuanInsight: '',
    title: 'Baterai HP tinggal 20%: langsung cas atau tunggu sekarat?',
    narrative:
      'Indikator baterai HP sudah berubah merah di angka 20%. Ada yang langsung panik cari colokan biar aman, ada juga yang santai aja sampai baterai tinggal di bawah 5% baru dicas.',
    question: 'Kebiasaan ngecas HP kamu lebih sering yang mana?',
    options: [
      { id: 'A', label: 'Langsung cas pas menyentuh 20%' },
      { id: 'B', label: 'Tunggu sampai hampir habis baru cas' },
    ],
    research: {
      pemicuTerkini:
        'Ketergantungan pada ponsel untuk kerja, bayar QRIS, dan transportasi bikin kebiasaan mengisi daya jadi rutinitas yang beda-beda di tiap orang.',
      fakta: [],
      argumenPerOpsi: [
        {
          optionId: 'A',
          teamName: 'Tim main aman',
          alasan: [
            'Nggak mau ambil risiko HP mati mendadak saat butuh pesan ojol atau bayar nontunai.',
            'Mengecas sebelum kosong bikin baterai lebih awet dipakai bertahun-tahun.',
          ],
        },
        {
          optionId: 'B',
          teamName: 'Tim tetes terakhir',
          alasan: [
            'Malas terikat kabel colokan selama HP masih kuat dipakai menyelesaikan aktivitas.',
            'Merasa lebih praktis ngecas sekali penuh saat benar-benar sudah hampir habis.',
          ],
        },
      ],
      takeaway: [
        'Menjaga baterai ponsel di rentang 20% hingga 80% sebenarnya lebih ramah untuk menjaga kesehatan baterai jangka panjang dibanding membiarkannya kosong total.',
        'Hindari memakai HP sambil dicas di tempat panas agar kesehatan baterai tidak cepat turun.',
      ],
      researchedAt: '2026-12-03T00:00:00.000Z',
    },
    coverImageAlt:
      'Ponsel terhubung ke kabel pengisi daya di atas meja nakas kayu kamar tidur',
    coverPrompt:
      'Realistic everyday Indonesian home tech photography, 1:1 square framing, a sleek unbranded smartphone plugged into a clean white USB charging cable resting on a wooden bedside table beside a small lamp and ceramic coaster, soft evening indoor light, no readable text, no logos, no human faces',
  },

  // 20 (K40) — Teknologi & Layanan (Ringan)
  {
    code: 'K40',
    category: 'Teknologi',
    jenisKartu: 'RINGAN',
    kategoriIndustri: 'Teknologi',
    tujuanInsight: '',
    title: 'Aplikasi minta update: langsung diperbarui atau nanti aja?',
    narrative:
      'Tiap buka toko aplikasi, selalu ada deretan aplikasi yang minta di-update. Kamu tipe yang rajin klik update biar dapat fitur terbaru, atau dibiarin aja selama aplikasinya masih jalan?',
    question: 'Kalau lihat notifikasi update aplikasi, biasanya kamu ngapain?',
    options: [
      { id: 'A', label: 'Langsung update semua' },
      { id: 'B', label: 'Biarin aja selama masih bisa dibuka' },
    ],
    research: {
      pemicuTerkini:
        'Notifikasi pembaruan aplikasi muncul hampir setiap pekan, memicu dilema antara fitur dan keamanan terbaru versus kuota serta penyimpanan HP.',
      fakta: [],
      argumenPerOpsi: [
        {
          optionId: 'A',
          teamName: 'Tim selalu terbaru',
          alasan: [
            'Lebih tenang karena celah keamanan dan bug lama langsung diperbaiki pengembang.',
            'Suka mencoba fitur baru dan nggak risih lihat angka notifikasi menumpuk.',
          ],
        },
        {
          optionId: 'B',
          teamName: 'Tim nggak rusak jangan diubah',
          alasan: [
            'Hemat memori penyimpanan dan kuota internet, apalagi kalau versi lama masih lancar.',
            'Khawatir tampilan baru malah bikin bingung atau aplikasinya jadi lebih berat.',
          ],
        },
      ],
      takeaway: [
        'Pembaruan aplikasi tidak hanya membawa tampilan baru, tetapi juga sering berisi perbaikan celah keamanan untuk melindungi data di ponselmu.',
        'Aktifkan pembaruan otomatis khusus saat tersambung Wi-Fi biar hemat kuota seluler.',
      ],
      researchedAt: '2026-12-03T00:00:00.000Z',
    },
    coverImageAlt:
      'Ponsel diletakkan di atas meja kerja kayu sebelah cangkir kopi dengan pencahayaan pagi',
    coverPrompt:
      'Realistic everyday Indonesian desk photography, 1:1 square framing, an unbranded smartphone lying neatly on a light oak desk next to a notebook, glasses, and a small potted succulent near a bright window, clean modern tech lifestyle aesthetic, no readable text, no app logos, no human faces',
  },
];

export const BATCH_K21_K40_POLL_SEEDS: Batch2SeedPollEntry[] = RAW_BATCH2_SPECS.map((spec) => {
  const codeLower = spec.code.toLowerCase();
  const slides = buildSlidesFromResearch({
    title: spec.title,
    narrative: spec.narrative,
    research: spec.research,
    options: spec.options,
  });

  return {
    code: spec.code,
    pairedCardCode: spec.pairedCardCode,
    pairRole: spec.pairRole ?? null,
    payload: {
      title: spec.title,
      category: spec.category,
      context: spec.narrative,
      narrative: spec.narrative,
      question: spec.question,
      options: spec.options,
      allowMultiple: false,
      isScale: false,
      research: spec.research,
      generationError: null,
      coverImageUrl: `/uploads/poll-covers/${codeLower}.webp`,
      coverImagePrompt: spec.coverPrompt,
      coverImageAlt: spec.coverImageAlt,
      coverNeedsPhoto: false,
      coverPhotoStatus: 'ready',
      coverPhotoError: null,
      coverIsAiGenerated: true,
      slides,
      isSponsored: false,
      sponsorName: null,
      status: 'published',
      scheduledAt: null,
      isPollOfTheDay: false,
      tujuanInsight: spec.tujuanInsight,
      jenisKartu: spec.jenisKartu,
      kategoriIndustri: spec.kategoriIndustri,
      pertanyaanPerilakuTerkait: null,
      pairedCardId: spec.pairedCardCode ? `poll-${spec.pairedCardCode.toLowerCase()}` : null,
      pairRole: spec.pairRole ?? null,
    },
  };
});
