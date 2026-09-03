'use client';

import { useEffect, useState } from 'react';
import { useVoiceSessionStore } from '@/lib/stores/voice-session-store';

const AVATAR_READY_FALLBACK_MS = 8000;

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
  { label: 'Mandatory Enforcement', teleQuery: 'Show me about mandatory enforcement' },
  { label: 'Agent Identity & Trust', teleQuery: 'Show me about agents as first-class identities' },
  { label: 'Authority & Delegation', teleQuery: 'Show me how authority narrows across delegation' },
  { label: 'Compliant-Path Solver', teleQuery: 'Show me the compliant-path solver' },
  { label: 'Governed Sandbox Execution', teleQuery: 'Show me governed sandbox execution' },
  { label: 'Model Access & Cost Control', teleQuery: 'Show me governed model access and cost control' },
  { label: 'Governed Tools & MCP', teleQuery: 'Show me governed tools and MCP' },
  { label: 'Evaluation & Tuning', teleQuery: 'Show me evaluation and tuning' },
  { label: 'Observability & Audit', teleQuery: 'Show me observability and audit' },
  { label: 'Multi-Tenancy & Isolation', teleQuery: 'Show me multi-tenancy and isolation' },
  { label: 'Deployment & Operations', teleQuery: 'Show me deployment and operations' },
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

  const navItems = activeContext === 'agentworks' ? agentWorksNavItems : platformNavItems;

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
          onClick={() => {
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
            sendTextMessage(item.teleQuery);
            setOpen(false);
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
            className="flex items-center justify-between shrink-0 text-white hover:text-white/70 transition-colors"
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
              className="flex items-center justify-between shrink-0 text-white hover:text-white/70 transition-colors"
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
