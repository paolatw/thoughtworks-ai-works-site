'use client';

import type { LayoutProps } from './types';
import { useVoiceSessionStore } from '@/lib/stores/voice-session-store';

/**
 * ComponentDetailLayout — Figma node 1043-6097 ("Developer experience in AI/works™").
 *
 * Title, then two columns: a hero image on the left and, on the right, a
 * sub-heading plus a stack of "feature" pill cards (the component's key points).
 *
 * Driven by ===CARDS=== DSL:
 *   layout:component-detail
 *   title: / subtitle: / image:
 *   feature|text|query   (one per pill; every pill is clickable — query optional,
 *                         falls back to the pill's text as the agent message)
 */

const DEFAULT_HERO = '/images/components/hero.jpg';

// The only component hero asset that ships in /public/images/components is hero.jpg.
// The LLM sometimes invents other names (e.g. "developer-experience.jpg") that
// 404 — resolve any /components/* or /images/components/* path to the real hero.
function resolveHeroImage(image?: string): string {
  if (!image) return DEFAULT_HERO;
  if (image.startsWith('http')) return image;
  if (image.startsWith('/components/') || image.startsWith('/images/components/')) return DEFAULT_HERO;
  return image;
}

export function ComponentDetailLayout({ cards, title, subtitle, image }: LayoutProps) {
  // Use the same transport as the chat input (LiveKit "lk.chat" topic). This is
  // the proven path that makes the agent search the knowledge base and render a
  // new scene back. tellAgent's custom RPC does not reliably trigger that flow.
  const sendTextMessage = useVoiceSessionStore((s) => s.sendTextMessage);
  const features = cards.filter((c) => c.type === 'feature');
  const heroImage = resolveHeroImage(image);

  // Note: the Back control is rendered once by SceneManager (BackNav), so this
  // layout intentionally does NOT render its own.

  return (
    <div className="flex flex-col gap-6 pb-8">
      {title && (
        <h1 className="font-display text-2xl sm:text-3xl md:text-[36px] font-bold leading-tight text-white">
          {title}
        </h1>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-[var(--grid-gutter)] items-start">
        {/* Hero image */}
        <div className="overflow-hidden border border-cyan-800/40 bg-cyan-950/50 w-full lg:relative lg:aspect-square">
          <img
            src={heroImage}
            alt={title || 'AI/works component'}
            className="w-full h-auto block object-cover lg:absolute lg:inset-0 lg:h-full"
          />
        </div>

        {/* Right column: sub-heading + feature pills */}
        <div className="flex flex-col gap-4">
          {subtitle && (
            <p className="font-body text-lg md:text-xl text-white/80 leading-relaxed">{subtitle}</p>
          )}
          <div className="flex flex-col gap-3">
            {features.map((f, i) => {
              // Every feature pill is clickable so it always continues the
              // conversation. Prefer the explicit query when present, otherwise
              // fall back to the pill's own text as the message to the agent.
              const message = f.query || f.text;
              return (
                <button
                  key={i}
                  onClick={() => sendTextMessage(message)}
                  className="text-left border border-cyan-800/40 bg-[#0c2d3d]/50 px-5 py-4 transition-colors duration-200 animate-fade-in hover:border-cyan-400/60 hover:bg-[#0f3a4e]/60"
                  style={{ animationDelay: `${i * 60}ms` }}
                >
                  <span className="font-body text-base md:text-lg font-medium text-white leading-snug">
                    {f.text}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
