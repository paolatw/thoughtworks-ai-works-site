'use client';

import { useEffect, useState } from 'react';
import { useVoiceSessionStore } from '@/lib/stores/voice-session-store';
import { playUISound } from '@/utils/soundGenerator';
import { assetPath } from '@/lib/utils';

// Safety net: if the avatar stream stalls and never reports a playing frame,
// reveal the controls anyway after this delay so the user is never permanently
// locked out. Mirrors the greeting-trigger fallback in the session store.
const AVATAR_READY_FALLBACK_MS = 8000;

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
            <div className="flex items-center gap-[8px] md:gap-[12px]">
              {/* Mic status indicator — desktop only */}
              <div className="hidden md:flex h-[33px] px-[17px] py-[9px] border border-white/0 backdrop-blur-[2px] items-center gap-[8px]">
                <div className={`w-2 h-2 rounded-full flex-shrink-0 ${isMuted ? 'bg-gray-400' : 'bg-[#f16079]'}`} />
                <span className="font-['Inter'] text-[12px] font-normal leading-[16px] text-white whitespace-nowrap">
                  {isMuted ? 'Mic Muted' : 'Mic Active'}
                </span>
              </div>

              {/* Volume toggle */}
              <button
                onClick={handleToggleVolume}
                className="w-6 h-6 md:w-[35px] md:h-[35px] border border-white/0 backdrop-blur-[2px] flex items-center justify-center transition-colors hover:bg-[#002c39]"
                title={isVolumeMuted ? 'Unmute volume' : 'Mute volume'}
              >
                <img
                  src={assetPath(isVolumeMuted ? '/images/icons/sound_off.png' : '/images/icons/sound_on.png')}
                  alt=""
                  width={20}
                  height={16}
                />
              </button>

              {/* Mic toggle */}
              <button
                onClick={handleToggleMute}
                className="w-6 h-6 md:w-[33px] md:h-[33px] border border-white/0 backdrop-blur-[2px] flex items-center justify-center transition-colors hover:bg-[#002c39]"
                title={isMuted ? 'Unmute mic' : 'Mute mic'}
              >
                <img
                  src={assetPath(isMuted ? '/images/icons/mic_off.png' : '/images/icons/mic_on.png')}
                  alt=""
                  width={12}
                  height={16}
                />
              </button>

              {/* Chat / waveform toggle */}
              <button
                onClick={handleToggleChat}
                className={`w-6 h-6 md:w-[33px] md:h-[33px] border border-white/0 backdrop-blur-[2px] flex items-center justify-center transition-opacity ${isChatPanelOpen ? 'opacity-40' : ''}`}
                title={isChatPanelOpen ? 'Close chat' : 'Open chat'}
              >
                <IconChat />
              </button>

              {/* End Conversation */}
              <button
                onClick={handleDisconnect}
                className="h-6 md:h-[33px] px-[9px] md:px-[21px] py-[11px] border border-white/0 backdrop-blur-[2px] flex items-center gap-[8px] transition-opacity hover:opacity-70"
                title="End Conversation"
              >
                <IconEnd />
                <span className="font-['Inter'] text-[14px] font-normal leading-[20px] text-white whitespace-nowrap">
                  <span className="hidden md:inline">End Conversation</span>
                  <span className="md:hidden">End</span>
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
