'use client';

import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { useVoiceSessionStore } from '@/lib/stores/voice-session-store';

interface ThankYouModalProps {
  open: boolean;
  onClose: () => void;
}

export function ThankYouModal({ open, onClose }: ThankYouModalProps) {
  const [mounted, setMounted] = useState(false);
  const isChatPanelOpen = useVoiceSessionStore((s) => s.isChatPanelOpen);

  useEffect(() => setMounted(true), []);

  useEffect(() => {
    if (open) document.body.style.overflow = 'hidden';
    else document.body.style.overflow = '';
    return () => { document.body.style.overflow = ''; };
  }, [open]);

  if (!mounted || !open) return null;

  return createPortal(
    <div
      data-no-chat-close
      className="fixed inset-0 z-[9999] bg-black/60 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="thank-you-title"
    >
      <div
        className={`absolute inset-y-0 left-0 flex items-center justify-center p-4 ${isChatPanelOpen ? 'right-[var(--glass-chat-width)]' : 'right-0'}`}
      >
        <div
          className="relative w-full max-w-[564px] bg-white px-6 py-8 sm:px-10 sm:py-11 shadow-2xl"
          onClick={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            onClick={() => {
              // eslint-disable-next-line @typescript-eslint/no-explicit-any
              (window as any).adobeDataLayer?.push({
                event: 'link click',
                content: {
                  eventAction: 'Thank You',
                  eventCategory: 'Thank You Modal',
                  eventDestination: '',
                  eventLabel: 'Close',
                },
              });
              onClose();
            }}
            aria-label="Close"
            className="absolute right-[18px] top-3 flex items-center justify-center text-black transition-colors hover:text-[#bd4257]"
          >
            <X className="h-7 w-7" strokeWidth={1.5} />
          </button>
          <div className="flex flex-col items-center gap-6 text-center text-black">
            <h2
              id="thank-you-title"
              className="font-body text-[40px] font-bold leading-[1.2] tracking-[0.22px]"
            >
              Thank you
            </h2>
            <p className="font-body text-[16px] font-normal leading-6 tracking-[0.176px]">
              Your request has been received and will be reviewed shortly. We&apos;ll be in touch with you soon.
            </p>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
