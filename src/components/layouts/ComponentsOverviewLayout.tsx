'use client';

import type { LayoutProps } from './types';
import { useVoiceSessionStore } from '@/lib/stores/voice-session-store';

/**
 * ComponentsOverviewLayout — Figma node 1043-6782 ("Explore AI/works™ components").
 *
 * Title + subtitle, a responsive grid of component cards (thumbnail + name +
 * one-line description, each opening its detail page), and a closing CTA.
 *
 * Driven by ===CARDS=== DSL:
 *   layout:components-overview
 *   title: / subtitle:
 *   component|name|description|image|query   (one per card; image "—" → placeholder)
 */

// Rotating on-brand placeholders (pulled from the Figma) used when a card has no image.
const THUMBS = ['/images/components/thumb-1.jpg', '/images/components/thumb-2.jpg', '/images/components/thumb-3.jpg'];

export function ComponentsOverviewLayout({ cards, title, subtitle }: LayoutProps) {
  const tellAgent = useVoiceSessionStore((s) => s.tellAgent);
  const items = cards.filter((c) => c.type === 'component');

  return (
    <div className="flex flex-col gap-6 pb-8">
      {(title || subtitle) && (
        <div className="flex flex-col gap-2">
          {title && (
            <h1 className="font-display text-2xl sm:text-3xl md:text-[36px] font-bold leading-tight text-white">
              {title}
            </h1>
          )}
          {subtitle && (
            <p className="font-body text-base sm:text-lg md:text-xl text-white/70">{subtitle}</p>
          )}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-[var(--grid-gutter)]">
        {items.map((c, i) => {
          const clickable = !!c.query;
          return (
            <button
              key={i}
              onClick={clickable ? () => tellAgent(c.query) : undefined}
              disabled={!clickable}
              className="group flex flex-col text-left overflow-hidden rounded-xl border border-cyan-800/40 bg-[#0c2d3d]/40 hover:border-cyan-400/60 hover:bg-[#0f3a4e]/50 transition-colors duration-200 animate-fade-in disabled:cursor-default"
              style={{ animationDelay: `${i * 60}ms` }}
            >
              <div className="relative w-full aspect-[16/10] overflow-hidden bg-cyan-950/60">
                <img
                  src={c.image || THUMBS[i % THUMBS.length]}
                  alt={c.name || ''}
                  className="absolute inset-0 w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.04]"
                />
              </div>
              <div className="flex flex-col gap-1 px-4 py-3">
                <h3 className="font-display text-base md:text-lg font-bold text-white leading-snug group-hover:underline decoration-solid [text-underline-position:from-font]">
                  {c.name}
                </h3>
                {c.desc && (
                  <p className="font-body text-sm text-white/60 leading-snug line-clamp-2">{c.desc}</p>
                )}
              </div>
            </button>
          );
        })}
      </div>

      {/* Closing CTA — "Take this further with the AI/works™ team."
          The AI/works logo + disclaimer + links are rendered once by the shared
          PageFooter (SceneManager), so this strip is just the CTA row. */}
      <div className="mt-2 flex flex-col gap-4 border-t border-white/10 pt-5">
        <div className="flex items-center justify-between gap-4 flex-wrap">
          <span className="font-display text-lg md:text-xl font-bold text-white">
            Take this further with the AI/works&trade; team.
          </span>
          <button
            onClick={() => tellAgent('I want to schedule an Orientation')}
            className="tw-cta-button"
          >
            Contact
          </button>
        </div>
      </div>
    </div>
  );
}
