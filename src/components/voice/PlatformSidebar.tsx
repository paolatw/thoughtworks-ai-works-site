'use client';

import { useEffect, useState } from 'react';
import { useVoiceSessionStore } from '@/lib/stores/voice-session-store';

const AVATAR_READY_FALLBACK_MS = 8000;
const MAX_SPEAKING_WAIT_MS = 2000;

// Sidebar clicks fire a brand-new query. If it lands while the avatar is
// still speaking a prior turn, the platform (minInterruptionWords: 0 in
// platform.yaml) classifies it as a live interruption of that turn rather
// than a fresh question, and blends an interrupt acknowledgment into the
// new answer. Wait for the current turn to actually finish server-side
// (bounded, so a click can never hang indefinitely) before sending.
function waitForAgentIdle(): Promise<void> {
  return new Promise((resolve) => {
    if (useVoiceSessionStore.getState().agentState !== 'speaking') {
      resolve();
      return;
    }
    const timeout = setTimeout(() => {
      unsubscribe();
      resolve();
    }, MAX_SPEAKING_WAIT_MS);
    const unsubscribe = useVoiceSessionStore.subscribe((state) => {
      if (state.agentState !== 'speaking') {
        clearTimeout(timeout);
        unsubscribe();
        resolve();
      }
    });
  });
}

const platformNavItems = [
  { label: 'Developer Portal', teleQuery: 'Show me about the developer portal' },
  { label: 'Reverse engineering', teleQuery: 'Show me reverse engineering capabilities' },
  { label: 'Requirement capture & Enrichment', teleQuery: 'Show me requirements capture and enrichment' },
  { label: 'Context Library', teleQuery: 'Show me about the context library' },
  { label: 'Capabilities & Industry Solution', teleQuery: 'Show me capabilities and industry solution library' },
  { label: 'Components Library', teleQuery: 'Show me about the components library' },
  { label: 'Dynamic Spec Development', teleQuery: 'Show me dynamic spec development' },
  { label: 'Spec to code Execution', teleQuery: 'Show me spec-to-code execution' },
  { label: 'Runtime Operations', teleQuery: 'Show me about runtime operations' },
];

const agentWorksNavItems = [
  { label: 'Model Catalog', teleQuery: 'Show me about the model catalog' },
  { label: 'Tool Connections (MCP)', teleQuery: 'Show me about tool connections and MCP' },
  { label: 'Agent Registry', teleQuery: 'Show me about the agent registry' },
  { label: 'Governance & Access', teleQuery: 'Show me about governance and access' },
  { label: 'Monitoring & Audit', teleQuery: 'Show me about monitoring and audit' },
  { label: 'Memory & Context', teleQuery: 'Show me about memory and context' },
  { label: 'Usage & Cost Controls', teleQuery: 'Show me about usage and cost controls' },
  { label: 'Evaluation & Optimization', teleQuery: 'Show me about evaluation and optimization' },
];

