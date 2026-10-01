'use client';

import type { LayoutProps } from './types';
import { useVoiceSessionStore } from '@/lib/stores/voice-session-store';
import { assetPath } from '@/lib/utils';
import { resolveComponentImages } from '@/lib/componentImages';
import { isContactArchitectCard } from '@/lib/contactArchitect';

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
 *   contact|label   (reserved "contact an architect" tile — see src/lib/contactArchitect.ts)
 */

// Rotating on-brand placeholders (pulled from the Figma) used when a card has no image.
const THUMBS = [
  assetPath('/images/components/thumb-1.jpg'),
  assetPath('/images/components/thumb-2.jpg'),
  assetPath('/images/components/thumb-3.jpg'),
];

export function ComponentsOverviewLayout({ cards, title, subtitle, context }: LayoutProps) {
  const sendTextMessage = useVoiceSessionStore((s) => s.sendTextMessage);
  const stopAvatarSpeech = useVoiceSessionStore((s) => s.stopAvatarSpeech);
  const openContactModal = useVoiceSessionStore((s) => s.openContactModal);
  const items = cards.filter((c) => c.type === 'component' || c.type === 'contact');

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
          // The model sometimes drops the trailing `query` field (or emits "—"),
          // so fall back to the card name — same as DetailNoImageLayout.
          const message = c.query || c.name;
          const clickable = c.type === 'contact' || !!message;
          // Agent/works has no component imagery yet — show a placeholder instead of
          // AI/works-branded photos (resolveComponentImages/THUMBS are AI/works-only).
          const isAgentworks = context === 'agentworks';
          const cardImg = isAgentworks
            ? undefined
            : (resolveComponentImages(c.name)?.card ?? THUMBS[i % THUMBS.length]);
          return (
            <button
              key={i}
              data-no-chat-close
              onClick={() => {
                // Guard first: a dead click must not mute the avatar or arm
                // _suppressNextSceneUpdate (only sendTextMessage clears it).
                if (!clickable) return;
                stopAvatarSpeech();
                // eslint-disable-next-line @typescript-eslint/no-explicit-any
                (window as any).adobeDataLayer?.push({
                  event: 'link click',
                  content: {
                    eventAction: title ?? 'Component Overview',
                    eventCategory: 'Component Overview',
                    eventDestination: '',
                    eventLabel: c.name,
                  },
                });
                if (isContactArchitectCard(c)) {
                  openContactModal(context);
                  return;
                }
                sendTextMessage(message);
              }}
              className={`group flex flex-col text-left overflow-hidden hover:underline${clickable ? '' : ' cursor-default'}`}
              style={{ animationDelay: `${i * 60}ms` }}
              data-testid="component-card"
            >
              <div className="relative w-full aspect-[16/10] overflow-hidden bg-wave">
                {cardImg ? (
                  <img
                    src={cardImg}
                    alt={c.name || ''}
                    className="absolute inset-0 w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.04]"
                  />
                ) : (
                  <div className="absolute inset-0 flex items-center justify-center">
                    <span className="font-body text-xs uppercase tracking-wide text-white/25 text-center px-4">
                      {c.name || 'Image'}
                    </span>
                  </div>
                )}
              </div>
              <div className="flex flex-col gap-1 px-4 py-3 bg-ocean min-h-[111px]" data-testid="component-card-info">
                <h3 className="font-display text-base md:text-lg font-bold text-white leading-snug line-clamp-2">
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
    </div>
  );
}
