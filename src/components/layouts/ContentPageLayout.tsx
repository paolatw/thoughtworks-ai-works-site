'use client';

import type { LayoutProps } from './types';
import { useVoiceSessionStore } from '@/lib/stores/voice-session-store';
import { PromptCarousel } from '@/components/cards/PromptCarousel';
import { assetPath } from '@/lib/utils';

/**
 * ContentPageLayout — Figma node 1043-6570 ("Developer experience in AI/works™").
 *
 * An article-style reply: title + subtitle, then a content block that pairs a
 * hero image (left) with one or more text sections — each a heading, summary,
 * and bulleted body (semicolons in the body become bullet points). Beneath it,
 * an "Ask another question" carousel surfaces the follow-up questions; each card
 * sends the question over the chat transport so a tap continues the conversation
 * and reliably interrupts the avatar's current speech.
 *
 * Driven by ===CONTENT=== DSL:
 *   layout:content-page
 *   title: / subtitle: / image:
 *   section|heading|summary|body   (body: "a;b;c" → three bullets)
 *   followup|question              (one per follow-up card)
 */
const DEFAULT_HERO = assetPath('/images/components/hero.jpg');

export function ContentPageLayout({
  cards,
  title,
  subtitle,
  image,
  followupQuestions,
}: LayoutProps) {
  // Use the same transport as the chat input / ComponentDetailLayout (LiveKit
  // "lk.chat" topic). This reliably interrupts the avatar's current speech and
  // continues the conversation; tellAgent's custom RPC does not reliably stop it.
  const sendTextMessage = useVoiceSessionStore((s) => s.sendTextMessage);
  const sections = cards.filter((c) => c.type === 'section');
  const followups = followupQuestions ?? [];
  // image:— resolves to undefined in the parser; pair sections with an on-brand
  // placeholder so the two-column image+text block (Figma) is preserved.
  const resolvedImage = image && (image.startsWith('http') || image.startsWith('/images/')) ? image : undefined;
  const heroImage = resolvedImage || (sections.length > 0 ? DEFAULT_HERO : undefined);

  return (
    <div className="flex flex-col gap-10 pb-8">
      {/* Title + subtitle */}
      {(title || subtitle) && (
        <div className="flex flex-col gap-4">
          {title && (
            <h1 className="font-display text-[28px] sm:text-[32px] md:text-[34px] font-bold leading-tight md:leading-[40.8px] text-white break-words [overflow-wrap:anywhere]">
              {title}
            </h1>
          )}
          {subtitle && (
            <p className="font-body text-lg sm:text-xl md:text-[24px] font-normal leading-relaxed md:leading-[39px] text-white">
              {subtitle}
            </p>
          )}
        </div>
      )}

      {/* Content block: hero image (left) + text sections (right) */}
      {(heroImage || sections.length > 0) && (
        <div className={`flex flex-col gap-8 ${heroImage ? 'lg:flex-row lg:items-start lg:gap-12' : ''}`}>
          {heroImage && (
            <div className="shrink-0 w-full max-w-[252px] lg:max-w-[424px] overflow-hidden rounded-xl">
              <img
                src={heroImage}
                alt={title || 'AI/works'}
                className="w-full h-auto max-h-[229px] lg:max-h-none object-cover"
              />
            </div>
          )}

          <div className="flex flex-col gap-10 min-w-0 flex-1">
            {sections.map((section: any, idx: number) => {
              const bullets = section.body
                ? section.body
                    .split(';')
                    .map((s: string) => s.trim())
                    .filter(Boolean)
                : [];
              return (
                <article key={idx} className="flex flex-col gap-4">
                  {section.heading && (
                    <h2 className="font-body text-[20px] sm:text-[22px] md:text-[24px] font-bold leading-snug text-white">
                      {section.heading}
                    </h2>
                  )}
                  {section.summary && (
                    <p className="font-body text-base sm:text-lg md:text-[20px] font-normal leading-relaxed md:leading-[34px] text-white">
                      {section.summary}
                    </p>
                  )}
                  {bullets.length > 0 && (
                    <ul className="list-disc ps-7 flex flex-col gap-1">
                      {bullets.map((line: string, i: number) => (
                        <li
                          key={i}
                          className="font-body text-sm sm:text-base md:text-[18px] font-normal leading-[27px] text-white"
                        >
                          {line}
                        </li>
                      ))}
                    </ul>
                  )}
                </article>
              );
            })}
          </div>
        </div>
      )}

      {/* Ask another question — follow-up carousel */}
      {followups.length > 0 && (
        <div className="flex flex-col gap-6">
          <div className="flex flex-col gap-3">
            <h2 className="font-body text-[22px] sm:text-[24px] md:text-[28px] font-bold leading-snug text-white">
              Ask another question
            </h2>
            <p className="font-body text-base sm:text-lg md:text-[20px] font-normal leading-relaxed text-white">
              Or pick a question below to continue conversation
            </p>
          </div>
          <div className="h-[150px]">
            <PromptCarousel questions={followups} onSelect={(q) => sendTextMessage(q)} />
          </div>
        </div>
      )}
    </div>
  );
}
