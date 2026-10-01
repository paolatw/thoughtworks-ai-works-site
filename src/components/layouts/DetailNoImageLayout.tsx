'use client';

import { useState, useCallback } from 'react';
import type { LayoutProps } from './types';
import { useVoiceSessionStore } from '@/lib/stores/voice-session-store';
import { isContactArchitectCard } from '@/lib/contactArchitect';

/**
 * DetailNoImageLayout — Figma node 6498-1645 ("Developer experience in AI/works™").
 *
 * Same content as ComponentDetailLayout (title + subtitle + feature pills +
 * follow-up carousel) but with no hero image column — the feature list spans
 * the full content width instead of sharing a two-column grid with an image.
 *
 * Reserved for Agent/works scenes whose answer doesn't point to one specific
 * Agent/works component (see the `layout:detail-no-image` rules in
 * prompts/show-llm-system-prompt.md and speak-llm-system-prompt.md).
 *
 * Also the substitution target for `component-detail` and
 * `components-overview` scenes once Agent/works is the resolved active
 * product (see SceneManager's SUBSTITUTE_LAYOUT_FOR_CONTEXT) — including the
 * context-free two-product picker/off-topic decline scenes, which carry
 * `component` cards rather than `feature` cards. Both shapes render as the
 * same full-width pill button here.
 *
 * DSL fields: same as component-detail, minus `image:`.
 *   title:          Main heading  (Bitter Bold 34px)
 *   subtitle:       Page subtitle (Inter Regular 24px)
 *   feature|t|q     Bullet items, full width (clickable)
 *   component|n|d|i|q  Same, from a substituted components-overview scene
 *                      (uses `name`/`query`; `desc`/`image` are unused here)
 *   contact|label   Reserved "contact an architect" pill (see src/lib/contactArchitect.ts)
 *   followup|q      Follow-up question cards in the bottom carousel
 */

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

export function DetailNoImageLayout({ cards, title, subtitle, followupQuestions, context }: LayoutProps) {
  const sendTextMessage = useVoiceSessionStore((s) => s.sendTextMessage);
  const stopAvatarSpeech = useVoiceSessionStore((s) => s.stopAvatarSpeech);
  const openContactModal = useVoiceSessionStore((s) => s.openContactModal);
  const features = cards.filter(
    (c) => c.type === 'feature' || c.type === 'contact' || c.type === 'component',
  );

  const visibleCount = 3;
  const [page, setPage] = useState(0);
  const maxPage = followupQuestions ? Math.max(0, Math.ceil(followupQuestions.length / visibleCount) - 1) : 0;
  const visibleFollowups = followupQuestions?.slice(page * visibleCount, page * visibleCount + visibleCount) ?? [];
  const scrollPrev = useCallback(() => setPage((p) => (p > 0 ? p - 1 : maxPage)), [maxPage]);
  const scrollNext = useCallback(() => setPage((p) => (p < maxPage ? p + 1 : 0)), [maxPage]);

  return (
    <div className="flex flex-col">

      {/* ── Full-width title ── */}
      {title && (
        <h1 className="font-display text-2xl font-bold leading-7 text-white mb-[24px] lg:text-[34px] lg:leading-[40.8px]">
          {title}
        </h1>
      )}

      {/* ── Full-width column — no hero image, so the feature list uses the
            whole content width instead of sharing a two-column grid. ── */}
      <div className="flex flex-col items-start w-full">
        {subtitle && (
          <p className="font-body text-[18px] lg:text-[20px] font-normal leading-[24px] text-white w-full">
            Ask me more about {subtitle.charAt(0).toLowerCase() + subtitle.slice(1)}
          </p>
        )}
        {features.length > 0 && (
          <div
            data-testid="feature-cards-container"
            className="flex flex-col w-full gap-[var(--grid-gutter)] mt-[24px]"
          >
            {features.map((f, i) => {
              // `feature` cards carry `text`; substituted `component` cards
              // (the picker/off-topic-decline scenes) carry `name` instead.
              const label = f.text ?? f.name;
              const message = f.query || f.text || f.name;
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
                        eventLabel: label,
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
                    {label}
                  </span>
                </button>
              );
            })}
          </div>
        )}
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
