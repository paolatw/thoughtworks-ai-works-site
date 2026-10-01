'use client';

import { useState, useCallback, useRef } from 'react';
import type { LayoutProps } from './types';
import { useVoiceSessionStore } from '@/lib/stores/voice-session-store';
import { isContactArchitectCard } from '@/lib/contactArchitect';
import { assetPath } from '@/lib/utils';
import { isRootRelativePath } from '@/lib/safeUrl';
import { resolveComponentImages } from '@/lib/componentImages';
import { useScrollThumb } from '@/hooks/useScrollThumb';

/**
 * ComponentDetailLayout — Figma node 1043-6570.
 *
 * Full-width title + subtitle, then a two-column grid:
 *   Left col  — hero image (slightly narrower than half, aspect-square at desktop)
 *   Right col — feature bullet list stretched to the full image height with
 *               equal vertical space between items (justify-between)
 *
 * Below the grid, when the DSL emits `followup|…` lines, an "Ask another
 * question" section with a paginated carousel is shown.
 *
 * DSL fields:
 *   title:          Main heading  (Bitter Bold 34px)
 *   subtitle:       Page subtitle (Inter Regular 24px), full-width above grid
 *   image:          Hero image path (local /images/ only; remote URLs are ignored)
 *   feature|t|q     Bullet items in the right column (clickable)
 *   contact|label   Reserved "contact an architect" pill (see src/lib/contactArchitect.ts)
 *   followup|q      Follow-up question cards in the bottom carousel
 */

const DEFAULT_HERO = assetPath('/images/components/hero.jpg');

function resolveHeroImage(image?: string): string {
  if (!image) return DEFAULT_HERO;
  // `image` comes from LLM output — only local assets, never remote URLs
  // (tracking pixels, off-brand imagery, data exfiltration via query strings).
  if (image.startsWith('/images/') && isRootRelativePath(image)) return assetPath(image);
  return DEFAULT_HERO;
}

function ChevronIcon({ flip }: { flip?: boolean }) {
  return (
    <svg
      width="8.4" height="14" viewBox="0 0 8.4 14"
      fill="none" xmlns="http://www.w3.org/2000/svg"
      className={flip ? 'rotate-180' : ''}
    >
      <path d="M5.35135 6.9945L0 1.55067L1.52432 0L8.4 6.9945L1.52432 14L0 12.4493L5.35135 7.0055V6.9945Z" fill="white" />
    </svg>
  );
}

