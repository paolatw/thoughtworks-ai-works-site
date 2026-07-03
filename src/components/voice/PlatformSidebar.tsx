'use client';

import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useVoiceSessionStore } from '@/lib/stores/voice-session-store';

const platformNavItems = [
  { label: 'Developer experience', teleQuery: 'Show me about the developer experience' },
  { label: 'Reverse engineering', teleQuery: 'Show me reverse engineering capabilities' },
  { label: 'Requirement capture & Enrichment', teleQuery: 'Show me requirements capture and enrichment' },
  { label: 'Context Library', teleQuery: 'Show me about the context library' },
  { label: 'Capabilities & Industry Solution', teleQuery: 'Show me capabilities and industry solution library' },
  { label: 'Components Library', teleQuery: 'Show me about the components library' },
  { label: 'Dynamic Spec Development', teleQuery: 'Show me dynamic spec development' },
  { label: 'Spec to code Execution', teleQuery: 'Show me spec-to-code execution' },
  { label: 'Runtime Operations', teleQuery: 'Show me about runtime operations' },
];

/**
 * PlatformSidebar — the persistent "Explore the platform" navigation.
 *
 * Rendered once at the layout level (as a fixed overlay) so it is always
 * available once the session is connected — both on the welcome/landing page
 * and while a scene is being shown. Tapping an item asks Catherine about that
 * platform component.
 */
export function PlatformSidebar() {
  const sessionState = useVoiceSessionStore((s) => s.sessionState);
  const tellAgent = useVoiceSessionStore((s) => s.tellAgent);
  const open = useVoiceSessionStore((s) => s.isPlatformSidebarOpen);
  const setOpen = useVoiceSessionStore((s) => s.setPlatformSidebarOpen);

  // Only available once connected (mirrors the rest of the session chrome).
  if (sessionState !== 'connected') return null;

  return (
    <>
      {/* Collapsed tab */}
      {!open && (
        <button
          onClick={() => setOpen(true)}
          className="hidden lg:flex fixed left-0 top-[140px] z-[70] bg-[#002a36] rounded-br-[6px] rounded-tr-[6px] px-[10px] py-[16px] flex-col items-end gap-[8px] cursor-pointer hover:bg-[#003347] transition-colors"
        >
          <ChevronRight className="shrink-0 text-white" style={{ width: '8.4px', height: '14px', strokeWidth: 2.5 }} />
          <div className="flex h-[183px] items-center justify-center w-[18px]">
            <span className="font-body font-bold text-[18px] text-white tracking-[0.198px] whitespace-nowrap -rotate-90">
              Explore the platform
            </span>
          </div>
        </button>
      )}

      {/* Expanded panel */}
      <div
        className={`hidden lg:flex flex-col fixed left-0 top-[140px] z-[70] bg-[#002a36] rounded-br-[6px] rounded-tr-[6px] transition-all duration-300 ease-in-out overflow-hidden ${
          open ? 'w-[220px] px-5 py-6 opacity-100' : 'w-0 px-0 py-0 opacity-0 pointer-events-none'
        }`}
      >
        <button
          onClick={() => setOpen(false)}
          className="flex items-center gap-2 mb-5 text-white hover:text-white/70 transition-colors"
        >
          <span className="font-body text-base font-bold text-white leading-5 tracking-tight whitespace-nowrap">
            Explore the platform
          </span>
          <ChevronLeft className="w-3.5 h-3.5" />
        </button>

        <nav className="flex flex-col gap-1">
          {platformNavItems.map((item) => (
            <button
              key={item.label}
              onClick={() => tellAgent(item.teleQuery)}
              className="text-left font-body text-sm font-normal text-white/80 hover:text-white hover:bg-white/5 px-2 py-2 rounded transition-colors leading-snug"
            >
              {item.label}
            </button>
          ))}
        </nav>
      </div>
    </>
  );
}
