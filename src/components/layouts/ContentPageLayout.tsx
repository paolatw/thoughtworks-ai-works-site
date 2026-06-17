'use client';

import type { LayoutProps } from './types';

/**
 * ContentPageLayout — Figma Design 1
 *
 * Renders a title, subtitle, and one or more text sections.
 * Each section has a heading, summary paragraph, and body text
 * where semicolons in the body become line breaks.
 */
export function ContentPageLayout({ cards, title, subtitle }: LayoutProps) {
  const sections = cards.filter((c) => c.type === 'section');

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

      {/* Sections */}
      <div className="flex flex-col gap-10">
        {sections.map((section: any, idx: number) => (
          <article key={idx} className="flex flex-col gap-4">
            {section.heading && (
              <h2 className="font-display text-[20px] sm:text-[22px] md:text-[24px] font-bold leading-snug text-white">
                {section.heading}
              </h2>
            )}
            {section.summary && (
              <p className="font-body text-base sm:text-lg md:text-[20px] font-normal leading-relaxed text-white/90">
                {section.summary}
              </p>
            )}
            {section.body && (
              <div className="flex flex-col gap-2">
                {section.body.split(';').map((line: string, i: number) => (
                  <p
                    key={i}
                    className="font-body text-sm sm:text-base md:text-[18px] font-normal leading-relaxed text-white/70"
                  >
                    {line.trim()}
                  </p>
                ))}
              </div>
            )}
          </article>
        ))}
      </div>
    </div>
  );
}
