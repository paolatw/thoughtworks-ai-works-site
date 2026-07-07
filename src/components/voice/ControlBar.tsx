'use client';

import { useEffect, useState } from 'react';
import { useVoiceSessionStore } from '@/lib/stores/voice-session-store';
import { playUISound } from '@/utils/soundGenerator';
import { assetPath } from '@/lib/utils';

// Safety net: if the avatar stream stalls and never reports a playing frame,
// reveal the controls anyway after this delay so the user is never permanently
// locked out. Mirrors the greeting-trigger fallback in the session store.
const AVATAR_READY_FALLBACK_MS = 8000;

/* ── Figma icons (node 1043-6291) ── */
function IconVolume() {
  return (
    <svg width="20" height="16" viewBox="0 0 20 16" fill="none" xmlns="http://www.w3.org/2000/svg">
      {/* speaker cone */}
      <path d="M9.41 1.09C9.77 1.25 10 1.61 10 2V14C10 14.39 9.77 14.75 9.41 14.91C9.05 15.08 8.63 15.01 8.33 14.75L4.12 11H2C0.9 11 0 10.1 0 9V7C0 5.9 0.9 5 2 5H4.12L8.33 1.25C8.63 0.99 9.05 0.93 9.41 1.09Z" fill="white" />
      {/* outer arc */}
      <path d="M16.68 1.02C18.7 2.67 20 5.18 20 8C20 10.82 18.7 13.34 16.68 14.98C16.35 15.25 15.88 15.2 15.62 14.88C15.36 14.55 15.41 14.08 15.73 13.82C17.42 12.44 18.5 10.35 18.5 8C18.5 5.65 17.42 3.56 15.73 2.18C15.41 1.92 15.36 1.44 15.62 1.12C15.88 0.8 16.35 0.75 16.68 1.02Z" fill="white" />
      {/* middle arc */}
      <path d="M14.78 3.34C16.13 4.44 17 6.12 17 8C17 9.88 16.13 11.56 14.78 12.66C14.46 12.92 13.99 12.87 13.73 12.55C13.47 12.23 13.52 11.75 13.84 11.49C14.85 10.67 15.5 9.41 15.5 8C15.5 6.59 14.85 5.33 13.84 4.51C13.52 4.24 13.47 3.77 13.73 3.45C13.99 3.13 14.46 3.08 14.78 3.34Z" fill="white" />
      {/* inner arc */}
      <path d="M12.89 5.67C13.57 6.22 14 7.06 14 8C14 8.94 13.57 9.78 12.89 10.33C12.57 10.59 12.1 10.54 11.84 10.22C11.58 9.9 11.63 9.43 11.95 9.16C12.28 8.89 12.5 8.47 12.5 8C12.5 7.53 12.28 7.11 11.95 6.84C11.63 6.57 11.58 6.1 11.84 5.78C12.1 5.46 12.57 5.41 12.89 5.67Z" fill="white" />
    </svg>
  );
}

function IconMic() {
  return (
    <svg width="12" height="16" viewBox="0 0 12 16" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path d="M6 0C4.34375 0 3 1.34375 3 3V8C3 9.65625 4.34375 11 6 11C7.65625 11 9 9.65625 9 8V3C9 1.34375 7.65625 0 6 0ZM2 6.75C2 6.33437 1.66563 6 1.25 6C0.834375 6 0.5 6.33437 0.5 6.75V8C0.5 10.7844 2.56875 13.0844 5.25 13.45V14.5H3.75C3.33437 14.5 3 14.8344 3 15.25C3 15.6656 3.33437 16 3.75 16H6H8.25C8.66563 16 9 15.6656 9 15.25C9 14.8344 8.66563 14.5 8.25 14.5H6.75V13.45C9.43125 13.0844 11.5 10.7844 11.5 8V6.75C11.5 6.33437 11.1656 6 10.75 6C10.3344 6 10 6.33437 10 6.75V8C10 10.2094 8.20937 12 6 12C3.79063 12 2 10.2094 2 8V6.75Z" fill="white" />
    </svg>
  );
}

