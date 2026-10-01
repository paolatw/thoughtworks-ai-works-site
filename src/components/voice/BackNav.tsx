'use client';

import { useState } from 'react';
import { useVoiceSessionStore } from '@/lib/stores/voice-session-store';
import { BeforeYouGoModal } from '@/components/ui/BeforeYouGoModal';
import { ThankYouModal } from '@/components/ui/ThankYouModal';
import { playUISound } from '@/utils/soundGenerator';

interface BackNavProps {
  /**
   * Extra classes for the wrapping <nav>. Defaults to the standard back-link
   * position used across the experience (beneath the fixed header).
   */
  className?: string;
}

// Sent instead of "stop" so the agent interrupts its answer *without* replying —
// prompts/speak-llm-system-prompt.md has the matching "reply with nothing" rule
// (keep the two in sync). Hidden from the transcript; the visitor never typed it.
export const BACK_INTERRUPT_MESSAGE = '[[back]]';

const DEFAULT_NAV_CLASS =
  'relative z-10 px-[var(--grid-margin)] pt-3 shrink-0';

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
  const sessionState = useVoiceSessionStore((s) => s.sessionState);
  const isMuted = useVoiceSessionStore((s) => s.isMuted);
  const isVolumeMuted = useVoiceSessionStore((s) => s.isVolumeMuted);
  const stopAvatarSpeech = useVoiceSessionStore((s) => s.stopAvatarSpeech);
  const sendTextMessage = useVoiceSessionStore((s) => s.sendTextMessage);
  const agentState = useVoiceSessionStore((s) => s.agentState);
  const avatarParticipant = useVoiceSessionStore((s) => s.avatarParticipant);

  const [showLeaveModal, setShowLeaveModal] = useState(false);
  const [showThankYou, setShowThankYou] = useState(false);

  const hasScene = sceneActive || !!currentScene;
  const isConnected = sessionState === 'connected';

  const handleBack = () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (window as any).adobeDataLayer?.push({
      event: 'link click',
      content: {
        eventAction: 'Navigation',
        eventCategory: 'Back Navigation',
        eventDestination: '',
        eventLabel: 'Back',
      },
    });
    if (hasScene) {
      // Stop the avatar before navigating — otherwise it keeps talking about
      // the scene that's about to disappear. stopAvatarSpeech() only mutes
      // locally (the avatar keeps lip-syncing), so mid-answer we also send a
      // text message, which really interrupts the agent (like ControlBar's
      // Stop button) while the avatar video keeps streaming. Unlike "stop",
      // BACK_INTERRUPT_MESSAGE is answered with silence (prompt rule), is kept
      // out of the transcript (hidden), and its audio stays muted in case the
      // agent says something anyway (silentReply). suppressSceneUpdate keeps
      // the reply's scene (and any late one) from replacing where Back lands.
      //
      // "Mid-answer" includes avatarParticipant.isSpeaking: the agent can
      // already report 'listening' while the avatar is still lip-syncing the
      // buffered tail of its reply. Skipped when idle — nothing to stop.
      if (!isVolumeMuted) playUISound('off', 'avatar');
      stopAvatarSpeech();
      const avatarTalking =
        agentState === 'speaking' || agentState === 'thinking' || !!avatarParticipant?.isSpeaking;
      if (avatarTalking) {
        sendTextMessage(BACK_INTERRUPT_MESSAGE, { suppressSceneUpdate: true, hidden: true, silentReply: true });
      }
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
      <nav className={`flex items-center justify-between ${className ?? DEFAULT_NAV_CLASS}`}>
        <button
          onClick={handleBack}
          className="inline-flex items-center gap-[11px] text-white font-bold font-body text-[18px] leading-[27px] hover-text-underline"
        >
          <div className="rotate-180 shrink-0">
            <svg width="8.4" height="14" viewBox="0 0 8.4 14" fill="none" xmlns="http://www.w3.org/2000/svg">
              <path d="M5.35135 6.9945L0 1.55067L1.52432 0L8.4 6.9945L1.52432 14L0 12.4493L5.35135 7.0055V6.9945Z" fill="white" />
            </svg>
          </div>
          Back
        </button>

        {isConnected && (
          <div className="md:hidden flex items-center gap-[8px]">
            <div className={`w-2 h-2 rounded-full flex-shrink-0 ${isMuted ? 'bg-gray-400' : 'bg-[#f16079]'}`} />
            <span className="font-['Inter'] text-[12px] font-normal leading-[16px] text-white whitespace-nowrap">
              {isMuted ? 'Mic Muted' : 'Mic Active'}
            </span>
          </div>
        )}
      </nav>

      <BeforeYouGoModal
        open={showLeaveModal}
        onClose={() => setShowLeaveModal(false)}
        onLeave={(href) => {
          window.location.href = href;
        }}
        onFormSuccess={() => {
          setShowLeaveModal(false);
          setShowThankYou(true);
        }}
      />
      <ThankYouModal
        open={showThankYou}
        onClose={() => setShowThankYou(false)}
      />
    </>
  );
}
