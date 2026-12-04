import { useCallback, useEffect, useMemo, useState } from 'react';
import { jsPDF } from 'jspdf';
import {
  AlertCircle,
  BarChart3,
  Download,
  FileDown,
  Filter,
  Loader2,
  ShieldCheck,
  Sparkles,
  Users,
} from 'lucide-react';
import { adminApi } from '../../lib/adminApi';
import type { AdminPublicUser } from '../../admin-server/types';
import type {
  CardInsightReport,
  DebateInsightsPayload,
  SegmentRow,
} from '../../admin-server/debatePollStore';
import { INDUSTRY_CATEGORIES, INSIGHT_METHODOLOGY_NOTE } from '../../lib/pollDebateTypes';
import { WARGA_KURIOZ_CARDS } from '../../lib/wargaKuriozCatalog';

interface AdminInsightsViewProps {
  user: AdminPublicUser;
}

type SegmentDimensionKey =
  | 'usia'
  | 'jenisKelamin'
  | 'pulau'
  | 'provinsi'
  | 'kesibukan'
  | 'usiaXGender';

const SEGMENT_TABS: Array<{ key: SegmentDimensionKey; label: string }> = [
  { key: 'usia', label: 'Usia' },
  { key: 'jenisKelamin', label: 'Jenis Kelamin' },
  { key: 'pulau', label: 'Pulau (Jawa / Luar Jawa)' },
  { key: 'provinsi', label: 'Provinsi' },
  { key: 'kesibukan', label: 'Kesibukan' },
  { key: 'usiaXGender', label: 'Usia × Jenis Kelamin' },
];