export function PlatformSidebar() {
  const sessionState = useVoiceSessionStore((s) => s.sessionState);
  const sendTextMessage = useVoiceSessionStore((s) => s.sendTextMessage);
  const stopAvatarSpeech = useVoiceSessionStore((s) => s.stopAvatarSpeech);
  const open = useVoiceSessionStore((s) => s.isPlatformSidebarOpen);
  const setOpen = useVoiceSessionStore((s) => s.setPlatformSidebarOpen);
  const avatarEnabled = useVoiceSessionStore((s) => s.avatarEnabled);
  const avatarVisible = useVoiceSessionStore((s) => s.avatarVisible);
  const avatarVideoReady = useVoiceSessionStore((s) => s.avatarVideoReady);
  const activeContext = useVoiceSessionStore((s) => s.activeContext);

  // Default to Agent/works when no context has been established yet.
  const navItems = activeContext === 'aiworks' ? platformNavItems : agentWorksNavItems;

  const isConnected = sessionState === 'connected';
  const avatarPending = isConnected && avatarEnabled && avatarVisible && !avatarVideoReady;

  const [fallbackReady, setFallbackReady] = useState(false);
  useEffect(() => {
    if (!avatarPending) {
      setFallbackReady(false);
      return;
    }
    const timer = setTimeout(() => setFallbackReady(true), AVATAR_READY_FALLBACK_MS);
    return () => clearTimeout(timer);
  }, [avatarPending]);

  if (!isConnected) return null;
  if (avatarPending && !fallbackReady) return null;

  const ArrowSvg = ({ className }: { className?: string }) => (
    <svg width="8.4" height="14" viewBox="0 0 8.4 14" fill="none" xmlns="http://www.w3.org/2000/svg" className={className}>
      <path d="M5.35135 6.9945L0 1.55067L1.52432 0L8.4 6.9945L1.52432 14L0 12.4493L5.35135 7.0055V6.9945Z" fill="white" />
    </svg>
  );

  const NavList = () => (
    <nav className="flex flex-col gap-[13px] overflow-y-auto flex-1">
      {navItems.map((item) => (
        <button
          key={item.label}
          onClick={async () => {
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            (window as any).adobeDataLayer?.push({
              event: 'link click',
              content: {
                eventAction: 'Platform Sidebar',
                eventCategory: 'Navigation',
                eventDestination: '',
                eventLabel: item.label,
              },
            });
            stopAvatarSpeech();
            setOpen(false);
            await waitForAgentIdle();
            sendTextMessage(item.teleQuery);
          }}
          className="text-left font-body text-[18px] font-normal text-white hover-text-underline min-h-[39px] flex items-center leading-snug"
        >
          {item.label}
        </button>
      ))}
    </nav>
  );

  return (
    <>
      {/* ── Desktop collapsed tab ── */}
      {!open && (
        <button
          onClick={() => {
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            (window as any).adobeDataLayer?.push({
              event: 'link click',
              content: {
                eventAction: 'Platform Sidebar',
                eventCategory: 'Navigation',
                eventDestination: '',
                eventLabel: 'Explore the platform',
              },
            });
            setOpen(true);
          }}
          className="hidden lg:flex fixed left-0 top-[156px] z-[70] bg-ocean rounded-br-[6px] rounded-tr-[6px] px-[10px] py-[16px] flex-col items-end gap-[8px] cursor-pointer hover:bg-[#003347] transition-colors"
        >
          <ArrowSvg className="shrink-0" />
          <div className="flex h-[183px] items-center justify-center w-[18px]">
            <span className="font-body font-bold text-[18px] text-white tracking-[0.198px] whitespace-nowrap -rotate-90">
              Explore the platform
            </span>
          </div>
        </button>
      )}

      {/* ── Desktop expanded panel ── */}
      <div
        className={`hidden lg:flex flex-col fixed left-0 top-[149px] bottom-0 z-[70] bg-ocean rounded-tr-[6px] transition-all duration-300 ease-in-out overflow-hidden ${
          open ? 'w-[317px] opacity-100' : 'w-0 opacity-0 pointer-events-none'
        }`}
      >
        <div className="flex flex-col gap-[31px] pl-[29px] pr-[25px] pt-[34px] pb-[46px] h-full min-h-0">
          <button
            onClick={() => {
              // eslint-disable-next-line @typescript-eslint/no-explicit-any
              (window as any).adobeDataLayer?.push({
                event: 'link click',
                content: {
                  eventAction: 'Platform Sidebar',
                  eventCategory: 'Navigation',
                  eventDestination: '',
                  eventLabel: 'Close',
                },
              });
              setOpen(false);
            }}
            className="flex items-center justify-between shrink-0 text-white hover-text-underline"
          >
            <span className="font-body text-[20px] font-bold leading-none tracking-[0.22px] whitespace-nowrap">
              Explore the platform
            </span>
            <div className="rotate-180 shrink-0">
              <ArrowSvg />
            </div>
          </button>
          <NavList />
        </div>
      </div>

      {/* ── Mobile expanded overlay ── */}
      {open && (
        <div className="lg:hidden fixed left-0 right-0 top-16 bottom-0 z-[70] bg-ocean flex flex-col overflow-hidden">
          <div className="flex flex-col gap-[31px] px-[var(--grid-margin)] pt-[34px] pb-[46px] h-full min-h-0">
            <button
              onClick={() => {
                // eslint-disable-next-line @typescript-eslint/no-explicit-any
                (window as any).adobeDataLayer?.push({
                  event: 'link click',
                  content: {
                    eventAction: 'Platform Sidebar',
                    eventCategory: 'Navigation',
                    eventDestination: '',
                    eventLabel: 'Close',
                  },
                });
                setOpen(false);
              }}
              className="flex items-center justify-between shrink-0 text-white hover-text-underline"
            >
              <span className="font-body text-[20px] font-bold leading-none tracking-[0.22px] whitespace-nowrap">
                Explore the platform
              </span>
              <div className="-rotate-90 shrink-0">
                <ArrowSvg />
              </div>
            </button>
            <NavList />
          </div>
        </div>
      )}
    </>
  );
}
