import { useState } from 'react';
import { Check, ShieldCheck, X } from 'lucide-react';
import {
  AGE_RANGE_OPTIONS,
  PROFESSION_OPTIONS,
  type AgeRangeOption,
  type ProfessionOption,
} from '../../lib/pointsSystem';
import {
  GENDER_OPTIONS,
  INDONESIAN_PROVINCES,
  type GenderOption,
} from '../../lib/pollDebateTypes';

export type KenalanStepMode = 'consent' | 'age' | 'province' | 'profession' | 'gender';

interface KenalanCardProps {
  mode: KenalanStepMode;
  onConsentDecision?: (accepted: boolean) => Promise<void>;
  onAnswerField?: (
    field: 'age' | 'province' | 'profession' | 'gender',
    value: string
  ) => Promise<{ pointsAwarded: number }>;
  onSkip: () => void;
  onDismissAfterAnswer?: () => void;
  fullScreenSlide?: boolean;
}

/**
 * Kenalan card:
 * - Default: compact inline card (<= 140px)
 * - fullScreenSlide: full snap page card centered cleanly inside Beranda full-screen feed.
 */
export function KenalanCard({
  mode,
  onConsentDecision,
  onAnswerField,
  onSkip,
  onDismissAfterAnswer,
  fullScreenSlide = false,
}: KenalanCardProps) {
  const [submitting, setSubmitting] = useState(false);
  const [selectedValue, setSelectedValue] = useState<string | null>(null);
  const [selectedProvince, setSelectedProvince] = useState<string>('');
  const [answeredResult, setAnsweredResult] = useState<{
    value: string;
    pointsAwarded: number;
  } | null>(null);

  const handleConsent = async (accepted: boolean) => {
    if (submitting || !onConsentDecision) return;
    setSubmitting(true);
    try {
      await onConsentDecision(accepted);
    } finally {
      setSubmitting(false);
    }
  };

  const handleChoose = async (
    field: 'age' | 'province' | 'profession' | 'gender',
    value: string
  ) => {
    if (submitting || answeredResult || !onAnswerField || !value) return;
    setSelectedValue(value);
    setSubmitting(true);
    try {
      const res = await onAnswerField(field, value);
      setAnsweredResult({ value, pointsAwarded: res.pointsAwarded });
    } finally {
      setSubmitting(false);
    }
  };

  // STEP 0: Explicit consent card
  if (mode === 'consent') {
    return (
      <section
        aria-label="Persetujuan profil anonim"
        className={`paham-card ${
          fullScreenSlide
            ? 'w-full rounded-[26px] px-5 py-6 flex flex-col gap-4'
            : 'mx-3 max-h-[140px] overflow-hidden rounded-[22px] px-3.5 py-2.5 flex flex-col justify-between gap-2'
        } border border-[#6B4BF5]/20 dark:border-white/[0.12] bg-[#F7F3FF] dark:bg-[#1D172B]`}
      >
        {fullScreenSlide && (
          <img
            src="/assets/mascot/valo-berpikir.webp"
            alt=""
            width={72}
            height={72}
            className="w-[72px] h-[72px] object-contain mx-auto pointer-events-none select-none"
          />
        )}
        <div className="flex items-start justify-between gap-2">
          <div className={`min-w-0 ${fullScreenSlide ? 'text-center flex-1' : ''}`}>
            <p
              className={`text-[11.5px] font-semibold text-[#6D4CC9] dark:text-[#C8B6FF] flex items-center gap-1 leading-tight ${
                fullScreenSlide ? 'justify-center' : ''
              }`}
            >
              <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
              <span>Kenalan singkat · +20 poin/kartu</span>
            </p>
            {fullScreenSlide && (
              <h3 className="mt-1.5 font-display text-[19px] font-semibold text-[#16131F] dark:text-[#F8F7FB]">
                Bantu tampilkan hasil sesuai kelompokmu
              </h3>
            )}
            <p
              className={`${
                fullScreenSlide
                  ? 'text-[13.5px] leading-[1.45] mt-1.5'
                  : 'text-[12px] leading-[1.3] line-clamp-2 mt-0.5'
              } text-[#352C49] dark:text-[#DDD6EE]`}
            >
              Profil anonim (usia, domisili, kesibukan) dirangkum bersama tanpa data pribadi. Bisa dihapus kapan saja.
            </p>
          </div>
          {!fullScreenSlide && (
            <button
              type="button"
              disabled={submitting}
              onClick={() => void handleConsent(false)}
              aria-label="Tutup kartu kenalan"
              className="w-7 h-7 rounded-full flex items-center justify-center text-[#6B6679] dark:text-[#B8B0CE] hover:bg-black/5 dark:hover:bg-white/10 shrink-0 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <div className={`flex items-center gap-2 ${fullScreenSlide ? 'flex-col' : ''}`}>
          <button
            type="button"
            disabled={submitting}
            onClick={() => void handleConsent(true)}
            className={`${
              fullScreenSlide ? 'w-full h-11 rounded-[16px] text-[14px]' : 'flex-1 h-9 rounded-xl text-[12.5px]'
            } px-3 bg-[#6B4BF5] hover:bg-[#5B3CE0] text-white font-semibold transition-colors cursor-pointer`}
          >
            Setuju &amp; lanjut
          </button>
          <button
            type="button"
            disabled={submitting}
            onClick={() => void handleConsent(false)}
            className={`${
              fullScreenSlide ? 'w-full h-10 rounded-[14px] text-[13px]' : 'h-9 px-3.5 rounded-xl text-[12.5px]'
            } bg-[#F2EFF9] dark:bg-white/[0.08] hover:bg-[#E7E1F5] dark:hover:bg-white/[0.14] text-[#433B59] dark:text-[#D9D2EB] font-semibold transition-colors cursor-pointer`}
          >
            Nanti saja
          </button>
        </div>
      </section>
    );
  }

  const questionTitle =
    mode === 'age'
      ? 'Usiamu berapa?'
      : mode === 'province'
        ? 'Provinsi domisilimu?'
        : mode === 'profession'
          ? 'Kesibukanmu sekarang?'
          : 'Jenis kelaminmu?';

  return (
    <section
      aria-label={questionTitle}
      className={`paham-card ${
        fullScreenSlide
          ? 'w-full rounded-[26px] px-5 py-6 flex flex-col gap-4'
          : 'mx-3 max-h-[140px] overflow-hidden rounded-[22px] px-3.5 py-2.5 flex flex-col justify-between gap-2'
      } border border-[#6B4BF5]/20 dark:border-white/[0.12] bg-[#F7F3FF] dark:bg-[#1D172B]`}
    >
      {fullScreenSlide && (
        <img
          src="/assets/mascot/valo-melambai.webp"
          alt=""
          width={68}
          height={68}
          className="w-[68px] h-[68px] object-contain mx-auto pointer-events-none select-none"
        />
      )}
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0 flex items-baseline gap-1.5">
          <h3
            className={`font-display ${
              fullScreenSlide ? 'text-[18px]' : 'text-[14px]'
            } font-bold text-[#1A1226] dark:text-[#F8F7FB] truncate`}
          >
            {questionTitle}
          </h3>
          <span className="text-[11px] font-semibold text-[#6D4CC9] dark:text-[#C8B6FF] shrink-0">
            +20 poin
          </span>
        </div>

        {!answeredResult && (
          <button
            type="button"
            onClick={onSkip}
            disabled={submitting}
            aria-label="Lewati pertanyaan kenalan"
            className="inline-flex items-center gap-0.5 text-[11.5px] font-semibold text-[#625B7A] dark:text-[#AFA8C7] hover:text-[#1A1226] dark:hover:text-white px-2 py-1 rounded-full hover:bg-[#231535]/6 dark:hover:bg-white/10 transition-colors cursor-pointer shrink-0"
          >
            <span>Lewati</span>
            <X className="w-3 h-3" />
          </button>
        )}
      </div>

      {answeredResult ? (
        <div className="flex items-center justify-between gap-2 rounded-xl bg-[#BCEFE4]/50 dark:bg-[#BCEFE4]/15 border border-[#115950]/15 dark:border-[#BCEFE4]/25 px-3 py-2">
          <p className="text-[12.5px] font-semibold text-[#12101A] dark:text-[#F8F7FB] flex items-center gap-1.5 min-w-0 truncate">
            <span className="w-4 h-4 rounded-full bg-[#115950] text-white inline-flex items-center justify-center shrink-0">
              <Check className="w-3 h-3" strokeWidth={3} />
            </span>
            <span className="truncate">
              {answeredResult.pointsAwarded > 0
                ? `Tersimpan! +${answeredResult.pointsAwarded} poin`
                : 'Tersimpan di Profil > Data saya'}
            </span>
          </p>
          {onDismissAfterAnswer && (
            <button
              type="button"
              onClick={onDismissAfterAnswer}
              className="text-[12px] font-semibold text-[#5B45C4] dark:text-[#C8B6FF] hover:underline cursor-pointer shrink-0"
            >
              Tutup
            </button>
          )}
        </div>
      ) : mode === 'province' ? (
        <div className="flex items-center gap-2">
          <select
            aria-label="Pilih provinsi domisili"
            value={selectedProvince}
            onChange={(e) => setSelectedProvince(e.target.value)}
            disabled={submitting}
            className="flex-1 min-w-0 h-9 px-3 rounded-xl bg-white dark:bg-white/[0.08] border border-[#231535]/15 dark:border-white/15 text-[12.5px] font-semibold text-[#1A1226] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#6B4BF5]"
          >
            <option value="">Pilih provinsi (tanpa GPS)...</option>
            {INDONESIAN_PROVINCES.map((prov) => (
              <option key={prov} value={prov}>
                {prov}
              </option>
            ))}
          </select>
          <button
            type="button"
            disabled={submitting || !selectedProvince}
            onClick={() => void handleChoose('province', selectedProvince)}
            className="h-9 px-3.5 rounded-xl bg-[#6B4BF5] hover:bg-[#5B3CE0] disabled:opacity-45 text-white text-[12.5px] font-semibold shrink-0 cursor-pointer"
          >
            Simpan
          </button>
        </div>
      ) : (
        <div
          className={`flex flex-wrap items-center gap-2 ${
            fullScreenSlide ? '' : 'max-h-[76px] overflow-y-auto no-scrollbar'
          }`}
        >
          {(mode === 'age'
            ? (AGE_RANGE_OPTIONS as readonly (AgeRangeOption | ProfessionOption | GenderOption)[])
            : mode === 'profession'
              ? PROFESSION_OPTIONS
              : GENDER_OPTIONS
          ).map((option) => (
            <button
              key={option}
              type="button"
              disabled={submitting}
              onClick={() => void handleChoose(mode, option)}
              className={`${
                fullScreenSlide ? 'h-10 px-3.5 text-[13px]' : 'h-8 px-2.5 text-[12px]'
              } rounded-full font-semibold transition-all cursor-pointer border whitespace-nowrap ${
                selectedValue === option
                  ? 'bg-[#6B4BF5] text-white border-[#6B4BF5]'
                  : 'bg-white/90 dark:bg-white/[0.06] text-[#1A1226] dark:text-[#F8F7FB] border-[#231535]/12 dark:border-white/12 hover:border-[#6B4BF5]'
              }`}
            >
              {option}
            </button>
          ))}
        </div>
      )}
    </section>
  );
}
