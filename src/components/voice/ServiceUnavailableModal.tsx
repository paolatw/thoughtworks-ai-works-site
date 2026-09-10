'use client';

import { X } from 'lucide-react';
import { useVoiceSessionStore } from '@/lib/stores/voice-session-store';

export function ServiceUnavailableModal() {
  const sessionState = useVoiceSessionStore((state) => state.sessionState);
  const reconnectAttempts = useVoiceSessionStore((state) => state._reconnectAttempts);
  const dismissServiceUnavailable = useVoiceSessionStore((state) => state.dismissServiceUnavailable);

  // Stay open through each auto-retry attempt — connect() briefly sets
  // sessionState back to 'connecting' mid-retry, which would otherwise flicker
  // this modal closed and reopened every few seconds.
  const isRetrying = sessionState === 'connecting' && reconnectAttempts > 0;
  if (sessionState !== 'error' && !isRetrying) return null;

  return (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
      <div className="relative w-full max-w-[564px] bg-white px-10 py-11 shadow-2xl">
        <button
          type="button"
          onClick={dismissServiceUnavailable}
          aria-label="Close"
          className="absolute right-[18px] top-3 flex items-center justify-center text-black transition-colors hover:text-[#bd4257]"
        >
          <X className="h-7 w-7" strokeWidth={1.5} />
        </button>

        <div className="flex flex-col items-center gap-6 text-center text-black">
          <div className="flex flex-col items-center gap-6">
            <h2 className="font-body text-[20px] font-bold leading-[1.2] tracking-[0.22px]">
              Service temporarily unavailable
            </h2>
            <p className="font-body text-[16px] font-normal leading-6 tracking-[0.176px]">
              We&rsquo;re having trouble connecting right now. We&rsquo;ll keep trying automatically
              {reconnectAttempts > 0 ? ` (attempt ${reconnectAttempts} of 3)` : ''}.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
