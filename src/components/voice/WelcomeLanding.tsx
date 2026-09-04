'use client';

import React, { useState, useCallback, useEffect, useRef } from 'react';
import { motion } from 'motion/react';
import { useVoiceSessionStore } from '@/lib/stores/voice-session-store';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { RiMicAiLine } from '@remixicon/react';
import { BackNav } from './BackNav';
import { PageFooter } from '@/components/shared/PageFooter';
import { assetPath } from '@/lib/utils';
import type { AvatarContext } from '@/types';

const agentName = 'Catherine';

interface LandingContent {
  heroHeading: React.ReactNode;
  heroSubtitle: string;
  connectedHeading: string;
  cards: { question: string; actionPhrase: string }[];
}

const CONTENT_BY_CONTEXT: Record<AvatarContext, LandingContent> = {
  aiworks: {
    heroHeading: (
      <>
        Hello, I&rsquo;m {agentName},
        <br />
        your AI guide to AI/works&trade;
      </>
    ),
    heroSubtitle:
      'Ask me anything about the Thoughtworks Agentic Development Platform, its capabilities, its architecture, and how it fits your organization.',
    connectedHeading: 'Ask me anything about AI/works™',
    cards: [
      {
        question: 'How does AI/works™ work?',
        actionPhrase: 'Show me how it works',
      },
      {
        question: 'What is your delivery approach?',
        actionPhrase: 'Show me the delivery approach',
      },
      {
        question: 'What makes AI/works™ different?',
        actionPhrase: 'Show me the differentiators of AI/works™',
      },
      {
        question: 'Can AI/works™ work with our existing systems?',
        actionPhrase: 'Show me the integration capabilities',
      },
      {
        question: 'How does AI/works™ keep systems up to date?',
        actionPhrase: 'Show me the update process',
      },
      {
        question: 'How quickly can we get to production?',
        actionPhrase: 'Show me the time to production',
      },
    ],
  },
  agentworks: {
    heroHeading: (
      <>
        Hello, I&rsquo;m {agentName},
        <br />
        your guide to Agent/works
      </>
    ),
    heroSubtitle:
      "Ask me anything about Agent/works — Thoughtworks' platform for running AI agents under enterprise governance, enforcing what each agent is allowed to do, every time it acts.",
    connectedHeading: 'Ask me anything about Agent/works',
    cards: [
      {
        question: 'What is Agent/works?',
        actionPhrase: 'Show me what Agent/works is',
      },
      {
        question: 'How does policy enforcement work?',
        actionPhrase: 'Show me how policy enforcement works',
      },
      {
        question: 'How is agent authority kept in check?',
        actionPhrase: 'Show me how agent authority is governed',
      },
      {
        question: 'How does it make agent activity auditable?',
        actionPhrase: 'Show me the observability and audit capabilities',
      },
      {
        question: 'How does it compare to cloud-provider agent platforms?',
        actionPhrase: 'Show me how Agent/works compares to cloud-provider agent platforms',
      },
      {
        question: 'How does Agent/works work with AI/works?',
        actionPhrase: 'Show me how Agent/works works with AI/works',
      },
    ],
  },
};