function IconChat() {
  return (
    <svg width="22" height="22" viewBox="0 0 22 22" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path d="M4.51819 17.4818C2.85935 15.823 1.83333 13.5313 1.83333 11C1.83333 5.93739 5.93739 1.83333 11 1.83333C16.0626 1.83333 20.1667 5.93739 20.1667 11C20.1667 16.0626 16.0626 20.1667 11 20.1667H1.83333L4.51819 17.4818ZM10.0833 5.5V16.5H11.9167V5.5H10.0833ZM6.41667 8.25V13.75H8.25V8.25H6.41667ZM13.75 8.25V13.75H15.5833V8.25H13.75Z" fill="white" />
    </svg>
  );
}

function IconEnd() {
  return (
    <svg width="10.5" height="14" viewBox="0 0 10.5 14" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path d="M9.36797 4.11797C9.70977 3.77617 9.70977 3.22109 9.36797 2.8793C9.02617 2.5375 8.47109 2.5375 8.1293 2.8793L5.25 5.76133L2.36797 2.88203C2.02617 2.54023 1.47109 2.54023 1.1293 2.88203C0.7875 3.22383 0.7875 3.77891 1.1293 4.1207L4.01133 7L1.13203 9.88203C0.790234 10.2238 0.790234 10.7789 1.13203 11.1207C1.47383 11.4625 2.02891 11.4625 2.3707 11.1207L5.25 8.23867L8.13203 11.118C8.47383 11.4598 9.02891 11.4598 9.3707 11.118C9.7125 10.7762 9.7125 10.2211 9.3707 9.8793L6.48867 7L9.36797 4.11797Z" fill="white" />
    </svg>
  );
}

