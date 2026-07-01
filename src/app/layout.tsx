import type { Metadata } from 'next';
import Script from 'next/script';
import './globals.css';
import { VoiceSessionProvider } from '@/components/voice/VoiceSessionProvider';
import { BackgroundLayer } from '@/components/voice/BackgroundLayer';
import { SceneLayout } from '@/components/voice/SceneLayout';
import { ControlBar } from '@/components/voice/ControlBar';
import { ChatPanel } from '@/components/voice/ChatPanel';
import { SessionTimeoutModal } from '@/components/voice/SessionTimeoutModal';
import { PlatformSidebar } from '@/components/voice/PlatformSidebar';

const agentName = 'Catherine';

// OneTrust CMP domain-script UUID. All banner content, cookie categories, and
// geolocation rules are managed in the OneTrust admin console keyed to this UUID —
// not in this codebase. Test vs. production environments use different IDs, so this
// is configurable via env (falls back to the known site UUID).
const oneTrustDomainScript =
  process.env.NEXT_PUBLIC_ONETRUST_DOMAIN_SCRIPT ??
  '0672e960-ebfc-4d35-9282-95d501a3a4c1';


export const metadata: Metadata = {
  title: agentName,
  description: `Talk to ${agentName} - powered by Mobeus`,
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <head>
        {/*
          OneTrust cookie consent banner (CMP).
          Loaded as early as possible (beforeInteractive) so OneTrust can govern
          and block any downstream analytics/marketing scripts until the user
          consents. The banner UI, cookie categories, "Accept/Reject/Manage"
          buttons, and geolocation rules are all rendered/controlled by OneTrust —
          there is intentionally no custom banner component. Config lives in the
          OneTrust admin console, keyed to the data-domain-script UUID below.
        */}
        <Script
          src="https://cdn.cookielaw.org/scripttemplates/otSDKStub.js"
          strategy="beforeInteractive"
          crossOrigin="anonymous"
          data-document-language="true"
          type="text/javascript"
          charSet="UTF-8"
          data-domain-script={oneTrustDomainScript}

        />
        {/*
          OneTrust invokes OptanonWrapper() after the banner loads and whenever
          consent changes. Use it to gate analytics/marketing based on the user's
          active consent groups (window.OnetrustActiveGroups) or
          OneTrust.OnConsentChanged(...).
        */}
        <Script id="onetrust-optanon-wrapper" strategy="beforeInteractive">
          {`function OptanonWrapper() {}`}
        </Script>

        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Bitter:ital,wght@0,400;0,500;0,600;0,700;1,400;1,500&family=Inter:wght@300;400;500;600;700&family=Outfit:wght@300;400;500;600;700&family=Instrument+Sans:ital,wght@0,400;0,500;0,600;0,700;1,400&family=JetBrains+Mono:wght@400;500;600&display=swap"
          rel="stylesheet"
        />
      </head>

      <body className="antialiased">
        <VoiceSessionProvider>
          <BackgroundLayer />
          <div id="scene-root" className="relative z-[2] h-dvh">
            <SceneLayout>{children}</SceneLayout>
          </div>
          <ControlBar />
          <PlatformSidebar />
          <ChatPanel />
          <SessionTimeoutModal />
        </VoiceSessionProvider>
      </body>
    </html>
  );
}
