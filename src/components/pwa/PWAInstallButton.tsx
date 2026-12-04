import { useState } from 'react';
import { Download, Share, X, CheckCircle2 } from 'lucide-react';
import { usePWAInstall } from '../../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  compact?: boolean;
  /** Render as a subtle text link (used at bottom of desktop sidebar). */
  subtleLink?: boolean;
}

export function PWAInstallButton({ compact = false, subtleLink = false }: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    if (compact || subtleLink) return null;
    return (
      <div className="inline-flex items-center gap-2 text-xs font-medium text-[#115950] dark:text-[#BCEFE4]">
        <CheckCircle2 className="w-4 h-4" />
        <span>Aplikasi Kurioz sudah terpasang di perangkatmu</span>
      </div>
    );
  }

  if (subtleLink) {
    return (
      <>
        <button
          type="button"
          onClick={() => (isInstallable ? void install() : setShowGuide(true))}
          className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-medium text-[#4E4668] dark:text-[#B8B1CC] hover:text-[#231535] dark:hover:text-white hover:bg-[#231535]/5 dark:hover:bg-white/[0.06] transition-colors cursor-pointer"
        >
          <Download className="w-3.5 h-3.5 shrink-0" />
          <span>{isInstallable ? 'Install Aplikasi' : 'Pasang Aplikasi (PWA)'}</span>
        </button>

        {showGuide && (
          <InstallGuideModal isIOS={isIOS} onClose={() => setShowGuide(false)} />
        )}
      </>
    );
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className={
          compact
            ? 'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#231535] dark:bg-white text-white dark:text-[#12101A] hover:opacity-90 text-xs font-semibold transition-all cursor-pointer whitespace-nowrap shrink-0 min-h-[36px]'
            : 'w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-full bg-[#231535] dark:bg-white text-white dark:text-[#12101A] hover:opacity-90 text-sm font-display font-semibold transition-all cursor-pointer min-h-[46px]'
        }
      >
        <Download className="w-4 h-4" />
        <span>Install Aplikasi</span>
      </button>
    );
  }

  if (isIOS || !compact) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowGuide(true)}
          className={
            compact
              ? 'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-[#231535]/15 dark:border-white/15 bg-white dark:bg-white/[0.08] text-[#231535] dark:text-[#F8F7FB] hover:bg-[#EEF0FC] dark:hover:bg-white/[0.14] text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 min-h-[36px]'
              : 'w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-full border border-[#231535]/15 dark:border-white/15 bg-[#EEF0FC] dark:bg-white/[0.08] text-[#231535] dark:text-[#F8F7FB] hover:bg-[#E2E6FA] dark:hover:bg-white/[0.14] text-sm font-display font-semibold transition-colors cursor-pointer min-h-[46px]'
          }
        >
          <Download className="w-4 h-4" />
          <span>{isIOS ? 'Pasang di iPhone / iPad' : 'Cara Install PWA'}</span>
        </button>

        {showGuide && (
          <InstallGuideModal isIOS={isIOS} onClose={() => setShowGuide(false)} />
        )}
      </>
    );
  }

  return null;
}

function InstallGuideModal({ isIOS, onClose }: { isIOS: boolean; onClose: () => void }) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-sm p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-sm rounded-[28px] bg-white dark:bg-[#1C1529] border border-[#231535]/12 dark:border-white/12 p-6 shadow-2xl space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <h3 className="font-display text-lg font-semibold text-[#1A132B] dark:text-[#F8F7FB]">
            Pasang Kurioz di Layar Utama
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup panduan"
            className="paham-icon-circle w-9 h-9 flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        {isIOS ? (
          <ol className="space-y-2.5 text-sm text-[#3E3654] dark:text-[#D4CEE3] leading-relaxed list-decimal list-inside">
            <li>
              Ketuk ikon{' '}
              <strong className="inline-flex items-center gap-1">
                <Share className="w-3.5 h-3.5 inline" /> Bagikan
              </strong>{' '}
              di bilah bawah Safari.
            </li>
            <li>
              Gulir ke bawah lalu pilih <strong>Tambah ke Layar Utama</strong>.
            </li>
            <li>Ketuk <strong>Tambah</strong> untuk membuka Kurioz seperti aplikasi native.</li>
          </ol>
        ) : (
          <ol className="space-y-2.5 text-sm text-[#3E3654] dark:text-[#D4CEE3] leading-relaxed list-decimal list-inside">
            <li>Buka menu browser (ikon titik tiga atau ikon pasang di bilah alamat).</li>
            <li>
              Pilih <strong>Install Kurioz</strong> atau <strong>Tambahkan ke Layar Utama</strong>.
            </li>
            <li>Buka Kurioz lebih cepat langsung dari layar utama HP-mu.</li>
          </ol>
        )}
        <button
          type="button"
          onClick={onClose}
          className="w-full py-2.5 rounded-full bg-[#231535] dark:bg-white text-white dark:text-[#12101A] text-sm font-display font-semibold cursor-pointer min-h-[46px]"
        >
          Mengerti
        </button>
      </div>
    </div>
  );
}
