'use client';

import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { MarketoContactForm } from './MarketoContactForm';
import { useVoiceSessionStore } from '@/lib/stores/voice-session-store';
import { getQueryContext } from '@/lib/urlContext';

// Which product's site the "Back to..." button sends the visitor to — read
// from the URL's ?context= param (not the store's sticky activeContext) so it
// stays fixed to the visitor's entry point even after in-session scene
// changes. Defaults to Agent/works when no context was requested, matching
// the site-wide default (PlatformSidebar, WelcomeLanding, fallback scenes).
const BACK_TO_WORKS = {
  aiworks: { label: 'Back to AI/works™', href: 'https://www.thoughtworks.com/ai/works', team: 'AI/works™' },
  agentworks: { label: 'Back to Agent/works™', href: 'https://www.thoughtworks.com/what-we-do/enterprise-ai/agent/works', team: 'Agent/works™' },
} as const;

interface BeforeYouGoModalProps {
  open: boolean;
  /** Dismiss the modal and stay in the experience (backdrop / Escape). */
  onClose: () => void;
  /** Leave and go back to where the visitor came from — receives the resolved destination URL. */
  onLeave: (href: string) => void;
  /** Called after the Marketo form is successfully submitted. */
  onFormSuccess?: () => void;
}

export function BeforeYouGoModal({ open, onClose, onLeave, onFormSuccess }: BeforeYouGoModalProps) {
  const [mounted, setMounted] = useState(false);
  const [showContactForm, setShowContactForm] = useState(false);
  const isChatPanelOpen = useVoiceSessionStore((s) => s.isChatPanelOpen);
  const { label: backToWorksLabel, href: backToWorksHref, team: worksTeamLabel } = BACK_TO_WORKS[getQueryContext()];

  useEffect(() => setMounted(true), []);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  useEffect(() => {
    if (open) document.body.style.overflow = 'hidden';
    else document.body.style.overflow = '';
    return () => { document.body.style.overflow = ''; };
  }, [open]);

  // Always start on the prompt view when the modal is (re)opened.
  useEffect(() => {
    if (!open) setShowContactForm(false);
  }, [open]);

  if (!mounted || !open) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[9999] bg-black/60 backdrop-blur-sm"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="before-you-go-title"
    >
      {/* Centering area: confined to the non-chat portion so the form box never overlaps the chat panel */}
      <div
        data-testid="modal-content-area"
        className={`absolute inset-y-0 left-0 flex items-center justify-center p-4 ${isChatPanelOpen ? 'right-[var(--glass-chat-width)]' : 'right-0'}`}
      >
      <div
        className={`relative w-full px-6 py-8 sm:px-10 sm:py-11 shadow-2xl ${
          showContactForm
            ? 'max-w-[640px] max-h-[85vh] overflow-y-auto bg-[#0c2127]'
            : 'max-w-[564px] bg-white'
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={() => {
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            (window as any).adobeDataLayer?.push({
              event: 'link click',
              content: {
                eventAction: 'Before you go',
                eventCategory: 'Exit Modal',
                eventDestination: '',
                eventLabel: 'Close',
              },
            });
            onClose();
          }}
          aria-label="Close"
          className={`absolute right-[18px] top-3 flex items-center justify-center transition-colors hover:text-[#bd4257] ${
            showContactForm ? 'text-white' : 'text-black'
          }`}
        >
          <X className="h-7 w-7" strokeWidth={1.5} />
        </button>

        {showContactForm ? (
          <MarketoContactForm onSuccess={onFormSuccess} />
        ) : (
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
                {' '}{worksTeamLabel} team.
              </p>
            </div>

            <div className="flex w-full flex-col items-stretch gap-3 sm:flex-row sm:items-center sm:w-auto sm:gap-[21px]">
              <button
                onClick={() => {
                  // eslint-disable-next-line @typescript-eslint/no-explicit-any
                  (window as any).adobeDataLayer?.push({
                    event: 'link click',
                    content: {
                      eventAction: 'Before you go',
                      eventCategory: 'Exit Modal',
                      eventDestination: backToWorksHref,
                      eventLabel: backToWorksLabel,
                    },
                  });
                  onLeave(backToWorksHref);
                }}
                className="flex h-[34px] items-center justify-center border border-[#bd4257] px-8 py-[13px] font-body text-[16px] font-bold leading-none tracking-[0.176px] text-black whitespace-nowrap transition-colors hover:bg-[#bd4257]/10"
              >
                {backToWorksLabel}
              </button>
              <button
                onClick={() => {
                  // eslint-disable-next-line @typescript-eslint/no-explicit-any
                  (window as any).adobeDataLayer?.push({
                    event: 'link click',
                    content: {
                      eventAction: 'Before you go',
                      eventCategory: 'Exit Modal',
                      eventDestination: '',
                      eventLabel: 'Contact',
                    },
                  });
                  setShowContactForm(true);
                }}
                className="flex h-[34px] items-center justify-center bg-[#bd4257] px-8 py-[13px] font-body text-[16px] font-bold leading-none tracking-[0.176px] text-white whitespace-nowrap transition-colors hover:bg-[#bd4257]/90"
              >
                Contact
              </button>
            </div>
          </div>
        )}
      </div>
      </div>
    </div>,
    document.body
  );
}
