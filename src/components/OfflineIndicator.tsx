import React, { useEffect, useState } from 'react';
import { WifiOff } from 'lucide-react';

export const OfflineIndicator: React.FC = () => {
  const [isOnline, setIsOnline] = useState(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  );

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-20 md:bottom-4 left-1/2 -translate-x-1/2 z-50 max-w-sm w-[calc(100%-2rem)] px-3.5 py-2.5 rounded-lg bg-amber-950/95 border border-amber-500/40 text-amber-200 shadow-lg flex items-center gap-2.5 text-xs"
    >
      <WifiOff className="w-4 h-4 text-amber-400 shrink-0" />
      <span>
        Offline mode — Risk Calculator &amp; Trade Journal available. Live market feeds resume on reconnect.
      </span>
    </div>
  );
};
