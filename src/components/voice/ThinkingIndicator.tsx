'use client';

import { useVoiceSessionStore } from '@/lib/stores/voice-session-store';
import { SparkleStars } from './SparkleStars';

export function ThinkingIndicator() {
  const agentState = useVoiceSessionStore((s) => s.agentState);
  if (agentState !== 'thinking') return null;

  return (
    <div className="hidden md:flex h-[33px] px-[17px] py-[9px] border border-white/0 backdrop-blur-[2px] items-center gap-[8px]">
      <SparkleStars />
      <span className="font-['Inter'] text-[12px] font-normal leading-[16px] text-white whitespace-nowrap">
        Thinking<span className="thinking-dot">.</span><span className="thinking-dot">.</span><span className="thinking-dot">.</span>
      </span>
    </div>
  );
}
