import type { Metadata } from 'next';
import Script from 'next/script';
import './globals.css';
import { VoiceSessionProvider } from '@/components/voice/VoiceSessionProvider';
import { BackgroundLayer } from '@/components/voice/BackgroundLayer';
import { SceneLayout } from '@/components/voice/SceneLayout';
import { ControlBar } from '@/components/voice/ControlBar';
import { ChatPanel } from '@/components/voice/ChatPanel';
import { SessionTimeoutModal } from '@/components/voice/SessionTimeoutModal';
import { SessionExpiryBanner } from '@/components/voice/SessionExpiryBanner';
import { InactivityBanner } from '@/components/voice/InactivityBanner';
import { ServiceUnavailableModal } from '@/components/voice/ServiceUnavailableModal';
import { ContactModal } from '@/components/ui/ContactModal';
import { PlatformSidebar } from '@/components/voice/PlatformSidebar';
import { GridOverlay } from '@/components/dev/GridOverlay';
import { MetadataSync } from '@/components/shared/MetadataSync';

export const metadata: Metadata = {
  title: {
    default: 'Ask Catherine: Your Agent/works™ AI Guide | Thoughtworks',
    template: '%s | Agent/works',
  },
  description:
    "Meet Catherine, your AI guide to Thoughtworks Agent/works — explore capabilities, ask questions, and see what's possible.",
  keywords: ['AI', 'ThoughtWorks', 'Agent/works', 'AI/works', 'Catherine', 'conversational AI'],
  authors: [{ name: 'ThoughtWorks' }],
  openGraph: {
    title: 'Welcome to Agent/works',
    description: 'Meet Catherine, your AI guide to Thoughtworks Agent/works.',
    siteName: 'Agent/works',
    locale: 'en_US',
    type: 'website',
  },
  robots: {
    index: false,
    follow: false,
  },
  other: {
    tw_country_locale: 'en-global',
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

        {/* Initialize adobeDataLayer before the Adobe Analytics script loads so
            any events pushed during React hydration are queued and picked up
            once the script initializes. */}
        <script dangerouslySetInnerHTML={{ __html: 'window.adobeDataLayer = window.adobeDataLayer || [];' }} />

        {/* Adobe Launch: the production library only on the prod host, the
            development library everywhere else (preprod, localhost, previews),
            so unknown hosts can never write to prod reports. Hostname is
            detected at runtime (no build-time env vars on Mobeus builds). */}
        <Script
          id="adobe-launch-loader"
          strategy="afterInteractive"
          dangerouslySetInnerHTML={{ __html: `(function(){
  var h = window.location.hostname;
  var isProd = (h === '4uffedvx.sites.mobeus.ai' || h === 'www.thoughtworks.com');
  var s = document.createElement('script');
  s.src = isProd
    ? 'https://assets.adobedtm.com/84cc8abb68ee/66379ea41ec7/launch-05a268c45e15.min.js'
    : 'https://assets.adobedtm.com/84cc8abb68ee/66379ea41ec7/launch-ec0b0a4e4971-development.min.js';
  s.async = true;
  document.head.appendChild(s);
})();` }}
        />

        <link rel="preconnect" href="https://fonts.googleapis.com" />

        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Bitter:ital,wght@0,400;0,500;0,600;0,700;1,400;1,500&family=Inter:wght@300;400;500;600;700&family=Outfit:wght@300;400;500;600;700&family=Instrument+Sans:ital,wght@0,400;0,500;0,600;0,700;1,400&family=JetBrains+Mono:wght@400;500;600&display=swap"
          rel="stylesheet"
        />
      </head>

      <body className="antialiased">
        <MetadataSync />
        <VoiceSessionProvider>
          <BackgroundLayer />
          <div id="scene-root" className="relative z-[2] h-dvh min-h-[600px]">
            <SceneLayout>{children}</SceneLayout>
          </div>
          <ControlBar />
          <PlatformSidebar />
          <ChatPanel />
          <SessionTimeoutModal />
          <SessionExpiryBanner />
          <InactivityBanner />
          <ServiceUnavailableModal />
          <ContactModal />
          {process.env.NODE_ENV === 'development' && <GridOverlay />}
        </VoiceSessionProvider>
        {/*
          OneTrust cookie consent banner (CMP).
          The UUID for data-domain-script differs between preprod and prod (OneTrust
          uses a -test suffix for staging). We can't use build-time env vars because
          Mobeus builds the static export directly from the repo without accepting
          custom build args, so we detect the hostname at runtime instead.
          strategy="afterInteractive" runs the IIFE post-hydration, preventing the
          synchronous document.head.appendChild call from inserting the OneTrust
          script between React-managed <head> elements during HTML parsing — which
          would cause a hydration mismatch on the adobeDataLayer script.
        */}
        <Script
          id="onetrust-loader"
          strategy="afterInteractive"
          dangerouslySetInnerHTML={{ __html: `(function(){
  var h = window.location.hostname;
  var uuid = (h === '8us57fgq.sites.mobeus.ai' || h === 'cdnstage.thoughtworks.com' || h === 'localhost')
    ? '0672e960-ebfc-4d35-9282-95d501a3a4c1-test'
    : '0672e960-ebfc-4d35-9282-95d501a3a4c1';
  var s = document.createElement('script');
  s.src = 'https://cdn.cookielaw.org/scripttemplates/otSDKStub.js';
  s.setAttribute('data-domain-script', uuid);
  s.setAttribute('data-document-language', 'true');
  s.setAttribute('type', 'text/javascript');
  s.setAttribute('charset', 'UTF-8');
  s.setAttribute('crossorigin', 'anonymous');
  document.head.appendChild(s);
})();` }}
        />
      </body>
    </html>
  );
}
