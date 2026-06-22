'use client';

import type { LayoutProps } from './types';
import { useVoiceSessionStore } from '@/lib/stores/voice-session-store';

/**
 * ComponentDetailLayout — Figma node 1043-6097 ("Developer experience in AI/works™").
 *
 * Title, then two columns: a hero image on the left and, on the right, a
 * sub-heading plus a stack of "feature" pill cards (the component's key points).
 *
 * Driven by ===CONTENT=== DSL:
 *   layout:component-detail
 *   title: / subtitle: / image:
 *   feature|text|query   (one per pill; query optional → makes the pill clickable)
 */

const DEFAULT_HERO = '/components/hero.jpg';

export function ComponentDetailLayout({ cards, title, subtitle, image }: LayoutProps) {
  const tellAgent = useVoiceSessionStore((s) => s.tellAgent);
  const features = cards.filter((c) => c.type === 'feature');

  return (
    <div className="flex flex-col gap-6 pb-8">
      {title && (
        <h1 className="font-display text-2xl sm:text-3xl md:text-[36px] font-bold leading-tight text-white">
          {title}
        </h1>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 md:gap-8 items-start">
        {/* Hero image */}
        <div className="relative w-full overflow-hidden rounded-2xl border border-cyan-800/40 bg-cyan-950/50 aspect-[4/3] lg:aspect-square">
          <img
            src={image || DEFAULT_HERO}
            alt={title || 'AI/works component'}
            className="absolute inset-0 w-full h-full object-cover"
          />
        </div>

        {/* Right column: sub-heading + feature pills */}
        <div className="flex flex-col gap-4">
          {subtitle && (
            <p className="font-body text-lg md:text-xl text-white/80 leading-relaxed">{subtitle}</p>
          )}
          <div className="flex flex-col gap-3">
            {features.map((f, i) => {
              const base =
                'text-left rounded-xl border border-cyan-800/40 bg-[#0c2d3d]/50 px-5 py-4 transition-colors duration-200 animate-fade-in';
              const content = (
                <span className="font-body text-base md:text-lg font-medium text-white leading-snug">
                  {f.text}
                </span>
              );
              return f.query ? (
                <button
                  key={i}
                  onClick={() => tellAgent(f.query)}
                  className={`${base} hover:border-cyan-400/60 hover:bg-[#0f3a4e]/60`}
                  style={{ animationDelay: `${i * 60}ms` }}
                >
                  {content}
                </button>
              ) : (
                <div key={i} className={base} style={{ animationDelay: `${i * 60}ms` }}>
                  {content}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
