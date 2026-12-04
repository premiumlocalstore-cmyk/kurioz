import { useRef } from 'react';
import { ShieldCheck, X } from 'lucide-react';
import { useSheetSwipeDismiss } from '../../lib/useSheetSwipeDismiss';

interface PrivacyPolicyModalProps {
  open: boolean;
  onClose: () => void;
}

export function PrivacyPolicyModal({ open, onClose }: PrivacyPolicyModalProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const { closing, requestClose, sheetStyle, swipeHandlers } = useSheetSwipeDismiss({
    onClose,
    scrollRef,
  });

  if (!open) return null;

  return (
    <div
      className={`fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-end sm:items-center justify-center sm:p-4 ${
        closing ? 'kurioz-scrim-out' : 'kurioz-scrim-in'
      }`}
      role="dialog"
      aria-modal="true"
      aria-label="Kebijakan Privasi Kurioz"
      onClick={requestClose}
    >
      <div
        ref={scrollRef}
        onClick={(e) => e.stopPropagation()}
        style={sheetStyle}
        {...swipeHandlers}
        className={`w-full sm:max-w-lg rounded-t-[24px] sm:rounded-[24px] bg-white dark:bg-[#181320] text-[#12101A] dark:text-[#F8F7FB] border border-[#12101A]/10 dark:border-white/10 shadow-2xl max-h-[88vh] overflow-y-auto pb-safe ${
          closing ? 'kurioz-sheet-out' : 'kurioz-sheet-in'
        }`}
      >
        <div className="sm:hidden pt-2.5 pb-1 flex justify-center">
          <span className="w-10 h-1 rounded-full bg-[#231535]/20 dark:bg-white/25" />
        </div>
        <div className="sticky top-0 z-10 bg-white/95 dark:bg-[#181320]/95 backdrop-blur-md px-5 pt-3 pb-3 border-b border-[#12101A]/8 dark:border-white/10 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="w-5 h-5 text-[#115950] dark:text-[#BCEFE4] shrink-0" />
            <h2 className="font-display text-base sm:text-lg font-bold leading-tight">
              Kebijakan Privasi Kurioz
            </h2>
          </div>
          <button
            type="button"
            onClick={requestClose}
            aria-label="Tutup Kebijakan Privasi"
            className="w-11 h-11 rounded-full flex items-center justify-center text-[#524B68] dark:text-[#BEB8D1] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-4 text-[15px] text-[#39324D] dark:text-[#CFC9E0] leading-relaxed">
          <section className="space-y-1.5">
            <h3 className="font-display text-[16px] font-bold text-[#1A1226] dark:text-[#F8F7FB]">
              1. Data yang kami simpan
            </h3>
            <ul className="list-disc pl-5 space-y-1.5">
              <li>
                <strong>ID perangkat acak (anonymous ID)</strong> yang dibuat otomatis saat pertama
                membuka Kurioz untuk menyimpan pilihan polling, kartu tersimpan, poin, dan streak tanpa perlu
                login.
              </li>
              <li>
                <strong>Pilihan polling</strong> (opsi yang dipilih, waktu vote, serta status
                validasi keamanan agar hasil poll adil).
              </li>
              <li>
                <strong>Data Kartu Kenalan (opsional)</strong> seperti rentang usia, kesibukan,
                provinsi, dan jenis kelamin jika kamu memilih mengisinya, beserta catatan waktu dan
                versi persetujuan.
              </li>
              <li>
                <strong>Email dan profil Google</strong> hanya jika kamu memilih masuk secara
                mandiri dengan akun Google untuk menyinkronkan poin dan streak lintas perangkat.
              </li>
            </ul>
          </section>

          <section className="space-y-1.5">
            <h3 className="font-display text-[16px] font-bold text-[#1A1226] dark:text-[#F8F7FB]">
              2. Tujuan penggunaan data
            </h3>
            <p>
              Data dipakai untuk <strong>personalisasi topik pertanyaan</strong>, menjaga keadilan
              polling (1 suara per perangkat), menyinkronkan poin dan streak jika kamu login, serta
              menyusun <strong>rangkuman tren anonim</strong> secara agregat (hanya ditampilkan jika
              jumlah responden mencukupi agar identitas individu tidak dapat dikenali).
            </p>
          </section>

          <section className="space-y-1.5">
            <h3 className="font-display text-[16px] font-bold text-[#1A1226] dark:text-[#F8F7FB]">
              3. Data yang tidak kami kumpulkan
            </h3>
            <p>
              Kurioz <strong>tidak mengumpulkan</strong> nama lengkap di luar profil Google yang
              kamu pilih untuk login, tanggal lahir, nomor HP, NIK/KTP, maupun lokasi GPS.
            </p>
          </section>

          <section className="space-y-1.5">
            <h3 className="font-display text-[16px] font-bold text-[#1A1226] dark:text-[#F8F7FB]">
              4. Hak kamu atas datamu
            </h3>
            <p>
              Kamu bebas melihat, mengubah, atau menghapus data Kartu Kenalan kapan saja di{' '}
              <strong>Profil &gt; Data diri &amp; privasi</strong>. Kamu juga bisa menghapus seluruh data
              aktivitasmu (lokal dan di server) lewat tombol{' '}
              <strong>&ldquo;Hapus semua data saya&rdquo;</strong>.
            </p>
          </section>

          <section className="rounded-2xl bg-[#F3F1FA] dark:bg-white/[0.06] p-4 space-y-1">
            <h3 className="font-display text-[14px] font-bold text-[#1A1226] dark:text-[#F8F7FB]">
              Kontak privasi
            </h3>
            <p className="text-[14px]">
              Ada pertanyaan atau permintaan terkait privasi? Hubungi tim Kurioz di{' '}
              <a
                href="mailto:privasi@kurioz.id"
                className="font-bold text-[#1A1226] dark:text-[#FFC83B] underline"
              >
                privasi@kurioz.id
              </a>
              .
            </p>
          </section>

          <div className="pt-1">
            <button
              type="button"
              onClick={onClose}
              className="w-full py-2.5 rounded-full bg-[#231535] dark:bg-[#FFC83B] text-white dark:text-[#1A1226] text-xs font-bold cursor-pointer min-h-[42px]"
            >
              Mengerti
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