export function ComponentDetailLayout({ cards, badge, title, subtitle, image, followupQuestions, context }: LayoutProps) {
  const sendTextMessage = useVoiceSessionStore((s) => s.sendTextMessage);
  const stopAvatarSpeech = useVoiceSessionStore((s) => s.stopAvatarSpeech);
  const openContactModal = useVoiceSessionStore((s) => s.openContactModal);
  const features = cards.filter((c) => c.type === 'feature' || c.type === 'contact');
  // Agent/works has no component imagery yet — show a placeholder instead of
  // AI/works-branded photos (resolveComponentImages/DEFAULT_HERO are AI/works-only).
  const isAgentworks = context === 'agentworks';
  const heroImage = isAgentworks
    ? undefined
    : (resolveComponentImages(badge ?? title ?? '')?.hero ?? resolveHeroImage(image));

  const visibleCount = 3;
  const [page, setPage] = useState(0);
  const maxPage = followupQuestions ? Math.max(0, Math.ceil(followupQuestions.length / visibleCount) - 1) : 0;
  const visibleFollowups = followupQuestions?.slice(page * visibleCount, page * visibleCount + visibleCount) ?? [];
  const scrollPrev = useCallback(() => setPage((p) => (p > 0 ? p - 1 : maxPage)), [maxPage]);
  const scrollNext = useCallback(() => setPage((p) => (p < maxPage ? p + 1 : 0)), [maxPage]);

  const scrollRef = useRef<HTMLDivElement>(null);
  const thumb = useScrollThumb(scrollRef, [features.length]);

  return (
    <div className="flex flex-col">

      {/* ── Full-width title ── */}
      {title && (
        <h1 className="font-display text-2xl font-bold leading-7 text-white mb-[24px] lg:text-[34px] lg:leading-[40.8px]">
          {title}
        </h1>
      )}

      {/* ── Two-column grid ──
            Image col is 5/12 of content (~41 %) — slightly narrower so it reads
            as "smaller" relative to the text column.
            No items-start: both cells stretch to the tallest cell (the image),
            which lets the right column fill the image height exactly. */}
      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] gap-[var(--grid-gutter)]">

        {/* Hero image — natural ratio on mobile, square on desktop */}
        <div className="overflow-hidden border border-cyan-800/40 bg-cyan-950/50 w-full lg:relative lg:aspect-square">
          {heroImage ? (
            <img
              data-testid="hero-image"
              src={heroImage}
              alt={title || 'AI/works component'}
              className="w-full h-auto block object-cover lg:absolute lg:inset-0 lg:h-full"
              onError={(e) => { (e.currentTarget as HTMLImageElement).src = DEFAULT_HERO; }}
            />
          ) : (
            <div data-testid="hero-image-placeholder" className="w-full aspect-square flex items-center justify-center lg:absolute lg:inset-0 lg:h-full">
              <span className="font-body text-sm uppercase tracking-wide text-white/25 text-center px-6">
                {title || 'Image'}
              </span>
            </div>
          )}
        </div>

        {/* Right column — subtitle pinned to image top, cards fill remaining height.
              Desktop: h-full; subtitle at top; cards in a flex-1 container with
              justify-between so they distribute evenly over the remaining space.
              Mobile: normal stacked flow with gap-[24px]. */}
        <div className="flex flex-col items-start lg:h-full">
          {subtitle && (
            <p className="font-body text-[18px] lg:text-[20px] font-normal leading-[24px] text-white w-full">
              Ask me more about {subtitle.charAt(0).toLowerCase() + subtitle.slice(1)}
            </p>
          )}
          {features.length > 0 && (
            <div className="relative w-full mt-[24px] lg:flex-1 min-h-0">
              <div
                ref={scrollRef}
                data-testid="feature-cards-container"
                className={`flex flex-col w-full h-full gap-[24px] pr-[calc(var(--grid-gutter)+10px)]${features.length > 3 ? ' overflow-y-auto scrollbar-hide' : ' lg:justify-between'}`}
              >
                {features.map((f, i) => {
                  const message = f.query || f.text;
                  return (
                    <button
                      key={i}
                      data-no-chat-close
                      onClick={() => {
                        // eslint-disable-next-line @typescript-eslint/no-explicit-any
                        (window as any).adobeDataLayer?.push({
                          event: 'link click',
                          content: {
                            eventAction: title ?? 'Component Detail',
                            eventCategory: 'Feature Cards',
                            eventDestination: '',
                            eventLabel: f.text,
                          },
                        });
                        stopAvatarSpeech();
                        if (isContactArchitectCard(f)) {
                          openContactModal(context);
                          return;
                        }
                        sendTextMessage(message);
                      }}
                      className="w-full min-h-24 lg:h-24 bg-ocean text-left flex items-center px-[34.85px] py-3 hover-text-underline animate-fade-in overflow-hidden"
                      style={{ animationDelay: `${i * 700}ms`, animationDuration: '600ms', opacity: 0 }}
                    >
                      <span className="w-full text-white text-lg font-medium leading-6 line-clamp-2">
                        {f.text}
                      </span>
                    </button>
                  );
                })}
              </div>
              {thumb.visible && (
                <div
                  aria-hidden
                  className="absolute right-1 w-2 rounded-[12px] bg-[#002c38] border-[0.5px] border-solid border-white pointer-events-none"
                  style={{ top: thumb.top, height: thumb.height }}
                />
              )}
            </div>
          )}
        </div>
      </div>

      {/* ── "Ask another question" + follow-up carousel ── */}
      {followupQuestions && followupQuestions.length > 0 && (
        <div className="mt-[13px] flex flex-col gap-[52px]">

          <div className="flex flex-col gap-[16px]">
            <h2 className="font-body text-[28px] font-bold leading-[34px] text-white">
              Ask another question
            </h2>
            <p className="font-body text-[18px] lg:text-[20px] font-normal leading-[32.5px] text-white">
              Or pick a question below to continue conversation
            </p>
          </div>

          <div>
            <div className="flex items-center gap-[24px] overflow-hidden">
              {visibleFollowups.map((q, i) => (
                <button
                  key={`${page}-${i}`}
                  data-no-chat-close
                  onClick={() => {
                    // eslint-disable-next-line @typescript-eslint/no-explicit-any
                    (window as any).adobeDataLayer?.push({
                      event: 'link click',
                      content: {
                        eventAction: title ?? 'Component Detail',
                        eventCategory: 'Follow-up Questions',
                        eventDestination: '',
                        eventLabel: q,
                      },
                    });
                    stopAvatarSpeech();
                    if (isContactArchitectCard({ query: q })) {
                      openContactModal(context);
                      return;
                    }
                    sendTextMessage(q);
                  }}
                  className="relative shrink-0 w-[312px] h-[86px] px-[20px] py-[31px] flex flex-col justify-center items-start bg-[#003d4f] animate-fade-in hover-text-underline"
                >
                  <div
                    className="absolute inset-0"
                    style={{ backgroundImage: 'linear-gradient(89.25deg, rgba(0,0,0,0.3) 4.82%, rgba(0,0,0,0.1) 117.25%)' }}
                  />
                  <span className="relative text-left text-white font-body text-[20px] font-bold leading-[24px]">
                    {q}
                  </span>
                </button>
              ))}
            </div>

            {followupQuestions.length > visibleCount && (
              <div className="flex items-center gap-[24px] mt-[24px]">
                <button
                  onClick={() => {
                    // eslint-disable-next-line @typescript-eslint/no-explicit-any
                    (window as any).adobeDataLayer?.push({
                      event: 'link click',
                      content: {
                        eventAction: title ?? 'Component Detail',
                        eventCategory: 'Follow-up Questions',
                        eventDestination: '',
                        eventLabel: 'Previous',
                      },
                    });
                    scrollPrev();
                  }}
                  className="w-[32px] h-[32px] flex items-center justify-center text-white hover:opacity-60 transition-opacity"
                  aria-label="Previous questions"
                >
                  <ChevronIcon flip />
                </button>
                <button
                  onClick={() => {
                    // eslint-disable-next-line @typescript-eslint/no-explicit-any
                    (window as any).adobeDataLayer?.push({
                      event: 'link click',
                      content: {
                        eventAction: title ?? 'Component Detail',
                        eventCategory: 'Follow-up Questions',
                        eventDestination: '',
                        eventLabel: 'Next',
                      },
                    });
                    scrollNext();
                  }}
                  className="w-[32px] h-[32px] flex items-center justify-center text-white hover:opacity-60 transition-opacity"
                  aria-label="Next questions"
                >
                  <ChevronIcon />
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
