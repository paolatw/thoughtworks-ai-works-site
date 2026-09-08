'use client';

import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { useVoiceSessionStore } from '@/lib/stores/voice-session-store';
import { assetPath } from '@/lib/utils';

const INACTIVITY_TIMEOUT_TIME = 4 * 60 * 1000; // 4 minutes idle - matches startTimeoutCheck's inactivity cutoff

function formatCountdown(ms: number): string {
  const totalSeconds = Math.max(0, Math.ceil(ms / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${seconds.toString().padStart(2, '0')}`;
}

export function InactivityBanner() {
  const showInactivityBanner = useVoiceSessionStore((state) => state.showInactivityBanner);
  const lastActivityAt = useVoiceSessionStore((state) => state._lastActivityAt);
  const recordActivity = useVoiceSessionStore((state) => state.recordActivity);

  const [remainingMs, setRemainingMs] = useState(0);

  useEffect(() => {
    if (!showInactivityBanner || !lastActivityAt) return;

    const tick = () => {
      setRemainingMs(INACTIVITY_TIMEOUT_TIME - (Date.now() - lastActivityAt));
    };
    tick();

    const interval = setInterval(tick, 1000);
    return () => clearInterval(interval);
  }, [showInactivityBanner, lastActivityAt]);

  if (!showInactivityBanner) return null;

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
            <span className="font-bold">Still there? Session ends in</span>{' '}
            <span className="font-bold text-black">{formatCountdown(remainingMs)}</span>
          </p>
          <button
            type="button"
            onClick={recordActivity}
            aria-label="Close"
            className="shrink-0 text-[#261a00] transition-colors hover:text-[#bd4257]"
          >
            <X className="h-4 w-4" strokeWidth={2} />
          </button>
        </div>
        <p className="font-body text-[14px] text-[#261a00] md:text-[16px]">
          Say something or tap a card to keep exploring.
        </p>
      </div>
    </div>
  );
}
