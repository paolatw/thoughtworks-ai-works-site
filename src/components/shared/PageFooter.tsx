'use client';

import { useEffect, useState } from 'react';
import { assetPath } from '@/lib/utils';
import { useVoiceSessionStore } from '@/lib/stores/voice-session-store';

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
      className="w-28 h-11 sm:w-24 sm:h-10 object-contain"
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
}

/**
 * PageFooter — the single, shared site footer.
 *
 * Left padding is aligned to `lg:pl-[50px]` so the logo/disclaimer line up with
 * the rest of the page content (SceneManager's main + WelcomeLanding's content).
 */
export function PageFooter({ variant = 'full' }: PageFooterProps) {
  const sessionStartTime = useVoiceSessionStore((s) => s.sessionStartTime);
  const [ctaVisible, setCtaVisible] = useState(false);

  useEffect(() => {
    if (!sessionStartTime) {
      setCtaVisible(false);
      return;
    }
    const delay = sessionStartTime + Math.PI * 10 * 1000 - Date.now();
    if (delay <= 0) {
      setCtaVisible(true);
      return;
    }
    const timer = setTimeout(() => setCtaVisible(true), delay);
    return () => clearTimeout(timer);
  }, [sessionStartTime]);

  return (
    <footer className="relative z-10 px-[var(--grid-margin)] pb-4 md:pb-6 pt-4 flex flex-col gap-4 md:gap-5 shrink-0">
      <AIWorksLogo />
      {ctaVisible && <div className="flex items-center justify-between w-full" style={{ maxWidth: 'min(calc((100% + var(--grid-gutter)) / var(--grid-columns) * 8 - var(--grid-gutter)), 100%)' }}>
        <p className="font-body text-xl font-normal leading-[1.625] text-white">
          Take this further with the AI/works&#8482; team.
        </p>
        <a
          href="mailto:aiworks@thoughtworks.com"
          className="shrink-0 inline-flex items-center justify-center px-8 h-[34px] font-body text-base font-bold text-white tracking-[0.011em] text-center"
          style={{ background: '#bd4257' }}
        >
          Contact
        </a>
      </div>}
      <p
        className="font-body text-[10px] sm:text-xs font-normal leading-4 text-slate-50"
        style={{ maxWidth: 'min(calc((100% + var(--grid-gutter)) / var(--grid-columns) * 8 - var(--grid-gutter)), 100%)' }}
      >
        Our assistant helps you find content about AI/works. By asking a
        question, you acknowledge that we will process your data in accordance
        with our{' '}
        <span className="underline">Privacy Policy</span>, and consent to
        de-identified tracking of your conversation to help us improve the
        experience. Please close this page if you don&apos;t agree to these
        conditions. While we strive for accuracy, AI responses may be
        inaccurate.
      </p>

      {variant === 'full' && (
        <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-start gap-3 sm:gap-4">
          <div className="flex items-start gap-2.5">

            <span className="font-body text-[10px] sm:text-xs font-normal leading-4 text-white">
              Powered by Mobeus
            </span>
            <span className="font-body text-[10px] sm:text-xs font-normal leading-4 text-white">
              |
            </span>
            <span className="font-body text-[10px] sm:text-xs font-normal leading-4 text-white">
              &copy; 2025 Thoughtworks, Inc.
            </span>
          </div>
        </div>
      )}
    </footer>
  );
}
