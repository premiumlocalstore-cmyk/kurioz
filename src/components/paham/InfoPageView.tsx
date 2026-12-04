import { ArrowLeft, ShieldCheck } from 'lucide-react';
import {
  DEFAULT_BRAND_CONTACT_EMAIL,
  DEFAULT_COMPANY_LEGAL_NAME,
  KURIOZ_POSITIONING_SENTENCE,
  POINTS_RULE_MANDATORY_SENTENCE,
  type InfoPageId,
} from '../../lib/infoPages';
import type { PublicSiteBrandInfo } from '../../lib/pollDebateTypes';
import {
  BrandLandingView,
  type BrandAnalyticsEventName,
} from './BrandLandingView';

interface InfoPageViewProps {
  pageId: Exclude<InfoPageId, 'cara-kerja'>;
  companyLegalName?: string | null;
  siteInfo?: PublicSiteBrandInfo;
  categories?: string[];
  onBackHome: () => void;
  onNavigateInfoPage: (path: string) => void;
  onBrandContactClick: () => void;
  onTrackBrandEvent?: (
    event: BrandAnalyticsEventName,
    meta?: Record<string, string | number | boolean>
  ) => void;
  onOpenSuggestModal?: () => void;
}

const SURFACE_CARD =
  'rounded-[20px] bg-white dark:bg-[#191324] border border-[#231535]/[0.08] dark:border-white/[0.10] p-5';

