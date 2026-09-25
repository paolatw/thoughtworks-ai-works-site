'use client';

import { X } from 'lucide-react';
import { useVoiceSessionStore } from '@/lib/stores/voice-session-store';

export function SessionTimeoutModal() {
  const showTimeoutModal = useVoiceSessionStore((state) => state.showTimeoutModal);
  const refreshSession = useVoiceSessionStore((state) => state.refreshSession);
  const dismissTimeoutModal = useVoiceSessionStore((state) => state.dismissTimeoutModal);
  const activeContext = useVoiceSessionStore((state) => state.activeContext);
  const productName = activeContext === 'agentworks' ? 'Agent/works™' : 'AI/works™';

  if (!showTimeoutModal) return null;

  return (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
      <div className="relative w-full max-w-[564px] bg-white px-10 py-11 shadow-2xl">
        <button
          type="button"
          onClick={() => {
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            (window as any).adobeDataLayer?.push({
              event: 'link click',
              content: {
                eventAction: 'Session Timeout',
                eventCategory: 'Session Timeout Modal',
                eventDestination: '',
                eventLabel: 'Close',
              },
            });
            dismissTimeoutModal();
          }}
          aria-label="Close"
          className="absolute right-[18px] top-3 flex items-center justify-center text-black transition-colors hover:text-[#bd4257]"
        >
          <X className="h-7 w-7" strokeWidth={1.5} />
        </button>

        <div className="flex flex-col items-center gap-6 text-center text-black">
          <div className="flex flex-col items-center gap-6">
            <h2 className="font-body text-[20px] font-bold leading-[1.2] tracking-[0.22px]">
              Your session has ended
            </h2>
            <p className="font-body text-[16px] font-normal leading-6 tracking-[0.176px]">
              Your session has expired. Start a new one to keep exploring {productName} with Catherine.
            </p>
          </div>

          <button
            onClick={() => {
              // eslint-disable-next-line @typescript-eslint/no-explicit-any
              (window as any).adobeDataLayer?.push({
                event: 'link click',
                content: {
                  eventAction: 'Session Timeout',
                  eventCategory: 'Session Timeout Modal',
                  eventDestination: '',
                  eventLabel: 'Start new session',
                },
              });
              refreshSession();
            }}
            className="flex h-[34px] items-center justify-center bg-[#bd4257] px-8 py-[13px] font-body text-[16px] font-bold leading-none tracking-[0.176px] text-white whitespace-nowrap transition-colors hover:bg-[#bd4257]/90"
          >
            Start new session
          </button>
        </div>
      </div>
    </div>
  );
}