export function WelcomeLanding() {
  const connect = useVoiceSessionStore((s) => s.connect);
  const sessionState = useVoiceSessionStore((s) => s.sessionState);
  const avatarVideoTrack = useVoiceSessionStore((s) => s.avatarVideoTrack);
  const sendTextMessage = useVoiceSessionStore((s) => s.sendTextMessage);
  const stopAvatarSpeech = useVoiceSessionStore((s) => s.stopAvatarSpeech);
  const sceneActive = useVoiceSessionStore((s) => s.sceneActive);
  const currentScene = useVoiceSessionStore((s) => s.currentScene);
  const isPlatformSidebarOpen = useVoiceSessionStore((s) => s.isPlatformSidebarOpen);
  const setPlatformSidebarOpen = useVoiceSessionStore((s) => s.setPlatformSidebarOpen);
  const storeContext = useVoiceSessionStore((s) => s.activeContext) ?? 'agentworks';
  // The static export always ships 'agentworks' HTML (there's no server request to read the
  // ?context= param from) — mirror the `wideDesktop` pattern below and only switch to the
  // real, URL-derived context after mount, once React is past hydration reconciliation.
  const [hasMounted, setHasMounted] = useState(false);
  useEffect(() => {
    setHasMounted(true);
  }, []);
  const activeContext = hasMounted ? storeContext : 'agentworks';
  const content = CONTENT_BY_CONTEXT[activeContext];
  const isConnecting = sessionState === 'connecting';
  const isConnected = sessionState === 'connected';
  const hasVideo = isConnected && !!avatarVideoTrack;
  const hasScene = sceneActive || !!currentScene;

  const [page, setPage] = useState(0);
  const [wideDesktop, setWideDesktop] = useState(false);
  // Adaptive step cadence, matching the rhythm of thoughtworks.com/ai/works's
  // card-carousel-with-animation__track: rapid successive clicks snap fast,
  // a single/deliberate click glides in slower.
  const lastNavAtRef = useRef(0);
  const stepDurationRef = useRef(0.6);

  useEffect(() => {
    const mql = window.matchMedia('(min-width: 1200px)');
    setWideDesktop(mql.matches);
    const handler = (e: MediaQueryListEvent) => setWideDesktop(e.matches);
    mql.addEventListener('change', handler);
    return () => mql.removeEventListener('change', handler);
  }, []);

  const connectedCards = content.cards;

  const visibleCount = wideDesktop ? 3 : 2;
  // Always advance 1 card at a time — every breakpoint uses a peek carousel
  // so the partially-visible card slides into the full position on each tap.
  const maxPage = Math.max(0, connectedCards.length - visibleCount);
  const startIdx = page;
  const visibleCards = connectedCards.slice(startIdx, startIdx + visibleCount);

  useEffect(() => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (window as any).adobeDataLayer?.push({
      event: "page view",
      page: {
        pageInfo: {
          pageName: 'en-global|ai|works|assistant',
          country: 'global',
          language: 'en',
          server: 'www.thoughtworks.com',
          url: 'https://www.thoughtworks.com/ai/works/assistant',
        },
        category: {
          pageTemplateType: 'AI expert page',
          serviceLine: '',
          subServiceLine: '',
          sitesection1: 'ai',
          sitesection2: 'works',
          sitesection3: 'assistant',
        },
      },
    });
  }, []);

  // Keep the current page in range when visibleCount changes (sidebar toggled).
  useEffect(() => {
    setPage((p) => Math.min(p, maxPage));
  }, [maxPage]);

  const stepCadence = useCallback(() => {
    const now = Date.now();
    const elapsed = now - lastNavAtRef.current;
    lastNavAtRef.current = now;
    stepDurationRef.current = elapsed < 500 ? 0.4 : elapsed < 1200 ? 1 : 2;
  }, []);

  const scrollPrev = useCallback(() => {
    stepCadence();
    setPage((p) => (p > 0 ? p - 1 : maxPage));
  }, [maxPage, stepCadence]);

  const scrollNext = useCallback(() => {
    stepCadence();
    setPage((p) => (p < maxPage ? p + 1 : 0));
  }, [maxPage, stepCadence]);

  // When a scene is active, hide completely
  if (hasScene) return null;

  // Connected with video: show "Ask me anything" layout
  if (hasVideo) {
    return (
      <div className="h-dvh min-h-[600px] relative flex flex-col overflow-hidden">
        {/* Spacer for fixed header */}
        <div className="h-16 md:h-20 shrink-0" />

        {/* Back link — always in the same position beneath the header */}
        <BackNav className="relative z-[80] px-[var(--grid-margin)] pt-3 shrink-0" />

        {/* Scrollable column: content row + footer scroll together while header/BackNav stay pinned */}
        <div className="flex-1 flex flex-col min-h-0 overflow-y-auto">
        <div className="flex-1 flex relative">
          {/* The "Explore the platform" sidebar is rendered persistently at the
              layout level (PlatformSidebar) so it stays available across scenes. */}

          {/* Content wrapper — consistent 50px left padding (matches SceneManager scene content).
              When the "Explore the platform" sidebar is open, shift the content right so the
              two don't overlap (sidebar is 220px wide + gap). */}
          <div
            className={`relative z-10 flex-1 min-w-0 px-[var(--grid-margin)] flex flex-col transition-[padding] duration-500 ease-out ${
              isPlatformSidebarOpen ? 'lg:pl-[calc(317px+var(--grid-gutter))]' : ''
            }`}
          >
            {/* Mobile "Explore the platform" tab — matches SceneManager pattern */}
            {isConnected && !isPlatformSidebarOpen && (
              <button
                onClick={() => {
                  // eslint-disable-next-line @typescript-eslint/no-explicit-any
                  (window as any).adobeDataLayer?.push({
                    event: 'link click',
                    content: {
                      eventAction: 'Ask me anything about AI/works™',
                      eventCategory: 'Platform Sidebar',
                      eventDestination: '',
                      eventLabel: 'Explore the platform',
                    },
                  });
                  setPlatformSidebarOpen(true);
                }}
                className="lg:hidden flex items-center justify-between gap-[8px] bg-ocean rounded-br-[6px] px-[12px] h-[43px] w-[236px] shrink-0 hover:bg-[#003347] transition-colors relative z-10 mt-3"
              >
                <span className="font-body font-bold text-[18px] text-white tracking-[0.198px] whitespace-nowrap">
                  Explore the platform
                </span>
                <div className="rotate-90 shrink-0">
                  <svg width="8.4" height="14" viewBox="0 0 8.4 14" fill="none" xmlns="http://www.w3.org/2000/svg">
                    <path d="M5.35135 6.9945L0 1.55067L1.52432 0L8.4 6.9945L1.52432 14L0 12.4493L5.35135 7.0055V6.9945Z" fill="white" />
                  </svg>
                </div>
              </button>
            )}

          <main className="flex flex-col flex-1 lg:flex-none justify-start min-w-0 w-full lg:max-w-[1000px]">
              <h1 className="font-display text-[24px] sm:text-[28px] md:text-[34px] font-bold leading-[1.2] md:leading-[40.8px] text-white mt-6 sm:mt-8 lg:mt-[34px] w-full break-words [overflow-wrap:anywhere]"
                style={{ maxWidth: 'var(--text-mobile-cap)' }}>
                {content.connectedHeading}
              </h1>

              <p className="font-body text-[18px] lg:text-[20px] font-normal leading-[1.6] md:leading-[32.5px] text-white mt-3 sm:mt-4 lg:mt-[42px]">
                Or pick a question below to get started.
              </p>

              <div
                className="welcome-cards-row mt-auto lg:mt-[28px] w-full lg:max-w-[1000px] overflow-hidden"
                style={
                  isPlatformSidebarOpen
                    ? { maxWidth: 'calc(100vw - var(--glass-chat-width) - 317px - var(--grid-gutter))' }
                    : undefined
                }
              >
                <motion.div
                  key={page}
                  initial={{ x: 56, opacity: 0 }}
                  animate={{ x: 0, opacity: 1 }}
                  transition={{ duration: stepDurationRef.current, ease: [0.22, 1, 0.36, 1] }}
                  className="flex justify-start items-center gap-[var(--grid-gutter)]"
                >
                  {visibleCards.map((card, idx) => (
                    <button
                      key={`${page}-${idx}`}
                      onClick={() => {
                        // eslint-disable-next-line @typescript-eslint/no-explicit-any
                        (window as any).adobeDataLayer?.push({
                          event: 'link click',
                          content: {
                            eventAction: 'Ask me anything about AI/works™',
                            eventCategory: 'Question Cards',
                            eventDestination: '',
                            eventLabel: card.question,
                          },
                        });
                        stopAvatarSpeech();
                        sendTextMessage(card.actionPhrase);
                      }}
                      data-no-chat-close
                      className="welcome-card relative flex-none w-[var(--card-width)] lg:w-[312px] h-[86px] px-5 py-[31px] flex flex-col justify-center items-start bg-ocean hover-text-underline"
                      style={{ '--card-width': 'calc(3 * (100vw - 2 * var(--grid-margin) + var(--grid-gutter)) / var(--grid-columns) - var(--grid-gutter))' } as React.CSSProperties}
                    >
                      <div
                        className="absolute inset-0"
                      />
                      <span className="relative text-left text-white text-[20px] font-bold font-['Inter'] leading-6">
                        {card.question}
                      </span>
                    </button>
                  ))}

                </motion.div>


                {/* Navigation arrows */}
                {connectedCards.length > visibleCount && (
                  <div className="flex justify-end gap-4 mt-6">
                    <button
                      onClick={() => {
                        // eslint-disable-next-line @typescript-eslint/no-explicit-any
                        (window as any).adobeDataLayer?.push({
                          event: 'link click',
                          content: {
                            eventAction: 'Ask me anything about AI/works™',
                            eventCategory: 'Question Cards',
                            eventDestination: '',
                            eventLabel: 'Previous',
                          },
                        });
                        scrollPrev();
                      }}
                      className="w-8 h-8 flex items-center justify-center text-white hover:bg-[#001520] transition-colors"
                    >
                      <ChevronLeft className="w-8 h-8 stroke-[2]" />
                    </button>
                    <button
                      onClick={() => {
                        // eslint-disable-next-line @typescript-eslint/no-explicit-any
                        (window as any).adobeDataLayer?.push({
                          event: 'link click',
                          content: {
                            eventAction: 'Ask me anything about AI/works™',
                            eventCategory: 'Question Cards',
                            eventDestination: '',
                            eventLabel: 'Next',
                          },
                        });
                        scrollNext();
                      }}
                      className="w-8 h-8 flex items-center justify-center text-white hover:bg-[#001520] transition-colors"
                    >
                      <ChevronRight className="w-8 h-8 stroke-[2]" />
                    </button>
                  </div>
                )}
              </div>
            </main>

          </div>
        </div>

          {/* Footer — inside the scroll container so it's reachable without overlap */}
          <PageFooter variant="minimal" />
        </div>
      </div>
    );
  }

  // Pre-connection state
  return (
    <div
      className="welcome-landing min-h-dvh relative overflow-hidden flex flex-col"
      style={{ '--welcome-bg-image': `url(${assetPath('/images/avatar/background-hero.png')})` } as React.CSSProperties}
    >
      {/* Header bar — hidden once connected because ControlBar takes over the fixed header */}
      {isConnected ? (
        <div className="h-16 md:h-20 shrink-0" />
      ) : (
        <header className="relative z-10 h-16 md:h-20 bg-transparent border-b border-cyan-800 shrink-0">
          <div className="h-full px-[var(--grid-margin)] flex items-center justify-between overflow-hidden">
            <ThoughtworksLogo />
          </div>
        </header>
      )}

      {/* Back link */}
      <BackNav />

      {/* Main content */}
      <main className="relative z-10 px-[var(--grid-margin)] flex-1">
        <h1
          className="animate-slide-in-left font-display text-[24px] sm:text-[28px] md:text-[34px] font-bold leading-[1.2] md:leading-[40.8px] text-white mt-6 sm:mt-8 lg:mt-[34px]"
          style={{
            animationDelay: '0.15s',
            maxWidth: 'min(calc((100% + var(--grid-gutter)) / var(--grid-columns) * 4 - var(--grid-gutter)), var(--text-mobile-cap), 100%)',
          }}
        >
          {content.heroHeading}
        </h1>

        <p
          className="animate-slide-in-left font-body text-base sm:text-lg md:text-[20px] font-normal leading-[1.6] md:leading-[32.5px] text-white mt-5 sm:mt-6 lg:mt-[44px]"
          style={{
            animationDelay: '0.3s',
            maxWidth: 'min(calc((100% + var(--grid-gutter)) / var(--grid-columns) * 7 - var(--grid-gutter)), var(--text-mobile-cap), 100%)',
          }}
        >
          {content.heroSubtitle}
        </p>


        <div
          className="animate-slide-in-left mt-6 sm:mt-8 lg:mt-[43px]"
          style={{ animationDelay: '0.45s' }}
        >
          <button
            onClick={() => {
              // eslint-disable-next-line @typescript-eslint/no-explicit-any
              (window as any).adobeDataLayer?.push({
                event: 'link click',
                content: {
                  eventAction: 'Welcome',
                  eventCategory: 'Hero',
                  eventDestination: '',
                  eventLabel: 'Start conversation',
                },
              });
              connect();
            }}
            disabled={isConnecting || isConnected}
            className="tw-cta-button disabled:opacity-60"
          >
            {isConnecting
              ? 'Connecting...'
              : isConnected
                ? 'Connected'
                : 'Start conversation'}
          </button>
        </div>

        {/* Microphone notice */}
        <div
          className="animate-slide-in-left mt-6 sm:mt-8 flex items-start gap-4"
          style={{ animationDelay: '0.6s', maxWidth: 'min(628px, var(--text-mobile-cap))' }}
        >
          {/* Mic icon — desktop only, top-aligned to first text line per Figma 989-4214 */}
          <div className="hidden md:block flex-shrink-0 mt-[2px]">
            <RiMicAiLine aria-hidden="true" className="w-6 h-6 sm:w-7 sm:h-7 text-white" />
          </div>
          <p className="font-body text-sm sm:text-base font-normal leading-relaxed text-white">
            To enable the voice conversation, we need access to your microphone. Your audio will be processed in real time to support the interaction and stored for a short period to help improve the experience.
          </p>
        </div>
      </main>

      {/* Footer */}
      <PageFooter />
    </div>
  );
}

function ThoughtworksLogo() {
  return (
    <a
      href="https://www.thoughtworks.com/"
      target="_blank"
      rel="noopener noreferrer"
    >
      <img
        src={assetPath('/images/logos/thoughtworks.svg')}
        alt="Thoughtworks"
        className="h-6 sm:h-8 w-auto"
      />
    </a>
  );
}