export function InfoPageView({
  pageId,
  companyLegalName,
  siteInfo,
  categories,
  onBackHome,
  onNavigateInfoPage,
  onBrandContactClick,
  onTrackBrandEvent,
  onOpenSuggestModal,
}: InfoPageViewProps) {
  const legalName = String(
    companyLegalName ?? siteInfo?.companyLegalName ?? DEFAULT_COMPANY_LEGAL_NAME
  ).trim();
  const brandEmail = String(
    siteInfo?.brandContactEmail ?? DEFAULT_BRAND_CONTACT_EMAIL
  ).trim();

  if (pageId === 'untuk-brand') {
    const resolvedSiteInfo: PublicSiteBrandInfo = siteInfo ?? {
      companyLegalName: legalName,
      brandContactEmail: brandEmail,
      pilotSlotsLeft: 10,
      pricePerResponseIdr: 1000,
      minSponsoredPriceIdr: 500000,
      customResearchStartPriceIdr: 3500000,
    };
    return (
      <BrandLandingView
        siteInfo={resolvedSiteInfo}
        categories={categories}
        onBackHome={onBackHome}
        onNavigateInfoPage={onNavigateInfoPage}
        onTrackBrandEvent={(ev, meta) => {
          if (onTrackBrandEvent) {
            onTrackBrandEvent(ev, meta);
          } else if (ev === 'brand_contact_click') {
            onBrandContactClick();
          }
        }}
      />
    );
  }

  const handleInternalLink = (e: React.MouseEvent<HTMLAnchorElement>, path: string) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    onNavigateInfoPage(path);
  };

  return (
    <article className="space-y-4 pb-8">
      <div>
        <button
          type="button"
          onClick={onBackHome}
          className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-[#595270] dark:text-[#B8B0CE] hover:text-[#16131F] dark:hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#6B4BF5] rounded-lg px-1 py-1 -ml-1 cursor-pointer transition-colors"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          <span>Kembali ke Beranda</span>
        </button>
      </div>

      {pageId === 'tentang' && (
        <div className="space-y-4">
          <header className="space-y-1.5">
            <h1 className="font-display text-[24px] leading-tight font-semibold text-[#16131F] dark:text-[#F8F7FB]">
              Tentang Kurioz
            </h1>
            <p className="text-[15px] leading-relaxed text-[#39324D] dark:text-[#D5CEE8]">
              {KURIOZ_POSITIONING_SENTENCE}
            </p>
          </header>

          <section className={`${SURFACE_CARD} space-y-2.5`}>
            <h2 className="font-display text-[16px] font-semibold text-[#16131F] dark:text-[#F8F7FB]">
              Yang kami bangun
            </h2>
            <p className="text-[14.5px] leading-relaxed text-[#39324D] dark:text-[#CFC9E0]">
              Setiap kartu di Kurioz mengangkat satu pertanyaan ringan dari keseharian di Indonesia,
              mulai dari kebiasaan makan, urusan kerja, belanja, sampai obrolan keluarga. Kamu bisa
              menggeser fotonya untuk membaca alasan tiap tim, memilih jawabanmu, dan langsung
              melihat pilihan orang lain secara anonim.
            </p>
            <p className="text-[14.5px] leading-relaxed text-[#39324D] dark:text-[#CFC9E0]">
              Belum sempat melihat cara kerjanya?{' '}
              <a
                href="/cara-kerja"
                onClick={(e) => handleInternalLink(e, '/cara-kerja')}
                className="font-semibold text-[#6B4BF5] dark:text-[#C5B3FF] hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#6B4BF5] rounded-xs"
              >
                Lihat perkenalan singkat bersama Valo
              </a>
              .
            </p>
          </section>

          <section className={`${SURFACE_CARD} space-y-2`}>
            <h2 className="font-display text-[16px] font-semibold text-[#16131F] dark:text-[#F8F7FB]">
              Pengelola
            </h2>
            <p className="text-[14.5px] leading-relaxed text-[#39324D] dark:text-[#CFC9E0]">
              {legalName
                ? `Kurioz dikelola oleh ${legalName}.`
                : 'Kurioz dikelola oleh tim redaksi dan produk Kurioz di Indonesia.'}
            </p>
          </section>

          <section className={`${SURFACE_CARD} space-y-2`}>
            <h2 className="font-display text-[16px] font-semibold text-[#16131F] dark:text-[#F8F7FB]">
              Kontak
            </h2>
            <ul className="space-y-1.5 text-[14.5px] text-[#39324D] dark:text-[#CFC9E0]">
              <li>
                Pertanyaan umum dan masukan:{' '}
                <a
                  href="mailto:halo@kurioz.id"
                  className="font-semibold text-[#6B4BF5] dark:text-[#C5B3FF] hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#6B4BF5] rounded-xs"
                >
                  halo@kurioz.id
                </a>
              </li>
              <li>
                Privasi dan permintaan data:{' '}
                <a
                  href="mailto:privasi@kurioz.id"
                  className="font-semibold text-[#6B4BF5] dark:text-[#C5B3FF] hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#6B4BF5] rounded-xs"
                >
                  privasi@kurioz.id
                </a>
              </li>
              <li>
                Kerja sama brand:{' '}
                <a
                  href={`mailto:${brandEmail}`}
                  className="font-semibold text-[#6B4BF5] dark:text-[#C5B3FF] hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#6B4BF5] rounded-xs"
                >
                  {brandEmail}
                </a>{' '}
                atau{' '}
                <a
                  href="/untuk-brand"
                  onClick={(e) => handleInternalLink(e, '/untuk-brand')}
                  className="font-semibold text-[#6B4BF5] dark:text-[#C5B3FF] hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#6B4BF5] rounded-xs"
                >
                  halaman Untuk brand
                </a>
              </li>
            </ul>
          </section>
        </div>
      )}

      {pageId === 'pedoman-komunitas' && (
        <div className="space-y-4">
          <header className="space-y-1.5">
            <h1 className="font-display text-[24px] leading-tight font-semibold text-[#16131F] dark:text-[#F8F7FB]">
              Pedoman komunitas
            </h1>
            <p className="text-[15px] leading-relaxed text-[#39324D] dark:text-[#D5CEE8]">
              Kurioz dibuat agar obrolan sehari-hari tetap santai, seru, dan aman untuk semua orang.
            </p>
          </header>

          <section className={`${SURFACE_CARD} space-y-2.5`}>
            <h2 className="font-display text-[16px] font-semibold text-[#16131F] dark:text-[#F8F7FB]">
              Aturan komentar dan usulan polling
            </h2>
            <ul className="list-disc pl-5 space-y-2 text-[14.5px] leading-relaxed text-[#39324D] dark:text-[#CFC9E0]">
              <li>
                <strong className="font-semibold text-[#16131F] dark:text-[#F8F7FB]">
                  Tanpa SARA:
                </strong>{' '}
                dilarang mengirim komentar atau usulan yang merendahkan suku, agama, ras, atau
                golongan tertentu.
              </li>
              <li>
                <strong className="font-semibold text-[#16131F] dark:text-[#F8F7FB]">
                  Tanpa serangan pribadi:
                </strong>{' '}
                beda pilihan itu wajar, tetapi dilarang menghina, mengancam, atau menyerang individu
                secara personal.
              </li>
              <li>
                <strong className="font-semibold text-[#16131F] dark:text-[#F8F7FB]">
                  Tanpa data pribadi:
                </strong>{' '}
                jangan mencantumkan nomor HP, alamat rumah, NIK, foto dokumen, atau data pribadi
                milik sendiri maupun orang lain.
              </li>
              <li>
                <strong className="font-semibold text-[#16131F] dark:text-[#F8F7FB]">
                  Tanpa spam dan tautan (link):
                </strong>{' '}
                hindari pesan berulang, iklan jualan, promosi judi/pinjaman ilegal, dan link
                eksternal di kolom komentar maupun usulan polling.
              </li>
            </ul>
          </section>

          <section className={`${SURFACE_CARD} space-y-2`}>
            <h2 className="font-display text-[16px] font-semibold text-[#16131F] dark:text-[#F8F7FB]">
              Yang terjadi bila ada laporan
            </h2>
            <p className="text-[14.5px] leading-relaxed text-[#39324D] dark:text-[#CFC9E0]">
              Komentar yang dilaporkan oleh 3 pengguna berbeda akan otomatis disembunyikan dari
              tampilan publik sambil menunggu tinjauan tim moderator. Jika terbukti melanggar,
              komentar dihapus permanen. Untuk usulan polling, tim editor akan meninjau dan menolak
              usulan yang melanggar pedoman sebelum tayang.
            </p>
          </section>

          <section className={`${SURFACE_CARD} space-y-2`}>
            <h2 className="font-display text-[16px] font-semibold text-[#16131F] dark:text-[#F8F7FB]">
              Cara melapor
            </h2>
            <p className="text-[14.5px] leading-relaxed text-[#39324D] dark:text-[#CFC9E0]">
              Ketuk tombol laporkan pada komentar yang mengganggu di kolom obrolan, lalu pilih
              alasan yang sesuai. Jika kamu menemukan masalah lain di luar komentar, kirim pesan ke{' '}
              <a
                href="mailto:halo@kurioz.id"
                className="font-semibold text-[#6B4BF5] dark:text-[#C5B3FF] hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#6B4BF5] rounded-xs"
              >
                halo@kurioz.id
              </a>
              .
            </p>
          </section>
        </div>
      )}

      {pageId === 'transparansi' && (
        <div className="space-y-4">
          <header className="space-y-1.5">
            <h1 className="font-display text-[24px] leading-tight font-semibold text-[#16131F] dark:text-[#F8F7FB]">
              Transparansi data &amp; AI
            </h1>
            <p className="text-[15px] leading-relaxed text-[#39324D] dark:text-[#D5CEE8]">
              Kami ingin kamu tahu persis bagaimana kartu dibuat, dari mana sumbernya, dan
              bagaimana data hasil polling dijaga.
            </p>
          </header>

          <section className={`${SURFACE_CARD} space-y-3`}>
            <div className="space-y-1">
              <h2 className="font-display text-[16px] font-semibold text-[#16131F] dark:text-[#F8F7FB]">
                1. Bantuan AI dan tinjauan editor
              </h2>
              <p className="text-[14.5px] leading-relaxed text-[#39324D] dark:text-[#CFC9E0]">
                Foto sampul dan draf teks kartu polling di Kurioz dibuat dengan bantuan AI, lalu
                ditinjau dan disunting oleh tim editor sebelum ditayangkan. Setiap foto ilustrasi
                buatan AI selalu menampilkan label &ldquo;Foto ilustrasi AI&rdquo;.
              </p>
            </div>

            <div className="space-y-1 pt-2 border-t border-[#231535]/[0.07] dark:border-white/[0.08]">
              <h2 className="font-display text-[16px] font-semibold text-[#16131F] dark:text-[#F8F7FB]">
                2. Sumber data di slide
              </h2>
              <p className="text-[14.5px] leading-relaxed text-[#39324D] dark:text-[#CFC9E0]">
                Slide konteks dan ringkasan alasan tiap tim mencantumkan rujukan sumber yang dapat
                dibuka pembaca bila membahas fakta atau tren tertentu.
              </p>
            </div>

            <div className="space-y-1 pt-2 border-t border-[#231535]/[0.07] dark:border-white/[0.08]">
              <h2 className="font-display text-[16px] font-semibold text-[#16131F] dark:text-[#F8F7FB]">
                3. Data insight hanya rangkuman anonim
              </h2>
              <p className="text-[14.5px] leading-relaxed text-[#39324D] dark:text-[#CFC9E0]">
                Data insight yang ditampilkan atau dibagikan untuk laporan tren selalu berupa
                rangkuman anonim secara agregat. Identitas pribadi individu tidak pernah dijual atau
                dibagikan.
              </p>
            </div>

            <div className="space-y-1 pt-2 border-t border-[#231535]/[0.07] dark:border-white/[0.08]">
              <h2 className="font-display text-[16px] font-semibold text-[#16131F] dark:text-[#F8F7FB]">
                4. Batas minimal segmen dan perlindungan di bawah 18 tahun
              </h2>
              <p className="text-[14.5px] leading-relaxed text-[#39324D] dark:text-[#CFC9E0]">
                Hasil per segmen (misalnya menurut rentang usia, kesibukan, atau provinsi) tidak
                ditampilkan bila jumlah respondennya kurang dari 30 orang. Selain itu, jawaban dari
                pengguna di bawah 18 tahun tidak dimasukkan ke dalam data insight.
              </p>
            </div>

            <div className="space-y-1 pt-2 border-t border-[#231535]/[0.07] dark:border-white/[0.08]">
              <h2 className="font-display text-[16px] font-semibold text-[#16131F] dark:text-[#F8F7FB]">
                5. Label polling bersponsor
              </h2>
              <p className="text-[14.5px] leading-relaxed text-[#39324D] dark:text-[#CFC9E0]">
                Setiap polling yang dibuat bersama mitra atau brand selalu diberi label bersponsor
                secara jelas pada kartu agar mudah dibedakan dari polling redaksi biasa.
              </p>
            </div>
          </section>
        </div>
      )}

      {pageId === 'privasi' && (
        <div className="space-y-4">
          <header className="space-y-1.5">
            <div className="inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-[#115950] dark:text-[#BCEFE4]">
              <ShieldCheck className="w-4 h-4" aria-hidden="true" />
              <span>Kebijakan privasi Kurioz</span>
            </div>
            <h1 className="font-display text-[24px] leading-tight font-semibold text-[#16131F] dark:text-[#F8F7FB]">
              Privasi
            </h1>
            {legalName && (
              <p className="text-[13px] text-[#6B6679] dark:text-[#9F98B5]">
                Dikelola oleh {legalName}
              </p>
            )}
          </header>

          <div className={`${SURFACE_CARD} space-y-4 text-[14.5px] text-[#39324D] dark:text-[#CFC9E0] leading-relaxed`}>
            <section className="space-y-1.5">
              <h2 className="font-display text-[16px] font-semibold text-[#16131F] dark:text-[#F8F7FB]">
                1. Data yang kami simpan
              </h2>
              <ul className="list-disc pl-5 space-y-1.5">
                <li>
                  <strong className="font-semibold text-[#16131F] dark:text-[#F8F7FB]">
                    ID perangkat acak (anonymous ID)
                  </strong>{' '}
                  yang dibuat otomatis saat pertama membuka Kurioz untuk menyimpan pilihan polling,
                  kartu tersimpan, poin, dan streak tanpa perlu login.
                </li>
                <li>
                  <strong className="font-semibold text-[#16131F] dark:text-[#F8F7FB]">
                    Pilihan polling
                  </strong>{' '}
                  (opsi yang dipilih, waktu vote, serta status validasi keamanan agar hasil polling
                  adil).
                </li>
                <li>
                  <strong className="font-semibold text-[#16131F] dark:text-[#F8F7FB]">
                    Data kartu kenalan (opsional)
                  </strong>{' '}
                  seperti rentang usia, kesibukan, provinsi, dan jenis kelamin jika kamu memilih
                  mengisinya, beserta catatan waktu dan versi persetujuan.
                </li>
                <li>
                  <strong className="font-semibold text-[#16131F] dark:text-[#F8F7FB]">
                    Email dan profil Google
                  </strong>{' '}
                  hanya jika kamu memilih masuk secara mandiri dengan akun Google untuk
                  menyinkronkan poin dan streak lintas perangkat.
                </li>
              </ul>
            </section>

            <section className="space-y-1.5">
              <h2 className="font-display text-[16px] font-semibold text-[#16131F] dark:text-[#F8F7FB]">
                2. Tujuan penggunaan data
              </h2>
              <p>
                Data dipakai untuk{' '}
                <strong className="font-semibold text-[#16131F] dark:text-[#F8F7FB]">
                  personalisasi topik polling
                </strong>
                , menjaga keadilan polling (1 suara per perangkat), menyinkronkan poin dan streak
                jika kamu login, serta menyusun{' '}
                <strong className="font-semibold text-[#16131F] dark:text-[#F8F7FB]">
                  rangkuman tren anonim
                </strong>{' '}
                secara agregat (hanya ditampilkan jika jumlah responden mencukupi agar identitas
                individu tidak dapat dikenali).
              </p>
            </section>

            <section className="space-y-1.5">
              <h2 className="font-display text-[16px] font-semibold text-[#16131F] dark:text-[#F8F7FB]">
                3. Data yang tidak kami kumpulkan
              </h2>
              <p>
                Kurioz{' '}
                <strong className="font-semibold text-[#16131F] dark:text-[#F8F7FB]">
                  tidak mengumpulkan
                </strong>{' '}
                nama lengkap di luar profil Google yang kamu pilih untuk login, tanggal lahir, nomor
                HP, NIK/KTP, maupun lokasi GPS.
              </p>
            </section>

            <section className="space-y-1.5">
              <h2 className="font-display text-[16px] font-semibold text-[#16131F] dark:text-[#F8F7FB]">
                4. Hak kamu atas datamu
              </h2>
              <p>
                Kamu bebas melihat, mengubah, atau menghapus data kartu kenalan kapan saja di{' '}
                <strong className="font-semibold text-[#16131F] dark:text-[#F8F7FB]">
                  Profil &gt; Data diri &amp; privasi
                </strong>
                . Kamu juga bisa menghapus seluruh data aktivitasmu (lokal dan di server) lewat
                tombol{' '}
                <strong className="font-semibold text-[#16131F] dark:text-[#F8F7FB]">
                  &ldquo;Hapus semua data saya&rdquo;
                </strong>
                .
              </p>
            </section>

            <section className="rounded-2xl bg-[#FAF8FF] dark:bg-white/[0.06] p-4 space-y-1">
              <h2 className="font-display text-[14.5px] font-semibold text-[#16131F] dark:text-[#F8F7FB]">
                Kontak privasi
              </h2>
              <p className="text-[14px]">
                Ada pertanyaan atau permintaan terkait privasi? Hubungi tim Kurioz di{' '}
                <a
                  href="mailto:privasi@kurioz.id"
                  className="font-semibold text-[#6B4BF5] dark:text-[#C5B3FF] underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#6B4BF5] rounded-xs"
                >
                  privasi@kurioz.id
                </a>
                .
              </p>
            </section>
          </div>
        </div>
      )}

      {pageId === 'ketentuan' && (
        <div className="space-y-4">
          <header className="space-y-1.5">
            <h1 className="font-display text-[24px] leading-tight font-semibold text-[#16131F] dark:text-[#F8F7FB]">
              Ketentuan
            </h1>
            {legalName && (
              <p className="text-[13px] text-[#6B6679] dark:text-[#9F98B5]">
                Dikelola oleh {legalName}
              </p>
            )}
            <p className="text-[15px] leading-relaxed text-[#39324D] dark:text-[#D5CEE8]">
              Dengan menggunakan Kurioz, kamu menyetujui aturan singkat di bawah ini agar pengalaman
              semua pengguna tetap nyaman dan adil.
            </p>
          </header>

          <section className={`${SURFACE_CARD} space-y-3 text-[14.5px] leading-relaxed text-[#39324D] dark:text-[#CFC9E0]`}>
            <div className="space-y-1">
              <h2 className="font-display text-[16px] font-semibold text-[#16131F] dark:text-[#F8F7FB]">
                1. Penggunaan layanan
              </h2>
              <p>
                Kamu dapat ikut memilih di polling publik tanpa perlu mendaftar akun. Masuk dengan
                Google bersifat opsional untuk menyinkronkan poin, streak, mengirim komentar, atau
                mengusulkan polling. Dilarang menggunakan bot, skrip otomatis, atau manipulasi suara.
              </p>
            </div>

            <div className="space-y-1 pt-2 border-t border-[#231535]/[0.07] dark:border-white/[0.08]">
              <h2 className="font-display text-[16px] font-semibold text-[#16131F] dark:text-[#F8F7FB]">
                2. Komentar dan usulan polling
              </h2>
              <p>
                Setiap komentar dan usulan polling wajib mengikuti{' '}
                <a
                  href="/pedoman-komunitas"
                  onClick={(e) => handleInternalLink(e, '/pedoman-komunitas')}
                  className="font-semibold text-[#6B4BF5] dark:text-[#C5B3FF] hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#6B4BF5] rounded-xs"
                >
                  Pedoman komunitas
                </a>
                . Tim editor berhak menyunting atau tidak menayangkan usulan polling demi menjaga
                kualitas dan keamanan platform.
              </p>
            </div>

            <div className="space-y-1.5 pt-2 border-t border-[#231535]/[0.07] dark:border-white/[0.08]">
              <h2 className="font-display text-[16px] font-semibold text-[#16131F] dark:text-[#F8F7FB]">
                3. Aturan poin dan level
              </h2>
              <p>
                Poin dan level (Penonton, Penimbang, Juru Opini, hingga Suara Utama) diberikan untuk
                aktivitas wajar di Kurioz seperti menyelesaikan target harian, menjaga streak,
                mengisi kartu kenalan, atau usulan polling yang tayang. Poin hanya digunakan untuk
                fitur di dalam aplikasi seperti lencana, aksesori maskot, tema, atau pelindung streak.
              </p>
              <p className="rounded-xl bg-[#FAF8FF] dark:bg-white/[0.05] border border-[#231535]/[0.08] dark:border-white/[0.08] px-3.5 py-2.5 font-semibold text-[#16131F] dark:text-[#F8F7FB]">
                {POINTS_RULE_MANDATORY_SENTENCE}
              </p>
              <p>
                Kurioz berhak menyesuaikan poin, level, atau membatasi akses apabila ditemukan
                penyalahgunaan atau aktivitas otomatis yang tidak wajar.
              </p>
            </div>

            <div className="space-y-1 pt-2 border-t border-[#231535]/[0.07] dark:border-white/[0.08]">
              <h2 className="font-display text-[16px] font-semibold text-[#16131F] dark:text-[#F8F7FB]">
                4. Pembaruan ketentuan
              </h2>
              <p>
                Ketentuan ini dapat diperbarui sewaktu-waktu seiring perkembangan fitur Kurioz.
                Hubungi{' '}
                <a
                  href="mailto:halo@kurioz.id"
                  className="font-semibold text-[#6B4BF5] dark:text-[#C5B3FF] hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#6B4BF5] rounded-xs"
                >
                  halo@kurioz.id
                </a>{' '}
                bila ada pertanyaan mengenai ketentuan layanan.
              </p>
            </div>
          </section>
        </div>
      )}

      {pageId === 'bantuan' && (
        <div className="space-y-4">
          <header className="space-y-1.5">
            <h1 className="font-display text-[24px] leading-tight font-semibold text-[#16131F] dark:text-[#F8F7FB]">
              Bantuan
            </h1>
            <p className="text-[15px] leading-relaxed text-[#39324D] dark:text-[#D5CEE8]">
              Jawaban singkat untuk pertanyaan yang paling sering ditanyakan pengguna Kurioz.
            </p>
          </header>

          <div className={`${SURFACE_CARD} divide-y divide-[#231535]/[0.07] dark:divide-white/[0.08] space-y-4`}>
            <section className="space-y-1">
              <h2 className="font-display text-[15.5px] font-semibold text-[#16131F] dark:text-[#F8F7FB]">
                Apakah perlu daftar untuk ikut memilih?
              </h2>
              <p className="text-[14.5px] leading-relaxed text-[#39324D] dark:text-[#CFC9E0]">
                Tidak perlu. Kamu bisa langsung memilih jawaban di semua polling secara anonim.
                Masuk dengan Google hanya diperlukan jika kamu ingin menyinkronkan poin dan streak
                ke perangkat lain, menulis komentar, atau mengusulkan polling baru.
              </p>
            </section>

            <section className="pt-4 space-y-1">
              <h2 className="font-display text-[15.5px] font-semibold text-[#16131F] dark:text-[#F8F7FB]">
                Data saya dipakai untuk apa?
              </h2>
              <p className="text-[14.5px] leading-relaxed text-[#39324D] dark:text-[#CFC9E0]">
                Data dipakai untuk menyesuaikan urutan topik di Beranda, mencegah suara ganda, dan
                menyusun rangkuman tren anonim. Detail lengkap bisa dibaca di halaman{' '}
                <a
                  href="/privasi"
                  onClick={(e) => handleInternalLink(e, '/privasi')}
                  className="font-semibold text-[#6B4BF5] dark:text-[#C5B3FF] hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#6B4BF5] rounded-xs"
                >
                  Privasi
                </a>{' '}
                dan{' '}
                <a
                  href="/transparansi"
                  onClick={(e) => handleInternalLink(e, '/transparansi')}
                  className="font-semibold text-[#6B4BF5] dark:text-[#C5B3FF] hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#6B4BF5] rounded-xs"
                >
                  Transparansi data &amp; AI
                </a>
                .
              </p>
            </section>

            <section className="pt-4 space-y-1">
              <h2 className="font-display text-[15.5px] font-semibold text-[#16131F] dark:text-[#F8F7FB]">
                Bagaimana cara menghapus data saya?
              </h2>
              <p className="text-[14.5px] leading-relaxed text-[#39324D] dark:text-[#CFC9E0]">
                Buka tab Profil, pilih menu Data diri &amp; privasi, lalu tekan tombol &ldquo;Hapus
                semua data saya&rdquo;. Kamu juga bisa mengirim permintaan penghapusan data lewat
                email ke{' '}
                <a
                  href="mailto:privasi@kurioz.id"
                  className="font-semibold text-[#6B4BF5] dark:text-[#C5B3FF] hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#6B4BF5] rounded-xs"
                >
                  privasi@kurioz.id
                </a>
                .
              </p>
            </section>

            <section className="pt-4 space-y-1.5">
              <h2 className="font-display text-[15.5px] font-semibold text-[#16131F] dark:text-[#F8F7FB]">
                Bagaimana cara mengusulkan polling?
              </h2>
              <p className="text-[14.5px] leading-relaxed text-[#39324D] dark:text-[#CFC9E0]">
                Masuk dengan akun Google, lalu buka tab Jelajah atau Profil &gt; Usulanku untuk
                mengirim hingga 3 usulan polling per minggu. Setiap usulan ditinjau editor sesuai
                pedoman komunitas, dan jika tayang kamu akan mendapat +50 poin.
              </p>
              {onOpenSuggestModal && (
                <button
                  type="button"
                  onClick={onOpenSuggestModal}
                  className="inline-flex items-center px-4 min-h-[38px] rounded-full bg-[#EFEAFA] dark:bg-[#2A2044] text-[#4F2FD6] dark:text-[#C5B3FF] text-[13px] font-semibold hover:brightness-95 cursor-pointer transition"
                >
                  Usulkan polling sekarang
                </button>
              )}
            </section>
          </div>

          <section className={`${SURFACE_CARD} space-y-2`}>
            <h2 className="font-display text-[16px] font-semibold text-[#16131F] dark:text-[#F8F7FB]">
              Masih butuh bantuan?
            </h2>
            <p className="text-[14px] leading-relaxed text-[#4F4866] dark:text-[#C2BCD6]">
              Hubungi tim Kurioz di{' '}
              <a
                href="mailto:halo@kurioz.id"
                className="font-semibold text-[#6B4BF5] dark:text-[#C5B3FF] hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#6B4BF5] rounded-xs"
              >
                halo@kurioz.id
              </a>{' '}
              atau untuk urusan data pribadi di{' '}
              <a
                href="mailto:privasi@kurioz.id"
                className="font-semibold text-[#6B4BF5] dark:text-[#C5B3FF] hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#6B4BF5] rounded-xs"
              >
                privasi@kurioz.id
              </a>
              .
            </p>
          </section>
        </div>
      )}
    </article>
  );
}
