'use client';

import type { LayoutProps } from './types';
import { useVoiceSessionStore } from '@/lib/stores/voice-session-store';

/**
 * ComponentGridLayout — Figma Design 2
 *
 * Renders a title, subtitle, and a 3-column grid of component cards.
 * Each card has a title and description, and clicking it triggers a
 * tellAgent call with the component name.
 */
export function ComponentGridLayout({ cards, title, subtitle }: LayoutProps) {
  const tellAgent = useVoiceSessionStore((s) => s.tellAgent);
  const componentCards = cards.filter((c) => c.type === 'component');

  return (
    <div className="flex flex-col gap-10">
      {/* Title + Subtitle */}
      {(title || subtitle) && (
        <div className="flex flex-col gap-3">
          {title && (
            <h1 className="font-display text-[28px] sm:text-[32px] md:text-[40px] font-bold leading-tight text-white">
              {title}
            </h1>
          )}
          {subtitle && (
            <p className="font-body text-lg sm:text-xl md:text-[22px] font-normal leading-relaxed text-white/80">
              {subtitle}
            </p>
          )}
        </div>
      )}

      {/* Card grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-[var(--grid-gutter)]">
        {componentCards.map((card: any, idx: number) => (
          <button
            key={idx}
            onClick={() => tellAgent(`Tell me more about ${card.title}`)}
            className="text-left p-5 sm:p-6 bg-cyan-950 hover:bg-cyan-900/80 transition-colors duration-200 flex flex-col gap-3"
          >
            <span className="font-display text-base sm:text-lg font-bold text-white leading-snug">
              {card.title}
            </span>
            {card.description && (
              <span className="font-body text-sm sm:text-base font-normal text-white/70 leading-relaxed">
                {card.description}
              </span>
            )}
          </button>
        ))}
      </div>
    </div>
  );
}
