'use client';

import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { assetPath } from '@/lib/utils';
import { useVoiceSessionStore } from '@/lib/stores/voice-session-store';
import { MarketoContactForm } from '@/components/ui/MarketoContactForm';
import { ThankYouModal } from '@/components/ui/ThankYouModal';
import { getQueryContext } from '@/lib/urlContext';

const FOOTER_LINKS = [
  'Privacy Policy',
  'Modern slavery statement',
  'Code of conduct',
  'Integrity helpline',
  'Speakup Policy',
  'Sustainable procurement policy',
];

function AIWorksLogo() {

  return (
    <img
      src={assetPath('/images/logos/aiworks.png')}
      alt="AI/works — Agentic Development Platform"
      className="h-11 sm:h-10 w-auto object-contain"
    />
  );
}

function AgentWorksLogo() {
  return (
    <img
      src={assetPath('/images/logos/agentworks.png')}
      alt="Agent/works"
      className="h-11 sm:h-10 w-auto object-contain"
    />
  );
}

interface PageFooterProps {
  /**
   * - "full" (default): logo + disclaimer + legal links + copyright row.
   * - "minimal": logo + disclaimer only (used in the connected/video state
   *   where the full legal strip would crowd the layout).
   */
  variant?: 'full' | 'minimal';
  /**
   * - "default" (default): pt-4, used on WelcomeLanding's own page footer.
   * - "large": pt-[120px] — the fixed gap design specified between a scene
   *   layout's content (SceneManager) and the footer. Deliberately a prop
   *   rather than the default so WelcomeLanding's spacing is untouched.
   */
  topGap?: 'default' | 'large';
}

/**
 * PageFooter — the single, shared site footer.
 *
 * Left padding is aligned to `lg:pl-[50px]` so the logo/disclaimer line up with
 * the rest of the page content (SceneManager's main + WelcomeLanding's content).
 */
