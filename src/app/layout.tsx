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
import { GridOverlay } from '@/components/dev/GridOverlay';

export const metadata: Metadata = {
  title: {
    default: 'Welcome to AI/works',
    template: '%s | AI/works',
  },
  description:
    "Meet Catherine, your AI guide to ThoughtWorks AI/works — explore capabilities, ask questions, and see what's possible.",
  keywords: ['AI', 'ThoughtWorks', 'AI/works', 'Catherine', 'conversational AI'],
  authors: [{ name: 'ThoughtWorks' }],
  openGraph: {
    title: 'Welcome to AI/works',
    description: 'Meet Catherine, your AI guide to ThoughtWorks AI/works.',
    siteName: 'AI/works',
    locale: 'en_US',
    type: 'website',
  },
  robots: {
    index: false,
    follow: false,
  },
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
          data-domain-script="0672e960-ebfc-4d35-9282-95d501a3a4c1"
        />

        {/* Initialize adobeDataLayer before the Adobe Analytics script loads so
            any events pushed during React hydration are queued and picked up
            once the script initializes. */}
        <script dangerouslySetInnerHTML={{ __html: 'window.adobeDataLayer = window.adobeDataLayer || [];' }} />

        <Script
          src="//assets.adobedtm.com/84cc8abb68ee/66379ea41ec7/launch-05a268c45e15.min.js"
          strategy="afterInteractive"
        />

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
          {process.env.NODE_ENV === 'development' && <GridOverlay />}
        </VoiceSessionProvider>
      </body>
    </html>
  );
}