export function AdminInsightsView({ user }: AdminInsightsViewProps) {
  const isClient = user.role === 'klien';
  const clientIndustries = useMemo(
    () => (isClient ? user.assignedIndustries ?? [] : []),
    [isClient, user.assignedIndustries]
  );

  const industryOptions = useMemo(() => {
    if (isClient) {
      return clientIndustries.length > 0 ? ['Semua', ...clientIndustries] : [];
    }
    return ['Semua', ...INDUSTRY_CATEGORIES];
  }, [isClient, clientIndustries]);

  const [industry, setIndustry] = useState<string>('Semua');
  const [jenis, setJenis] = useState<string>('Semua');
  const [fromDate, setFromDate] = useState<string>('');
  const [toDate, setToDate] = useState<string>('');
  const [sponsoredOnly, setSponsoredOnly] = useState<boolean>(false);
  const [excludeTooFast, setExcludeTooFast] = useState<boolean>(true);
  const [excludeAdminOrTest, setExcludeAdminOrTest] = useState<boolean>(true);
  const [excludeRefPoll, setExcludeRefPoll] = useState<boolean>(false);

  const [data, setData] = useState<DebateInsightsPayload | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const [selectedCardId, setSelectedCardId] = useState<string | null>(null);
  const [activeDim, setActiveDim] = useState<SegmentDimensionKey>('usia');
  const [keyFindingsNote, setKeyFindingsNote] = useState<string>(
    'Ringkasan temuan utama bulan ini: perbandingan sentimen antar segmen usia dan wilayah Jawa vs Luar Jawa menunjukkan perbedaan preferensi yang relevan untuk pengujian strategi produk.'
  );
  const [exportingPdf, setExportingPdf] = useState<boolean>(false);

  const fetchInsights = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const payload = await adminApi.getInsights({
        industry: industry !== 'Semua' ? industry : undefined,
        jenis: jenis !== 'Semua' ? jenis : undefined,
        fromDate: fromDate || undefined,
        toDate: toDate || undefined,
        sponsoredOnly,
        excludeTooFast,
        excludeAdminOrTest,
        excludeRefPoll,
      });
      setData(payload);
      setSelectedCardId((prev) => {
        if (prev && payload.cards.some((c) => c.cardId === prev)) return prev;
        return payload.cards[0]?.cardId ?? null;
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat data Insight.');
    } finally {
      setLoading(false);
    }
  }, [industry, jenis, fromDate, toDate, sponsoredOnly, excludeTooFast, excludeAdminOrTest, excludeRefPoll]);

  useEffect(() => {
    void fetchInsights();
  }, [fetchInsights]);

  const selectedCard: CardInsightReport | null = useMemo(() => {
    if (!data || data.cards.length === 0) return null;
    return data.cards.find((c) => c.cardId === selectedCardId) ?? data.cards[0];
  }, [data, selectedCardId]);

  const activeSegmentRows: SegmentRow[] = useMemo(() => {
    if (!selectedCard) return [];
    return selectedCard.segments[activeDim] ?? [];
  }, [selectedCard, activeDim]);

  const csvExportUrl = adminApi.getInsightsCsvExportUrl({
    industry: industry !== 'Semua' ? industry : undefined,
    jenis: jenis !== 'Semua' ? jenis : undefined,
    fromDate: fromDate || undefined,
    toDate: toDate || undefined,
    sponsoredOnly,
    excludeTooFast,
    excludeAdminOrTest,
    excludeRefPoll,
  });

  const handleExportMonthlyPdf = () => {
    if (!data) return;
    setExportingPdf(true);
    try {
      const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
      const pageWidth = doc.internal.pageSize.getWidth();
      const pageHeight = doc.internal.pageSize.getHeight();
      const margin = 16;
      const contentWidth = pageWidth - margin * 2;
      let y = 18;

      const ensureSpace = (neededMm: number) => {
        if (y + neededMm > pageHeight - 18) {
          doc.addPage();
          y = 18;
        }
      };

      // Cover Header Banner
      doc.setFillColor(35, 21, 53); // Kurioz plum #231535
      doc.roundedRect(margin, y, contentWidth, 34, 4, 4, 'F');
      doc.setTextColor(255, 200, 59); // #FFC83B
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10);
      doc.text('KURIOZ INSIGHT · LAPORAN TREN BULANAN', margin + 6, y + 9);

      doc.setTextColor(255, 255, 255);
      doc.setFontSize(16);
      const reportTitle =
        industry !== 'Semua'
          ? `Laporan Kategori Industri: ${industry}`
          : isClient && clientIndustries.length > 0
            ? `Laporan Industri: ${clientIndustries.join(', ')}`
            : 'Laporan Tren Lintas Kategori Industri';
      doc.text(reportTitle, margin + 6, y + 19);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9);
      const periodLabel =
        fromDate || toDate
          ? `Periode: ${fromDate || 'Awal'} s/d ${toDate || 'Sekarang'}`
          : `Tanggal Export: ${new Date().toISOString().slice(0, 10)}`;
      doc.text(
        `${periodLabel}  |  Total Kartu: ${data.summary.totalCards}  |  Total Suara Valid (n): ${data.summary.totalValidVotes.toLocaleString('id-ID')}`,
        margin + 6,
        y + 28
      );
      y += 42;

      // Mandatory Methodology Disclaimer Box
      doc.setFillColor(246, 244, 252);
      doc.setDrawColor(200, 182, 255);
      const methodLines = doc.splitTextToSize(
        `Catatan Metodologi: ${data.methodologyNote || INSIGHT_METHODOLOGY_NOTE} Data responden di bawah 18 tahun dan suara mencurigakan dikecualikan. Segmen dengan n < ${data.minSegmentThreshold} ditandai "Data belum cukup".`,
        contentWidth - 8
      );
      const methodH = methodLines.length * 4.5 + 8;
      doc.roundedRect(margin, y, contentWidth, methodH, 2.5, 2.5, 'FD');
      doc.setTextColor(60, 40, 95);
      doc.setFontSize(8.5);
      doc.text(methodLines, margin + 4, y + 6);
      y += methodH + 8;

      // Key Findings Section (Editable by Admin)
      if (keyFindingsNote.trim()) {
        ensureSpace(26);
        doc.setTextColor(35, 21, 53);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(11);
        doc.text('Temuan Utama', margin, y);
        y += 5.5;
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(9.5);
        doc.setTextColor(50, 50, 60);
        const findingLines = doc.splitTextToSize(keyFindingsNote.trim(), contentWidth);
        doc.text(findingLines, margin, y);
        y += findingLines.length * 4.8 + 8;
      }

      // Per-card charts & valid segment summary
      if (data.cards.length === 0) {
        doc.setFontSize(10);
        doc.setTextColor(110, 110, 120);
        doc.text('Belum ada kartu polling pada filter yang dipilih.', margin, y);
      } else {
        for (const card of data.cards) {
          ensureSpace(58);
          doc.setDrawColor(228, 224, 240);
          doc.line(margin, y, pageWidth - margin, y);
          y += 6;

          doc.setFont('helvetica', 'bold');
          doc.setFontSize(11);
          doc.setTextColor(35, 21, 53);
          const titleLines = doc.splitTextToSize(
            `${card.title} (${card.kategoriIndustri}${card.isSponsored && card.sponsorName ? ` · Sponsor: ${card.sponsorName}` : ''})`,
            contentWidth
          );
          doc.text(titleLines, margin, y);
          y += titleLines.length * 5 + 1;

          doc.setFont('helvetica', 'normal');
          doc.setFontSize(9);
          doc.setTextColor(85, 85, 95);
          const qLines = doc.splitTextToSize(card.question, contentWidth);
          doc.text(qLines, margin, y);
          y += qLines.length * 4.4 + 2;

          doc.setFontSize(8);
          doc.setTextColor(110, 100, 130);
          doc.text(
            `n = ${card.totalValidVotes.toLocaleString('id-ID')} responden valid (>=18)  |  Periode: ${card.periodStart || '-'} s/d ${card.periodEnd || '-'}  |  Impresi: ${card.impressions.toLocaleString('id-ID')}`,
            margin,
            y
          );
          y += 6;

          // Draw Horizontal Bar Chart for Options
          for (const opt of card.options) {
            ensureSpace(11);
            const pct = card.overallPercentages[opt.id] ?? 0;
            const barMaxW = contentWidth - 22;
            doc.setFont('helvetica', 'bold');
            doc.setFontSize(8.5);
            doc.setTextColor(40, 35, 55);
            doc.text(`${opt.id}. ${opt.label}`, margin, y);
            doc.text(
              card.totalValidVotes >= 10 ? `${pct}%` : 'n < 10',
              pageWidth - margin,
              y,
              { align: 'right' }
            );
            y += 2;

            doc.setFillColor(238, 236, 246);
            doc.roundedRect(margin, y, barMaxW, 3.2, 1.2, 1.2, 'F');
            if (card.totalValidVotes >= 10 && pct > 0) {
              doc.setFillColor(109, 76, 201);
              doc.roundedRect(margin, y, Math.max(2, (barMaxW * pct) / 100), 3.2, 1.2, 1.2, 'F');
            }
            y += 6.5;
          }

          // Ucapan vs Perilaku Gap highlight if available
          if (card.ucapanVsPerilaku) {
            ensureSpace(12);
            doc.setFont('helvetica', 'bold');
            doc.setFontSize(8.5);
            doc.setTextColor(140, 60, 10);
            const gapText = card.ucapanVsPerilaku.insufficient
              ? `Ucapan vs Perilaku (n=${card.ucapanVsPerilaku.totalPaired}): Data belum cukup (min. ${data.minSegmentThreshold})`
              : `Gap Ucapan vs Perilaku: ${card.ucapanVsPerilaku.gapUcapanPerilakuPct ?? 0}% (n=${card.ucapanVsPerilaku.totalPaired})`;
            doc.text(gapText, margin, y);
            y += 6;
          }

          // Valid Segment Highlights (Pulau & Usia where n >= 30)
          const validSegs = [...card.segments.pulau, ...card.segments.usia].filter(
            (s) => !s.insufficient
          );
          if (validSegs.length > 0) {
            ensureSpace(14);
            doc.setFont('helvetica', 'bold');
            doc.setFontSize(8.5);
            doc.setTextColor(60, 50, 90);
            doc.text('Sorotan Segmen Valid (n >= 30):', margin, y);
            y += 4.5;
            doc.setFont('helvetica', 'normal');
            doc.setFontSize(8);
            doc.setTextColor(70, 70, 80);
            for (const seg of validSegs.slice(0, 4)) {
              ensureSpace(6);
              const summaryStr = card.options
                .map((o) => `${o.id}: ${seg.percentages[o.id] ?? 0}%`)
                .join(' · ');
              doc.text(`• ${seg.segment} (n=${seg.n}): ${summaryStr}`, margin + 2, y);
              y += 4.5;
            }
          }
          y += 4;
        }
      }

      const fileSlug = (industry !== 'Semua' ? industry : 'semua-industri')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-');
      doc.save(`kurioz-laporan-tren-${fileSlug}-${new Date().toISOString().slice(0, 10)}.pdf`);
    } finally {
      setExportingPdf(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl sm:text-2xl font-display font-bold text-stone-950 dark:text-white">
              Insight &amp; Laporan Brand
            </h1>
            {isClient && (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-violet-100 dark:bg-violet-900/40 text-violet-800 dark:text-violet-300 text-[11px] font-bold">
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>Akses Klien (Baca Saja)</span>
              </span>
            )}
          </div>
          <p className="text-xs sm:text-sm text-stone-500 dark:text-slate-400 mt-0.5">
            Agregasi hasil polling lintas segmen demografi, gap ucapan vs perilaku, dan ekspor laporan siap jual (tanpa data personal individu).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <a
            href={csvExportUrl}
            download
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-stone-300 dark:border-slate-700 bg-white dark:bg-[#121721] text-xs font-bold text-stone-800 dark:text-slate-200 hover:bg-stone-50 dark:hover:bg-slate-800"
          >
            <Download className="w-4 h-4" />
            <span>Export CSV Agregat</span>
          </a>

          <button
            type="button"
            disabled={!data || exportingPdf}
            onClick={handleExportMonthlyPdf}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-stone-950 dark:bg-[#FFC83B] text-white dark:text-[#1E1230] text-xs font-bold disabled:opacity-50 cursor-pointer"
          >
            {exportingPdf ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <FileDown className="w-4 h-4" />
            )}
            <span>Export PDF Laporan Bulanan</span>
          </button>
        </div>
      </div>

      {/* Mandatory Methodology Disclaimer */}
      <div className="rounded-2xl border border-violet-200 dark:border-violet-900/60 bg-violet-50/70 dark:bg-violet-950/25 px-4 py-3 text-xs text-violet-950 dark:text-violet-200 flex items-start gap-2.5">
        <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-violet-700 dark:text-violet-400" />
        <p className="leading-relaxed">
          <span className="font-bold">Catatan Metodologi: </span>
          {data?.methodologyNote || INSIGHT_METHODOLOGY_NOTE} Responden di bawah 18 tahun dan suara
          mencurigakan otomatis dikecualikan. Segmen dengan responden{' '}
          <span className="font-bold">&lt; 30</span> ditampilkan sebagai{' '}
          <span className="font-semibold">&ldquo;Data belum cukup&rdquo;</span>.
        </p>
      </div>

      {/* Filters */}
      <div className="rounded-2xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-[#121721] p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 items-end">
        <div>
          <label className="block text-[11px] font-bold uppercase tracking-wider text-stone-500 mb-1">
            Kategori Industri
          </label>
          <select
            value={industry}
            onChange={(e) => setIndustry(e.target.value)}
            disabled={industryOptions.length === 0}
            className="w-full px-3 py-2 rounded-xl border border-stone-200 dark:border-slate-700 bg-white dark:bg-[#0D1119] text-xs font-semibold"
          >
            {industryOptions.length === 0 ? (
              <option value="">Belum ada industri ditugaskan</option>
            ) : (
              industryOptions.map((ind) => (
                <option key={ind} value={ind}>
                  {ind}
                </option>
              ))
            )}
          </select>
        </div>

        <div>
          <label className="block text-[11px] font-bold uppercase tracking-wider text-stone-500 mb-1">
            Jenis Kartu
          </label>
          <select
            value={jenis}
            onChange={(e) => setJenis(e.target.value)}
            className="w-full px-3 py-2 rounded-xl border border-stone-200 dark:border-slate-700 bg-white dark:bg-[#0D1119] text-xs font-semibold"
          >
            <option value="Semua">Semua</option>
            <option value="INSIGHT">INSIGHT</option>
            <option value="RINGAN">RINGAN</option>
          </select>
        </div>

        <div>
          <label className="block text-[11px] font-bold uppercase tracking-wider text-stone-500 mb-1">
            Dari Tanggal
          </label>
          <input
            type="date"
            value={fromDate}
            onChange={(e) => setFromDate(e.target.value)}
            className="w-full px-3 py-2 rounded-xl border border-stone-200 dark:border-slate-700 bg-transparent text-xs"
          />
        </div>

        <div>
          <label className="block text-[11px] font-bold uppercase tracking-wider text-stone-500 mb-1">
            Sampai Tanggal
          </label>
          <input
            type="date"
            value={toDate}
            onChange={(e) => setToDate(e.target.value)}
            className="w-full px-3 py-2 rounded-xl border border-stone-200 dark:border-slate-700 bg-transparent text-xs"
          />
        </div>

        <label className="flex items-center gap-2 text-xs font-semibold text-stone-700 dark:text-slate-300 py-2 cursor-pointer">
          <input
            type="checkbox"
            checked={sponsoredOnly}
            onChange={(e) => setSponsoredOnly(e.target.checked)}
            className="rounded border-stone-300 text-violet-600"
          />
          <span>Khusus Sponsored</span>
        </label>

        <label className="flex items-center gap-2 text-xs font-semibold text-stone-700 dark:text-slate-300 py-2 cursor-pointer">
          <input
            type="checkbox"
            checked={excludeTooFast}
            onChange={(e) => setExcludeTooFast(e.target.checked)}
            className="rounded border-stone-300 text-violet-600"
          />
          <span>Buang vote &lt; 1 detik</span>
        </label>

        <div className="sm:col-span-2 lg:col-span-6 pt-2 border-t border-stone-100 dark:border-slate-800 flex flex-wrap items-center gap-x-5 gap-y-2">
          <label className="flex items-center gap-2 text-xs font-semibold text-stone-700 dark:text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={excludeAdminOrTest}
              onChange={(e) => setExcludeAdminOrTest(e.target.checked)}
              className="rounded border-stone-300 text-violet-600"
            />
            <span>Kecualikan vote &amp; event akun admin/tes</span>
          </label>

          <label className="flex items-center gap-2 text-xs font-semibold text-stone-700 dark:text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={excludeRefPoll}
              onChange={(e) => setExcludeRefPoll(e.target.checked)}
              className="rounded border-stone-300 text-violet-600"
            />
            <span>Kecualikan vote dari tautan bagikan (ref_poll)</span>
          </label>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/30 px-4 py-3 text-xs font-semibold text-rose-700 dark:text-rose-300">
          {error}
        </div>
      )}

      {loading ? (
        <div className="py-16 flex items-center justify-center gap-2 text-sm text-stone-500">
          <Loader2 className="w-4 h-4 animate-spin" />
          <span>Menghitung agregasi insight...</span>
        </div>
      ) : data ? (
        <>
          {/* Summary KPI Row */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="rounded-2xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-[#121721] p-4">
              <p className="text-[11px] font-bold uppercase tracking-wider text-stone-500">
                Kartu Teranalisis
              </p>
              <p className="text-2xl font-display font-bold mt-1 font-mono tabular-nums">
                {data.summary.totalCards}
              </p>
              <p className="text-[11px] text-stone-500 mt-0.5">
                {data.summary.totalSponsoredCards} kartu sponsored
              </p>
            </div>

            <div className="rounded-2xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-[#121721] p-4">
              <p className="text-[11px] font-bold uppercase tracking-wider text-stone-500">
                Total Suara Valid (n)
              </p>
              <p className="text-2xl font-display font-bold mt-1 font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                {data.summary.totalValidVotes.toLocaleString('id-ID')}
              </p>
              <p className="text-[11px] text-stone-500 mt-0.5">Responden usia &ge; 18 tahun</p>
            </div>

            <div className="rounded-2xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-[#121721] p-4">
              <p className="text-[11px] font-bold uppercase tracking-wider text-stone-500">
                Suara Difilter Kualitas
              </p>
              <p className="text-2xl font-display font-bold mt-1 font-mono tabular-nums text-amber-700 dark:text-amber-400">
                {(
                  data.summary.totalExcludedSuspicious +
                  data.summary.totalExcludedTooFast +
                  data.summary.totalExcludedMinor +
                  (data.summary.totalExcludedAdminOrTest ?? 0) +
                  (data.summary.totalExcludedRefPoll ?? 0)
                ).toLocaleString('id-ID')}
              </p>
              <p className="text-[11px] text-stone-500 mt-0.5">
                {data.summary.totalExcludedTooFast} &lt;1d · {data.summary.totalExcludedSuspicious}{' '}
                mencurigakan · {data.summary.totalExcludedMinor} &lt;18th ·{' '}
                {data.summary.totalExcludedAdminOrTest ?? 0} admin/tes ·{' '}
                {data.summary.totalExcludedRefPoll ?? 0} ref_poll
              </p>
            </div>

            <div className="rounded-2xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-[#121721] p-4">
              <p className="text-[11px] font-bold uppercase tracking-wider text-stone-500">
                Rasio Jawa vs Luar Jawa
              </p>
              {(() => {
                const jawa = data.dataHealth.islandDistribution.Jawa;
                const luar = data.dataHealth.islandDistribution['Luar Jawa'];
                const totalIsland = jawa + luar;
                const jawaPct = totalIsland > 0 ? Math.round((jawa / totalIsland) * 100) : 0;
                const luarPct = totalIsland > 0 ? 100 - jawaPct : 0;
                return (
                  <p className="text-2xl font-display font-bold mt-1 font-mono tabular-nums">
                    {jawaPct}% / {luarPct}%
                  </p>
                );
              })()}
              <p className="text-[11px] text-stone-500 mt-0.5">
                Dari {data.dataHealth.eligibleAdultProfiles} profil dewasa
              </p>
            </div>
          </div>

          {/* Data Health Bar (Bagian 6) */}
          <div className="rounded-2xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-[#121721] p-4 sm:p-5 space-y-3">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-stone-600 dark:text-slate-300">
              <Users className="w-4 h-4 text-violet-600" />
              <span>Kesehatan Data Profil Responden (Dewasa &ge; 18 Tahun)</span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {[
                { label: 'Kelengkapan Usia', pct: data.dataHealth.completenessPct.age },
                { label: 'Kelengkapan Provinsi', pct: data.dataHealth.completenessPct.province },
                { label: 'Kelengkapan Kesibukan', pct: data.dataHealth.completenessPct.profession },
                { label: 'Kelengkapan Gender', pct: data.dataHealth.completenessPct.gender },
              ].map((item) => (
                <div
                  key={item.label}
                  className="rounded-xl bg-stone-50 dark:bg-[#0D1119] p-3 space-y-1.5"
                >
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-stone-600 dark:text-slate-400">{item.label}</span>
                    <span className="font-mono font-bold">{item.pct}%</span>
                  </div>
                  <div className="h-1.5 rounded-full bg-stone-200 dark:bg-slate-800 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-violet-600 dark:bg-[#FFC83B]"
                      style={{ width: `${item.pct}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Analitik Dasar 60 Hari: Vote Rate, Share Rate, % Voter Buka Komentar, & Retensi D1/D7 Mingguan */}
          {data.analytics60d && (
            <div className="rounded-2xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-[#121721] p-4 sm:p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-stone-700 dark:text-slate-200">
                  <BarChart3 className="w-4 h-4 text-violet-600" />
                  <span>Analitik Produk 60 Hari Terakhir</span>
                </div>
                <span className="text-[11px] text-stone-500 font-mono">
                  {data.analytics60d.windowDays} hari · {data.analytics60d.uniqueActors60d.toLocaleString('id-ID')} pengguna unik
                </span>
              </div>

              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="rounded-xl bg-stone-50 dark:bg-[#0D1119] p-3">
                  <p className="text-[11px] text-stone-500">Vote Rate Keseluruhan</p>
                  <p className="text-xl font-mono font-bold mt-1 text-stone-950 dark:text-white">
                    {data.analytics60d.overallVoteRatePct}%
                  </p>
                  <p className="text-[10.5px] text-stone-500 mt-0.5 font-mono">
                    {data.analytics60d.eventCounts.vote_cast} vote / {data.analytics60d.eventCounts.card_impression} impresi
                  </p>
                </div>

                <div className="rounded-xl bg-stone-50 dark:bg-[#0D1119] p-3">
                  <p className="text-[11px] text-stone-500">Share Rate (dari Vote)</p>
                  <p className="text-xl font-mono font-bold mt-1 text-stone-950 dark:text-white">
                    {data.analytics60d.overallShareRatePct}%
                  </p>
                  <p className="text-[10.5px] text-stone-500 mt-0.5 font-mono">
                    {data.analytics60d.eventCounts.share_completed} selesai · {data.analytics60d.eventCounts.share_opened} dibuka
                  </p>
                </div>

                <div className="rounded-xl bg-stone-50 dark:bg-[#0D1119] p-3">
                  <p className="text-[11px] text-stone-500">Voter Buka Komentar</p>
                  <p className="text-xl font-mono font-bold mt-1 text-stone-950 dark:text-white">
                    {data.analytics60d.voterCommentOpenRatePct}%
                  </p>
                  <p className="text-[10.5px] text-stone-500 mt-0.5 font-mono">
                    {data.analytics60d.voterOpenedCommentsCount} / {data.analytics60d.totalVotersCount} voter
                  </p>
                </div>

                <div className="rounded-xl bg-stone-50 dark:bg-[#0D1119] p-3">
                  <p className="text-[11px] text-stone-500">Aktivitas 60 Hari</p>
                  <p className="text-xl font-mono font-bold mt-1 text-stone-950 dark:text-white">
                    {data.analytics60d.eventCounts.app_open.toLocaleString('id-ID')}
                  </p>
                  <p className="text-[10.5px] text-stone-500 mt-0.5 font-mono">
                    app_open · {data.analytics60d.eventCounts.comment_posted} komentar dikirim
                  </p>
                </div>
              </div>

              {/* Bagian D: Swipe vs Tap (Kartu 2 Opsi) & Vote Rate Kartu Pertama (Sebelum vs Sesudah Rilis) */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className="rounded-xl border border-violet-200/80 dark:border-violet-900/50 bg-violet-50/45 dark:bg-violet-950/20 p-3.5 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-violet-900 dark:text-violet-300">
                      Metode Vote Kartu 2 Opsi (Geser vs Ketuk)
                    </p>
                    <span className="text-[10.5px] font-mono text-stone-500">
                      n = {data.analytics60d.swipeVsTap?.totalTwoOptionVotes ?? 0}
                    </span>
                  </div>
                  {(data.analytics60d.swipeVsTap?.totalTwoOptionVotes ?? 0) > 0 ? (
                    <>
                      <div className="flex items-baseline justify-between gap-3 font-mono tabular-nums">
                        <div>
                          <span className="text-lg font-bold text-violet-700 dark:text-violet-300">
                            {data.analytics60d.swipeVsTap.swipePct}%
                          </span>
                          <span className="text-[11px] text-stone-600 dark:text-slate-400 ml-1.5 font-sans">
                            Geser ({data.analytics60d.swipeVsTap.swipeCount})
                          </span>
                        </div>
                        <div className="text-right">
                          <span className="text-lg font-bold text-orange-600 dark:text-orange-300">
                            {data.analytics60d.swipeVsTap.tapPct}%
                          </span>
                          <span className="text-[11px] text-stone-600 dark:text-slate-400 ml-1.5 font-sans">
                            Ketuk ({data.analytics60d.swipeVsTap.tapCount})
                          </span>
                        </div>
                      </div>
                      <div className="h-2.5 w-full rounded-full overflow-hidden bg-orange-200 dark:bg-orange-950/60 flex">
                        <div
                          className="h-full bg-violet-600 dark:bg-violet-400"
                          style={{ width: `${data.analytics60d.swipeVsTap.swipePct}%` }}
                        />
                      </div>
                    </>
                  ) : (
                    <p className="text-xs text-stone-500 italic">
                      Belum ada vote kartu 2 opsi sejak pelacakan swipe/tap aktif.
                    </p>
                  )}
                </div>

                <div className="rounded-xl border border-emerald-200/80 dark:border-emerald-900/50 bg-emerald-50/45 dark:bg-emerald-950/20 p-3.5 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-900 dark:text-emerald-300">
                      Vote Rate Kartu Pertama (Sebelum vs Sesudah Rilis)
                    </p>
                    <span className="text-[10.5px] font-mono text-stone-500">
                      Rilis {data.analytics60d.firstCardReleaseComparison?.releaseDateWib ?? '-'}
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-2 font-mono tabular-nums">
                    <div>
                      <p className="text-[10px] font-sans text-stone-500">Sebelum rilis</p>
                      <p className="text-base font-bold text-stone-800 dark:text-slate-200">
                        {data.analytics60d.firstCardReleaseComparison?.beforeVoteRatePct !== null &&
                        data.analytics60d.firstCardReleaseComparison?.beforeVoteRatePct !== undefined
                          ? `${data.analytics60d.firstCardReleaseComparison.beforeVoteRatePct}%`
                          : '-'}
                      </p>
                      <p className="text-[10px] text-stone-500">
                        {data.analytics60d.firstCardReleaseComparison?.beforeVotes ?? 0}/
                        {data.analytics60d.firstCardReleaseComparison?.beforeImpressions ?? 0}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] font-sans text-stone-500">Sesudah rilis</p>
                      <p className="text-base font-bold text-emerald-700 dark:text-emerald-300">
                        {data.analytics60d.firstCardReleaseComparison?.afterVoteRatePct !== null &&
                        data.analytics60d.firstCardReleaseComparison?.afterVoteRatePct !== undefined
                          ? `${data.analytics60d.firstCardReleaseComparison.afterVoteRatePct}%`
                          : '-'}
                      </p>
                      <p className="text-[10px] text-stone-500">
                        {data.analytics60d.firstCardReleaseComparison?.afterFirstVotes ?? 0}/
                        {data.analytics60d.firstCardReleaseComparison?.afterFirstCardSeen ?? 0}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] font-sans text-stone-500">Rata-rata jeda</p>
                      <p className="text-base font-bold text-stone-800 dark:text-slate-200">
                        {data.analytics60d.firstCardReleaseComparison?.avgFirstVoteDelayMs !== null &&
                        data.analytics60d.firstCardReleaseComparison?.avgFirstVoteDelayMs !== undefined
                          ? `${(data.analytics60d.firstCardReleaseComparison.avgFirstVoteDelayMs / 1000).toFixed(1)}d`
                          : '-'}
                      </p>
                      <p className="text-[10px] font-sans text-stone-500">first_card → vote</p>
                    </div>
                  </div>
                </div>
              </div>

              {/* Perkenalan User Baru (P0): Welcome Sheet, Hints & Target >=70% First Vote <=30s */}
              {data.analytics60d.onboardingMetrics && (
                <div className="rounded-xl border border-stone-200/80 dark:border-slate-800 bg-stone-50/70 dark:bg-[#0D1119] p-3.5 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-stone-700 dark:text-slate-200">
                      Splash &amp; Layar Perkenalan Valo (Target ≥ 70% Mulai &amp; ≥ 70% Vote ≤ 30 dtk)
                    </p>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`text-[10.5px] font-bold px-2 py-0.5 rounded-full ${
                          (data.analytics60d.onboardingMetrics.introStartRatePct ??
                            data.analytics60d.onboardingMetrics.welcomeStartRatePct ??
                            0) >= 70
                            ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                            : 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                        }`}
                      >
                        Mulai:{' '}
                        {(data.analytics60d.onboardingMetrics.introStartRatePct ??
                          data.analytics60d.onboardingMetrics.welcomeStartRatePct) !== null
                          ? `${
                              data.analytics60d.onboardingMetrics.introStartRatePct ??
                              data.analytics60d.onboardingMetrics.welcomeStartRatePct
                            }%`
                          : '-'}
                      </span>
                      <span
                        className={`text-[10.5px] font-bold px-2 py-0.5 rounded-full ${
                          data.analytics60d.onboardingMetrics.firstVoteWithin30sRatePct !== null &&
                          data.analytics60d.onboardingMetrics.firstVoteWithin30sRatePct >= 70
                            ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                            : 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                        }`}
                      >
                        Vote ≤ 30d:{' '}
                        {data.analytics60d.onboardingMetrics.firstVoteWithin30sRatePct !== null
                          ? `${data.analytics60d.onboardingMetrics.firstVoteWithin30sRatePct}%`
                          : '-'}
                      </span>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-6 gap-2.5 font-mono tabular-nums">
                    <div>
                      <p className="text-[10px] font-sans text-stone-500">Median splash</p>
                      <p className="text-base font-bold text-stone-900 dark:text-white">
                        {data.analytics60d.onboardingMetrics.medianSplashDurationMs !== null
                          ? `${data.analytics60d.onboardingMetrics.medianSplashDurationMs}ms`
                          : '-'}
                      </p>
                      <p className="text-[10px] font-sans text-stone-500">
                        {data.analytics60d.onboardingMetrics.splashSamples ?? 0} sampel
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] font-sans text-stone-500">Intro tampil</p>
                      <p className="text-base font-bold text-stone-900 dark:text-white">
                        {data.analytics60d.onboardingMetrics.welcomeShown}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] font-sans text-stone-500">Mulai / Lewati</p>
                      <p className="text-base font-bold text-violet-700 dark:text-violet-300">
                        {data.analytics60d.onboardingMetrics.welcomeStart} /{' '}
                        {data.analytics60d.onboardingMetrics.welcomeSkip}
                      </p>
                      <p className="text-[10px] font-sans text-stone-500">
                        {data.analytics60d.onboardingMetrics.welcomeStartRatePct !== null
                          ? `${data.analytics60d.onboardingMetrics.welcomeStartRatePct}% mulai`
                          : '-'}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] font-sans text-stone-500">Median di intro</p>
                      <p className="text-base font-bold text-stone-900 dark:text-white">
                        {data.analytics60d.onboardingMetrics.medianIntroTimeOnScreenMs !== null
                          ? `${(
                              data.analytics60d.onboardingMetrics.medianIntroTimeOnScreenMs / 1000
                            ).toFixed(1)}d`
                          : '-'}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] font-sans text-stone-500">Vote pertama ≤ 30d</p>
                      <p className="text-base font-bold text-emerald-700 dark:text-emerald-400">
                        {data.analytics60d.onboardingMetrics.firstVoteWithin30sRatePct !== null
                          ? `${data.analytics60d.onboardingMetrics.firstVoteWithin30sRatePct}%`
                          : '-'}
                      </p>
                      <p className="text-[10px] font-sans text-stone-500">
                        {data.analytics60d.onboardingMetrics.firstVoteWithin30sCount}/
                        {data.analytics60d.onboardingMetrics.firstVoteSamples} user
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] font-sans text-stone-500">Median → vote 1</p>
                      <p className="text-base font-bold text-stone-900 dark:text-white">
                        {data.analytics60d.onboardingMetrics.medianAppOpenToFirstVoteMs !== null
                          ? `${(
                              data.analytics60d.onboardingMetrics.medianAppOpenToFirstVoteMs / 1000
                            ).toFixed(1)}d`
                          : '-'}
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {/* Auto-Lanjut Setelah Vote & Perbandingan Vote per Sesi (Sebelum vs Sesudah) */}
              {data.analytics60d.autoAdvanceMetrics && (
                <div className="rounded-xl border border-indigo-200/80 dark:border-indigo-900/50 bg-indigo-50/40 dark:bg-indigo-950/20 p-3.5 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-indigo-900 dark:text-indigo-200">
                      Auto-Lanjut Setelah Vote &amp; Vote per Sesi (Sebelum vs Sesudah)
                    </p>
                    <span className="text-[10.5px] font-mono text-stone-500">
                      Rilis {data.analytics60d.autoAdvanceMetrics.releaseDateWib}
                      {data.analytics60d.autoAdvanceMetrics.votesPerSessionDeltaPct !== null
                        ? ` · ${
                            data.analytics60d.autoAdvanceMetrics.votesPerSessionDeltaPct >= 0
                              ? '+'
                              : ''
                          }${data.analytics60d.autoAdvanceMetrics.votesPerSessionDeltaPct}% vote/sesi`
                        : ''}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 font-mono tabular-nums">
                    <div>
                      <p className="text-[10px] font-sans text-stone-500">Vote / sesi (sebelum)</p>
                      <p className="text-base font-bold text-stone-800 dark:text-slate-200">
                        {data.analytics60d.autoAdvanceMetrics.beforeVotesPerSession !== null
                          ? data.analytics60d.autoAdvanceMetrics.beforeVotesPerSession.toFixed(2)
                          : '-'}
                      </p>
                      <p className="text-[10px] font-sans text-stone-500">
                        {data.analytics60d.autoAdvanceMetrics.beforeTotalVotes} vote /{' '}
                        {data.analytics60d.autoAdvanceMetrics.beforeSessionsCount} sesi
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] font-sans text-stone-500">Vote / sesi (sesudah)</p>
                      <p className="text-base font-bold text-indigo-700 dark:text-indigo-300">
                        {data.analytics60d.autoAdvanceMetrics.afterVotesPerSession !== null
                          ? data.analytics60d.autoAdvanceMetrics.afterVotesPerSession.toFixed(2)
                          : '-'}
                      </p>
                      <p className="text-[10px] font-sans text-stone-500">
                        {data.analytics60d.autoAdvanceMetrics.afterTotalVotes} vote /{' '}
                        {data.analytics60d.autoAdvanceMetrics.afterSessionsCount} sesi
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] font-sans text-stone-500">Auto-lanjut selesai</p>
                      <p className="text-base font-bold text-emerald-700 dark:text-emerald-400">
                        {data.analytics60d.autoAdvanceMetrics.autoAdvanceDone}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] font-sans text-stone-500">Ketuk Berikutnya</p>
                      <p className="text-base font-bold text-violet-700 dark:text-violet-300">
                        {data.analytics60d.autoAdvanceMetrics.nextButtonTap}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] font-sans text-stone-500">Dibatalkan</p>
                      <p className="text-base font-bold text-stone-900 dark:text-white">
                        {data.analytics60d.autoAdvanceMetrics.autoAdvanceCancelled}
                      </p>
                      <p className="text-[10px] font-sans text-stone-500 truncate">
                        {Object.entries(data.analytics60d.autoAdvanceMetrics.cancelReasons)
                          .sort((a, b) => b[1] - a[1])
                          .slice(0, 3)
                          .map(([k, v]) => `${k}: ${v}`)
                          .join(' · ') || 'belum ada'}
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {/* Funnel Vote 1 -> 2 -> 3 -> 5 & Retensi Interaksi */}
              {data.analytics60d.voteFunnelMetrics && (() => {
                const vf = data.analytics60d.voteFunnelMetrics;
                const baseMax = Math.max(1, vf.vote1Actors);
                const funnelSteps = [
                  { label: 'Vote 1', count: vf.vote1Actors, stepPct: vf.vote1Actors > 0 ? 100 : null, tone: 'bg-violet-600' },
                  { label: 'Vote 2', count: vf.vote2Actors, stepPct: vf.pct1to2, tone: 'bg-indigo-600' },
                  { label: 'Vote 3', count: vf.vote3Actors, stepPct: vf.pct2to3, tone: 'bg-sky-600' },
                  { label: 'Vote 5', count: vf.vote5Actors, stepPct: vf.pct3to5, tone: 'bg-emerald-600' },
                ];
                return (
                  <div className="rounded-xl border border-violet-200/80 dark:border-violet-900/50 bg-violet-50/40 dark:bg-violet-950/20 p-3.5 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-violet-900 dark:text-violet-200">
                        Funnel Vote 1 → 2 → 3 → 5 &amp; Retensi Interaksi
                      </p>
                      <span className="text-[10.5px] font-mono font-bold px-2 py-0.5 rounded-full bg-violet-100 text-violet-800 dark:bg-violet-900/60 dark:text-violet-200">
                        Konversi 1 → 5: {vf.pct1to5 !== null ? `${vf.pct1to5}%` : '-'}
                      </span>
                    </div>

                    <div className="space-y-1.5">
                      {funnelSteps.map((step) => {
                        const widthPct = vf.vote1Actors > 0 ? Math.max(4, Math.round((step.count / baseMax) * 100)) : 0;
                        return (
                          <div key={step.label} className="grid grid-cols-[62px_1fr_92px] items-center gap-2.5 text-xs">
                            <span className="font-semibold text-stone-700 dark:text-slate-200">{step.label}</span>
                            <div className="h-2.5 rounded-full bg-white/90 dark:bg-slate-900/80 overflow-hidden border border-violet-200/60 dark:border-violet-900/40">
                              <div
                                className={`h-full rounded-full ${step.tone} transition-all`}
                                style={{ width: `${widthPct}%` }}
                              />
                            </div>
                            <span className="text-right font-mono tabular-nums text-[11px] text-stone-700 dark:text-slate-200">
                              <strong className="text-stone-900 dark:text-white">{step.count}</strong>
                              {step.stepPct !== null ? ` (${step.stepPct}%)` : ''}
                            </span>
                          </div>
                        );
                      })}
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-1 border-t border-violet-200/60 dark:border-violet-900/40 font-mono tabular-nums">
                      <div>
                        <p className="text-[10px] font-sans text-stone-500">Hasil dilihat (results_seen)</p>
                        <p className="text-base font-bold text-stone-900 dark:text-white">{vf.resultsSeen}</p>
                      </div>
                      <div>
                        <p className="text-[10px] font-sans text-stone-500">Kartu Kenalan tampil</p>
                        <p className="text-base font-bold text-violet-700 dark:text-violet-300">{vf.kenalanShown}</p>
                      </div>
                      <div>
                        <p className="text-[10px] font-sans text-stone-500">Kenalan dilewati</p>
                        <p className="text-base font-bold text-amber-700 dark:text-amber-300">{vf.kenalanDismissed}</p>
                      </div>
                      <div>
                        <p className="text-[10px] font-sans text-stone-500">Pertanyaan lanjutan</p>
                        <p className="text-base font-bold text-indigo-700 dark:text-indigo-300">{vf.followupShown}</p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 pt-1 text-[10.5px]">
                      <span className="font-semibold text-stone-600 dark:text-slate-400 mr-1">
                        Akhir sesi (session_end_after_vote_n: {vf.sessionEndCount}):
                      </span>
                      {(['1', '2', '3', '4', '5+'] as const).map((bucket) => (
                        <span
                          key={bucket}
                          className="px-2 py-0.5 rounded-full bg-white dark:bg-slate-900 border border-violet-200/70 dark:border-violet-800/60 font-mono tabular-nums text-stone-700 dark:text-slate-200"
                        >
                          {bucket} vote: <strong>{vf.sessionEndDistribution[bucket] ?? 0}</strong>
                        </span>
                      ))}
                    </div>
                  </div>
                );
              })()}

              {/* Aktivasi per Jalur Masuk, Retensi Voter D7, & Loop Share */}
              {(data.analytics60d.activationByEntryPath ||
                data.analytics60d.voterD7Retention ||
                data.analytics60d.shareMetrics) && (
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
                  {/* Aktivasi per jalur masuk */}
                  {Array.isArray(data.analytics60d.activationByEntryPath) && (
                    <div className="rounded-xl border border-stone-200/80 dark:border-slate-800 bg-stone-50/70 dark:bg-[#0D1119] p-3.5 space-y-2.5">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-stone-700 dark:text-slate-200">
                        Aktivasi (poll_viewed → vote_saved)
                      </p>
                      <div className="space-y-1.5 font-mono tabular-nums text-xs">
                        {data.analytics60d.activationByEntryPath.map((row) => (
                          <div
                            key={row.entryPath}
                            className="flex items-center justify-between gap-2 py-1 border-b last:border-b-0 border-stone-200/60 dark:border-slate-800"
                          >
                            <span className="font-sans font-semibold text-stone-700 dark:text-slate-200">
                              {row.label}
                            </span>
                            <span className="text-right">
                              <strong className="text-violet-700 dark:text-violet-300">
                                {row.activationRatePct !== null ? `${row.activationRatePct}%` : '-'}
                              </strong>{' '}
                              <span className="text-[10.5px] text-stone-500">
                                ({row.voteSavedVisitors}/{row.pollViewedVisitors})
                              </span>
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Retensi voter D7 */}
                  {data.analytics60d.voterD7Retention && (
                    <div className="rounded-xl border border-stone-200/80 dark:border-slate-800 bg-stone-50/70 dark:bg-[#0D1119] p-3.5 space-y-2">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-stone-700 dark:text-slate-200">
                        Retensi D7 Pemilih (Voter)
                      </p>
                      <p className="text-2xl font-mono font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
                        {data.analytics60d.voterD7Retention.ratePct !== null
                          ? `${data.analytics60d.voterD7Retention.ratePct}%`
                          : '-'}
                      </p>
                      <p className="text-[11px] text-stone-600 dark:text-slate-300 font-mono tabular-nums">
                        {data.analytics60d.voterD7Retention.retainedVoters} kembali dari{' '}
                        {data.analytics60d.voterD7Retention.eligibleVoters} kohort layak D7
                      </p>
                      {data.analytics60d.voterD7Retention.pendingWindowVoters > 0 && (
                        <p className="text-[10.5px] text-stone-500">
                          {data.analytics60d.voterD7Retention.pendingWindowVoters} pemilih baru masih dalam jendela &lt; 7 hari.
                        </p>
                      )}
                    </div>
                  )}

                  {/* Loop share */}
                  {data.analytics60d.shareMetrics && (
                    <div className="rounded-xl border border-stone-200/80 dark:border-slate-800 bg-stone-50/70 dark:bg-[#0D1119] p-3.5 space-y-2.5">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-stone-700 dark:text-slate-200">
                        Loop Berbagi (share_tap → share_visit)
                      </p>
                      <div className="grid grid-cols-3 gap-2 font-mono tabular-nums">
                        <div>
                          <p className="text-[10px] font-sans text-stone-500">Tap share</p>
                          <p className="text-base font-bold text-stone-900 dark:text-white">
                            {data.analytics60d.shareMetrics.shareTap}
                          </p>
                        </div>
                        <div>
                          <p className="text-[10px] font-sans text-stone-500">Kunjungan</p>
                          <p className="text-base font-bold text-violet-700 dark:text-violet-300">
                            {data.analytics60d.shareMetrics.shareVisit}
                          </p>
                        </div>
                        <div>
                          <p className="text-[10px] font-sans text-stone-500">Visit/tap</p>
                          <p className="text-base font-bold text-emerald-700 dark:text-emerald-400">
                            {data.analytics60d.shareMetrics.visitPerTapPct !== null
                              ? `${data.analytics60d.shareMetrics.visitPerTapPct}%`
                              : '-'}
                          </p>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Event Tracking Breakdown */}
              <div className="grid grid-cols-3 sm:grid-cols-5 lg:grid-cols-9 gap-2">
                {(
                  [
                    ['app_open', 'App open'],
                    ['card_impression', 'Impresi'],
                    ['carousel_slide_viewed', 'Slide'],
                    ['vote_cast', 'Vote'],
                    ['result_viewed', 'Lihat hasil'],
                    ['share_opened', 'Buka share'],
                    ['share_completed', 'Share'],
                    ['comment_sheet_opened', 'Buka komen'],
                    ['comment_posted', 'Komen'],
                  ] as const
                ).map(([key, label]) => (
                  <div
                    key={key}
                    className="rounded-lg border border-stone-200/80 dark:border-slate-800 px-2.5 py-2 text-center"
                  >
                    <p className="text-[10px] text-stone-500 truncate">{label}</p>
                    <p className="text-xs font-mono font-bold text-stone-900 dark:text-white mt-0.5 tabular-nums">
                      {data.analytics60d!.eventCounts[key].toLocaleString('id-ID')}
                    </p>
                  </div>
                ))}
              </div>

              {/* Weekly D1 & D7 Retention Table */}
              <div className="space-y-2">
                <p className="text-xs font-bold text-stone-700 dark:text-slate-200">
                  Retensi Mingguan D1 &amp; D7 (Kohort 60 Hari)
                </p>
                {data.analytics60d.weeklyRetention.length === 0 ? (
                  <p className="text-xs text-stone-500 italic">
                    Belum ada data kohort mingguan dalam 60 hari terakhir.
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs text-left border-collapse">
                      <thead>
                        <tr className="border-b border-stone-200 dark:border-slate-800 text-[11px] text-stone-500 uppercase">
                          <th className="py-2 pr-3 font-semibold">Minggu Kohort</th>
                          <th className="py-2 px-3 font-semibold text-right">Pengguna Baru</th>
                          <th className="py-2 px-3 font-semibold text-right">Retensi D1</th>
                          <th className="py-2 pl-3 font-semibold text-right">Retensi D7</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-stone-100 dark:divide-slate-800/70 font-mono tabular-nums">
                        {data.analytics60d.weeklyRetention.map((row) => (
                          <tr key={row.weekStartWib}>
                            <td className="py-2 pr-3 font-sans font-medium text-stone-800 dark:text-slate-200">
                              {row.weekLabel}
                            </td>
                            <td className="py-2 px-3 text-right">{row.cohortSize}</td>
                            <td className="py-2 px-3 text-right">
                              {row.d1RatePct !== null ? `${row.d1RatePct}%` : '-'}{' '}
                              <span className="text-stone-400">
                                ({row.d1Retained}/{row.d1Eligible})
                              </span>
                            </td>
                            <td className="py-2 pl-3 text-right">
                              {row.d7RatePct !== null ? `${row.d7RatePct}%` : '-'}{' '}
                              <span className="text-stone-400">
                                ({row.d7Retained}/{row.d7Eligible})
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              {/* Personalisasi Feed: Vote Rate per feed_source */}
              {Array.isArray(data.analytics60d.feedSourcePerformance) &&
                data.analytics60d.feedSourcePerformance.length > 0 && (
                  <div className="space-y-2 pt-2 border-t border-stone-100 dark:border-slate-800">
                    <p className="text-xs font-bold text-stone-700 dark:text-slate-200">
                      Vote Rate per Sumber Feed (&quot;Untukmu&quot; Personalisasi)
                    </p>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                      {data.analytics60d.feedSourcePerformance.map((row) => (
                        <div
                          key={row.source}
                          className="rounded-xl border border-stone-200/80 dark:border-slate-800 bg-stone-50/70 dark:bg-[#0D1119] p-3"
                        >
                          <p className="text-[11px] font-semibold uppercase tracking-wide text-stone-500">
                            {row.source === 'minat'
                              ? 'Minat (60%)'
                              : row.source === 'ramai'
                                ? 'Ramai (25%)'
                                : row.source === 'eksplorasi'
                                  ? 'Eksplorasi (15%)'
                                  : 'Wajib (Insight/Sponsor)'}
                          </p>
                          <p className="text-lg font-mono font-bold text-violet-700 dark:text-violet-300 mt-0.5 tabular-nums">
                            {row.voteRatePct}%
                          </p>
                          <p className="text-[10.5px] font-mono text-stone-500">
                            {row.votes} vote / {row.impressions} impresi
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

              {/* Pencarian Populer (Top 20) & Pencarian Tanpa Hasil (Ide Konten Top 20) */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2 border-t border-stone-100 dark:border-slate-800">
                <div className="rounded-xl border border-stone-200/80 dark:border-slate-800 bg-stone-50/60 dark:bg-[#0D1119] p-3.5 space-y-2">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-stone-700 dark:text-slate-200">
                    Kata Kunci Pencarian Terbanyak (Top 20)
                  </p>
                  {Array.isArray(data.analytics60d.topSearchQueries) &&
                  data.analytics60d.topSearchQueries.length > 0 ? (
                    <div className="flex flex-wrap gap-1.5">
                      {data.analytics60d.topSearchQueries.map((item) => (
                        <span
                          key={item.query}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white dark:bg-[#121721] border border-stone-200 dark:border-slate-700 text-xs text-stone-800 dark:text-slate-200"
                        >
                          <span>{item.query}</span>
                          <span className="font-mono text-[10.5px] font-bold text-violet-600 dark:text-violet-400">
                            {item.count}
                          </span>
                        </span>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-stone-500 italic">Belum ada pencarian tercatat.</p>
                  )}
                </div>

                <div className="rounded-xl border border-amber-200/80 dark:border-amber-900/50 bg-amber-50/40 dark:bg-amber-950/15 p-3.5 space-y-2">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-amber-900 dark:text-amber-300">
                    Pencarian Tanpa Hasil · Ide Konten (Top 20)
                  </p>
                  {Array.isArray(data.analytics60d.topNoResultSearchQueries) &&
                  data.analytics60d.topNoResultSearchQueries.length > 0 ? (
                    <div className="flex flex-wrap gap-1.5">
                      {data.analytics60d.topNoResultSearchQueries.map((item) => (
                        <span
                          key={item.query}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white dark:bg-[#121721] border border-amber-200 dark:border-amber-800 text-xs text-stone-800 dark:text-slate-200"
                        >
                          <span>{item.query}</span>
                          <span className="font-mono text-[10.5px] font-bold text-amber-700 dark:text-amber-400">
                            {item.count}
                          </span>
                        </span>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-stone-500 italic">
                      Belum ada pencarian tanpa hasil.
                    </p>
                  )}
                </div>
              </div>

              {/* Usulan Polling Mingguan */}
              {Array.isArray(data.analytics60d.suggestionWeeklyStats) &&
                data.analytics60d.suggestionWeeklyStats.length > 0 && (
                  <div className="space-y-2 pt-2 border-t border-stone-100 dark:border-slate-800">
                    <p className="text-xs font-bold text-stone-700 dark:text-slate-200">
                      Usulan Polling per Minggu &amp; Persentase Diterima
                    </p>
                    <div className="overflow-x-auto">
                      <table className="w-full text-xs text-left border-collapse">
                        <thead>
                          <tr className="border-b border-stone-200 dark:border-slate-800 text-[11px] text-stone-500 uppercase">
                            <th className="py-1.5 pr-3 font-semibold">Minggu</th>
                            <th className="py-1.5 px-3 font-semibold text-right">Masuk</th>
                            <th className="py-1.5 px-3 font-semibold text-right">Diterima</th>
                            <th className="py-1.5 px-3 font-semibold text-right">Tayang</th>
                            <th className="py-1.5 px-3 font-semibold text-right">Ditolak</th>
                            <th className="py-1.5 pl-3 font-semibold text-right">% Diterima</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-stone-100 dark:divide-slate-800/70 font-mono tabular-nums">
                          {data.analytics60d.suggestionWeeklyStats.map((w) => (
                            <tr key={w.weekKey}>
                              <td className="py-1.5 pr-3 font-sans font-semibold text-stone-800 dark:text-slate-200">
                                {w.weekKey}
                              </td>
                              <td className="py-1.5 px-3 text-right">{w.submitted}</td>
                              <td className="py-1.5 px-3 text-right text-emerald-700 dark:text-emerald-400">
                                {w.accepted}
                              </td>
                              <td className="py-1.5 px-3 text-right text-violet-700 dark:text-violet-400">
                                {w.published}
                              </td>
                              <td className="py-1.5 px-3 text-right text-stone-500">
                                {w.rejected}
                              </td>
                              <td className="py-1.5 pl-3 text-right font-bold">
                                {w.acceptRatePct}%
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
            </div>
          )}

          {/* Admin Editable Key Findings for PDF Export */}
          {!isClient && (
            <div className="rounded-2xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-[#121721] p-4 space-y-2">
              <label className="block text-xs font-bold text-stone-800 dark:text-slate-200">
                Catatan Temuan Utama (akan dicetak di halaman depan Export PDF Laporan Bulanan)
              </label>
              <textarea
                rows={2}
                value={keyFindingsNote}
                onChange={(e) => setKeyFindingsNote(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-stone-200 dark:border-slate-700 bg-transparent text-xs"
              />
            </div>
          )}

          {/* Main 2-column Insight Explorer */}
          {data.cards.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-stone-300 dark:border-slate-700 p-10 text-center space-y-2">
              <BarChart3 className="w-8 h-8 mx-auto text-stone-400" />
              <p className="text-sm font-bold text-stone-700 dark:text-slate-300">
                Belum ada data kartu polling pada filter ini.
              </p>
              <p className="text-xs text-stone-500">
                Terbitkan kartu polling terlebih dahulu atau ubah filter industri/tanggal.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
              {/* Left list of cards */}
              <div className="lg:col-span-4 rounded-2xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-[#121721] overflow-hidden divide-y divide-stone-100 dark:divide-slate-800 max-h-[680px] overflow-y-auto">
                <div className="px-4 py-3 bg-stone-50 dark:bg-[#0D1119] text-xs font-bold uppercase tracking-wider text-stone-500 flex items-center gap-1.5">
                  <Filter className="w-3.5 h-3.5" />
                  <span>Pilih Kartu ({data.cards.length})</span>
                </div>
                {data.cards.map((c) => {
                  const active = selectedCard?.cardId === c.cardId;
                  return (
                    <button
                      key={c.cardId}
                      type="button"
                      onClick={() => setSelectedCardId(c.cardId)}
                      className={`w-full text-left px-4 py-3 transition-colors cursor-pointer space-y-1 ${
                        active
                          ? 'bg-violet-50 dark:bg-violet-950/35 border-l-4 border-l-violet-600'
                          : 'hover:bg-stone-50 dark:hover:bg-slate-800/40'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-stone-900 dark:text-white line-clamp-1">
                          {c.title}
                        </span>
                        <span className="font-mono text-[11px] font-bold text-violet-700 dark:text-violet-300 shrink-0">
                          n={c.totalValidVotes}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
                        <span className="px-1.5 py-0.5 rounded bg-stone-100 dark:bg-slate-800 text-stone-600 dark:text-slate-300 font-semibold">
                          {c.kategoriIndustri}
                        </span>
                        <span className="px-1.5 py-0.5 rounded bg-stone-100 dark:bg-slate-800 text-stone-600 dark:text-slate-300 font-semibold">
                          {c.jenisKartu}
                        </span>
                        <span className="px-1.5 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 font-mono font-semibold">
                          VR {c.voteRatePct}%
                        </span>
                        <span className="px-1.5 py-0.5 rounded bg-sky-50 dark:bg-sky-950/40 text-sky-800 dark:text-sky-300 font-mono font-semibold">
                          SR {c.shareRatePct ?? 0}%
                        </span>
                        {c.isSponsored && (
                          <span className="px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-900/40 text-amber-800 dark:text-amber-300 font-bold">
                            Sponsor: {c.sponsorName}
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Right detailed report */}
              {selectedCard && (
                <div className="lg:col-span-8 space-y-5">
                  <div className="rounded-2xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-[#121721] p-5 space-y-4">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                          <span className="font-bold text-violet-700 dark:text-violet-300">
                            {selectedCard.kategoriIndustri}
                          </span>
                          <span className="text-stone-400">·</span>
                          <span className="text-stone-500">{selectedCard.category}</span>
                          {selectedCard.isSponsored && selectedCard.sponsorName && (
                            <>
                              <span className="text-stone-400">·</span>
                              <span className="font-bold text-amber-700 dark:text-amber-400">
                                Disponsori oleh {selectedCard.sponsorName}
                              </span>
                            </>
                          )}
                        </div>
                        <h2 className="text-lg font-display font-bold text-stone-950 dark:text-white">
                          {selectedCard.title}
                        </h2>
                        <p className="text-sm text-stone-700 dark:text-slate-300">
                          {selectedCard.question}
                        </p>
                      </div>

                      <div className="text-right text-xs font-mono space-y-0.5">
                        <p className="font-bold text-stone-900 dark:text-white">
                          n = {selectedCard.totalValidVotes.toLocaleString('id-ID')}
                        </p>
                        <p className="text-[11px] text-stone-500">
                          {selectedCard.periodStart || '-'} s/d {selectedCard.periodEnd || '-'}
                        </p>
                        <p className="text-[11px] text-stone-500">
                          Impresi {selectedCard.impressions.toLocaleString('id-ID')} · Vote rate{' '}
                          {selectedCard.voteRatePct}% · Share {selectedCard.sharesCount} (
                          {selectedCard.shareRatePct ?? 0}%)
                        </p>
                      </div>
                    </div>

                    {selectedCard.tujuanInsight && (
                      <div className="rounded-xl bg-stone-50 dark:bg-[#0D1119] px-3.5 py-2.5 text-xs text-stone-700 dark:text-slate-300">
                        <span className="font-bold">Tujuan Insight: </span>
                        {selectedCard.tujuanInsight}
                      </div>
                    )}

                    {/* Overall Result Bars */}
                    <div className="space-y-2.5">
                      {selectedCard.options.map((opt) => {
                        const pct = selectedCard.overallPercentages[opt.id] ?? 0;
                        const cnt = selectedCard.overallCounts[opt.id] ?? 0;
                        return (
                          <div key={opt.id} className="space-y-1">
                            <div className="flex items-center justify-between text-xs font-semibold">
                              <span>
                                {opt.id}. {opt.label}
                              </span>
                              <span className="font-mono tabular-nums">
                                {selectedCard.totalValidVotes >= 10
                                  ? `${pct}% (${cnt})`
                                  : `${cnt} suara (belum cukup)`}
                              </span>
                            </div>
                            <div className="h-2.5 rounded-full bg-stone-100 dark:bg-slate-800 overflow-hidden">
                              <div
                                className="h-full rounded-full bg-violet-600 dark:bg-[#FFC83B] transition-all"
                                style={{
                                  width:
                                    selectedCard.totalValidVotes >= 10 ? `${pct}%` : '0%',
                                }}
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Bagian 4: Ucapan vs Perilaku Matrix */}
                  {selectedCard.ucapanVsPerilaku && (
                    <div className="rounded-2xl border border-amber-200 dark:border-amber-900/50 bg-amber-50/50 dark:bg-amber-950/20 p-5 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <p className="text-[11px] font-bold uppercase tracking-wider text-amber-800 dark:text-amber-300 flex items-center gap-1.5">
                            <Sparkles className="w-3.5 h-3.5" />
                            <span>Tabulasi Silang Ucapan vs Perilaku</span>
                          </p>
                          <p className="text-xs font-semibold text-stone-800 dark:text-slate-200 mt-0.5">
                            Pertanyaan perilaku: {selectedCard.ucapanVsPerilaku.question}
                          </p>
                        </div>

                        <div className="text-right">
                          {selectedCard.ucapanVsPerilaku.insufficient ? (
                            <span className="inline-block px-2.5 py-1 rounded-lg bg-stone-200 dark:bg-slate-800 text-[11px] font-bold text-stone-700 dark:text-slate-300">
                              Data belum cukup (n={selectedCard.ucapanVsPerilaku.totalPaired} &lt; 30)
                            </span>
                          ) : (
                            <span className="inline-block px-3 py-1 rounded-lg bg-amber-400 text-stone-950 text-xs font-bold">
                              Gap ucapan-perilaku:{' '}
                              {selectedCard.ucapanVsPerilaku.gapUcapanPerilakuPct ?? 0}% (n=
                              {selectedCard.ucapanVsPerilaku.totalPaired})
                            </span>
                          )}
                        </div>
                      </div>

                      {!selectedCard.ucapanVsPerilaku.insufficient && (
                        <div className="overflow-x-auto">
                          <table className="w-full text-xs border-collapse">
                            <thead>
                              <tr className="border-b border-amber-200 dark:border-amber-900/40 text-left text-stone-600 dark:text-slate-400">
                                <th className="py-2 pr-3 font-bold">Sikap (Polling Utama)</th>
                                <th className="py-2 px-2 font-bold">n</th>
                                {selectedCard.ucapanVsPerilaku.matrix[0]?.behaviors.map((b) => (
                                  <th key={b.behaviorOptionId} className="py-2 px-2 font-bold">
                                    {b.behaviorLabel}
                                  </th>
                                ))}
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-amber-100 dark:divide-amber-900/30">
                              {selectedCard.ucapanVsPerilaku.matrix.map((row) => (
                                <tr key={row.attitudeOptionId}>
                                  <td className="py-2 pr-3 font-semibold">
                                    {row.attitudeOptionId}. {row.attitudeLabel}
                                  </td>
                                  <td className="py-2 px-2 font-mono">{row.total}</td>
                                  {row.behaviors.map((b) => (
                                    <td key={b.behaviorOptionId} className="py-2 px-2 font-mono">
                                      {b.pct}% ({b.count})
                                    </td>
                                  ))}
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Cross-Tab Segment Explorer */}
                  <div className="rounded-2xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-[#121721] p-5 space-y-4">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {SEGMENT_TABS.map((tab) => (
                        <button
                          key={tab.key}
                          type="button"
                          onClick={() => setActiveDim(tab.key)}
                          className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                            activeDim === tab.key
                              ? 'bg-stone-950 dark:bg-violet-600 text-white'
                              : 'bg-stone-100 dark:bg-slate-800 text-stone-700 dark:text-slate-300 hover:bg-stone-200 dark:hover:bg-slate-700'
                          }`}
                        >
                          {tab.label}
                        </button>
                      ))}
                    </div>

                    {activeSegmentRows.length === 0 ? (
                      <p className="text-xs text-stone-500 py-4 text-center">
                        Belum ada responden yang mengisi dimensi segmen ini.
                      </p>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-xs border-collapse">
                          <thead>
                            <tr className="border-b border-stone-200 dark:border-slate-800 text-left text-stone-500">
                              <th className="py-2 pr-3 font-bold">Segmen</th>
                              <th className="py-2 px-2 font-bold">n</th>
                              {selectedCard.options.map((o) => (
                                <th key={o.id} className="py-2 px-2 font-bold">
                                  {o.id}. {o.label.slice(0, 18)}
                                </th>
                              ))}
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-stone-100 dark:divide-slate-800/70">
                            {activeSegmentRows.map((sr) => (
                              <tr key={sr.segment}>
                                <td className="py-2.5 pr-3 font-semibold text-stone-900 dark:text-slate-100">
                                  {sr.segment}
                                </td>
                                <td className="py-2.5 px-2 font-mono">{sr.n}</td>
                                {sr.insufficient ? (
                                  <td
                                    colSpan={selectedCard.options.length}
                                    className="py-2.5 px-2 text-stone-400 italic"
                                  >
                                    Data belum cukup (minimal n = {data.minSegmentThreshold})
                                  </td>
                                ) : (
                                  selectedCard.options.map((o) => (
                                    <td
                                      key={o.id}
                                      className="py-2.5 px-2 font-mono font-semibold text-stone-800 dark:text-slate-200"
                                    >
                                      {sr.percentages[o.id] ?? 0}%
                                    </td>
                                  ))
                                )}
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Editorial Admin-Only: Analitik Poin & Membership (NEVER shown to Klien role or brand CSV/PDF exports) */}
          {!isClient && data.membershipAnalytics && (
            <section className="rounded-2xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-[#121721] p-5 space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h2 className="text-base font-bold text-stone-950 dark:text-slate-100 flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-violet-600 dark:text-violet-400" />
                    <span>Analitik Poin &amp; Membership (Khusus Redaksi)</span>
                  </h2>
                  <p className="text-xs text-stone-500 dark:text-slate-400 mt-0.5">
                    Level membership tidak memengaruhi bobot suara dan tidak pernah ditampilkan di laporan klien/brand atau ekspor CSV.
                  </p>
                </div>
              </div>

              {/* KPI Strip */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="rounded-xl bg-stone-50 dark:bg-slate-900/60 border border-stone-200/70 dark:border-slate-800 p-3.5">
                  <p className="text-[11px] font-semibold text-stone-500 dark:text-slate-400">
                    Total Profil Tercatat
                  </p>
                  <p className="text-xl font-bold font-mono tabular-nums text-stone-950 dark:text-white mt-1">
                    {data.membershipAnalytics.totalProfiles.toLocaleString('id-ID')}
                  </p>
                </div>
                <div className="rounded-xl bg-stone-50 dark:bg-slate-900/60 border border-stone-200/70 dark:border-slate-800 p-3.5">
                  <p className="text-[11px] font-semibold text-stone-500 dark:text-slate-400">
                    Rata-rata Poin / User Aktif / Hari
                  </p>
                  <p className="text-xl font-bold font-mono tabular-nums text-stone-950 dark:text-white mt-1">
                    {data.membershipAnalytics.avgPointsPerActiveUserPerDay.toLocaleString('id-ID')}
                  </p>
                  <p className="text-[10.5px] text-stone-400 mt-0.5">
                    30 hari: {data.membershipAnalytics.totalPointsEarned30d.toLocaleString('id-ID')} poin ({data.membershipAnalytics.totalTransactions30d} transaksi)
                  </p>
                </div>
                <div className="rounded-xl bg-stone-50 dark:bg-slate-900/60 border border-stone-200/70 dark:border-slate-800 p-3.5">
                  <p className="text-[11px] font-semibold text-stone-500 dark:text-slate-400">
                    Opt-in Panel Kurioz
                  </p>
                  <p className="text-xl font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400 mt-1">
                    {data.membershipAnalytics.panelKuriozOptInCount.toLocaleString('id-ID')}
                  </p>
                </div>
                <div className="rounded-xl bg-stone-50 dark:bg-slate-900/60 border border-stone-200/70 dark:border-slate-800 p-3.5">
                  <p className="text-[11px] font-semibold text-stone-500 dark:text-slate-400">
                    Upaya Abuse Diblokir
                  </p>
                  <p className="text-xl font-bold font-mono tabular-nums text-amber-700 dark:text-amber-400 mt-1">
                    {data.membershipAnalytics.abuseBlockedCount.toLocaleString('id-ID')}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                {/* Distribusi Level */}
                <div className="space-y-3">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-stone-500 dark:text-slate-400">
                    Distribusi Level Pengguna
                  </h3>
                  <div className="space-y-2.5">
                    {data.membershipAnalytics.levelDistribution.map((row) => (
                      <div key={row.levelId} className="space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-semibold text-stone-800 dark:text-slate-200">
                            {row.levelName}
                          </span>
                          <span className="font-mono tabular-nums text-stone-600 dark:text-slate-400">
                            {row.count.toLocaleString('id-ID')} ({row.pct}%)
                          </span>
                        </div>
                        <div className="h-2 w-full rounded-full bg-stone-100 dark:bg-slate-800 overflow-hidden">
                          <div
                            className="h-full rounded-full bg-violet-600 dark:bg-violet-400"
                            style={{ width: `${Math.min(100, row.pct)}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Retensi D7 per Level */}
                <div className="space-y-3">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-stone-500 dark:text-slate-400">
                    Retensi D7 per Level (60 Hari Terakhir)
                  </h3>
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs border-collapse">
                      <thead>
                        <tr className="border-b border-stone-200 dark:border-slate-800 text-left text-stone-500">
                          <th className="py-2 pr-2 font-bold">Level</th>
                          <th className="py-2 px-2 font-bold">Kohort</th>
                          <th className="py-2 px-2 font-bold">Eligible D7</th>
                          <th className="py-2 px-2 font-bold">Kembali D7</th>
                          <th className="py-2 pl-2 font-bold text-right">Retensi D7</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-stone-100 dark:divide-slate-800/70">
                        {data.membershipAnalytics.d7RetentionByLevel.map((r) => (
                          <tr key={r.levelId}>
                            <td className="py-2 pr-2 font-semibold text-stone-900 dark:text-slate-100">
                              {r.levelName}
                            </td>
                            <td className="py-2 px-2 font-mono tabular-nums">{r.cohortSize}</td>
                            <td className="py-2 px-2 font-mono tabular-nums">{r.d7Eligible}</td>
                            <td className="py-2 px-2 font-mono tabular-nums">{r.d7Retained}</td>
                            <td className="py-2 pl-2 font-mono tabular-nums font-bold text-right text-violet-700 dark:text-violet-400">
                              {r.d7Eligible > 0 ? `${r.d7RatePct}%` : '-'}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            </section>
          )}

          {/* Editorial Admin-Only: Pemantauan Koleksi V2 Warga Kurioz (3 metrik utama + unlock per karakter) */}
          {!isClient && data.analytics60d?.koleksiMetrics && (() => {
            const km = data.analytics60d.koleksiMetrics;
            return (
              <section
                data-testid="admin-koleksi-experiment-metrics"
                className="rounded-2xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-[#121721] p-5 space-y-5"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h2 className="text-base font-bold text-stone-950 dark:text-slate-100">
                      Pemantauan Koleksi Warga Kurioz (khusus redaksi)
                    </h2>
                    <p className="text-xs text-stone-500 dark:text-slate-400 mt-0.5">
                      Tanggal rilis: {km.releaseDateWib} · Event 60 hari: {km.eventTotals.cardUnlocked} kartu terbuka, {km.eventTotals.cardProgress} progres kategori, {km.eventTotals.cardSheetOpened} kartu dibuka, {km.eventTotals.cardPollResultOpened} hasil dibuka ulang, {km.eventTotals.koleksiShared} kali dibagikan.
                    </p>
                  </div>
                </div>

                {/* Alert when median time-to-vote drops more than 30% */}
                {km.timeToVoteDropAlert && (
                  <div
                    data-testid="admin-koleksi-time-drop-alert"
                    className="rounded-xl bg-rose-50 dark:bg-rose-950/35 border border-rose-200 dark:border-rose-800/60 px-4 py-3 text-xs text-rose-800 dark:text-rose-200"
                  >
                    <p className="font-bold">
                      Peringatan kualitas suara: median waktu sebelum vote turun{' '}
                      {km.timeToVoteDropPct !== null ? `${km.timeToVoteDropPct}%` : '>30%'}
                    </p>
                    <p className="mt-0.5">
                      Penurunan lebih dari 30% dibanding sebelum rilis Koleksi dapat menandakan klik asal demi membuka kartu. Periksa distribusi pilihan opsi pertama di bawah.
                    </p>
                  </div>
                )}

                {/* 3 Monitored Metrics */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  {/* Metric 1: Median time-to-vote before vs after + guardrail */}
                  <div className="rounded-xl bg-stone-50 dark:bg-slate-900/60 border border-stone-200/70 dark:border-slate-800 p-3.5 space-y-1">
                    <p className="text-[11px] font-semibold text-stone-500 dark:text-slate-400">
                      1. Median waktu di kartu sebelum vote
                    </p>
                    <p className="text-sm font-bold font-mono tabular-nums text-stone-950 dark:text-white">
                      Sebelum:{' '}
                      {km.medianTimeToVoteMsBefore !== null
                        ? `${(km.medianTimeToVoteMsBefore / 1000).toFixed(1)} dtk`
                        : '-'}
                      {' · '}Sesudah:{' '}
                      {km.medianTimeToVoteMsAfter !== null
                        ? `${(km.medianTimeToVoteMsAfter / 1000).toFixed(1)} dtk`
                        : '-'}
                    </p>
                    <p className="text-[11px] text-stone-500">
                      Sampel: {km.timeToVoteSamplesBefore} sebelum / {km.timeToVoteSamplesAfter} sesudah
                      {km.timeToVoteDropPct !== null
                        ? ` · Perubahan: ${km.timeToVoteDropPct > 0 ? `-${km.timeToVoteDropPct}%` : `+${Math.abs(km.timeToVoteDropPct)}%`}`
                        : ''}
                    </p>
                    <p className="text-[11px] text-stone-500">
                      Opsi pertama (2-opsi):{' '}
                      {km.twoOptionFirstPickRateBeforePct !== null
                        ? `${km.twoOptionFirstPickRateBeforePct}%`
                        : '-'}{' '}
                      / {km.twoOptionFirstPickRateAfterPct !== null ? `${km.twoOptionFirstPickRateAfterPct}%` : '-'}
                    </p>
                  </div>

                  {/* Metric 2: Category breadth before vs after */}
                  <div className="rounded-xl bg-stone-50 dark:bg-slate-900/60 border border-stone-200/70 dark:border-slate-800 p-3.5 space-y-1">
                    <p className="text-[11px] font-semibold text-stone-500 dark:text-slate-400">
                      2. Rata-rata kategori berbeda per pemilih
                    </p>
                    <p className="text-sm font-bold font-mono tabular-nums text-violet-700 dark:text-violet-400">
                      Sebelum:{' '}
                      {km.avgCategoriesPerVoterBefore !== null
                        ? `${km.avgCategoriesPerVoterBefore.toFixed(2)} kategori`
                        : '-'}
                      {' · '}Sesudah:{' '}
                      {km.avgCategoriesPerVoterAfter !== null
                        ? `${km.avgCategoriesPerVoterAfter.toFixed(2)} kategori`
                        : '-'}
                    </p>
                    <p className="text-[11px] text-stone-500">
                      Pemilih: {km.categoryBreadthVotersBefore} sebelum / {km.categoryBreadthVotersAfter} sesudah
                    </p>
                  </div>

                  {/* Metric 3: D7 return + new poll for >=1 card vs 0 cards */}
                  <div className="rounded-xl bg-stone-50 dark:bg-slate-900/60 border border-stone-200/70 dark:border-slate-800 p-3.5 space-y-1">
                    <p className="text-[11px] font-semibold text-stone-500 dark:text-slate-400">
                      3. Jawab polling baru di D7 (&ge;1 kartu vs 0 kartu)
                    </p>
                    <p className="text-sm font-bold font-mono tabular-nums text-stone-950 dark:text-white">
                      &ge;1 kartu:{' '}
                      <span className="text-violet-700 dark:text-violet-400">
                        {km.cardOwnersD7NewPollRatePct !== null
                          ? `${km.cardOwnersD7NewPollRatePct}%`
                          : '-'}
                      </span>
                      {' · '}0 kartu:{' '}
                      {km.nonCardOwnersD7NewPollRatePct !== null
                        ? `${km.nonCardOwnersD7NewPollRatePct}%`
                        : '-'}
                    </p>
                    <p className="text-[11px] text-stone-500">
                      Eligible D7: {km.cardOwnersD7Eligible} pemilik kartu / {km.nonCardOwnersD7Eligible} tanpa kartu
                    </p>
                  </div>
                </div>

                {/* Detailed D7 Table + WhatsApp entry_src Table */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                  <div className="space-y-2.5">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-stone-500 dark:text-slate-400">
                      Retensi D7 &amp; jawab polling baru (pemilik kartu vs 0 kartu)
                    </h3>
                    <div className="overflow-x-auto">
                      <table className="w-full text-xs border-collapse">
                        <thead>
                          <tr className="border-b border-stone-200 dark:border-slate-800 text-left text-stone-500">
                            <th className="py-2 pr-2 font-bold">Kelompok</th>
                            <th className="py-2 px-2 font-bold">Eligible</th>
                            <th className="py-2 px-2 font-bold">Kembali D7</th>
                            <th className="py-2 pl-2 font-bold text-right">Polling baru D7</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-stone-100 dark:divide-slate-800/70">
                          <tr>
                            <td className="py-2 pr-2 font-semibold text-stone-900 dark:text-slate-100">
                              Punya &ge;1 kartu
                            </td>
                            <td className="py-2 px-2 font-mono tabular-nums">
                              {km.cardOwnersD7Eligible}
                            </td>
                            <td className="py-2 px-2 font-mono tabular-nums">
                              {km.cardOwnersD7Eligible > 0
                                ? `${Math.round((km.cardOwnersD7Retained / km.cardOwnersD7Eligible) * 100)}% (${km.cardOwnersD7Retained})`
                                : '-'}
                            </td>
                            <td className="py-2 pl-2 font-mono tabular-nums font-bold text-right text-violet-700 dark:text-violet-400">
                              {km.cardOwnersD7NewPollRatePct !== null
                                ? `${km.cardOwnersD7NewPollRatePct}% (${km.cardOwnersD7NewPollCount})`
                                : '-'}
                            </td>
                          </tr>
                          <tr>
                            <td className="py-2 pr-2 font-semibold text-stone-900 dark:text-slate-100">
                              Belum punya kartu (0)
                            </td>
                            <td className="py-2 px-2 font-mono tabular-nums">
                              {km.nonCardOwnersD7Eligible}
                            </td>
                            <td className="py-2 px-2 font-mono tabular-nums">
                              {km.nonCardOwnersD7Eligible > 0
                                ? `${Math.round((km.nonCardOwnersD7Retained / km.nonCardOwnersD7Eligible) * 100)}% (${km.nonCardOwnersD7Retained})`
                                : '-'}
                            </td>
                            <td className="py-2 pl-2 font-mono tabular-nums font-bold text-right text-stone-700 dark:text-slate-300">
                              {km.nonCardOwnersD7NewPollRatePct !== null
                                ? `${km.nonCardOwnersD7NewPollRatePct}% (${km.nonCardOwnersD7NewPollCount})`
                                : '-'}
                            </td>
                          </tr>
                        </tbody>
                      </table>
                    </div>
                  </div>

                  <div className="space-y-2.5">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-stone-500 dark:text-slate-400">
                      Perbandingan tautan WhatsApp (?src=)
                    </h3>
                    <div className="overflow-x-auto">
                      <table className="w-full text-xs border-collapse">
                        <thead>
                          <tr className="border-b border-stone-200 dark:border-slate-800 text-left text-stone-500">
                            <th className="py-2 pr-2 font-bold">Sumber</th>
                            <th className="py-2 px-2 font-bold">Sesi dibuka</th>
                            <th className="py-2 px-2 font-bold">Jawab baru</th>
                            <th className="py-2 pl-2 font-bold text-right">Konversi</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-stone-100 dark:divide-slate-800/70">
                          {km.entrySrcComparison.map((row) => (
                            <tr key={row.src}>
                              <td className="py-2 pr-2 font-semibold text-stone-900 dark:text-slate-100">
                                {row.label}
                              </td>
                              <td className="py-2 px-2 font-mono tabular-nums">
                                {row.sessionsOpened}
                              </td>
                              <td className="py-2 px-2 font-mono tabular-nums">
                                {row.answeredNewPollCount}
                              </td>
                              <td className="py-2 pl-2 font-mono tabular-nums font-bold text-right text-violet-700 dark:text-violet-400">
                                {row.answeredNewPollRatePct !== null
                                  ? `${row.answeredNewPollRatePct}%`
                                  : '-'}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>

                {/* Per-Character Unlock Counts */}
                <div className="space-y-2">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-stone-500 dark:text-slate-400">
                    Jumlah kartu terbuka per karakter (60 hari)
                  </h3>
                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2">
                    {WARGA_KURIOZ_CARDS.map((card) => {
                      const counts = km.cardUnlockCounts?.[card.id] ?? { regular: 0, gold: 0 };
                      return (
                        <div
                          key={card.id}
                          className="rounded-xl bg-stone-50 dark:bg-slate-900/60 border border-stone-200/70 dark:border-slate-800 px-3 py-2 flex items-center justify-between gap-2 text-xs"
                        >
                          <div className="min-w-0">
                            <p className="font-semibold text-stone-900 dark:text-slate-100 truncate">
                              {card.name}
                            </p>
                            <p className="text-[11px] text-stone-500 truncate">
                              {card.categoryLabel}
                            </p>
                          </div>
                          <div className="text-right font-mono tabular-nums shrink-0">
                            <p className="font-bold text-stone-900 dark:text-white">
                              {counts.regular}
                            </p>
                            {card.kind === 'category' && (
                              <p className="text-[10.5px] font-semibold text-amber-600 dark:text-amber-400">
                                {counts.gold} Emas
                              </p>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </section>
            );
          })()}
        </>
      ) : null}
    </div>
  );
}
