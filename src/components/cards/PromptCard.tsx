'use client';

import React from 'react';

interface PromptCardProps {
  question: string;
  onClick?: () => void;
}

export const PromptCard: React.FC<PromptCardProps> = ({ question, onClick }) => (
  <button
    onClick={onClick}
    className="group relative w-full h-full overflow-hidden flex flex-col justify-center items-start text-left px-5 py-6 bg-[#003d4f] transition-transform duration-200 hover:scale-[1.02]"
    style={{ cursor: onClick ? 'pointer' : 'default', minHeight: '86px' }}
  >
    {/* Left→right dark gradient overlay (Figma) */}
    <div className="absolute inset-0 bg-gradient-to-l from-black/30 to-black/10 pointer-events-none" />
    <span className="relative font-body text-lg md:text-xl font-bold leading-6 text-white">
      {question}
    </span>
  </button>
);

export default PromptCard;
