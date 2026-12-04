import { WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../../hooks/useOnlineStatus';
import { MascotBubo } from '../paham/design/MascotBubo';

export function OfflineIndicator() {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      className="fixed bottom-20 lg:bottom-5 left-4 right-4 sm:right-auto sm:max-w-md z-50 flex items-center gap-3 rounded-2xl bg-[#231535] border border-[#FFBC2B]/40 text-white px-3.5 py-2.5 text-xs font-medium shadow-xl"
    >
      <MascotBubo pose="sorry" size="xs" />
      <div className="min-w-0 flex-1">
        <p className="inline-flex items-center gap-1.5 font-semibold text-[#FFBC2B]">
          <WifiOff className="w-3.5 h-3.5 shrink-0" />
          <span>Kamu sedang offline</span>
        </p>
        <p className="text-[11px] text-white/80 leading-snug">
          Menampilkan kabar yang sudah tersimpan di perangkat.
        </p>
      </div>
    </div>
  );
}
