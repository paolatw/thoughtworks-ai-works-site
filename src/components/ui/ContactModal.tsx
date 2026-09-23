'use client';

import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { MarketoContactForm } from './MarketoContactForm';
import { ThankYouModal } from './ThankYouModal';
import { useVoiceSessionStore } from '@/lib/stores/voice-session-store';

/**
 * The single "contact the team" modal — opened via the store's
 * openContactModal/closeContactModal (both the footer's "Contact" button and
 * the avatar's "Contact a Thoughtworks architect" card use it, see
 * src/lib/contactArchitect.ts), so there is only ever one modal instance.
 * Mounted once, at the root layout.
 */
export function ContactModal() {
  const [mounted, setMounted] = useState(false);
  const [thankYouOpen, setThankYouOpen] = useState(false);
  const open = useVoiceSessionStore((s) => s.contactModalOpen);
  const context = useVoiceSessionStore((s) => s.contactModalContext);
  const closeContactModal = useVoiceSessionStore((s) => s.closeContactModal);
  const isChatPanelOpen = useVoiceSessionStore((s) => s.isChatPanelOpen);

  useEffect(() => setMounted(true), []);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeContactModal();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, closeContactModal]);

  useEffect(() => {
    if (open) document.body.style.overflow = 'hidden';
    else document.body.style.overflow = '';
    return () => { document.body.style.overflow = ''; };
  }, [open]);

  return (
    <>
      {mounted && open && createPortal(
        <div
          data-no-chat-close
          className="fixed inset-0 z-[9999] bg-black/60 backdrop-blur-sm"
          onClick={closeContactModal}
          role="dialog"
          aria-modal="true"
        >
          {/* isChatPanelOpen is always false here — openContactModal force-closes
              the chat panel — but the layout still reads it live rather than
              hard-coding right-0, so it stays correct if that guarantee ever
              changes. data-no-chat-close above keeps every click in this modal
              (including form inputs) from ever re-triggering the chat panel's
              own outside-click-close listener (see ChatPanel.tsx). */}
          <div
            data-testid="modal-content-area"
            className={`absolute inset-y-0 left-0 flex items-center justify-center p-4 ${isChatPanelOpen ? 'right-[var(--glass-chat-width)]' : 'right-0'}`}
          >
            <div
              className="relative w-full max-w-[640px] max-h-[85vh] overflow-y-auto rounded-xl bg-[#0c2127] px-6 py-8 sm:px-10 sm:py-11 shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <button
                type="button"
                onClick={() => {
                  // eslint-disable-next-line @typescript-eslint/no-explicit-any
                  (window as any).adobeDataLayer?.push({
                    event: 'link click',
                    content: {
                      eventAction: 'Contact',
                      eventCategory: 'Contact Modal',
                      eventDestination: '',
                      eventLabel: 'Close contact',
                    },
                  });
                  closeContactModal();
                }}
                aria-label="Close"
                className="absolute right-[18px] top-3 flex items-center justify-center text-white transition-colors hover:text-[#bd4257]"
              >
                <X className="h-7 w-7" strokeWidth={1.5} />
              </button>
              <MarketoContactForm
                context={context ?? undefined}
                onSuccess={() => {
                  closeContactModal();
                  setThankYouOpen(true);
                }}
              />
            </div>
          </div>
        </div>,
        document.body
      )}
      <ThankYouModal open={thankYouOpen} onClose={() => setThankYouOpen(false)} />
    </>
  );
}
