import { useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Loader2,
  Mail,
} from 'lucide-react';
import {
  DEFAULT_BRAND_CONTACT_EMAIL,
  DEFAULT_COMPANY_LEGAL_NAME,
} from '../../lib/infoPages';
import {
  DEFAULT_DEBATE_CATEGORIES,
  type BrandTargetResponsesOption,
  type PublicSiteBrandInfo,
} from '../../lib/pollDebateTypes';
import samplePollCoffeePhoto from '../../assets/images/brand_sample_poll_coffee_1796220157679.jpg';

export type BrandAnalyticsEventName =
  | 'brand_page_view'
  | 'brand_cta_click'
  | 'brand_brief_submit'
  | 'brand_waitlist_submit'
  | 'brand_sample_report_view'
  | 'brand_contact_click';

interface BrandLandingViewProps {
  siteInfo: PublicSiteBrandInfo;
  categories?: string[];
  onBackHome: () => void;
  onNavigateInfoPage: (path: string) => void;
  onTrackBrandEvent: (
    event: BrandAnalyticsEventName,
    meta?: Record<string, string | number | boolean>
  ) => void;
}

const CARD_SURFACE =
  'rounded-[22px] bg-white dark:bg-[#191324] border border-[#231535]/[0.08] dark:border-white/[0.10]';

const INPUT_CLASS =
  'w-full px-3.5 py-2.5 rounded-[14px] bg-[#FAF8FF] dark:bg-[#120D1B] border border-[#231535]/[0.14] dark:border-white/[0.16] text-[14.5px] text-[#16131F] dark:text-[#F8F7FB] placeholder:text-[#868096] focus:outline-none focus:border-[#6B4BF5] focus:ring-2 focus:ring-[#6B4BF5]/20 transition-colors';

const PRIMARY_3D_BTN_STYLE: React.CSSProperties = {
  background: 'linear-gradient(180deg, #9579FF 0%, #6B4BF5 100%)',
  boxShadow: '0 4px 0 #4F2FD6, 0 8px 18px rgba(107, 75, 245, 0.26)',
};

function formatRupiah(amount: number): string {
  return `Rp${Math.max(0, Math.round(amount)).toLocaleString('id-ID')}`;
}

interface SampleSlide {
  id: string;
  label: string;
  body: string;
  points?: string[];
}

const SAMPLE_POLL_SLIDES: SampleSlide[] = [
  {
    id: 'cover',
    label: 'Cover',
    body: '',
  },
  {
    id: 'konteks',
    label: 'Konteks',
    body: 'Minuman kopi susu botolan makin sering jadi pilihan cepat di sela kerja, sementara sebagian orang tetap memesan langsung di kedai agar rasa dan takaran es bisa diatur.',
  },
  {
    id: 'tim-a',
    label: 'Tim beli di kedai',
    body: 'Pilihan: Pesan langsung di kedai',
    points: [
      'Bisa atur tingkat gula dan es sesuai selera.',
      'Rasa seduhan terasa lebih segar saat diminum pagi hari.',
    ],
  },
  {
    id: 'tim-b',
    label: 'Tim siap minum',
    body: 'Pilihan: Kopi botolan di minimarket',
    points: [
      'Praktis diambil saat buru-buru tanpa antre.',
      'Harga lebih terukur untuk konsumsi rutin hari kerja.',
    ],
  },
];

const SAMPLE_POLL_OPTIONS = [
  {
    id: 'A',
    label: 'Pesan di kedai',
    illustrativePct: 44,
    gradient: 'linear-gradient(180deg, #9579FF 0%, #6B4BF5 100%)',
    shadow: '0 4px 0 #4F2FD6, 0 6px 14px rgba(107, 75, 245, 0.24)',
    barColor: '#6B4BF5',
  },
  {
    id: 'B',
    label: 'Kopi botolan',
    illustrativePct: 37,
    gradient: 'linear-gradient(180deg, #F87B62 0%, #E04B2C 100%)',
    shadow: '0 4px 0 #C03A1B, 0 6px 14px rgba(224, 75, 44, 0.22)',
    barColor: '#E04B2C',
  },
  {
    id: 'C',
    label: 'Seduh sendiri',
    illustrativePct: 19,
    gradient: 'linear-gradient(180deg, #52A4FA 0%, #2B77DE 100%)',
    shadow: '0 4px 0 #1D5FBD, 0 6px 14px rgba(43, 119, 222, 0.22)',
    barColor: '#2B77DE',
  },
] as const;

const ILLUSTRATIVE_AGE_ROWS = [
  { group: '18-24 tahun', n: '214', a: '39%', b: '44%', c: '17%' },
  { group: '25-34 tahun', n: '348', a: '49%', b: '35%', c: '16%' },
  { group: '35-44 tahun', n: '196', a: '42%', b: '33%', c: '25%' },
  { group: '45+ tahun', n: '< 30', a: 'Disembunyikan', b: 'Disembunyikan', c: 'Disembunyikan' },
] as const;

const ILLUSTRATIVE_QUOTES = [
  'Kalau pagi buru-buru ke kantor biasanya ambil botolan di minimarket, tapi kalau siang lebih enak pesan di kedai.',
  'Yang penting pilihan less sugar benar-benar terasa tidak terlalu manis, di kemasan kadang masih kemanisan.',
  'Di rumah ada stok kopi bubuk biar hemat, tapi minimal dua kali seminggu tetap jajan es kopi susu.',
] as const;

