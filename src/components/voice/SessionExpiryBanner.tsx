'use client';

import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { useVoiceSessionStore } from '@/lib/stores/voice-session-store';
import { assetPath } from '@/lib/utils';

const SESSION_TIMEOUT_TIME = 10 * 60 * 1000; // 10 minutes - matches startTimeoutCheck's hard cutoff

function formatCountdown(ms: number): string {
  const totalSeconds = Math.max(0, Math.ceil(ms / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${seconds.toString().padStart(2, '0')}`;
}

export function SessionExpiryBanner() {
  const showExpiryBanner = useVoiceSessionStore((state) => state.showExpiryBanner);
  const sessionStartTime = useVoiceSessionStore((state) => state.sessionStartTime);
  const dismissExpiryBanner = useVoiceSessionStore((state) => state.dismissExpiryBanner);

  const [remainingMs, setRemainingMs] = useState(0);

  useEffect(() => {
    if (!showExpiryBanner || !sessionStartTime) return;

    const tick = () => {
      setRemainingMs(SESSION_TIMEOUT_TIME - (Date.now() - sessionStartTime));
    };
    tick();

    const interval = setInterval(tick, 1000);
    return () => clearInterval(interval);
  }, [showExpiryBanner, sessionStartTime]);

  if (!showExpiryBanner) return null;

  return (
    <div
      className="fixed bottom-4 left-[var(--grid-margin)] right-[var(--grid-margin)] z-[9000] flex items-center gap-1.5 rounded-[12px] bg-white/95 px-4 py-2 shadow-lg
        md:bottom-auto md:left-auto md:top-[96px] md:right-6 md:w-full md:max-w-[427px] md:gap-2 md:p-4"
    >
      <div className="relative h-[41px] w-9 shrink-0 md:w-[41px]">
        <img
          src={assetPath('/images/icons/session-expiry-warning.svg')}
          alt=""
          className="absolute inset-0 block size-full"
        />
      </div>
      <div className="flex flex-1 flex-col items-start gap-1 md:gap-2">
        <div className="flex w-full items-start justify-between">
          <p className="font-body text-[14px] text-[#261a00] md:text-[16px]">
            <span className="font-bold">Your session will end in</span>{' '}
            <span className="font-bold text-black">{formatCountdown(remainingMs)}</span>
          </p>
          <button
            type="button"
            onClick={dismissExpiryBanner}
            aria-label="Close"
            className="shrink-0 text-[#261a00] transition-colors hover:text-[#bd4257]"
          >
            <X className="h-4 w-4" strokeWidth={2} />
          </button>
        </div>
        <p className="font-body text-[14px] text-[#261a00] md:text-[16px]">
          Start a new conversation to continue.
        </p>
      </div>
    </div>
  );
}
