import {
  buildSlidesFromResearch,
  type DebateCardKind,
  type DebateCardResearch,
  type DebatePollOption,
  type IndustryCategory,
} from '../lib/pollDebateTypes.ts';
import type { SaveDebateCardInput } from './debatePollStore.ts';

export interface SeedDebatePollEntry {
  code: string; // K01 .. K20
  pairedCardCode?: string;
  payload: SaveDebateCardInput;
}

interface RawSeedSpec {
  code: string;
  pairedCardCode?: string;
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

const RAW_SPECS: RawSeedSpec[] = [
  {
    code: 'K01',
    category: 'Makanan',
    jenisKartu: 'RINGAN',
    kategoriIndustri: 'F&B',
    tujuanInsight: '',
    title: 'Martabak tebal atau tipis kering?',
    narrative:
      'Sekotak martabak manis baru dibuka dan aromanya langsung semerbak. Ada yang ngincer potongan tengah yang empuk, ada juga yang berburu pinggiran kriuk.',
    question: 'Kalau topping-nya sama persis, potongan mana yang duluan kamu comot?',
    options: [
      { id: 'A', label: 'Tebal empuk' },
      { id: 'B', label: 'Tipis kering' },
    ],
    research: {
      pemicuTerkini:
        'Banyak gerai martabak kini menjual loyang khusus tipis kering terpisah dari versi klasik karena dua tim tekstur ini sama-sama laris.',
      fakta: [],
      argumenPerOpsi: [
        {
          optionId: 'A',
          teamName: 'Tim tebal',
          alasan: [
            'Adonan bersarang menyerap mentega dan topping lebih maksimal.',
            'Satu dua potong sudah kenyang dan tetap empuk saat dihangatkan.',
          ],
        },
        {
          optionId: 'B',
          teamName: 'Tim kriuk',
          alasan: [
            'Tekstur renyah terasa ringan seperti camilan dan nggak bikin enek.',
            'Rasa karamelisasi pinggiran lebih keluar dan praktis dimakan ramai-ramai.',
          ],
        },
      ],
      takeaway: [
        'Hangatkan martabak tebal di teflon tertutup api kecil dua menit agar empuk lagi.',
        'Martabak tipker paling pas disantap sebelum uap kotak bikin kulitnya melempem.',
      ],
      researchedAt: '2026-11-28T00:00:00.000Z',
    },
    coverImageAlt:
      'Sekotak martabak manis dengan potongan tebal empuk dan pinggiran tipis kering berdampingan',
    coverPrompt:
      'Editorial food photography of open cardboard box of Indonesian martabak manis showing thick fluffy slices and crispy tipker edge side by side',
  },
  {
    code: 'K02',
    category: 'Makanan',
    jenisKartu: 'RINGAN',
    kategoriIndustri: 'F&B',
    tujuanInsight: '',
    title: 'Bikin es kopi: langsung jadi atau rendam semalam?',
    narrative:
      'Lagi pengin es kopi racikan sendiri di rumah. Kamu bisa seduh kopi panas langsung ke atas es batu biar instan, atau rendam bubuk kopi dari malam supaya paginya tinggal tuang.',
    question: 'Kalau lagi bikin es kopi sendiri, kamu tim yang mana?',
    options: [
      { id: 'A', label: 'Seduh langsung di atas es' },
      { id: 'B', label: 'Rendam dari semalam' },
      { id: 'C', label: 'Beli jadi aja' },
    ],
    research: {
      pemicuTerkini:
        'Tren ngopi rumahan makin ramai di tengah naiknya harga kopi kafe, bikin metode seduh cepat dan cold brew sering dibanding-bandingkan.',
      fakta: [],
      argumenPerOpsi: [
        {
          optionId: 'A',
          teamName: 'Tim sat-set',
          alasan: [
            'Langsung jadi dalam lima menit tanpa harus direncanakan dari malam.',
            'Aroma wangi biji kopi lebih tajam karena diseduh air panas dulu.',
          ],
        },
        {
          optionId: 'B',
          teamName: 'Tim prep malam',
          alasan: [
            'Pagi hari tinggal tuang ke gelas saat buru-buru berangkat kerja.',
            'Rasanya lebih halus dan satu botol cukup untuk stok beberapa hari.',
          ],
        },
        {
          optionId: 'C',
          teamName: 'Tim lewat dulu',
          alasan: [
            'Beli jadi di kedai atau minimarket bebas repot cuci alat seduh.',
            'Sebagian orang menghindari kafein atau lebih suka teh dan minuman lain.',
          ],
        },
      ],
      takeaway: [
        'Kurangi sepertiga air panas dan ganti es batu agar kopi seduh cepat nggak hambar.',
        'Cold brew paling pas direndam semalaman; terlalu lama rasanya mudah jadi pahit.',
      ],
      researchedAt: '2026-11-28T00:00:00.000Z',
    },
    coverImageAlt:
      'Es kopi seduh langsung di atas es batu di samping botol kaca cold brew di dapur pagi',
    coverPrompt:
      'Editorial lifestyle photography of iced coffee poured over ice next to overnight cold brew glass jar in morning sunlit Indonesian kitchen',
  },
  {
    code: 'K03',
    category: 'Keuangan',
    jenisKartu: 'RINGAN',
    kategoriIndustri: 'F&B',
    tujuanInsight: '',
    title: 'Makan bareng teman, patungan bonnya gimana?',
    narrative:
      'Lagi makan bareng di satu meja, ada teman yang cuma pesan nasi sama telur, sementara yang lain kalap tambah lauk dan minuman. Pas bon datang, muncul dua cara bayar yang sama-sama masuk akal.',
    question: 'Kalau harga pesanan beda jauh, kamu paling nyaman split bill pakai cara apa?',
    options: [
      { id: 'A', label: 'Bagi rata aja biar praktis' },
      { id: 'B', label: 'Bayar sesuai pesanan' },
    ],
    research: {
      pemicuTerkini:
        'Etika split bill sering ramai dibahas saat makan ramai-ramai di kafe dengan selisih harga menu dan pajak layanan yang cukup besar.',
      fakta: [],
      argumenPerOpsi: [
        {
          optionId: 'A',
          teamName: 'Tim bagi rata',
          alasan: [
            'Bayar di kasir jauh lebih cepat tanpa membedah struk panjang satu per satu.',
            'Cocok saat banyak menu tengah yang dicicipi bareng dan suasana santai.',
          ],
        },
        {
          optionId: 'B',
          teamName: 'Tim hitung detail',
          alasan: [
            'Lebih adil buat teman yang sedang berhemat atau porsinya sedikit.',
            'Semua bebas pesan menu favorit tanpa merasa membebani teman lain.',
          ],
        },
      ],
      takeaway: [
        'Sepakati cara bayar sebelum memesan jika ada menu berbagi dan menu personal.',
        'Saat hitung detail, bagi pajak dan service charge proporsional sesuai subtotal.',
      ],
      researchedAt: '2026-11-28T00:00:00.000Z',
    },
    coverImageAlt:
      'Meja makan bersama di restoran Indonesia dengan aneka hidangan, es teh, dan struk tagihan',
    coverPrompt:
      'Editorial candid photography of shared Indonesian restaurant dining table with dishes, iced tea, and paper receipt',
  },
  {
    code: 'K04',
    category: 'Keuangan',
    jenisKartu: 'RINGAN',
    kategoriIndustri: 'Travel',
    tujuanInsight: '',
    title: 'Patungan vila liburan, kumpulin uang kapan?',
    narrative:
      'Vila buat staycation bareng teman akhirnya ketemu! Ada yang lebih tenang kalau patungan dikumpulkan sebelum booking, ada juga yang santai ditalangi satu orang dulu baru ditransfer belakangan.',
    question: 'Kalau urusan patungan penginapan bareng, kamu lebih nyaman transfer kapan?',
    options: [
      { id: 'A', label: 'Sebelum di-booking' },
      { id: 'B', label: 'Setelah di-booking' },
    ],
    research: {
      pemicuTerkini:
        'Libur panjang dan tren staycation rombongan sering memicu drama klasik soal anggota yang batal mendadak atau telat melunasi talangan.',
      fakta: [],
      argumenPerOpsi: [
        {
          optionId: 'A',
          teamName: 'Tim kumpul dulu',
          alasan: [
            'Komitmen semua peserta jelas sejak awal sehingga risiko batal kecil.',
            'Tidak membebani arus kas satu orang dan bebas sungkan menagih teman.',
          ],
        },
        {
          optionId: 'B',
          teamName: 'Tim ganti belakangan',
          alasan: [
            'Vila bagus di tanggal favorit cepat penuh, jadi harus segera dikunci.',
            'Nominal patungan sudah pasti sesuai invoice resmi dan promo masuk.',
          ],
        },
      ],
      takeaway: [
        'Pasang tenggat transfer tegas di grup dan sepakati aturan batal sebelum bayar.',
        'Kalau ditalangi dulu, minta semua peserta kirim konfirmasi tertulis di grup.',
      ],
      researchedAt: '2026-11-28T00:00:00.000Z',
    },
    coverImageAlt:
      'Vila liburan tropis Indonesia dengan kolam renang cerah dan tas akhir pekan',
    coverPrompt:
      'Editorial travel photography of cozy tropical Indonesian vacation villa with sunlit swimming pool and weekend bags',
  },
  {
    code: 'K05',
    category: 'Kerja',
    jenisKartu: 'RINGAN',
    kategoriIndustri: 'Teknologi',
    tujuanInsight: '',
    title: 'Update kerjaan rutin: cukup chat atau perlu meeting?',
    narrative:
      'Tim cuma butuh update soal mana kerjaan yang sudah beres dan mana yang lagi macet. Lewat chat bisa dibaca pas senggang, tapi meeting singkat bikin semua bisa langsung tanya-jawab.',
    question: 'Untuk update rutin yang nggak darurat, kamu lebih milih lewat apa?',
    options: [
      { id: 'A', label: 'Chat di grup aja' },
      { id: 'B', label: 'Quick call / rapat singkat' },
    ],
    research: {
      pemicuTerkini:
        'Pola kerja hybrid dan remote membuat keluhan soal rapat yang sebenarnya cukup lewat chat terus jadi obrolan pekerja kantoran.',
      fakta: [],
      argumenPerOpsi: [
        {
          optionId: 'A',
          teamName: 'Tim chat grup',
          alasan: [
            'Fokus kerja tidak terpotong karena tiap orang bisa balas di sela tugas.',
            'Semua update terdokumentasi tertulis sehingga gampang dicari ulang.',
          ],
        },
        {
          optionId: 'B',
          teamName: 'Tim ngobrol langsung',
          alasan: [
            'Hambatan cepat terurai dalam sepuluh menit daripada chat saling tunggu.',
            'Nada bicara dan konteks lebih jelas sehingga minim salah tangkap.',
          ],
        },
      ],
      takeaway: [
        'Pakai chat untuk laporan satu arah, dan rapat singkat saat butuh keputusan cepat.',
        'Batasi rapat update maksimal 15 menit dengan agenda jelas agar tidak melebar.',
      ],
      researchedAt: '2026-11-28T00:00:00.000Z',
    },
    coverImageAlt:
      'Meja kerja bersama dengan laptop, kopi, headphone, dan ponsel di ruang kantor modern',
    coverPrompt:
      'Editorial workplace photography in modern Jakarta coworking desk with laptop, coffee, headphones, and smartphone',
  },
  {
    code: 'K06',
    category: 'Kerja',
    jenisKartu: 'RINGAN',
    kategoriIndustri: 'Teknologi',
    tujuanInsight: '',
    title: 'Chat kerja pas jam pulang: kirim malam atau besok pagi?',
    narrative:
      'Jam kantor sudah kelar, tapi kamu baru keinget satu hal buat rekan kerja, padahal jawabannya baru dibutuhin besok siang. Kirim sekarang mumpung ingat, atau tahan dulu biar nggak ganggu istirahatnya?',
    question: 'Kalau pesannya nggak mendesak, kapan biasanya kamu kirim?',
    options: [
      { id: 'A', label: 'Kirim malam ini aja' },
      { id: 'B', label: 'Tunggu besok pagi' },
    ],
    research: {
      pemicuTerkini:
        'Batas sehat antara jam kerja dan istirahat makin sering dibahas karena aplikasi chat kerja aktif seharian di ponsel pribadi.',
      fakta: [],
      argumenPerOpsi: [
        {
          optionId: 'A',
          teamName: 'Tim lepas beban',
          alasan: [
            'Detail penting tidak keburu lupa besok pagi saat agenda mulai padat.',
            'Bisa tulis catatan untuk dibalas besok jam kerja agar penerima santai.',
          ],
        },
        {
          optionId: 'B',
          teamName: 'Tim tunggu pagi',
          alasan: [
            'Notifikasi kerja malam tetap bikin kepikiran meski tidak mendesak.',
            'Menghargai waktu istirahat rekan membantu budaya tim lebih sehat.',
          ],
        },
      ],
      takeaway: [
        'Pakai fitur jadwal kirim di chat atau email agar masuk tepat saat jam kantor.',
        'Jika terpaksa kirim malam, tulis "balas besok aja" di baris paling pertama.',
      ],
      researchedAt: '2026-11-28T00:00:00.000Z',
    },
    coverImageAlt:
      'Ponsel dan laptop tertutup di atas meja samping tempat tidur kamar apartemen saat senja',
    coverPrompt:
      'Editorial lifestyle photography of cozy Indonesian apartment bedroom at dusk with smartphone and closed laptop on bedside table',
  },
  {
    code: 'K07',
    category: 'Keluarga',
    jenisKartu: 'RINGAN',
    kategoriIndustri: 'Teknologi',
    tujuanInsight: '',
    title: 'Latihan listening bahasa asing: intip teks atau tebak dulu?',
    narrative:
      'Pas lagi latihan listening, ada satu kalimat yang pelafalannya susah banget ketangkap. Transkrip teksnya memang ada, tapi kapan kamu membukanya bakal ngaruh ke cara belajarmu.',
    question: 'Pas mutar rekaman audio baru, kapan kamu mulai baca teksnya?',
    options: [
      { id: 'A', label: 'Langsung buka dari awal' },
      { id: 'B', label: 'Dengar dulu baru intip' },
    ],
    research: {
      pemicuTerkini:
        'Banyak pelajar belajar bahasa asing mandiri lewat podcast dan aplikasi yang sudah menyediakan transkrip otomatis di layar.',
      fakta: [],
      argumenPerOpsi: [
        {
          optionId: 'A',
          teamName: 'Tim sambil baca',
          alasan: [
            'Otak langsung mencocokkan bentuk tulisan kata dengan pelafalan asli.',
            'Lebih cepat paham alur cerita sehingga tidak mudah frustrasi di tengah.',
          ],
        },
        {
          optionId: 'B',
          teamName: 'Tim tes kuping',
          alasan: [
            'Melatih telinga menangkap makna konteks seperti obrolan nyata.',
            'Kata yang gagal ditebak lebih nempel di ingatan saat dicek belakangan.',
          ],
        },
      ],
      takeaway: [
        'Coba 3 putaran: dengar tanpa teks, ulangi sambil cek transkrip, lalu tutup lagi.',
        'Memperlambat audio sedikit membantu menangkap bunyi kata sambung yang cepat.',
      ],
      researchedAt: '2026-11-28T00:00:00.000Z',
    },
    coverImageAlt:
      'Pelajar memakai headphone belajar bahasa asing dengan buku catatan dan tablet di meja kayu',
    coverPrompt:
      'Editorial study photography of young Indonesian student at sunny wooden desk wearing headphones with notebook and tablet',
  },
  {
    code: 'K08',
    category: 'Keluarga',
    jenisKartu: 'RINGAN',
    kategoriIndustri: 'F&B',
    tujuanInsight: '',
    title: 'Simpan resep keluarga: tulis takaran atau rekam video?',
    narrative:
      'Perkedel bikinan rumah teksturnya selalu pas, tapi pas ditanya resepnya jawabannya cuma "seikhlasnya" atau "secukupnya". Biar nggak hilang ditelan zaman, kamu mau abadikan cara bikinnya.',
    question: 'Kalau cuma bisa simpan satu versi resep andalan keluarga, kamu pilih format apa?',
    options: [
      { id: 'A', label: 'Catatan resep tertulis' },
      { id: 'B', label: 'Video singkat cara bikinnya' },
    ],
    research: {
      pemicuTerkini:
        'Banyak anak muda perantau mulai mendokumentasikan masakan rumahan orang tua agar cita rasa khas keluarga tetap bisa dibuat ulang.',
      fakta: [],
      argumenPerOpsi: [
        {
          optionId: 'A',
          teamName: 'Tim catat detail',
          alasan: [
            'Daftar bahan dan takaran langsung terbaca sekilas saat belanja.',
            'Praktis dibuka saat tangan sibuk memasak tanpa bolak-balik jeda video.',
          ],
        },
        {
          optionId: 'B',
          teamName: 'Tim rekam aksi',
          alasan: [
            'Menangkap detail yang susah ditulis: warna tumisan, tekstur, dan api.',
            'Langsung terlihat ukuran "secukupnya" versi tangan orang tua sendiri.',
          ],
        },
      ],
      takeaway: [
        'Tuang bumbu ke sendok dulu sebelum masuk wajan agar takarannya bisa dicatat.',
        'Simpan salinan resep di cloud atau grup keluarga agar aman saat ganti HP.',
      ],
      researchedAt: '2026-11-28T00:00:00.000Z',
    },
    coverImageAlt:
      'Perkedel rumahan di samping buku resep tulisan tangan dan ponsel di atas penyangga dapur',
    coverPrompt:
      'Editorial kitchen photography of homemade Indonesian perkedel potato fritters beside handwritten recipe book and smartphone on stand',
  },
  {
    code: 'K09',
    category: 'Hiburan',
    jenisKartu: 'RINGAN',
    kategoriIndustri: 'Teknologi',
    tujuanInsight: '',
    title: 'Nonton film asing: subtitle atau dubbing Indonesia?',
    narrative:
      'Film yang mau kamu tonton punya opsi audio asli dan dubbing bahasa Indonesia. Ceritanya sama persis, tapi fokus matamu bisa beda antara baca teks bawah layar atau mantengin ekspresi aktornya.',
    question: 'Kalau dua-duanya tersedia, versi mana yang langsung kamu putar?',
    options: [
      { id: 'A', label: 'Subtitle' },
      { id: 'B', label: 'Dubbing Indonesia' },
    ],
    research: {
      pemicuTerkini:
        'Platform streaming besar kini rutin merilis sulih suara bahasa Indonesia untuk film, anime, dan drama populer sejak hari pertama tayang.',
      fakta: [],
      argumenPerOpsi: [
        {
          optionId: 'A',
          teamName: 'Tim audio original',
          alasan: [
            'Emosi, intonasi, dan kualitas akting suara asli terasa paling natural.',
            'Nuansa lelucon budaya tetap utuh sambil melatih telinga bahasa asing.',
          ],
        },
        {
          optionId: 'B',
          teamName: 'Tim sulih suara',
          alasan: [
            'Mata fokus penuh ke visual dan ekspresi tanpa melirik teks bawah.',
            'Lebih santai diputar sambil makan, beberes rumah, atau bareng orang tua.',
          ],
        },
      ],
      takeaway: [
        'Atur ukuran dan latar subtitle di setelan aplikasi supaya mata tidak cepat lelah.',
        'Pada film animasi, gerak bibir dubbing lokal umumnya terasa lebih mulus.',
      ],
      researchedAt: '2026-11-28T00:00:00.000Z',
    },
    coverImageAlt:
      'Suasana menonton film di ruang keluarga dengan sofa nyaman, semangkuk popcorn, dan cahaya layar TV',
    coverPrompt:
      'Editorial cozy Indonesian living room movie night photography with sofa, popcorn bowl, and warm TV screen glow',
  },
  {
    code: 'K10',
    category: 'Hiburan',
    jenisKartu: 'RINGAN',
    kategoriIndustri: 'Teknologi',
    tujuanInsight: '',
    title: 'Nonton video panjang: speed normal atau dicepetin?',
    narrative:
      'Podcast atau video obrolan yang ditunggu-tunggu akhirnya tayang! Topiknya seru abis, tapi pembicaranya ngomong pelan dan banyak jeda.',
    question: 'Biar makin asyik nonton video durasi panjang, kamu biasa atur kecepatannya gimana?',
    options: [
      { id: 'A', label: 'Kecepatan normal (1x)' },
      { id: 'B', label: 'Dicepetin (1.25x – 2x)' },
      { id: 'C', label: 'Tergantung bagiannya' },
    ],
    research: {
      pemicuTerkini:
        'Fitur percepat video dan pesan suara makin sering dipakai penonton yang ingin menuntaskan obrolan panjang di sela waktu luang.',
      fakta: [],
      argumenPerOpsi: [
        {
          optionId: 'A',
          teamName: 'Tim nikmati alur',
          alasan: [
            'Tempo bercerita, jeda komedi, dan suasana santai tetap terasa natural.',
            'Nyaman jadi teman kerja tanpa bikin kepala terasa diburu-buru.',
          ],
        },
        {
          optionId: 'B',
          teamName: 'Tim gaspol',
          alasan: [
            'Video sejam selesai lebih cepat sehingga makin banyak topik tersimak.',
            'Tempo rapat menjaga fokus saat pembicara bertutur pelan dan banyak jeda.',
          ],
        },
        {
          optionId: 'C',
          teamName: 'Tim fleksibel',
          alasan: [
            'Intro dicepetin, lalu balik normal begitu masuk cerita inti yang seru.',
            'Menyesuaikan gaya bicara narasumber karena tidak semua enak dicepetin.',
          ],
        },
      ],
      takeaway: [
        'Kecepatan 1.25x–1.5x umumnya masih nyaman dicerna; di atas 2x detail mudah lewat.',
        'Di YouTube, tahan layar atau spasi untuk percepat 2x sementara tanpa ubah setelan.',
      ],
      researchedAt: '2026-11-28T00:00:00.000Z',
    },
    coverImageAlt:
      'Penonton menikmati video podcast di tablet menggunakan earbud nirkabel ditemani es teh',
    coverPrompt:
      'Editorial lifestyle photography of young Indonesian person watching video podcast on tablet with wireless earbuds and iced tea',
  },
  {
    code: 'K11',
    pairedCardCode: 'K12',
    category: 'Belanja',
    jenisKartu: 'INSIGHT',
    kategoriIndustri: 'Ritel',
    tujuanInsight:
      'Mengukur preferensi sikap (attitude) konsumen antara potongan harga langsung vs poin loyalitas pada nilai nominal setara',
    title: 'Diskon langsung vs poin belanja, pilih mana?',
    narrative:
      'Anggap total belanjaanmu pas Rp100.000 tanpa syarat tambahan. Kamu ditawari diskon langsung Rp10.000 hari ini, atau poin Rp10.000 buat belanja berikutnya.',
    question: 'Kalau cuma boleh ambil satu, promo mana yang paling menggoda buatmu?',
    options: [
      { id: 'A', label: 'Diskon langsung Rp10.000' },
      { id: 'B', label: 'Poin Rp10.000 buat nanti' },
      { id: 'C', label: 'Nggak ambil promo apa-apa' },
    ],
    research: {
      pemicuTerkini:
        'Platform belanja terus menguji potongan harga langsung dibanding koin loyalitas untuk mendorong checkout.',
      fakta: [
        {
          teks: 'Survei Jakpat mencatat 71%–79% konsumen muda Indonesia menjadikan diskon langsung sebagai pemicu utama checkout.',
          sumber: 'Jakpat via Katadata',
          tahun: '2025',
          url: '',
        },
        {
          teks: 'Cashback poin lebih efektif memicu belanja ulang karena pembeli enggan membiarkan poinnya hangus.',
          sumber: 'Jakpat',
          tahun: '2025',
          url: '',
        },
      ],
      argumenPerOpsi: [
        {
          optionId: 'A',
          teamName: 'Tim hemat sekarang',
          alasan: [
            'Total bayar hari ini langsung turun tanpa harus belanja lagi nanti.',
            'Bebas risiko poin kedaluwarsa atau lupa dipakai di toko yang sama.',
          ],
        },
        {
          optionId: 'B',
          teamName: 'Tim nabung poin',
          alasan: [
            'Kalau rutin belanja di aplikasi sama, poin terasa seperti tabungan.',
            'Tumpukan poin bisa digabung promo lain saat belanja bulanan.',
          ],
        },
        {
          optionId: 'C',
          teamName: 'Tim skip promo',
          alasan: [
            'Malas klaim voucher atau daftar member demi potongan yang terasa kecil.',
            'Ingin checkout cepat dan nggak mau terdorong belanja ulang demi poin.',
          ],
        },
      ],
      takeaway: [
        'Diskon langsung lebih fleksibel daripada poin setara karena bebas tanggal hangus.',
        'Jika pilih poin, cek masa berlaku dan batas pemakaian maksimal per transaksi.',
      ],
      researchedAt: '2026-11-28T00:00:00.000Z',
    },
    coverImageAlt:
      'Tas belanja warna-warni, kotak paket rapi, ponsel, dan dompet di atas meja kayu terang',
    coverPrompt:
      'Editorial lifestyle photography of colorful shopping bags, neat parcel boxes, smartphone, and wallet on bright wooden table in Indonesia',
  },
  {
    code: 'K12',
    pairedCardCode: 'K11',
    category: 'Belanja',
    jenisKartu: 'INSIGHT',
    kategoriIndustri: 'Ritel',
    tujuanInsight:
      'Validasi perilaku nyata (behavior) promo yang benar-benar dipakai saat checkout 30 hari terakhir dibanding sikap pada K11',
    title: 'Inget transaksi terakhir: promo apa yang beneran dipakai?',
    narrative:
      'Niat di awal kadang beda sama kenyataan pas checkout. Coba ingat belanja online terakhirmu dalam 30 hari terakhir saat diskon langsung dan cashback poin sama-sama muncul.',
    question: 'Pas kejadian itu, opsi mana yang akhirnya kamu klik?',
    options: [
      { id: 'A', label: 'Diskon langsung' },
      { id: 'B', label: 'Poin belanja' },
      { id: 'C', label: 'Nggak pakai promo' },
      { id: 'D', label: 'Nggak nemu / udah lupa' },
    ],
    research: {
      pemicuTerkini:
        'Kuota harian dan voucher otomatis di checkout sering bikin promo terpilih berbeda dari niat awal.',
      fakta: [
        {
          teks: 'Riset Katadata dan Jakpat mencatat diskon langsung dan gratis ongkir masih mendominasi checkout e-commerce Indonesia.',
          sumber: 'Katadata & Jakpat',
          tahun: '2025',
          url: '',
        },
        {
          teks: 'Cashback poin sering jadi pilihan saat kuota voucher diskon langsung habis atau terbatas metode bayar.',
          sumber: 'GoodStats',
          tahun: '2025',
          url: '',
        },
      ],
      argumenPerOpsi: [
        {
          optionId: 'A',
          teamName: 'Tim pakai potongan',
          alasan: [
            'Langsung pilih voucher yang memangkas total bayar di layar akhir.',
            'Tidak mau pusing kapan lagi belanja di aplikasi yang sama.',
          ],
        },
        {
          optionId: 'B',
          teamName: 'Tim ambil poin',
          alasan: [
            'Kuota cashback poin sering masih ada saat diskon langsung habis.',
            'Biasa kumpulkan koin untuk bayar pulsa, listrik, atau belanja rutin.',
          ],
        },
        {
          optionId: 'C',
          teamName: 'Tim tanpa promo',
          alasan: [
            'Buru-buru beli barang mendesak jadi langsung bayar tanpa cek voucher.',
            'Syarat minimal belanja atau metode bayar voucher tidak cocok.',
          ],
        },
        {
          optionId: 'D',
          teamName: 'Tim lupa promo',
          alasan: [
            'Marketplace memasang voucher otomatis sehingga lupa jenis promonya.',
            'Belum menemui kedua opsi promo bersamaan dalam sebulan terakhir.',
          ],
        },
      ],
      takeaway: [
        'Bandingkan total akhir plus ongkir, karena gratis ongkir sering lebih hemat dari diskon kecil.',
        'Cek ulang voucher otomatis sebelum bayar; voucher toko kadang lebih murah.',
      ],
      researchedAt: '2026-11-28T00:00:00.000Z',
    },
    coverImageAlt:
      'Tangan memegang ponsel di atas meja dekat kotak paket kardus terbuka dan gunting',
    coverPrompt:
      'Editorial photography of Indonesian hands holding smartphone over desk next to open cardboard delivery parcel box and scissors',
  },
  {
    code: 'K13',
    pairedCardCode: 'K14',
    category: 'Keuangan',
    jenisKartu: 'INSIGHT',
    kategoriIndustri: 'Fintech',
    tujuanInsight:
      'Mengukur preferensi sikap (attitude) terhadap metode pelacakan pengeluaran harian: catatan manual vs riwayat aplikasi digital',
    title: 'Mau cek total uang jajan seminggu, enaknya lewat mana?',
    narrative:
      'Lagi penasaran seberapa banyak uang yang lari buat jajan dan ngopi selama seminggu. Ada yang rajin nyatet manual, ada juga yang tinggal scroll riwayat transaksi di aplikasi.',
    question: 'Kalau mau ngecek total pengeluaran jajanmu, cara andalan mana yang bakal kamu pakai?',
    options: [
      { id: 'A', label: 'Catatan pengeluaran sendiri' },
      { id: 'B', label: 'Riwayat mutasi di aplikasi' },
      { id: 'C', label: 'Gabungin keduanya' },
      { id: 'D', label: 'Mending nggak usah dicek' },
    ],
    research: {
      pemicuTerkini:
        'Transaksi QRIS dan e-wallet yang serba cepat bikin jajan harian baru terasa besarnya di akhir pekan.',
      fakta: [
        {
          teks: 'Survei Populix mencatat 42% Gen Z dan Milenial memisahkan pos tabungan, namun 31% masih sering belanja impulsif.',
          sumber: 'Populix via Katadata',
          tahun: '2025',
          url: '',
        },
        {
          teks: 'Survei Nasional OJK–BPS mencatat indeks literasi keuangan Indonesia berada di kisaran 65%–66%.',
          sumber: 'OJK & BPS',
          tahun: '2025',
          url: '',
        },
      ],
      argumenPerOpsi: [
        {
          optionId: 'A',
          teamName: 'Tim catat manual',
          alasan: [
            'Jajan tunai seperti parkir dan warung ikut tercatat rapi.',
            'Menulis nominal sendiri bikin cepat sadar saat mulai boros.',
          ],
        },
        {
          optionId: 'B',
          teamName: 'Tim cek riwayat',
          alasan: [
            'Otomatis terekam tanpa repot input tiap habis scan QRIS.',
            'Aplikasi bank dan e-wallet sudah punya ringkasan kategori belanja.',
          ],
        },
        {
          optionId: 'C',
          teamName: 'Tim kombinasi',
          alasan: [
            'Riwayat aplikasi merekam nontunai, catatan menambal jajan tunai.',
            'Evaluasi mingguan akurat tanpa dana hilang tanpa jejak.',
          ],
        },
        {
          optionId: 'D',
          teamName: 'Tim tutup mata',
          alasan: [
            'Asal tabungan sudah disisihkan di awal, sisa jajan dinikmati saja.',
            'Lebih tenang tidak melihat total jajan kecil yang sudah keluar.',
          ],
        },
      ],
      takeaway: [
        'Pisahkan satu e-wallet khusus jajan mingguan agar batasnya langsung kelihatan.',
        'Luangkan lima menit tiap Minggu malam cek mutasi untuk rem belanja impulsif.',
      ],
      researchedAt: '2026-11-28T00:00:00.000Z',
    },
    coverImageAlt:
      'Meja kafe dengan es kopi, kue kecil, buku catatan saku, pena, dan ponsel',
    coverPrompt:
      'Editorial lifestyle photography of cafe table with iced coffee, small pastries, pocket notebook with pen, and smartphone',
  },
  {
    code: 'K14',
    pairedCardCode: 'K13',
    category: 'Keuangan',
    jenisKartu: 'INSIGHT',
    kategoriIndustri: 'Fintech',
    tujuanInsight:
      'Validasi perilaku nyata (behavior) pengecekan pengeluaran jajan dalam 7 hari terakhir dibanding niat pada K13',
    title: 'Jujur, minggu ini sempat hitung uang jajan nggak?',
    narrative:
      'Coba flashback 7 hari ke belakang. Sempat nggak kamu ngejumlahin pengeluaran jajan dari catatan, ngecek mutasi e-wallet/m-banking, atau dibiarin lewat gitu aja?',
    question: 'Dalam seminggu terakhir, gimana caramu ngecek total jajanmu?',
    options: [
      { id: 'A', label: 'Lihat catatan pribadi' },
      { id: 'B', label: 'Cek riwayat di aplikasi' },
      { id: 'C', label: 'Cocokin keduanya' },
      { id: 'D', label: 'Nggak ngecek sama sekali' },
    ],
    research: {
      pemicuTerkini:
        'Kesibukan harian sering bikin niat mengevaluasi pengeluaran mingguan tertunda sampai saldo menipis.',
      fakta: [
        {
          teks: 'Riset Katadata mencatat 74% belanja bulanan anak muda untuk kebutuhan pokok dan 17% untuk gaya hidup termasuk jajan.',
          sumber: 'Katadata Insight Center',
          tahun: '2025',
          url: '',
        },
        {
          teks: 'Laporan Jakpat mencatat pengguna muda makin mengandalkan riwayat e-wallet untuk memantau arus kas harian.',
          sumber: 'Jakpat via GoodStats',
          tahun: '2025',
          url: '',
        },
      ],
      argumenPerOpsi: [
        {
          optionId: 'A',
          teamName: 'Tim pakai catatan',
          alasan: [
            'Sudah rutin buka aplikasi pencatat atau spreadsheet tiap malam.',
            'Lebih gampang memantau pos jajan terpisah dari tagihan bulanan.',
          ],
        },
        {
          optionId: 'B',
          teamName: 'Tim lihat riwayat',
          alasan: [
            'Paling realistis saat sibuk karena tinggal cek riwayat m-banking.',
            'Cukup pantau sisa saldo dan transaksi terbesar tujuh hari terakhir.',
          ],
        },
        {
          optionId: 'C',
          teamName: 'Tim cocokkan data',
          alasan: [
            'Cocokkan catatan dengan mutasi mencegah biaya admin terlewat.',
            'Bantu susun anggaran minggu berikutnya dengan angka presisi.',
          ],
        },
        {
          optionId: 'D',
          teamName: 'Tim nggak ngecek',
          alasan: [
            'Jadwal pekan ini terlalu padat sehingga lupa rekap pengeluaran.',
            'Baru benar-benar cek rincian belanja mendekati tanggal gajian.',
          ],
        },
      ],
      takeaway: [
        'Aktifkan ringkasan pengeluaran mingguan di bank digital agar terpantau otomatis.',
        'Cek 3 transaksi jajan terbesar minggu ini untuk menemukan kebocoran tercepat.',
      ],
      researchedAt: '2026-11-28T00:00:00.000Z',
    },
    coverImageAlt:
      'Seseorang duduk di meja kayu rumah mengecek ponsel di samping struk jajan kafe dan dompet',
    coverPrompt:
      'Editorial lifestyle photography of young Indonesian person at home wooden desk with warm lamp holding smartphone beside cafe receipts and wallet',
  },
  {
    code: 'K15',
    category: 'Mobilitas',
    jenisKartu: 'RINGAN',
    kategoriIndustri: 'Travel',
    tujuanInsight: '',
    title: 'Naik transportasi umum: cepat tapi transit atau lama tapi langsung?',
    narrative:
      'Ada dua rute dengan ongkos dan jarak jalan kaki yang identik. Rute pertama cuma 35 menit tapi sekali transit, rute kedua 45 menit tapi duduk anteng tanpa pindah kendaraan.',
    question: 'Kalau lagi di posisi ini, rute mana yang kamu pilih?',
    options: [
      { id: 'A', label: '35 menit (sekali transit)' },
      { id: 'B', label: '45 menit (langsung sampai)' },
    ],
    research: {
      pemicuTerkini:
        'Integrasi KRL, MRT, LRT, dan bus kota memberi komuter pilihan nyata antara hemat waktu dan nyaman tanpa pindah armada.',
      fakta: [],
      argumenPerOpsi: [
        {
          optionId: 'A',
          teamName: 'Tim kejar waktu',
          alasan: [
            'Hemat 10 menit sekali jalan berarti hemat hampir 1,5 jam seminggu.',
            'Cocok saat mengejar jam masuk kantor, rapat pagi, atau janji ketat.',
          ],
        },
        {
          optionId: 'B',
          teamName: 'Tim anti ribet',
          alasan: [
            'Bisa duduk tenang membaca atau istirahat tanpa naik-turun tangga.',
            'Aman dari antre panjang saat transit, terutama saat bawa tas berat.',
          ],
        },
      ],
      takeaway: [
        'Saat jam sibuk, rute transit berisiko nambah waktu tunggu jika ketinggalan sambungan.',
        'Banyak komuter pilih cepat saat berangkat pagi, dan langsung saat pulang kerja.',
      ],
      researchedAt: '2026-11-28T00:00:00.000Z',
    },
    coverImageAlt:
      'Stasiun kereta layang dan bus kota di Jakarta saat jam berangkat pagi yang cerah',
    coverPrompt:
      'Editorial urban photography in Jakarta golden hour morning commute showing elevated train station platform and city buses',
  },
  {
    code: 'K16',
    category: 'Mobilitas',
    jenisKartu: 'RINGAN',
    kategoriIndustri: 'Travel',
    tujuanInsight: '',
    title: 'Bus datang 12 menit lagi: jalan ke halte sekarang atau nanti?',
    narrative:
      'Di aplikasi, bus perkiraannya tiba 12 menit lagi, sedangkan jalan kaki ke halte cuma butuh 5 menit. Kamu bisa langsung jalan sekarang, atau santai dulu di tempat yang adem.',
    question: 'Dalam situasi kayak gini, kapan kamu mulai jalan ke halte?',
    options: [
      { id: 'A', label: 'Berangkat sekarang aja' },
      { id: 'B', label: 'Tunggu sebentar lagi' },
    ],
    research: {
      pemicuTerkini:
        'Pelacakan posisi bus real-time di peta bikin penumpang sering menimbang akurasi estimasi tiba dibanding kondisi macet di jalan.',
      fakta: [],
      argumenPerOpsi: [
        {
          optionId: 'A',
          teamName: 'Tim standby halte',
          alasan: [
            'Estimasi bisa tiba-tiba lebih cepat saat lancar, jadi anti ketinggalan.',
            'Bisa jalan santai tanpa keringatan dan dapat posisi antre di depan.',
          ],
        },
        {
          optionId: 'B',
          teamName: 'Tim santai dulu',
          alasan: [
            'Lebih nyaman menunggu di ruang adem daripada kepanasan di halte.',
            'Estimasi bus kota sering molor sedikit sehingga datang mepet malah pas.',
          ],
        },
      ],
      takeaway: [
        'Estimasi GPS bus mudah bergeser 2–3 menit karena lampu merah; sisakan cadangan 3 menit.',
        'Cek posisi ikon bus di peta, bukan cuma menitnya, untuk tahu lancar atau macet.',
      ],
      researchedAt: '2026-11-28T00:00:00.000Z',
    },
    coverImageAlt:
      'Halte bus kota teduh di pinggir jalan berpohon dengan penumpang menunggu bus yang mendekat',
    coverPrompt:
      'Editorial street photography of shaded Indonesian city bus stop shelter on tree-lined avenue with commuter and approaching bus',
  },
  {
    code: 'K17',
    pairedCardCode: 'K18',
    category: 'Gaya Hidup',
    jenisKartu: 'INSIGHT',
    kategoriIndustri: 'FMCG',
    tujuanInsight:
      'Mengukur sikap (attitude) keberlanjutan konsumen terhadap sistem isi ulang gerai, pouch refill, vs botol baru saat harga & merek setara',
    title: 'Sabun cuci piring habis: isi ulang atau beli botol baru?',
    narrative:
      'Sabun cuci piring di dapur udah sekarat. Anggap merek, ukuran, dan harga per liternya sama persis, kamu bisa isi di gerai refill, beli pouch isi ulang, atau ambil botol baru.',
    question: 'Kalau kondisinya setara semua, cara mana yang paling pengin kamu pilih?',
    options: [
      { id: 'A', label: 'Isi di gerai refill' },
      { id: 'B', label: 'Beli kemasan pouch isi ulang' },
      { id: 'C', label: 'Beli botol baru sekalian' },
    ],
    research: {
      pemicuTerkini:
        'Gerai isi ulang produk rumah tangga mulai muncul di kota besar di tengah dorongan mengurangi sampah plastik sekali pakai.',
      fakta: [
        {
          teks: 'Katadata mencatat produk rumah tangga ramah lingkungan sudah dibeli 47,8% konsumen Indonesia.',
          sumber: 'Katadata Insight Center',
          tahun: '2024',
          url: '',
        },
        {
          teks: 'Survei Snapcart mencatat 84% konsumen pernah membeli produk ramah lingkungan dan 50% suka kemasan minim limbah.',
          sumber: 'Snapcart via GoodStats',
          tahun: '2025',
          url: '',
        },
      ],
      argumenPerOpsi: [
        {
          optionId: 'A',
          teamName: 'Tim bawa botol',
          alasan: [
            'Memangkas sampah plastik baru hingga nol karena botol dipakai ulang.',
            'Isi sesuai kebutuhan dapur tanpa menumpuk kantong bekas di sampah.',
          ],
        },
        {
          optionId: 'B',
          teamName: 'Tim beli refill',
          alasan: [
            'Praktis dibeli di minimarket sambil mengurangi plastik botol tebal.',
            'Tidak perlu repot mencuci dan menenteng botol kosong dari rumah.',
          ],
        },
        {
          optionId: 'C',
          teamName: 'Tim botol baru',
          alasan: [
            'Langsung siap pakai di wastafel tanpa risiko tumpah saat menuang.',
            'Botol lama sering kusam atau pompanya macet jadi lebih bersih ganti.',
          ],
        },
      ],
      takeaway: [
        'Pouch berlapis masih sulit didaur ulang di banyak bank sampah karena bahannya campuran.',
        'Bilas dan keringkan botol dispenser sebelum isi ulang agar tidak licin di dasar.',
      ],
      researchedAt: '2026-11-28T00:00:00.000Z',
    },
    coverImageAlt:
      'Botol kaca dispenser sabun isi ulang di samping kemasan pouch refill dekat wastafel dapur',
    coverPrompt:
      'Editorial home photography by bright sunlit Indonesian kitchen sink showing reusable glass soap dispenser beside unbranded stand-up refill pouch',
  },
  {
    code: 'K18',
    pairedCardCode: 'K17',
    category: 'Gaya Hidup',
    jenisKartu: 'INSIGHT',
    kategoriIndustri: 'FMCG',
    tujuanInsight:
      'Validasi perilaku nyata (behavior) pembelian kemasan sabun cuci piring dalam 30 hari terakhir untuk memetakan gap sikap vs aksi dari K17',
    title: 'Terakhir beli sabun cuci piring, bawa pulang kemasan apa?',
    narrative:
      'Sekarang balik ke realita belanja terakhir. Entah karena stok di warung cuma ada itu atau botol lama udah rusak, pilihan di rak toko kadang beda sama rencana awal.',
    question: 'Terakhir kali beli sabun cuci piring dalam 30 hari ini, bentuk mana yang kamu beli?',
    options: [
      { id: 'A', label: 'Isi ulang langsung di gerai' },
      { id: 'B', label: 'Kemasan pouch isi ulang' },
      { id: 'C', label: 'Kemasan botol baru' },
      { id: 'D', label: 'Lainnya / belum beli' },
    ],
    research: {
      pemicuTerkini:
        'Jarak antara niat ramah lingkungan dan aksi di rak toko sering dipengaruhi stok, promo, dan lokasi gerai.',
      fakta: [
        {
          teks: 'Survei Katadata mencatat minat pada kemasan isi ulang tinggi, namun gerai refill fisik masih jauh lebih terbatas.',
          sumber: 'Katadata Insight Center',
          tahun: '2024',
          url: '',
        },
        {
          teks: 'Kemasan pouch refill mendominasi rak ritel modern Indonesia karena harga per mililiternya lebih hemat.',
          sumber: 'GoodStats',
          tahun: '2025',
          url: '',
        },
      ],
      argumenPerOpsi: [
        {
          optionId: 'A',
          teamName: 'Tim isi gerai',
          alasan: [
            'Dekat rumah atau kantor ada stasiun isi ulang jadi rutin bawa wadah.',
            'Konsisten memangkas sampah plastik rumah tangga secara langsung.',
          ],
        },
        {
          optionId: 'B',
          teamName: 'Tim beli refill',
          alasan: [
            'Paling gampang dicari di warung dan minimarket dengan ukuran hemat.',
            'Wadah dispenser di dapur masih bagus sehingga tinggal tuang saja.',
          ],
        },
        {
          optionId: 'C',
          teamName: 'Tim ambil botol',
          alasan: [
            'Butuh botol baru karena wadah lama bocor, baru pindah kos, atau promo.',
            'Langsung taruh di samping wastafel tanpa repot menuang dulu.',
          ],
        },
        {
          optionId: 'D',
          teamName: 'Tim lainnya',
          alasan: [
            'Stok jerigen besar masih awet atau belanja dapur diurus keluarga lain.',
            'Pakai sabun batangan atau memang belum beli sabun bulan ini.',
          ],
        },
      ],
      takeaway: [
        'Satu refill ukuran besar lebih hemat per ml dan kurangi jumlah bungkus plastik.',
        'Botol plastik kaku lebih mudah diterima bank sampah dibanding pouch berlapis.',
      ],
      researchedAt: '2026-11-28T00:00:00.000Z',
    },
    coverImageAlt:
      'Tas belanja anyaman di meja dapur dengan kemasan refill sabun cuci piring dan botol polos',
    coverPrompt:
      'Editorial everyday shopping photography of woven tote bag on Indonesian kitchen counter with unbranded dish soap refill pouch and plain bottle',
  },
  {
    code: 'K19',
    category: 'Teknologi',
    jenisKartu: 'RINGAN',
    kategoriIndustri: 'Teknologi',
    tujuanInsight: '',
    title: 'Paket salah kirim: komplain lewat telepon atau live chat?',
    narrative:
      'Paket yang ditunggu akhirnya sampai, tapi pas dibuka isinya keliru. Layanan customer service tersedia lewat telepon maupun live chat dengan waktu tunggu yang sama cepatnya.',
    question: 'Biar masalahnya cepat beres, kamu lebih nyaman hubungi CS lewat mana?',
    options: [
      { id: 'A', label: 'Telepon langsung' },
      { id: 'B', label: 'Kirim pesan lewat live chat' },
    ],
    research: {
      pemicuTerkini:
        'Layanan pelanggan digital makin mengandalkan live chat dan bot otomatis, sementara sebagian pembeli tetap merasa telepon lebih meyakinkan.',
      fakta: [],
      argumenPerOpsi: [
        {
          optionId: 'A',
          teamName: 'Tim ngomong langsung',
          alasan: [
            'Kronologi rumit lebih cepat dijelaskan lewat suara tanpa pegal ketik.',
            'Bicara langsung memberi kepastian tukar barang atau refund lebih cepat.',
          ],
        },
        {
          optionId: 'B',
          teamName: 'Tim ketik pesan',
          alasan: [
            'Foto paket, resi, dan video unboxing bisa langsung dilampirkan.',
            'Riwayat percakapan tersimpan tertulis kalau sewaktu-waktu perlu bukti.',
          ],
        },
      ],
      takeaway: [
        'Siapkan nomor pesanan, foto label, dan video unboxing tanpa jeda sebelum melapor.',
        'Jika lapor lewat telepon, minta nomor tiket dikirim juga ke email atau aplikasi.',
      ],
      researchedAt: '2026-11-28T00:00:00.000Z',
    },
    coverImageAlt:
      'Kotak paket kardus terbuka dengan bubble wrap di samping ponsel dan earphone di meja rumah',
    coverPrompt:
      'Editorial candid photography at Indonesian home desk with open cardboard parcel box, bubble wrap, smartphone, and earphones',
  },
  {
    code: 'K20',
    category: 'Teknologi',
    jenisKartu: 'RINGAN',
    kategoriIndustri: 'Teknologi',
    tujuanInsight: '',
    title: 'Udah lapor komplain: tunggu notifikasi atau rajin cek status?',
    narrative:
      'Laporan kendalamu sudah masuk dan kamu udah pegang nomor tiketnya. Kamu bisa santai nunggu notifikasi balasan masuk, atau bolak-balik buka halaman status tiket secara berkala.',
    question: 'Setelah kirim laporan, gaya follow-up mana yang paling menggambarkan kamu?',
    options: [
      { id: 'A', label: 'Tunggu notifikasi masuk aja' },
      { id: 'B', label: 'Cek status berkala' },
    ],
    research: {
      pemicuTerkini:
        'Banyak sistem tiket komplain memberi batas waktu balas singkat sehingga sebagian pengguna memilih aktif mengecek sendiri.',
      fakta: [],
      argumenPerOpsi: [
        {
          optionId: 'A',
          teamName: 'Tim tunggu kabar',
          alasan: [
            'Hemat waktu daripada menyegarkan halaman yang belum tentu berubah.',
            'Selama notifikasi aktif, kabar balasan tetap masuk begitu ada progres.',
          ],
        },
        {
          optionId: 'B',
          teamName: 'Tim pantau sendiri',
          alasan: [
            'Notifikasi kadang terselip, padahal tiket bisa tutup otomatis jika telat balas.',
            'Melihat perubahan status bikin tenang bahwa laporan sedang dikerjakan.',
          ],
        },
      ],
      takeaway: [
        'Banyak platform menutup tiket otomatis jika tidak dibalas 1–2 hari; cek rutin.',
        'Catat estimasi selesai di pengingat HP agar tahu kapan tepat untuk follow-up.',
      ],
      researchedAt: '2026-11-28T00:00:00.000Z',
    },
    coverImageAlt:
      'Seseorang duduk di sofa rumah memantau layar ponsel dengan tenang sambil menikmati secangkir teh',
    coverPrompt:
      'Editorial lifestyle photography of young Indonesian person sitting comfortably on sofa checking smartphone attentively with cup of tea',
  },
];

export const INITIAL_K01_K20_POLL_SEEDS: SeedDebatePollEntry[] = RAW_SPECS.map((spec) => {
  const slides = buildSlidesFromResearch({
    title: spec.title,
    narrative: spec.narrative,
    research: spec.research,
    options: spec.options,
  });
  const codeLower = spec.code.toLowerCase();

  return {
    code: spec.code,
    pairedCardCode: spec.pairedCardCode,
    payload: {
      title: spec.title,
      category: spec.category,
      context: spec.narrative,
      narrative: spec.narrative,
      question: spec.question,
      options: spec.options,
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
      isPollOfTheDay: spec.code === 'K01',
      tujuanInsight: spec.tujuanInsight,
      jenisKartu: spec.jenisKartu,
      kategoriIndustri: spec.kategoriIndustri,
      pertanyaanPerilakuTerkait: null,
    },
  };
});