export function BrandLandingView({
  siteInfo,
  categories = DEFAULT_DEBATE_CATEGORIES,
  onBackHome,
  onNavigateInfoPage,
  onTrackBrandEvent,
}: BrandLandingViewProps) {
  const legalName = (siteInfo.companyLegalName || DEFAULT_COMPANY_LEGAL_NAME).trim();
  const brandEmail = (siteInfo.brandContactEmail || DEFAULT_BRAND_CONTACT_EMAIL).trim();
  const pilotSlotsLeft = Math.max(0, Math.round(siteInfo.pilotSlotsLeft ?? 10));
  const pricePerResponseIdr = Math.max(100, Math.round(siteInfo.pricePerResponseIdr ?? 1000));
  const minSponsoredPriceIdr = Math.max(50_000, Math.round(siteInfo.minSponsoredPriceIdr ?? 500_000));
  const customResearchStartPriceIdr = Math.max(
    100_000,
    Math.round(siteInfo.customResearchStartPriceIdr ?? 3_500_000)
  );

  // Sample feed card interactive state
  const [sampleSlideIdx, setSampleSlideIdx] = useState(0);
  const [sampleChoice, setSampleChoice] = useState<string | null>(null);
  const [sampleImgError, setSampleImgError] = useState(false);

  // Sample 2-page report preview tab for narrow screens
  const [reportPage, setReportPage] = useState<1 | 2>(1);

  // Monthly trend waitlist form state (waitlist only, no purchase)
  const [waitlistOpen, setWaitlistOpen] = useState(false);
  const [waitlistName, setWaitlistName] = useState('');
  const [waitlistEmail, setWaitlistEmail] = useState('');
  const [waitlistCategory, setWaitlistCategory] = useState(categories[0] || 'Makanan');
  const [waitlistWebsite, setWaitlistWebsite] = useState('');
  const [waitlistBusy, setWaitlistBusy] = useState(false);
  const [waitlistErr, setWaitlistErr] = useState<string | null>(null);
  const [waitlistSuccess, setWaitlistSuccess] = useState<string | null>(null);

  // FAQ accordion state
  const [openFaqIdx, setOpenFaqIdx] = useState<number | null>(0);

  // Main "Ajukan polling" brief form state
  const [briefName, setBriefName] = useState('');
  const [briefBrandName, setBriefBrandName] = useState('');
  const [briefWorkEmail, setBriefWorkEmail] = useState('');
  const [briefWhatsapp, setBriefWhatsapp] = useState('');
  const [briefInquiry, setBriefInquiry] = useState('');
  const [briefTargetResponses, setBriefTargetResponses] =
    useState<BrandTargetResponsesOption>('500');
  const [briefConsent, setBriefConsent] = useState(false);
  const [briefWebsite, setBriefWebsite] = useState(''); // Honeypot
  const [briefBusy, setBriefBusy] = useState(false);
  const [briefErr, setBriefErr] = useState<string | null>(null);
  const [briefSuccess, setBriefSuccess] = useState<string | null>(null);

  const briefSectionRef = useRef<HTMLElement | null>(null);
  const sampleReportRef = useRef<HTMLElement | null>(null);
  const pageViewSentRef = useRef(false);
  const reportViewSentRef = useRef(false);

  // Fire brand_page_view once on mount
  useEffect(() => {
    if (pageViewSentRef.current) return;
    pageViewSentRef.current = true;
    onTrackBrandEvent('brand_page_view', { pilotSlotsLeft });
  }, [onTrackBrandEvent, pilotSlotsLeft]);

  // Fire brand_sample_report_view once when sample report enters viewport
  useEffect(() => {
    const el = sampleReportRef.current;
    if (!el || reportViewSentRef.current || typeof IntersectionObserver === 'undefined') return;
    const obs = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting) && !reportViewSentRef.current) {
          reportViewSentRef.current = true;
          onTrackBrandEvent('brand_sample_report_view', { trigger: 'scroll' });
          obs.disconnect();
        }
      },
      { threshold: 0.25 }
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, [onTrackBrandEvent]);

  const scrollToBriefForm = (ctaSource: string, prefillInquiry?: string) => {
    onTrackBrandEvent('brand_cta_click', { source: ctaSource });
    if (prefillInquiry && !briefInquiry.trim()) {
      setBriefInquiry(prefillInquiry);
    }
    briefSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const scrollToSampleReport = () => {
    onTrackBrandEvent('brand_cta_click', { source: 'lihat_contoh_laporan' });
    if (!reportViewSentRef.current) {
      reportViewSentRef.current = true;
      onTrackBrandEvent('brand_sample_report_view', { trigger: 'cta_click' });
    }
    sampleReportRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleWaitlistSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setWaitlistErr(null);
    setWaitlistSuccess(null);
    if (!waitlistName.trim() || !waitlistEmail.trim()) {
      setWaitlistErr('Isi nama dan email untuk masuk daftar tunggu.');
      return;
    }
    setWaitlistBusy(true);
    try {
      const res = await fetch('/api/public/brand-waitlist', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: waitlistName.trim(),
          email: waitlistEmail.trim(),
          category: waitlistCategory,
          website: waitlistWebsite,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        message?: string;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        setWaitlistErr(data.error || 'Gagal mendaftar daftar tunggu.');
        return;
      }
      setWaitlistSuccess(
        data.message || 'Kamu sudah masuk daftar tunggu laporan tren bulanan.'
      );
      setWaitlistName('');
      setWaitlistEmail('');
      onTrackBrandEvent('brand_waitlist_submit', { category: waitlistCategory });
    } catch {
      setWaitlistErr('Koneksi bermasalah. Coba lagi sebentar.');
    } finally {
      setWaitlistBusy(false);
    }
  };

  const handleBriefSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBriefErr(null);
    setBriefSuccess(null);

    if (!briefName.trim()) {
      setBriefErr('Nama wajib diisi.');
      return;
    }
    if (!briefBrandName.trim()) {
      setBriefErr('Nama brand atau usaha wajib diisi.');
      return;
    }
    if (!briefWorkEmail.trim()) {
      setBriefErr('Email kerja wajib diisi.');
      return;
    }
    if (!briefInquiry.trim()) {
      setBriefErr('Ceritakan apa yang ingin kamu ketahui.');
      return;
    }
    if (!briefConsent) {
      setBriefErr('Centang kotak persetujuan terlebih dahulu.');
      return;
    }

    setBriefBusy(true);
    try {
      const res = await fetch('/api/public/brand-briefs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: briefName.trim(),
          brandName: briefBrandName.trim(),
          workEmail: briefWorkEmail.trim(),
          whatsapp: briefWhatsapp.trim(),
          inquiry: briefInquiry.trim(),
          targetResponses: briefTargetResponses,
          consentAccepted: briefConsent,
          website: briefWebsite,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        message?: string;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        setBriefErr(data.error || 'Gagal mengirim brief. Periksa kembali isian formulir.');
        return;
      }
      setBriefSuccess(
        data.message || 'Brief diterima. Kami membalas lewat email dalam 1 hari kerja.'
      );
      setBriefName('');
      setBriefBrandName('');
      setBriefWorkEmail('');
      setBriefWhatsapp('');
      setBriefInquiry('');
      setBriefTargetResponses('500');
      setBriefConsent(false);
      onTrackBrandEvent('brand_brief_submit', { targetResponses: briefTargetResponses });
    } catch {
      setBriefErr('Koneksi bermasalah. Coba lagi sebentar.');
    } finally {
      setBriefBusy(false);
    }
  };

  const handleInternalLink = (e: React.MouseEvent<HTMLAnchorElement>, path: string) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    onNavigateInfoPage(path);
  };

  const faqItems = [
    {
      q: 'Siapa yang menjawab polling?',
      a: 'Pengguna Kurioz yang memilih ikut menjawab. Hasilnya menggambarkan pengguna Kurioz, bukan seluruh penduduk Indonesia. Kami menuliskan jumlah dan profil penjawab di setiap laporan.',
    },
    {
      q: 'Bisakah menargetkan kelompok tertentu?',
      a: 'Polling bisa diprioritaskan tampil ke pengguna dengan minat tertentu. Siapa pun tetap boleh menjawab, dan laporan memisahkan hasil per kelompok.',
    },
    {
      q: 'Berapa lama sampai laporan jadi?',
      a: 'Polling tayang hingga 14 hari. Laporan dikirim 3 hari kerja setelah polling ditutup.',
    },
    {
      q: 'Apakah nama brand ditampilkan?',
      a: 'Ya, di label Bersponsor. Pertanyaannya sendiri ditulis netral agar jawaban tidak terarah.',
    },
    {
      q: 'Bagaimana cara membayar?',
      a: `Transfer ke rekening ${legalName} setelah laporan dikirim. Invoice dan faktur pajak disertakan.`,
    },
  ];

  const currentSampleSlide = SAMPLE_POLL_SLIDES[sampleSlideIdx] ?? SAMPLE_POLL_SLIDES[0];

  return (
    <article className="w-full max-w-[720px] mx-auto space-y-10 pb-12 text-[#16131F] dark:text-[#F8F7FB]">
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

      {/* 1. PEMBUKA */}
      <header className="space-y-5">
        <div className="flex items-start gap-4">
          <img
            src="/assets/mascot/valo-berpikir.webp"
            alt="Maskot Valo sedang berpikir"
            width={64}
            height={64}
            decoding="async"
            referrerPolicy="no-referrer"
            className="w-16 h-16 object-contain shrink-0 select-none pointer-events-none mt-0.5"
          />
          <div className="space-y-3 min-w-0">
            <h1 className="font-display text-[26px] sm:text-[32px] leading-[1.2] font-bold tracking-[-0.02em] text-balance text-[#16131F] dark:text-[#F8F7FB]">
              Dengar pendapat orang soal produk dan kebiasaan sehari-hari
            </h1>
            <p className="text-[15.5px] leading-[1.65] text-[#3E3754] dark:text-[#CFC9E0]">
              Kurioz adalah tempat orang berbagi pendapat soal hal sehari-hari dan melihat pilihan
              orang lain. Brand bisa ikut bertanya lewat polling bersponsor, lalu menerima rangkuman
              jawabannya.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-4 pt-1">
          <button
            type="button"
            onClick={() => scrollToBriefForm('hero_ajukan_polling')}
            style={PRIMARY_3D_BTN_STYLE}
            className="kurioz-btn-3d inline-flex items-center justify-center gap-2 px-6 min-h-[48px] rounded-[18px] text-[15px] font-bold text-white whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#6B4BF5]"
          >
            <span>Ajukan polling</span>
            <ArrowDown className="w-4 h-4" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={scrollToSampleReport}
            className="inline-flex items-center min-h-[44px] px-2 text-[14.5px] font-semibold text-[#6B4BF5] dark:text-[#C5B3FF] hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#6B4BF5] rounded-lg whitespace-nowrap cursor-pointer"
          >
            Lihat contoh laporan
          </button>
        </div>
      </header>

      {/* 2. CONTOH POLLING (Kartu polling asli bergaya feed dengan label Bersponsor) */}
      <section aria-labelledby="contoh-polling-heading" className="space-y-3.5">
        <div className="space-y-1">
          <h2
            id="contoh-polling-heading"
            className="font-display text-[20px] sm:text-[22px] font-bold tracking-[-0.015em]"
          >
            Contoh polling di feed
          </h2>
          <p className="text-[14.5px] leading-relaxed text-[#595270] dark:text-[#B8B0CE]">
            Tampilan kartu polling bersponsor di Kurioz sama seperti kartu biasa, dengan label
            Bersponsor yang selalu terlihat. Coba geser slide atau ketuk salah satu pilihan di bawah.
          </p>
        </div>

        <div className="max-w-[400px] mx-auto rounded-[28px] bg-white dark:bg-[#191324] border border-[#16131F]/[0.09] dark:border-white/[0.12] shadow-[0_14px_34px_rgba(22,19,31,0.08)] overflow-hidden p-3.5 space-y-3">
          {/* Carousel 4:3 */}
          <div className="relative aspect-[4/3] w-full rounded-[20px] overflow-hidden bg-[#241B36] select-none">
            {currentSampleSlide.id === 'cover' ? (
              <>
                {!sampleImgError ? (
                  <img
                    src={samplePollCoffeePhoto}
                    alt="Es kopi susu dan tumbler di meja kafe"
                    referrerPolicy="no-referrer"
                    onError={() => setSampleImgError(true)}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full bg-gradient-to-br from-[#3C2B63] to-[#1E1533] flex items-center justify-center p-6 text-center text-white text-sm font-semibold">
                    Ilustrasi kebiasaan minum kopi pagi hari
                  </div>
                )}
                <div className="absolute inset-x-0 top-0 p-3 flex items-center justify-between gap-2 bg-gradient-to-b from-black/55 to-transparent">
                  <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-white/95 text-[#16131F] text-[11.5px] font-semibold shadow-sm">
                    Bersponsor · Kopi Nusantara (contoh)
                  </span>
                  <span className="text-[11.5px] font-medium text-white/90">Makanan</span>
                </div>
                <div className="absolute inset-x-0 bottom-0 p-3.5 bg-gradient-to-t from-black/80 via-black/45 to-transparent">
                  <p className="text-[11px] text-white/80 mb-1">Foto ilustrasi AI</p>
                  <p className="font-display text-[17px] leading-snug font-bold text-white">
                    Kalau butuh kopi cepat di hari kerja, biasanya pilih yang mana?
                  </p>
                </div>
              </>
            ) : (
              <div className="w-full h-full bg-[#241B36] text-white p-5 flex flex-col justify-between">
                <div className="flex items-center justify-between gap-2 text-[12px] text-white/75">
                  <span className="font-semibold text-[#D6C7FF]">{currentSampleSlide.label}</span>
                  <span>Bersponsor</span>
                </div>
                <div className="space-y-2.5 my-auto">
                  {currentSampleSlide.body && (
                    <p className="text-[14px] leading-relaxed text-white/95 font-medium">
                      {currentSampleSlide.body}
                    </p>
                  )}
                  {currentSampleSlide.points && (
                    <ul className="list-disc pl-4 space-y-1.5 text-[13.5px] leading-relaxed text-white/85">
                      {currentSampleSlide.points.map((pt) => (
                        <li key={pt}>{pt}</li>
                      ))}
                    </ul>
                  )}
                </div>
                <p className="text-[11.5px] text-white/60">
                  Slide {sampleSlideIdx + 1} dari {SAMPLE_POLL_SLIDES.length}
                </p>
              </div>
            )}

            {/* Slide prev/next controls */}
            <div className="absolute inset-y-0 left-2 flex items-center">
              <button
                type="button"
                aria-label="Slide sebelumnya"
                disabled={sampleSlideIdx === 0}
                onClick={() => setSampleSlideIdx((i) => Math.max(0, i - 1))}
                className="w-8 h-8 rounded-full bg-black/45 text-white flex items-center justify-center disabled:opacity-25 hover:bg-black/65 transition-colors cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
            </div>
            <div className="absolute inset-y-0 right-2 flex items-center">
              <button
                type="button"
                aria-label="Slide berikutnya"
                disabled={sampleSlideIdx === SAMPLE_POLL_SLIDES.length - 1}
                onClick={() =>
                  setSampleSlideIdx((i) => Math.min(SAMPLE_POLL_SLIDES.length - 1, i + 1))
                }
                className="w-8 h-8 rounded-full bg-black/45 text-white flex items-center justify-center disabled:opacity-25 hover:bg-black/65 transition-colors cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Slide indicator dots */}
          <div className="flex items-center justify-center gap-1.5" aria-hidden="true">
            {SAMPLE_POLL_SLIDES.map((s, idx) => (
              <button
                key={s.id}
                type="button"
                tabIndex={-1}
                onClick={() => setSampleSlideIdx(idx)}
                className={`h-1.5 rounded-full transition-all cursor-pointer ${
                  idx === sampleSlideIdx
                    ? 'w-5 bg-[#6B4BF5]'
                    : 'w-1.5 bg-[#16131F]/20 dark:bg-white/25'
                }`}
              />
            ))}
          </div>

          {/* Interactive 3D options / illustrative result */}
          <div className="space-y-2">
            {SAMPLE_POLL_OPTIONS.map((opt) => {
              const isSelected = sampleChoice === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setSampleChoice(opt.id)}
                  style={
                    sampleChoice
                      ? undefined
                      : {
                          background: opt.gradient,
                          boxShadow: opt.shadow,
                        }
                  }
                  className={
                    sampleChoice
                      ? `relative w-full min-h-[44px] rounded-[14px] px-3.5 py-2 overflow-hidden border text-left transition-colors cursor-pointer ${
                          isSelected
                            ? 'border-[#6B4BF5] bg-[#F1EDFF] dark:bg-[#2A2044]'
                            : 'border-[#16131F]/10 dark:border-white/10 bg-[#FAF8FF] dark:bg-white/[0.04]'
                        }`
                      : 'kurioz-btn-3d w-full min-h-[46px] rounded-[16px] px-4 py-2 text-[14px] font-semibold text-white text-left flex items-center justify-between cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#6B4BF5]'
                  }
                >
                  {sampleChoice ? (
                    <>
                      <span
                        aria-hidden="true"
                        style={{
                          width: `${opt.illustrativePct}%`,
                          backgroundColor: opt.barColor,
                          opacity: isSelected ? 0.22 : 0.12,
                        }}
                        className="absolute inset-y-0 left-0 transition-all duration-300"
                      />
                      <span className="relative z-10 flex items-center justify-between gap-2 text-[13.5px]">
                        <span className="font-semibold text-[#16131F] dark:text-[#F8F7FB] flex items-center gap-1.5">
                          {isSelected && (
                            <Check className="w-3.5 h-3.5 text-[#6B4BF5] dark:text-[#C5B3FF]" />
                          )}
                          <span>{opt.label}</span>
                        </span>
                        <span className="font-semibold tabular-nums text-[#3E3754] dark:text-[#DDD7EE]">
                          {opt.illustrativePct}%
                        </span>
                      </span>
                    </>
                  ) : (
                    <span>{opt.label}</span>
                  )}
                </button>
              );
            })}
          </div>

          <div className="flex items-center justify-between gap-2 pt-0.5 text-[12px] text-[#6B6679] dark:text-[#9F98B5]">
            <span>
              {sampleChoice
                ? 'Angka di atas hanya contoh ilustrasi.'
                : 'Ketuk pilihan untuk melihat tampilan hasil.'}
            </span>
            {sampleChoice && (
              <button
                type="button"
                onClick={() => setSampleChoice(null)}
                className="font-semibold text-[#6B4BF5] dark:text-[#C5B3FF] hover:underline cursor-pointer"
              >
                Ulangi
              </button>
            )}
          </div>
        </div>
      </section>

      {/* 3. CARA KERJANYA */}
      <section aria-labelledby="cara-kerja-brand-heading" className="space-y-4">
        <h2
          id="cara-kerja-brand-heading"
          className="font-display text-[20px] sm:text-[22px] font-bold tracking-[-0.015em]"
        >
          Cara kerjanya
        </h2>
        <ol className={`${CARD_SURFACE} divide-y divide-[#231535]/[0.07] dark:divide-white/[0.08]`}>
          {[
            'Kirim brief: apa yang ingin kamu ketahui dan siapa yang ingin kamu dengar.',
            'Kami susun draf polling, foto, dan konteksnya dalam 2 hari kerja.',
            'Kamu setujui drafnya, polling tayang di feed dengan label Bersponsor.',
            'Setelah polling ditutup, kamu menerima laporan dalam 3 hari kerja.',
          ].map((stepText, idx) => (
            <li key={idx} className="p-4 sm:p-5 flex items-start gap-3.5">
              <span className="w-7 h-7 rounded-full bg-[#F1EDFF] dark:bg-[#2A2044] text-[#4F2FD6] dark:text-[#C5B3FF] text-[13px] font-bold tabular-nums flex items-center justify-center shrink-0 mt-0.5">
                {idx + 1}
              </span>
              <p className="text-[15px] leading-relaxed text-[#2A233D] dark:text-[#DDD7EE]">
                {stepText}
              </p>
            </li>
          ))}
        </ol>
      </section>

      {/* 4. LAYANAN */}
      <section aria-labelledby="layanan-heading" className="space-y-4">
        <h2
          id="layanan-heading"
          className="font-display text-[20px] sm:text-[22px] font-bold tracking-[-0.015em]"
        >
          Layanan
        </h2>

        {/* Kartu 1: Polling bersponsor (tersedia) */}
        <div className={`${CARD_SURFACE} p-5 sm:p-6 space-y-4`}>
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h3 className="font-display text-[18px] font-bold text-[#16131F] dark:text-[#F8F7FB]">
              Polling bersponsor
            </h3>
            <span className="text-[12.5px] font-semibold text-[#115950] dark:text-[#9BE8D8]">
              Tersedia
            </span>
          </div>

          <p className="font-display text-[17px] sm:text-[18px] font-bold tabular-nums text-[#4F2FD6] dark:text-[#C5B3FF]">
            {formatRupiah(pricePerResponseIdr)} per jawaban, minimal{' '}
            {formatRupiah(minSponsoredPriceIdr)}
          </p>

          <ul className="space-y-2.5 text-[14.5px] leading-relaxed text-[#39324D] dark:text-[#CFC9E0]">
            {[
              '1 polling dengan 2 sampai 4 pilihan, plus 1 pertanyaan lanjutan soal kebiasaan',
              'Foto ilustrasi dan carousel konteks dibuatkan tim Kurioz',
              'Tayang di feed hingga 14 hari dengan label "Bersponsor"',
              'Laporan: hasil keseluruhan, rincian per usia, provinsi, kesibukan, dan jenis kelamin (khusus kelompok dengan minimal 30 penjawab), serta ringkasan komentar tanpa nama',
            ].map((item) => (
              <li key={item} className="flex items-start gap-2.5">
                <CheckCircle2
                  className="w-4 h-4 text-[#6B4BF5] dark:text-[#C5B3FF] shrink-0 mt-1"
                  aria-hidden="true"
                />
                <span>{item}</span>
              </li>
            ))}
          </ul>

          <p className="text-[13.5px] leading-relaxed text-[#595270] dark:text-[#B8B0CE] pt-2 border-t border-[#231535]/[0.07] dark:border-white/[0.08]">
            Kamu hanya membayar jawaban yang masuk. Jika target belum tercapai dalam 14 hari,
            tagihan mengikuti jumlah jawaban sebenarnya.
          </p>
        </div>

        {/* Kartu 2: Laporan tren bulanan (segera, daftar tunggu saja) */}
        <div className={`${CARD_SURFACE} p-5 sm:p-6 space-y-4`}>
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h3 className="font-display text-[18px] font-bold text-[#16131F] dark:text-[#F8F7FB]">
              Laporan tren bulanan
            </h3>
            <span className="text-[12.5px] font-semibold text-[#6B6679] dark:text-[#A9A2BD]">
              Segera
            </span>
          </div>

          <p className="text-[14.5px] leading-relaxed text-[#39324D] dark:text-[#CFC9E0]">
            Rangkuman pilihan orang per kategori setiap bulan, misalnya Makanan, Belanja, atau
            Keuangan.
          </p>

          {!waitlistOpen && !waitlistSuccess && (
            <button
              type="button"
              onClick={() => {
                setWaitlistOpen(true);
                onTrackBrandEvent('brand_cta_click', { source: 'masuk_daftar_tunggu' });
              }}
              className="inline-flex items-center justify-center px-5 min-h-[44px] rounded-[14px] bg-[#F1EDFF] dark:bg-[#2A2044] text-[#4F2FD6] dark:text-[#D1C4FF] text-[14px] font-semibold hover:bg-[#E7E0FF] dark:hover:bg-[#352855] transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#6B4BF5]"
            >
              Masuk daftar tunggu
            </button>
          )}

          {waitlistOpen && !waitlistSuccess && (
            <form
              onSubmit={(e) => void handleWaitlistSubmit(e)}
              className="rounded-[16px] bg-[#FAF8FF] dark:bg-[#120D1B] border border-[#231535]/[0.08] dark:border-white/[0.10] p-4 space-y-3"
              noValidate
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label
                    htmlFor="waitlist-name"
                    className="block text-[13px] font-semibold text-[#2A233D] dark:text-[#DDD7EE]"
                  >
                    Nama
                  </label>
                  <input
                    id="waitlist-name"
                    type="text"
                    required
                    maxLength={100}
                    value={waitlistName}
                    onChange={(e) => setWaitlistName(e.target.value)}
                    placeholder="Nama lengkap"
                    className={INPUT_CLASS}
                  />
                </div>
                <div className="space-y-1">
                  <label
                    htmlFor="waitlist-email"
                    className="block text-[13px] font-semibold text-[#2A233D] dark:text-[#DDD7EE]"
                  >
                    Email
                  </label>
                  <input
                    id="waitlist-email"
                    type="email"
                    required
                    maxLength={150}
                    value={waitlistEmail}
                    onChange={(e) => setWaitlistEmail(e.target.value)}
                    placeholder="nama@perusahaan.com"
                    className={INPUT_CLASS}
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="waitlist-category"
                  className="block text-[13px] font-semibold text-[#2A233D] dark:text-[#DDD7EE]"
                >
                  Kategori yang diminati
                </label>
                <select
                  id="waitlist-category"
                  value={waitlistCategory}
                  onChange={(e) => setWaitlistCategory(e.target.value)}
                  className={INPUT_CLASS}
                >
                  {categories.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>

              {/* Honeypot */}
              <div className="sr-only" aria-hidden="true">
                <label htmlFor="waitlist-website">Website</label>
                <input
                  id="waitlist-website"
                  name="website"
                  type="text"
                  tabIndex={-1}
                  autoComplete="off"
                  value={waitlistWebsite}
                  onChange={(e) => setWaitlistWebsite(e.target.value)}
                />
              </div>

              {waitlistErr && (
                <p role="alert" className="text-[13px] font-medium text-rose-600 dark:text-rose-400">
                  {waitlistErr}
                </p>
              )}

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <button
                  type="submit"
                  disabled={waitlistBusy}
                  className="inline-flex items-center justify-center gap-2 px-5 min-h-[42px] rounded-[14px] bg-[#6B4BF5] hover:bg-[#5B3CE0] text-white text-[13.5px] font-semibold disabled:opacity-50 cursor-pointer transition-colors"
                >
                  {waitlistBusy && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>Daftar tunggu</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setWaitlistOpen(false);
                    setWaitlistErr(null);
                  }}
                  className="text-[13px] font-medium text-[#6B6679] dark:text-[#A9A2BD] hover:underline cursor-pointer"
                >
                  Tutup
                </button>
              </div>
            </form>
          )}

          {waitlistSuccess && (
            <p
              role="status"
              className="rounded-[14px] bg-[#ECFAF5] dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/60 px-4 py-3 text-[13.5px] font-medium text-[#0E604A] dark:text-emerald-200 flex items-center gap-2"
            >
              <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{waitlistSuccess}</span>
            </p>
          )}
        </div>

        {/* Kartu 3: Riset kustom */}
        <div className={`${CARD_SURFACE} p-5 sm:p-6 space-y-4`}>
          <h3 className="font-display text-[18px] font-bold text-[#16131F] dark:text-[#F8F7FB]">
            Riset kustom
          </h3>
          <p className="text-[14.5px] leading-relaxed text-[#39324D] dark:text-[#CFC9E0]">
            Rangkaian 5 sampai 10 polling untuk satu topik, misalnya uji nama produk atau kebiasaan
            belanja segmen tertentu.
          </p>
          <p className="font-display text-[17px] font-bold tabular-nums text-[#16131F] dark:text-[#F8F7FB]">
            Mulai {formatRupiah(customResearchStartPriceIdr)}
          </p>
          <button
            type="button"
            onClick={() =>
              scrollToBriefForm(
                'diskusikan_riset_kustom',
                'Tertarik mendiskusikan riset kustom (5-10 polling) untuk topik: '
              )
            }
            className="inline-flex items-center justify-center px-5 min-h-[44px] rounded-[14px] border border-[#231535]/[0.16] dark:border-white/[0.18] text-[14px] font-semibold text-[#16131F] dark:text-[#F8F7FB] hover:bg-[#FAF8FF] dark:hover:bg-white/[0.06] transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#6B4BF5]"
          >
            Diskusikan kebutuhanmu
          </button>
        </div>

        {/* Harga pilot (disembunyikan bila PILOT_SLOTS_LEFT === 0) */}
        {pilotSlotsLeft > 0 && (
          <div className="rounded-[20px] bg-[#F1EDFF] dark:bg-[#241A3B] border border-[#6B4BF5]/25 dark:border-[#9D7BFF]/30 p-5 space-y-1.5">
            <p className="text-[15px] font-bold text-[#2E1A75] dark:text-[#E5DCFF] leading-snug">
              Untuk 10 brand pertama: potongan 50% untuk polling bersponsor pertama.
            </p>
            <p className="text-[13.5px] font-semibold tabular-nums text-[#5237B8] dark:text-[#C5B3FF]">
              Sisa kuota pilot: {pilotSlotsLeft} dari 10 brand
            </p>
          </div>
        )}

        <p className="text-[13px] leading-relaxed text-[#6B6679] dark:text-[#A9A2BD]">
          Harga belum termasuk PPN. Pembayaran lewat transfer ke rekening {legalName}, dengan
          invoice dan faktur pajak.
        </p>
      </section>

      {/* 5. CONTOH LAPORAN (2 halaman dengan label wajib "Contoh dengan data ilustrasi") */}
      <section
        id="contoh-laporan"
        ref={sampleReportRef}
        aria-labelledby="contoh-laporan-heading"
        className="space-y-4 scroll-mt-20"
      >
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="space-y-1">
            <h2
              id="contoh-laporan-heading"
              className="font-display text-[20px] sm:text-[22px] font-bold tracking-[-0.015em]"
            >
              Contoh laporan
            </h2>
            <p className="text-[14px] text-[#595270] dark:text-[#B8B0CE]">
              Pratinjau 2 halaman yang dikirim dalam format PDF dan tabel CSV setelah polling
              selesai.
            </p>
          </div>

          <div
            role="tablist"
            aria-label="Pilih halaman pratinjau laporan"
            className="inline-flex items-center p-1 rounded-[12px] bg-[#ECE8F7] dark:bg-[#241C36]"
          >
            <button
              type="button"
              role="tab"
              aria-selected={reportPage === 1}
              onClick={() => setReportPage(1)}
              className={`px-3 py-1.5 rounded-[9px] text-[12.5px] font-semibold transition-colors cursor-pointer ${
                reportPage === 1
                  ? 'bg-white dark:bg-[#191324] text-[#16131F] dark:text-white shadow-xs'
                  : 'text-[#595270] dark:text-[#B8B0CE]'
              }`}
            >
              Halaman 1
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={reportPage === 2}
              onClick={() => setReportPage(2)}
              className={`px-3 py-1.5 rounded-[9px] text-[12.5px] font-semibold transition-colors cursor-pointer ${
                reportPage === 2
                  ? 'bg-white dark:bg-[#191324] text-[#16131F] dark:text-white shadow-xs'
                  : 'text-[#595270] dark:text-[#B8B0CE]'
              }`}
            >
              Halaman 2
            </button>
          </div>
        </div>

        {/* Report Page 1 & Page 2 Container */}
        <div className="space-y-4">
          {reportPage === 1 ? (
            <div className={`${CARD_SURFACE} p-5 sm:p-6 space-y-5`}>
              {/* Mandatory Illustrative Data Notice */}
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#231535]/[0.08] dark:border-white/[0.09]">
                <span className="text-[13px] font-bold text-[#8A4B08] dark:text-amber-300 bg-[#FFF5E0] dark:bg-amber-950/50 border border-amber-300/70 dark:border-amber-700/60 px-3 py-1 rounded-lg">
                  Contoh dengan data ilustrasi
                </span>
                <span className="text-[12px] font-medium tabular-nums text-[#6B6679] dark:text-[#9F98B5]">
                  Halaman 1 dari 2
                </span>
              </div>

              <div className="space-y-1">
                <p className="text-[12.5px] text-[#6B6679] dark:text-[#9F98B5]">
                  Laporan polling bersponsor · Kategori Makanan · Contoh ilustrasi
                </p>
                <h3 className="font-display text-[17px] font-bold text-[#16131F] dark:text-[#F8F7FB]">
                  Kalau butuh kopi cepat di hari kerja, biasanya pilih yang mana?
                </h3>
                <p className="text-[12.5px] tabular-nums text-[#595270] dark:text-[#B8B0CE]">
                  Total penjawab ilustrasi: 780 pengguna usia 18+ · Periode tayang: 14 hari
                </p>
              </div>

              {/* Overall Bar Chart */}
              <div className="space-y-3">
                <h4 className="text-[13.5px] font-bold text-[#16131F] dark:text-[#F8F7FB]">
                  Hasil keseluruhan (data ilustrasi)
                </h4>
                <div className="space-y-3">
                  {SAMPLE_POLL_OPTIONS.map((opt) => (
                    <div key={opt.id} className="space-y-1">
                      <div className="flex items-center justify-between text-[13.5px]">
                        <span className="font-medium text-[#2A233D] dark:text-[#DDD7EE]">
                          {opt.label}
                        </span>
                        <span className="font-bold tabular-nums text-[#16131F] dark:text-white">
                          {opt.illustrativePct}%
                        </span>
                      </div>
                      <div className="h-3 w-full rounded-full bg-[#EFEAFA] dark:bg-white/[0.08] overflow-hidden">
                        <div
                          style={{
                            width: `${opt.illustrativePct}%`,
                            backgroundColor: opt.barColor,
                          }}
                          className="h-full rounded-full"
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Methodology note on Page 1 */}
              <div className="rounded-[14px] bg-[#FAF8FF] dark:bg-white/[0.04] border border-[#231535]/[0.07] dark:border-white/[0.08] p-3.5 space-y-1">
                <p className="text-[12.5px] font-bold text-[#16131F] dark:text-[#F8F7FB]">
                  Catatan metodologi
                </p>
                <p className="text-[12.5px] leading-relaxed text-[#595270] dark:text-[#B8B0CE]">
                  Responden adalah pengguna Kurioz yang memilih ikut menjawab (bukan sampel acak
                  seluruh penduduk Indonesia). Urutan opsi diacak per pengguna, suara terlalu cepat
                  dan akun uji dikeluarkan, dan penjawab di bawah 18 tahun tidak masuk laporan.
                </p>
              </div>
            </div>
          ) : (
            <div className={`${CARD_SURFACE} p-5 sm:p-6 space-y-5`}>
              {/* Mandatory Illustrative Data Notice */}
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#231535]/[0.08] dark:border-white/[0.09]">
                <span className="text-[13px] font-bold text-[#8A4B08] dark:text-amber-300 bg-[#FFF5E0] dark:bg-amber-950/50 border border-amber-300/70 dark:border-amber-700/60 px-3 py-1 rounded-lg">
                  Contoh dengan data ilustrasi
                </span>
                <span className="text-[12px] font-medium tabular-nums text-[#6B6679] dark:text-[#9F98B5]">
                  Halaman 2 dari 2
                </span>
              </div>

              {/* Breakdown table per age group */}
              <div className="space-y-2.5">
                <h4 className="text-[14px] font-bold text-[#16131F] dark:text-[#F8F7FB]">
                  Rincian per kelompok usia (data ilustrasi)
                </h4>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-[13px]">
                    <thead>
                      <tr className="border-b border-[#231535]/[0.10] dark:border-white/[0.12] text-[#595270] dark:text-[#B8B0CE]">
                        <th className="py-2 pr-3 font-semibold">Kelompok usia</th>
                        <th className="py-2 px-2 font-semibold tabular-nums">Penjawab</th>
                        <th className="py-2 px-2 font-semibold tabular-nums">Pesan di kedai</th>
                        <th className="py-2 px-2 font-semibold tabular-nums">Kopi botolan</th>
                        <th className="py-2 pl-2 font-semibold tabular-nums">Seduh sendiri</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#231535]/[0.06] dark:divide-white/[0.07] tabular-nums">
                      {ILLUSTRATIVE_AGE_ROWS.map((row) => (
                        <tr key={row.group}>
                          <td className="py-2.5 pr-3 font-semibold text-[#16131F] dark:text-[#F8F7FB]">
                            {row.group}
                          </td>
                          <td className="py-2.5 px-2 text-[#595270] dark:text-[#B8B0CE]">
                            {row.n}
                          </td>
                          <td className="py-2.5 px-2 text-[#2A233D] dark:text-[#DDD7EE]">
                            {row.a}
                          </td>
                          <td className="py-2.5 px-2 text-[#2A233D] dark:text-[#DDD7EE]">
                            {row.b}
                          </td>
                          <td className="py-2.5 pl-2 text-[#2A233D] dark:text-[#DDD7EE]">
                            {row.c}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <p className="text-[12px] text-[#6B6679] dark:text-[#9F98B5]">
                  Kelompok dengan kurang dari 30 penjawab otomatis disembunyikan untuk menjaga
                  privasi.
                </p>
              </div>

              {/* 3 anonymous comment quotes */}
              <div className="space-y-2.5">
                <h4 className="text-[14px] font-bold text-[#16131F] dark:text-[#F8F7FB]">
                  Ringkasan komentar tanpa nama (contoh ilustrasi)
                </h4>
                <div className="space-y-2">
                  {ILLUSTRATIVE_QUOTES.map((quote, idx) => (
                    <blockquote
                      key={idx}
                      className="rounded-[14px] bg-[#FAF8FF] dark:bg-white/[0.04] border border-[#231535]/[0.07] dark:border-white/[0.08] px-4 py-3 text-[13.5px] leading-relaxed text-[#39324D] dark:text-[#CFC9E0]"
                    >
                      &ldquo;{quote}&rdquo;
                    </blockquote>
                  ))}
                </div>
              </div>

              <div className="rounded-[14px] bg-[#FAF8FF] dark:bg-white/[0.04] border border-[#231535]/[0.07] dark:border-white/[0.08] p-3.5 text-[12.5px] leading-relaxed text-[#595270] dark:text-[#B8B0CE]">
                <strong className="font-semibold text-[#16131F] dark:text-[#F8F7FB]">
                  Catatan metodologi:
                </strong>{' '}
                Laporan juga memuat rincian per provinsi, kesibukan, dan jenis kelamin apabila
                jumlah penjawab di tiap kelompok minimal 30 orang. Semua angka pada pratinjau ini
                adalah data ilustrasi.
              </div>
            </div>
          )}
        </div>
      </section>

      {/* 6. YANG KAMI JAGA */}
      <section aria-labelledby="yang-kami-jaga-heading" className="space-y-4">
        <h2
          id="yang-kami-jaga-heading"
          className="font-display text-[20px] sm:text-[22px] font-bold tracking-[-0.015em]"
        >
          Yang kami jaga
        </h2>
        <ul className={`${CARD_SURFACE} p-5 sm:p-6 space-y-3 text-[14.5px] leading-relaxed text-[#2A233D] dark:text-[#DDD7EE]`}>
          {[
            'Polling bersponsor selalu diberi label Bersponsor.',
            'Brand tidak bisa mengubah hasil atau memilih jawaban mana yang ditampilkan menang.',
            'Brand tidak pernah menerima data per orang. Laporan hanya berisi rangkuman, dan kelompok dengan kurang dari 30 penjawab tidak ditampilkan.',
            'Penjawab di bawah 18 tahun tidak masuk laporan.',
            'Kami menolak polling soal politik praktis, SARA, pinjaman ilegal, judi, alkohol, rokok, serta klaim produk yang menyesatkan.',
          ].map((rule) => (
            <li key={rule} className="flex items-start gap-2.5">
              <CheckCircle2
                className="w-4 h-4 text-[#115950] dark:text-[#9BE8D8] shrink-0 mt-1"
                aria-hidden="true"
              />
              <span>{rule}</span>
            </li>
          ))}
        </ul>
      </section>

      {/* 7. PERTANYAAN YANG SERING DIAJUKAN */}
      <section aria-labelledby="faq-brand-heading" className="space-y-4">
        <h2
          id="faq-brand-heading"
          className="font-display text-[20px] sm:text-[22px] font-bold tracking-[-0.015em]"
        >
          Pertanyaan yang sering diajukan
        </h2>
        <div className={`${CARD_SURFACE} divide-y divide-[#231535]/[0.07] dark:divide-white/[0.08]`}>
          {faqItems.map((item, idx) => {
            const isOpen = openFaqIdx === idx;
            return (
              <div key={item.q}>
                <button
                  type="button"
                  aria-expanded={isOpen}
                  onClick={() => setOpenFaqIdx(isOpen ? null : idx)}
                  className="w-full px-5 py-4 flex items-center justify-between gap-3 text-left cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#6B4BF5]"
                >
                  <span className="text-[15px] font-semibold text-[#16131F] dark:text-[#F8F7FB]">
                    {item.q}
                  </span>
                  <ChevronDown
                    className={`w-4 h-4 text-[#6B6679] shrink-0 transition-transform duration-150 ${
                      isOpen ? 'rotate-180' : ''
                    }`}
                    aria-hidden="true"
                  />
                </button>
                {isOpen && (
                  <p className="px-5 pb-4 text-[14.5px] leading-relaxed text-[#4F4866] dark:text-[#C8C1DC]">
                    {item.a}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* 8. FORMULIR "AJUKAN POLLING" */}
      <section
        id="formulir-brief"
        ref={briefSectionRef}
        aria-labelledby="ajukan-polling-heading"
        className="space-y-4 scroll-mt-20"
      >
        <div className="space-y-1">
          <h2
            id="ajukan-polling-heading"
            className="font-display text-[20px] sm:text-[22px] font-bold tracking-[-0.015em]"
          >
            Ajukan polling
          </h2>
          <p className="text-[14.5px] text-[#595270] dark:text-[#B8B0CE]">
            Ceritakan topik yang ingin ditanyakan atau hubungi langsung lewat{' '}
            <a
              href={`mailto:${brandEmail}?subject=Ajukan%20polling%20bersponsor%20Kurioz`}
              onClick={() => onTrackBrandEvent('brand_contact_click', { source: 'form_header' })}
              className="font-semibold text-[#6B4BF5] dark:text-[#C5B3FF] hover:underline"
            >
              {brandEmail}
            </a>
            .
          </p>
        </div>

        <div className={`${CARD_SURFACE} p-5 sm:p-6`}>
          {briefSuccess ? (
            <div role="status" className="space-y-4 py-3">
              <div className="flex items-start gap-3">
                <CheckCircle2
                  className="w-6 h-6 text-[#115950] dark:text-[#9BE8D8] shrink-0 mt-0.5"
                  aria-hidden="true"
                />
                <div className="space-y-1">
                  <p className="text-[16px] font-bold text-[#16131F] dark:text-[#F8F7FB]">
                    {briefSuccess}
                  </p>
                  <p className="text-[14px] text-[#595270] dark:text-[#B8B0CE]">
                    Jika ingin mengirim bahan tambahan, balas saja email konfirmasi atau kirim ke{' '}
                    <a
                      href={`mailto:${brandEmail}`}
                      className="font-semibold text-[#6B4BF5] dark:text-[#C5B3FF] hover:underline"
                    >
                      {brandEmail}
                    </a>
                    .
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setBriefSuccess(null)}
                className="text-[13.5px] font-semibold text-[#6B4BF5] dark:text-[#C5B3FF] hover:underline cursor-pointer"
              >
                Kirim brief lain
              </button>
            </div>
          ) : (
            <form onSubmit={(e) => void handleBriefSubmit(e)} className="space-y-4" noValidate>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label
                    htmlFor="brief-name"
                    className="block text-[13.5px] font-semibold text-[#16131F] dark:text-[#F8F7FB]"
                  >
                    Nama <span className="text-rose-600">*</span>
                  </label>
                  <input
                    id="brief-name"
                    name="name"
                    type="text"
                    required
                    maxLength={100}
                    value={briefName}
                    onChange={(e) => setBriefName(e.target.value)}
                    placeholder="Nama lengkapmu"
                    className={INPUT_CLASS}
                  />
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="brief-brand-name"
                    className="block text-[13.5px] font-semibold text-[#16131F] dark:text-[#F8F7FB]"
                  >
                    Nama brand atau usaha <span className="text-rose-600">*</span>
                  </label>
                  <input
                    id="brief-brand-name"
                    name="brandName"
                    type="text"
                    required
                    maxLength={120}
                    value={briefBrandName}
                    onChange={(e) => setBriefBrandName(e.target.value)}
                    placeholder="Contoh: Kopi Nusantara"
                    className={INPUT_CLASS}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label
                    htmlFor="brief-work-email"
                    className="block text-[13.5px] font-semibold text-[#16131F] dark:text-[#F8F7FB]"
                  >
                    Email kerja <span className="text-rose-600">*</span>
                  </label>
                  <input
                    id="brief-work-email"
                    name="workEmail"
                    type="email"
                    required
                    maxLength={150}
                    value={briefWorkEmail}
                    onChange={(e) => setBriefWorkEmail(e.target.value)}
                    placeholder="nama@perusahaan.com"
                    className={INPUT_CLASS}
                  />
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="brief-whatsapp"
                    className="block text-[13.5px] font-semibold text-[#16131F] dark:text-[#F8F7FB]"
                  >
                    Nomor WhatsApp{' '}
                    <span className="font-normal text-[#6B6679] dark:text-[#9F98B5]">
                      (opsional)
                    </span>
                  </label>
                  <input
                    id="brief-whatsapp"
                    name="whatsapp"
                    type="tel"
                    maxLength={32}
                    value={briefWhatsapp}
                    onChange={(e) => setBriefWhatsapp(e.target.value)}
                    placeholder="08xx-xxxx-xxxx"
                    className={INPUT_CLASS}
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="brief-inquiry"
                    className="block text-[13.5px] font-semibold text-[#16131F] dark:text-[#F8F7FB]"
                  >
                    Apa yang ingin kamu ketahui? <span className="text-rose-600">*</span>
                  </label>
                  <span className="text-[12px] tabular-nums text-[#6B6679] dark:text-[#9F98B5]">
                    {briefInquiry.length}/300
                  </span>
                </div>
                <textarea
                  id="brief-inquiry"
                  name="inquiry"
                  required
                  rows={4}
                  maxLength={300}
                  value={briefInquiry}
                  onChange={(e) => setBriefInquiry(e.target.value.slice(0, 300))}
                  placeholder="Contoh: Kami ingin tahu kebiasaan pekerja kantor memilih minuman kopi siap minum dibanding beli di kedai."
                  className={`${INPUT_CLASS} resize-y`}
                />
              </div>

              <fieldset className="space-y-2">
                <legend className="text-[13.5px] font-semibold text-[#16131F] dark:text-[#F8F7FB]">
                  Target jumlah jawaban
                </legend>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {(
                    [
                      { value: '500', label: '500' },
                      { value: '1000', label: '1.000' },
                      { value: '2000', label: '2.000' },
                      { value: 'belum_tahu', label: 'Belum tahu' },
                    ] as const
                  ).map((opt) => {
                    const selected = briefTargetResponses === opt.value;
                    return (
                      <label
                        key={opt.value}
                        className={`flex items-center justify-center min-h-[42px] px-3 rounded-[12px] border text-[13.5px] font-semibold tabular-nums cursor-pointer transition-colors ${
                          selected
                            ? 'border-[#6B4BF5] bg-[#F1EDFF] dark:bg-[#2A2044] text-[#4F2FD6] dark:text-[#D1C4FF]'
                            : 'border-[#231535]/[0.12] dark:border-white/[0.14] text-[#39324D] dark:text-[#CFC9E0] hover:bg-[#FAF8FF] dark:hover:bg-white/[0.04]'
                        }`}
                      >
                        <input
                          type="radio"
                          name="targetResponses"
                          value={opt.value}
                          checked={selected}
                          onChange={() => setBriefTargetResponses(opt.value)}
                          className="sr-only"
                        />
                        <span>{opt.label}</span>
                      </label>
                    );
                  })}
                </div>
              </fieldset>

              {/* Anti-spam honeypot field */}
              <div className="sr-only" aria-hidden="true">
                <label htmlFor="brief-website">Website perusahaan</label>
                <input
                  id="brief-website"
                  name="website"
                  type="text"
                  tabIndex={-1}
                  autoComplete="off"
                  value={briefWebsite}
                  onChange={(e) => setBriefWebsite(e.target.value)}
                />
              </div>

              <div className="flex items-start gap-2.5 pt-1">
                <input
                  id="brief-consent"
                  name="consentAccepted"
                  type="checkbox"
                  required
                  checked={briefConsent}
                  onChange={(e) => setBriefConsent(e.target.checked)}
                  className="mt-1 w-4 h-4 rounded accent-[#6B4BF5] cursor-pointer shrink-0"
                />
                <label
                  htmlFor="brief-consent"
                  className="text-[13.5px] leading-relaxed text-[#39324D] dark:text-[#CFC9E0] cursor-pointer"
                >
                  Saya setuju data di formulir ini dipakai untuk menghubungi saya soal polling
                  bersponsor. Baca{' '}
                  <a
                    href="/privasi"
                    onClick={(e) => handleInternalLink(e, '/privasi')}
                    className="font-semibold text-[#6B4BF5] dark:text-[#C5B3FF] hover:underline"
                  >
                    Kebijakan privasi
                  </a>
                  .
                </label>
              </div>

              {briefErr && (
                <p role="alert" className="text-[13.5px] font-medium text-rose-600 dark:text-rose-400">
                  {briefErr}
                </p>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                <button
                  type="submit"
                  disabled={briefBusy}
                  style={PRIMARY_3D_BTN_STYLE}
                  className="kurioz-btn-3d inline-flex items-center justify-center gap-2 px-7 min-h-[48px] rounded-[18px] text-[15px] font-bold text-white disabled:opacity-55 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#6B4BF5]"
                >
                  {briefBusy && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>Kirim brief</span>
                </button>

                <a
                  href={`mailto:${brandEmail}?subject=Diskusi%20polling%20bersponsor%20Kurioz`}
                  onClick={() => onTrackBrandEvent('brand_contact_click', { source: 'form_footer' })}
                  className="inline-flex items-center gap-1.5 text-[13px] font-medium text-[#595270] dark:text-[#B8B0CE] hover:text-[#6B4BF5] dark:hover:text-[#C5B3FF] hover:underline"
                >
                  <Mail className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{brandEmail}</span>
                </a>
              </div>
            </form>
          )}
        </div>
      </section>
    </article>
  );
}