export function ControlBar() {
  const sessionState = useVoiceSessionStore((s) => s.sessionState);
  const isMuted = useVoiceSessionStore((s) => s.isMuted);
  const isVolumeMuted = useVoiceSessionStore((s) => s.isVolumeMuted);
  const isChatPanelOpen = useVoiceSessionStore((s) => s.isChatPanelOpen);
  const disconnect = useVoiceSessionStore((s) => s.disconnect);
  const toggleMute = useVoiceSessionStore((s) => s.toggleMute);
  const toggleVolume = useVoiceSessionStore((s) => s.toggleVolume);
  const toggleChatPanel = useVoiceSessionStore((s) => s.toggleChatPanel);
  const activateMicrophone = useVoiceSessionStore((s) => s.activateMicrophone);

  // Avatar load state — used to gate the controls so nothing interactive appears
  // until the avatar is fully loaded and playing.
  const avatarEnabled = useVoiceSessionStore((s) => s.avatarEnabled);
  const avatarVisible = useVoiceSessionStore((s) => s.avatarVisible);
  const avatarVideoReady = useVoiceSessionStore((s) => s.avatarVideoReady);

  const isConnected = sessionState === 'connected';

  // The avatar is "fully loaded" only once its <video> element has actually
  // started playing (avatarVideoReady === true) — NOT when the LiveKit track is
  // first received ("Avatar worker track received" log), which fires before any
  // frame has decoded. When no avatar is enabled/visible there's nothing to wait
  // for, so the controls are ready as soon as the session connects.
  const avatarPending = isConnected && avatarEnabled && avatarVisible && !avatarVideoReady;

  // Safety-net fallback: if the avatar never reports a playing frame, reveal the
  // controls anyway so the user is never permanently blocked.
  const [fallbackReady, setFallbackReady] = useState(false);
  useEffect(() => {
    if (!avatarPending) {
      setFallbackReady(false);
      return;
    }
    const timer = setTimeout(() => setFallbackReady(true), AVATAR_READY_FALLBACK_MS);
    return () => clearTimeout(timer);
  }, [avatarPending]);

  // Controls (and the live microphone) are only ready once the avatar is fully
  // loaded — or the safety-net fallback fires.
  const controlsReady = isConnected && (!avatarPending || fallbackReady);

  // Activate the microphone for real only once the controls become ready. The
  // mic is intentionally left inactive at connect time (see the store) so it
  // never captures audio before the avatar is on screen and its mute button is
  // available to the user.
  useEffect(() => {
    if (controlsReady) {
      void activateMicrophone();
    }
  }, [controlsReady, activateMicrophone]);

  const handleToggleChat = () => {
    playUISound(isChatPanelOpen ? 'off' : 'on', 'chat');
    toggleChatPanel();
  };

  const handleToggleMute = () => {
    playUISound(isMuted ? 'on' : 'off', 'mic');
    toggleMute();
  };

  const handleToggleVolume = () => {
    playUISound(isVolumeMuted ? 'on' : 'off', 'mic');
    toggleVolume();
  };

  const handleDisconnect = () => {
    playUISound('off', 'avatar');
    disconnect();
  };

  const zIndex = isChatPanelOpen ? 'z-[100]' : 'z-[60]';

  if (isConnected) {
    return (
      <header
        className={`fixed top-0 left-0 right-0 ${zIndex} h-16 md:h-20 bg-transparent border-b border-cyan-800`}
      >
        <div className="h-full px-[var(--grid-margin)] flex items-center justify-between overflow-hidden">
          <img
            src={assetPath('/images/logos/thoughtworks.svg')}
            alt="Thoughtworks"
            className="h-6 sm:h-8 w-auto"
          />

          {/* Interactive controls — hidden entirely until the avatar is fully
              loaded. Only the Thoughtworks logo shows while we wait. */}
          {controlsReady && (
            <div className="flex items-center gap-[12px]">
              {/* Mic status indicator */}
              <div className="h-[33px] px-[17px] py-[9px] border border-white/0 backdrop-blur-[2px] flex items-center gap-[8px]">
                <div className={`w-2 h-2 rounded-full flex-shrink-0 ${isMuted ? 'bg-gray-400' : 'bg-[#f16079]'}`} />
                <span className="font-['Inter'] text-[12px] font-normal leading-[16px] text-white whitespace-nowrap">
                  {isMuted ? 'Mic Muted' : 'Mic Active'}
                </span>
              </div>

              {/* Volume toggle */}
              <button
                onClick={handleToggleVolume}
                className={`w-[35px] h-[35px] bg-[#002c39] border border-white/0 backdrop-blur-[2px] flex items-center justify-center transition-opacity ${isVolumeMuted ? 'opacity-40' : ''}`}
                title={isVolumeMuted ? 'Unmute volume' : 'Mute volume'}
              >
                <IconVolume />
              </button>

              {/* Mic toggle */}
              <button
                onClick={handleToggleMute}
                className={`w-[33px] h-[33px] border border-white/0 backdrop-blur-[2px] flex items-center justify-center transition-opacity ${isMuted ? 'opacity-40' : ''}`}
                title={isMuted ? 'Unmute mic' : 'Mute mic'}
              >
                <IconMic />
              </button>

              {/* Chat / waveform toggle */}
              <button
                onClick={handleToggleChat}
                className={`w-[33px] h-[33px] border border-white/0 backdrop-blur-[2px] flex items-center justify-center transition-opacity ${isChatPanelOpen ? 'opacity-40' : ''}`}
                title={isChatPanelOpen ? 'Close chat' : 'Open chat'}
              >
                <IconChat />
              </button>

              {/* End Conversation */}
              <button
                onClick={handleDisconnect}
                className="h-[33px] px-[21px] py-[11px] border border-white/0 backdrop-blur-[2px] flex items-center gap-[8px] transition-opacity hover:opacity-70"
                title="End Conversation"
              >
                <IconEnd />
                <span className="font-['Inter'] text-[14px] font-normal leading-[20px] text-white whitespace-nowrap">
                  End Conversation
                </span>
              </button>
            </div>
          )}
        </div>
      </header>
    );
  }

  return null;
}
