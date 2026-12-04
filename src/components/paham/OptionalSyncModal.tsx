import { useState } from 'react';
import { X, Check } from 'lucide-react';
import { MascotBubo } from './design/MascotBubo';
import { PrimaryPillButton } from './design/UiPrimitives';

interface OptionalSyncModalProps {
  open: boolean;
  reason: 'save' | 'streak' | 'sensitive_poll';
  onClose: () => void;
  onConnectEmail: (email: string) => void;
}

export function OptionalSyncModal({
  open,
  reason,
  onClose,
  onConnectEmail,
}: OptionalSyncModalProps) {
  const [email, setEmail] = useState('');

  if (!open) return null;

  const title =
    reason === 'sensitive_poll'
      ? 'Masuk dulu untuk poll topik sensitif'
      : reason === 'save'
        ? 'Simpan artikel ini di semua perangkat?'
        : 'Amankan streak bacamu lintas perangkat?';
  const desc =
    reason === 'sensitive_poll'
      ? 'Untuk mencegah manipulasi dan menjaga kualitas suara pada berita sensitif, voting di poll ini memerlukan alamat email terverifikasi.'
      : reason === 'save'
        ? 'Artikel sudah aman tersimpan di ponsel ini. Masuk opsional jika ingin membukanya lagi di perangkat lain.'
        : 'Streak harianmu sudah tercatat lokal. Masuk opsional agar kebiasaan bacamu tidak hilang saat ganti perangkat.';
  const subtitle =
    reason === 'sensitive_poll'
      ? 'Wajib untuk integritas poll topik sensitif'
      : 'Sepenuhnya opsional · Tanpa spam';

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Sinkronisasi akun"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-t-[30px] sm:rounded-[30px] bg-white dark:bg-[#181320] border-t sm:border border-[#12101A]/10 dark:border-white/10 p-5 pb-safe shadow-2xl space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-10 h-1.5 bg-[#D8D3E6] dark:bg-white/20 rounded-full mx-auto sm:hidden" />

        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            {reason !== 'sensitive_poll' && (
              <MascotBubo pose={reason === 'streak' ? 'celebrate' : 'read'} size="xs" />
            )}
            <div>
              <h3 className="font-display text-lg font-semibold text-[#12101A] dark:text-[#F8F7FB] leading-snug">
                {title}
              </h3>
              <p className="text-xs text-[#676178] dark:text-[#A7A0B8]">{subtitle}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup"
            className="paham-icon-circle w-10 h-10 shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <p className="text-sm text-[#676178] dark:text-[#B8B0C9] leading-relaxed">{desc}</p>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (email.trim().includes('@')) {
              onConnectEmail(email.trim());
            }
          }}
          className="space-y-3"
        >
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="nama@email.com"
            aria-label="Alamat email untuk sinkronisasi opsional"
            className="w-full px-4 py-3 text-sm rounded-full border border-[#12101A]/12 dark:border-white/12 bg-[#F2EFF9] dark:bg-white/[0.06] text-[#12101A] dark:text-[#F8F7FB] placeholder:text-[#7E7891] focus:outline-none focus:ring-2 focus:ring-[#C4CEFF] min-h-[46px]"
          />

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 px-4 py-3 rounded-full bg-[#F2EFF9] dark:bg-white/[0.08] text-xs font-display font-semibold text-[#676178] dark:text-[#C8C1D8] hover:bg-[#E7E2F4] dark:hover:bg-white/[0.14] cursor-pointer min-h-[46px]"
            >
              Nanti saja
            </button>
            <PrimaryPillButton type="submit" className="flex-1">
              <Check className="w-4 h-4" strokeWidth={2.5} />
              <span>Simpan Email</span>
            </PrimaryPillButton>
          </div>
        </form>
      </div>
    </div>
  );
}
