import type { Metadata } from 'next';
import Script from 'next/script';
import './globals.css';
import { VoiceSessionProvider } from '@/components/voice/VoiceSessionProvider';
import { BackgroundLayer } from '@/components/voice/BackgroundLayer';
import { SceneLayout } from '@/components/voice/SceneLayout';
import { ControlBar } from '@/components/voice/ControlBar';
import { ChatPanel } from '@/components/voice/ChatPanel';
import { SessionTimeoutModal } from '@/components/voice/SessionTimeoutModal';

const agentName = 'Catherine';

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
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Bitter:ital,wght@0,400;0,500;0,600;0,700;1,400;1,500&family=Inter:wght@300;400;500;600;700&family=Outfit:wght@300;400;500;600;700&family=Instrument+Sans:ital,wght@0,400;0,500;0,600;0,700;1,400&family=JetBrains+Mono:wght@400;500;600&display=swap"
          rel="stylesheet"
        />
        {/* Mobeus embed — loads the conversational AI widget */}
        <Script
          src="https://app.mobeus.ai/embed.js"
          data-api-key="vk_live_76d5bbe68c0d0930247708d9bc44c0ef64c269f8945b0bd7"
          strategy="afterInteractive"
        />
      </head>
      <body className="antialiased">
        <VoiceSessionProvider>
          <BackgroundLayer />
          <div id="scene-root" className="relative z-[2] h-dvh">
            <SceneLayout>{children}</SceneLayout>
          </div>
          <ControlBar />
          <ChatPanel />
          <SessionTimeoutModal />
        </VoiceSessionProvider>
      </body>
    </html>
  );
}
