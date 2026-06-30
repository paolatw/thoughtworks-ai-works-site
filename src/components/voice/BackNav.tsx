'use client';

import { useState } from 'react';
import { ChevronLeft } from 'lucide-react';
import { useVoiceSessionStore } from '@/lib/stores/voice-session-store';
import { BeforeYouGoModal } from './BeforeYouGoModal';

interface BackNavProps {
  /**
   * Extra classes for the wrapping <nav>. Defaults to the standard back-link
   * position used across the experience (beneath the fixed header).
   */
  className?: string;
}

const DEFAULT_NAV_CLASS =
  'relative z-10 px-4 sm:px-6 md:px-10 lg:px-[43px] pt-3 shrink-0';

/**
 * BackNav — the single, consistent Back control for the whole experience.
 *
 * Behaviour (identical no matter which layout is rendered):
 *   • A scene is active  → navigate to the previous scene. When there is no
 *     scene history, `navigateSceneBack` clears the scene and returns to the
 *     home/landing page.
 *   • On the home page (no scene) → show the "Before you go" modal.
 *
 * This component owns the BeforeYouGoModal so the exit prompt is wired up the
 * same way everywhere it is used.
 */
export function BackNav({ className }: BackNavProps) {
  const navigateSceneBack = useVoiceSessionStore((s) => s.navigateSceneBack);
  const currentScene = useVoiceSessionStore((s) => s.currentScene);
  const sceneActive = useVoiceSessionStore((s) => s.sceneActive);

  const [showLeaveModal, setShowLeaveModal] = useState(false);

  const hasScene = sceneActive || !!currentScene;

  const handleBack = () => {
    if (hasScene) {
      // Go to the previous scene — or, if there's no history, this clears the
      // scene and returns to the home/landing page.
      navigateSceneBack();
    } else {
      // Already home → offer the exit prompt.
      setShowLeaveModal(true);
    }
  };

  return (
    <>
      <nav className={className ?? DEFAULT_NAV_CLASS}>
        <button
          onClick={handleBack}
          className="inline-flex items-center gap-2 md:gap-3.5 text-white text-base md:text-lg font-bold font-body leading-7 hover:text-white/70 transition-colors"
        >
          <ChevronLeft className="w-3.5 h-3.5 stroke-[3]" />
          Back
        </button>
      </nav>

      <BeforeYouGoModal
        open={showLeaveModal}
        onClose={() => setShowLeaveModal(false)}
        onLeave={() => {
          window.location.href = 'https://www.thoughtworks.com/ai/works';
        }}
      />
    </>
  );
}
