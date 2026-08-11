'use client';

import { useVoiceSessionStore } from '@/lib/stores/voice-session-store';
import { SparkleStars } from './SparkleStars';

export function ThinkingIndicator() {
  const agentState = useVoiceSessionStore((s) => s.agentState);
  if (agentState !== 'thinking') return null;

  return (
    <div className="flex h-[33px] px-[17px] py-[9px] border border-white/0 backdrop-blur-[2px] items-center gap-[8px]">
      <SparkleStars />
      <span className="hidden md:inline font-['Inter'] text-[12px] font-normal leading-[16px] whitespace-nowrap">
        <span className="thinking-text-shimmer">Thinking</span>
        <span className="thinking-dot thinking-dot-1 text-white">.</span><span className="thinking-dot thinking-dot-2 text-white">.</span><span className="thinking-dot thinking-dot-3 text-white">.</span>
      </span>
    </div>
  );
}
