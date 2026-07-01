'use client';

// OneTrust attaches its API to window once the CMP script loads. Reopening the
// preference center is done via OneTrust.ToggleInfoDisplay() — this is how the
// "Cookie Settings" footer link works.
declare global {
  interface Window {
    OneTrust?: {
      ToggleInfoDisplay: () => void;
    };
  }
}

const FOOTER_LINKS = [
  'Privacy Policy',
  'Modern slavery statement',
  'Code of conduct',
  'Integrity helpline',
  'Speakup Policy',
  'Sustainable procurement policy',
];

function openCookieSettings() {
  window.OneTrust?.ToggleInfoDisplay();
}

function AIWorksLogo() {
  return (
    <img
      src="/aiworks_logo.png"
      alt="AI/works — Agentic Development Platform"
      className="w-20 h-8 sm:w-24 sm:h-10 object-contain"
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
  return (
    <footer className="relative z-10 px-4 sm:px-6 md:px-10 lg:pl-[50px] lg:pr-[60px] pb-4 md:pb-6 pt-4 flex flex-col gap-4 md:gap-5 shrink-0">
      <AIWorksLogo />
      <p className="font-body text-[10px] sm:text-xs font-normal leading-4 text-slate-50 max-w-[628px]">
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
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 lg:w-[836px]">
            {/* Reopens the OneTrust preference center */}
            <button
              type="button"
              onClick={openCookieSettings}
              className="font-body text-[10px] sm:text-xs font-normal leading-4 text-white underline hover:opacity-80 cursor-pointer"
            >
              Cookie Settings
            </button>
          </div>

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
