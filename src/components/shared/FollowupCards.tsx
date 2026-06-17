'use client';

import { useState, useCallback } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useVoiceSessionStore } from '@/lib/stores/voice-session-store';

const defaultFollowups = [
  'How does AI/works transform development?',
  'What results have you delivered?',
  'Will this work with my stack?',
  'How fast can we go to production?',
  'Are there additional costs involved?',
  'How does the control plane work?',
];

interface FollowupCardsProps {
  questions?: string[];
  title?: string;
  subtitle?: string;
}

export function FollowupCards({
  questions,
  title = 'Ask another question',
  subtitle = 'Or pick a question below to continue conversation',
}: FollowupCardsProps) {
  const tellAgent = useVoiceSessionStore((s) => s.tellAgent);
  const allQuestions = questions && questions.length > 0
    ? questions
    : defaultFollowups;

  const visibleCount = 3;
  const [page, setPage] = useState(0);
  const maxPage = Math.max(0, Math.ceil(allQuestions.length / visibleCount) - 1);
  const startIdx = page * visibleCount;
  const visible = allQuestions.slice(startIdx, startIdx + visibleCount);

  const scrollPrev = useCallback(() => {
    setPage((p) => (p > 0 ? p - 1 : maxPage));
  }, [maxPage]);

  const scrollNext = useCallback(() => {
    setPage((p) => (p < maxPage ? p + 1 : 0));
  }, [maxPage]);

  return (
    <div className="mt-10 sm:mt-12">
      <h2 className="font-body text-[24px] sm:text-[28px] md:text-[30px] font-bold leading-8 text-white">
        {title}
      </h2>
      <p className="font-body text-base sm:text-lg md:text-[20px] font-normal leading-8 text-white mt-2 sm:mt-3">
        {subtitle}
      </p>

      <div className="mt-5 sm:mt-6">
        <div className="flex gap-4 sm:gap-6 overflow-hidden">
          {visible.map((q, idx) => (
            <button
              key={`${page}-${idx}`}
              onClick={() => tellAgent(q)}
              className="flex-1 min-w-0 text-left px-5 py-6 bg-cyan-950 hover:bg-cyan-900/80 transition-colors duration-200 animate-fade-in"
            >
              <span className="font-body text-lg sm:text-xl font-bold text-white leading-6">
                {q}
              </span>
            </button>
          ))}
        </div>

        {allQuestions.length > visibleCount && (
          <div className="flex justify-end gap-2 mt-3">
            <button
              onClick={scrollPrev}
              className="w-8 h-8 bg-cyan-950 flex items-center justify-center hover:bg-cyan-900 transition-colors"
            >
              <ChevronLeft className="w-4 h-4 text-white" />
            </button>
            <button
              onClick={scrollNext}
              className="w-8 h-8 bg-cyan-950 flex items-center justify-center hover:bg-cyan-900 transition-colors"
            >
              <ChevronRight className="w-4 h-4 text-white" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
