'use client';

import { useEffect } from 'react';
import { X } from 'lucide-react';

// AI/works team contact destination. Update if a dedicated contact page exists.
const CONTACT_URL = 'https://www.thoughtworks.com/contact-us';

interface BeforeYouGoModalProps {
  open: boolean;
  /** Dismiss the modal and stay in the experience (backdrop / Escape). */
  onClose: () => void;
  /** Leave and go back to where the visitor came from. */
  onLeave: () => void;
}

export function BeforeYouGoModal({ open, onClose, onLeave }: BeforeYouGoModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="before-you-go-title"
    >
      <div
        className="relative w-full max-w-[564px] rounded-xl bg-white px-10 py-11 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="absolute right-[18px] top-3 flex items-center justify-center text-black transition-colors hover:text-[#bd4257]"
        >
          <X className="h-7 w-7" strokeWidth={1.5} />
        </button>

        <div className="flex flex-col items-center gap-6 text-center text-black">
          <div className="flex flex-col items-center gap-6">
            <h2
              id="before-you-go-title"
              className="font-body text-[20px] font-bold leading-[1.2] tracking-[0.22px]"
            >
              Before you go
            </h2>
            <p className="font-body text-[16px] font-normal leading-6 tracking-[0.176px]">
              Go deeper and see how this works in your environment and context with the
              AI/works&trade; team.
            </p>
          </div>

          <div className="flex items-center gap-[21px]">
            <button
              onClick={onLeave}
              className="flex h-[34px] items-center justify-center border border-[#bd4257] px-8 py-[13px] font-body text-[16px] font-bold leading-none tracking-[0.176px] text-black whitespace-nowrap transition-colors hover:bg-[#bd4257]/10"
            >
              Back to AI/works&trade;
            </button>
            <a
              href={CONTACT_URL}
              className="flex h-[34px] items-center justify-center bg-[#bd4257] px-8 py-[13px] font-body text-[16px] font-bold leading-none tracking-[0.176px] text-white whitespace-nowrap transition-colors hover:bg-[#bd4257]/90"
            >
              Contact
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}
