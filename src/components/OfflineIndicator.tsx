import React from 'react';
import { WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();

  if (isOnline) {
    return null;
  }

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-4 left-4 z-50 flex items-center gap-2 rounded-xl bg-amber-500 px-3.5 py-2 text-xs font-bold text-purple-950 shadow-xl border border-amber-300 print:hidden"
    >
      <WifiOff className="w-4 h-4 shrink-0" />
      <span>Mode Offline — Data lokal tetap tersimpan &amp; bisa digunakan.</span>
    </div>
  );
};