export function PageFooter({ variant = 'full', topGap = 'default' }: PageFooterProps) {
  const sessionStartTime = useVoiceSessionStore((s) => s.sessionStartTime);
  const isChatPanelOpen = useVoiceSessionStore((s) => s.isChatPanelOpen);
  const worksTeamLabel = getQueryContext() === 'aiworks' ? 'AI/works' : 'Agent/works';
  const [ctaVisible, setCtaVisible] = useState(false);
  const [contactOpen, setContactOpen] = useState(false);
  const [thankYouOpen, setThankYouOpen] = useState(false);

  useEffect(() => {
    if (!sessionStartTime) {
      setCtaVisible(false);
      return;
    }
    const delay = sessionStartTime + 2 * 60 * 1000 - Date.now();
    if (delay <= 0) {
      setCtaVisible(true);
      return;
    }
    const timer = setTimeout(() => setCtaVisible(true), delay);
    return () => clearTimeout(timer);
  }, [sessionStartTime]);

  useEffect(() => {
    if (contactOpen) document.body.style.overflow = 'hidden';
    else document.body.style.overflow = '';
    return () => { document.body.style.overflow = ''; };
  }, [contactOpen]);

  return (
    <footer className={`relative z-10 px-[var(--grid-margin)] pb-4 md:pb-6 ${topGap === 'large' ? 'pt-[120px]' : 'pt-4'} flex flex-col gap-4 md:gap-5 shrink-0`}>
      <div className="flex items-center gap-8">
        <AIWorksLogo />
        <AgentWorksLogo />
      </div>
      {ctaVisible && (
        <div
          className="flex flex-col gap-6 items-start md:flex-row md:items-center md:justify-between w-full"
          style={{ maxWidth: 'min(calc((100% + var(--grid-gutter)) / var(--grid-columns) * 8 - var(--grid-gutter)), 100%)' }}
        >
          <p className="font-body text-base font-normal leading-6 text-white">
            Take this further with the {worksTeamLabel}&#8482; team.
          </p>
          <button
            onClick={() => {
              // eslint-disable-next-line @typescript-eslint/no-explicit-any
              (window as any).adobeDataLayer?.push({
                event: 'link click',
                content: {
                  eventAction: 'Footer CTA',
                  eventCategory: 'Footer',
                  eventDestination: '',
                  eventLabel: 'Contact',
                },
              });
              setContactOpen(true);
            }}
            className="shrink-0 inline-flex items-center justify-center px-8 h-[34px] font-body text-base font-bold text-white tracking-[0.011em]"
            style={{ background: '#bd4257' }}
          >
            Contact
          </button>
        </div>
      )}
      <p
        className="font-body text-[10px] sm:text-sm font-normal leading-4 text-slate-50"
        style={{ maxWidth: 'min(calc((100% + var(--grid-gutter)) / var(--grid-columns) * 8 - var(--grid-gutter)), 100%)' }}
      >
        You&rsquo;re chatting with an AI-powered avatar from Thoughtworks.
        It&rsquo;s an evolving beta, built on the current version of our
        AI/works&#8482; and Agent/works&#8482; knowledge base. AI can get things wrong, so please
        check anything important before acting on it. Give it a try and tell
        us when we miss it.
      </p>
      <p
        className="font-body text-[10px] sm:text-sm font-normal leading-4 text-slate-50"
        style={{ maxWidth: 'min(calc((100% + var(--grid-gutter)) / var(--grid-columns) * 8 - var(--grid-gutter)), 100%)' }}
      >
        Our assistant helps you find content about AI/works&#8482; and Agent/works&#8482;. By asking a
        question, you acknowledge that we will process your data in accordance
        with our{' '}
        <a
            href="https://www.thoughtworks.com/about-us/privacy-policy"
            target="_blank"
            rel="noopener noreferrer"
            className="underline"
            onClick={() => {
              // eslint-disable-next-line @typescript-eslint/no-explicit-any
              (window as any).adobeDataLayer?.push({
                event: 'link click',
                content: {
                  eventAction: 'Footer',
                  eventCategory: 'Footer',
                  eventDestination: 'https://www.thoughtworks.com/about-us/privacy-policy',
                  eventLabel: 'Privacy Policy',
                },
              });
            }}
          >Privacy Policy</a>, and consent to
        de-identified tracking of your conversation to help us improve the
        experience. Please close this page if you don&apos;t agree to these
        conditions. While we strive for accuracy, AI responses may be
        inaccurate.
      </p>

      {variant === 'full' && (
        <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-start gap-3 sm:gap-4">
          <div className="flex items-start gap-2.5">

            <span className="font-body text-[10px] sm:text-sm font-normal leading-4 text-white">
              Powered by Mobeus
            </span>
            <span className="font-body text-[10px] sm:text-sm font-normal leading-4 text-white">
              |
            </span>
            <span className="font-body text-[10px] sm:text-sm font-normal leading-4 text-white">
              &copy; 2026 Thoughtworks, Inc.
            </span>
          </div>
        </div>
      )}
      {contactOpen && createPortal(
        <div
          className="fixed inset-0 z-[9999] bg-black/60 backdrop-blur-sm"
          onClick={() => setContactOpen(false)}
          role="dialog"
          aria-modal="true"
        >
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
                    eventAction: 'Footer CTA',
                    eventCategory: 'Footer',
                    eventDestination: '',
                    eventLabel: 'Close contact',
                  },
                });
                setContactOpen(false);
              }}
              aria-label="Close"
              className="absolute right-[18px] top-3 flex items-center justify-center text-white transition-colors hover:text-[#bd4257]"
            >
              <X className="h-7 w-7" strokeWidth={1.5} />
            </button>
            <MarketoContactForm onSuccess={() => { setContactOpen(false); setThankYouOpen(true); }} />
          </div>
          </div>
        </div>,
        document.body
      )}
      <ThankYouModal open={thankYouOpen} onClose={() => setThankYouOpen(false)} />
    </footer>
  );
}
