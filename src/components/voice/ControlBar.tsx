'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useVoiceSessionStore } from '@/lib/stores/voice-session-store';
import { playUISound } from '@/utils/soundGenerator';
import { assetPath } from '@/lib/utils';
import { BeforeYouGoModal } from '@/components/ui/BeforeYouGoModal';
import { ThankYouModal } from '@/components/ui/ThankYouModal';
import { ThinkingIndicator } from './ThinkingIndicator';

// Safety net: if the avatar stream stalls and never reports a playing frame,
// reveal the controls anyway after this delay so the user is never permanently
// locked out. This is purely a UI-reveal fallback — a slow-to-render video
// frame is normal (HeyGen cold start, browser decode latency) and is NOT
// treated as a connection failure. See AVATAR_CONNECTION_FAILURE_MS below for
// that.
const AVATAR_READY_FALLBACK_MS = 8000;

// Genuine failure signal: if the avatar's video track was never even
// subscribed (not just "subscribed but not yet playing") this long after
// connecting, the HeyGen worker likely never joined at all — that's treated
// as a real connection failure and reported so the app can show the
// "service unavailable" modal and retry. Deliberately longer and a stronger
// signal than AVATAR_READY_FALLBACK_MS so a merely slow-to-render (but
// healthy) connection never gets misdiagnosed as broken and force-reconnected
// mid-greeting.
const AVATAR_CONNECTION_FAILURE_MS = 20000;

// AVATAR_CONNECTION_FAILURE_MS's watchdog stops watching the instant a video
// track subscribes — a track that arrives but never decodes a frame (HeyGen-
// side mute, stuck decoder) would otherwise go undetected forever, since the
// voice/audio session stays fully healthy. These two timers start a second,
// independent window once a track exists: first a cheap, silent self-heal
// (re-attach the track once), then — only if that didn't help — a
// non-blocking "video unavailable" indicator. Deliberately does NOT escalate
// to reportAvatarConnectionFailure()/reconnect: that would tear down a
// healthy voice session over a video-only problem, repeating the exact
// duplicate-greeting regression AVATAR_CONNECTION_FAILURE_MS was narrowed to
// avoid.
const AVATAR_VIDEO_SELF_HEAL_MS = 9000;
const AVATAR_VIDEO_STALLED_MS = 18000;

// How long the "Stop speaking" onboarding tooltip stays visible once the
// controls first become ready.
const STOP_TOOLTIP_VISIBLE_MS = 4000;

// How long the mouse must dwell over the Stop button before the tooltip
// reappears on hover.
const STOP_TOOLTIP_HOVER_DELAY_MS = 1000;

function IconStop() {
  return (
    <svg className="w-3.5 h-3.5 md:w-5 md:h-5" viewBox="0 0 20 20" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path d="M10 20C4.47715 20 0 15.5228 0 10C0 4.47715 4.47715 0 10 0C15.5228 0 20 4.47715 20 10C20 15.5228 15.5228 20 10 20ZM10 18C14.4183 18 18 14.4183 18 10C18 5.58172 14.4183 2 10 2C5.58172 2 2 5.58172 2 10C2 14.4183 5.58172 18 10 18ZM7 7H13V13H7V7Z" fill="white"/>
    </svg>
  );
}

function IconMicOn() {
  return (
    <svg className="w-3 h-4 md:w-3 md:h-4" viewBox="0 0 12 16" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path d="M6 0C4.34375 0 3 1.34375 3 3V8C3 9.65625 4.34375 11 6 11C7.65625 11 9 9.65625 9 8V3C9 1.34375 7.65625 0 6 0Z" fill="white"/>
      <path d="M2 6.75C2 6.33437 1.66563 6 1.25 6C0.83437 6 0.5 6.33437 0.5 6.75V8C0.5 10.7844 2.56875 13.0844 5.25 13.45V14.5H3.75C3.33437 14.5 3 14.8344 3 15.25C3 15.6656 3.33437 16 3.75 16H8.25C8.66563 16 9 15.6656 9 15.25C9 14.8344 8.66563 14.5 8.25 14.5H6.75V13.45C9.43125 13.0844 11.5 10.7844 11.5 8V6.75C11.5 6.33437 11.1656 6 10.75 6C10.3344 6 10 6.33437 10 6.75V8C10 10.2094 8.20937 12 6 12C3.79063 12 2 10.2094 2 8V6.75Z" fill="white"/>
    </svg>
  );
}

function IconMicOff() {
  return (
    <svg className="w-3 h-4 md:w-3 md:h-4" viewBox="0 0 12 16" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path d="M6 0C4.34375 0 3 1.34375 3 3V8C3 9.65625 4.34375 11 6 11C7.65625 11 9 9.65625 9 8V3C9 1.34375 7.65625 0 6 0Z" fill="white"/>
      <path d="M2 6.75C2 6.33437 1.66563 6 1.25 6C0.83437 6 0.5 6.33437 0.5 6.75V8C0.5 10.7844 2.56875 13.0844 5.25 13.45V14.5H3.75C3.33437 14.5 3 14.8344 3 15.25C3 15.6656 3.33437 16 3.75 16H8.25C8.66563 16 9 15.6656 9 15.25C9 14.8344 8.66563 14.5 8.25 14.5H6.75V13.45C9.43125 13.0844 11.5 10.7844 11.5 8V6.75C11.5 6.33437 11.1656 6 10.75 6C10.3344 6 10 6.33437 10 6.75V8C10 10.2094 8.20937 12 6 12C3.79063 12 2 10.2094 2 8V6.75Z" fill="white"/>
      <line x1="1" y1="15" x2="11" y2="1" stroke="white" strokeWidth="1.5" strokeLinecap="round"/>
    </svg>
  );
}

function IconSoundOn() {
  return (
    <svg className="w-3.5 h-[11px] md:w-5 md:h-4" viewBox="0 0 20 16" fill="none" xmlns="http://www.w3.org/2000/svg">
      {/* Outer arc */}
      <path d="M16.675 1.01604C18.7031 2.66604 20 5.18166 20 8.00041C20 10.8192 18.7031 13.3379 16.675 14.9848C16.3531 15.2473 15.8812 15.1973 15.6187 14.8754C15.3562 14.5535 15.4062 14.0817 15.7281 13.8192C17.4219 12.4442 18.5 10.3504 18.5 8.00041C18.5 5.65041 17.4219 3.55666 15.7281 2.17854C15.4062 1.91604 15.3594 1.44416 15.6187 1.12229C15.8781 0.800413 16.3531 0.753538 16.675 1.01291Z" fill="white"/>
      {/* Middle arc */}
      <path d="M14.7844 3.34416C16.1344 4.44416 17 6.12229 17 8.00041C17 9.87853 16.1344 11.5567 14.7844 12.6567C14.4625 12.9192 13.9906 12.8692 13.7281 12.5473C13.4656 12.2254 13.5156 11.7535 13.8375 11.491C14.8531 10.666 15.5 9.40979 15.5 8.00041C15.5 6.59104 14.8531 5.33479 13.8375 4.50666C13.5156 4.24416 13.4687 3.77229 13.7281 3.45041C13.9875 3.12853 14.4625 3.08166 14.7844 3.34104Z" fill="white"/>
      {/* Inner arc */}
      <path d="M12.8938 5.67229C13.5656 6.22229 14 7.05979 14 8.00041C14 8.94104 13.5656 9.77854 12.8938 10.3285C12.5719 10.591 12.1 10.541 11.8375 10.2192C11.575 9.8974 11.625 9.42541 11.9469 9.16291C12.2844 8.88791 12.5 8.46916 12.5 8.00041C12.5 7.53166 12.2844 7.11291 11.9469 6.83479C11.625 6.57229 11.5781 6.10041 11.8375 5.77854C12.0969 5.45667 12.5719 5.40979 12.8938 5.66916Z" fill="white"/>
      {/* Speaker body */}
      <path d="M9.40938 1.08791C9.76875 1.25041 10 1.60666 10 2.00041V14.0004C10 14.3942 9.76875 14.7504 9.40938 14.9129C9.05001 15.0754 8.62813 15.0098 8.33438 14.7473L4.11875 11.0004H2C0.896875 11.0004 0 10.1035 0 9.00041V7.00041C0 5.89729 0.896875 5.00041 2 5.00041H4.11875L8.33438 1.25354C8.62813 0.991038 9.05 0.928538 9.40938 1.08791Z" fill="white"/>
    </svg>
  );
}

function IconSoundOff() {
  return (
    <svg className="w-3.5 h-[11px] md:w-5 md:h-4" viewBox="0 0 20 16" fill="none" xmlns="http://www.w3.org/2000/svg">
      {/* Speaker body */}
      <path d="M9.40938 1.08791C9.76875 1.25041 10 1.60666 10 2.00041V14.0004C10 14.3942 9.76875 14.7504 9.40938 14.9129C9.05001 15.0754 8.62813 15.0098 8.33438 14.7473L4.11875 11.0004H2C0.896875 11.0004 0 10.1035 0 9.00041V7.00041C0 5.89729 0.896875 5.00041 2 5.00041H4.11875L8.33438 1.25354C8.62813 0.991038 9.05 0.928538 9.40938 1.08791Z" fill="white"/>
      {/* X mark where waves would be */}
      <line x1="12" y1="4.5" x2="19" y2="11.5" stroke="white" strokeWidth="1.5" strokeLinecap="round"/>
      <line x1="19" y1="4.5" x2="12" y2="11.5" stroke="white" strokeWidth="1.5" strokeLinecap="round"/>
    </svg>
  );
}

function IconChat() {
  return (
    <svg className="w-3.5 h-3.5 md:w-[22px] md:h-[22px]" viewBox="0 0 22 22" fill="none" xmlns="http://www.w3.org/2000/svg">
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
  const router = useRouter();
  const sessionState = useVoiceSessionStore((s) => s.sessionState);
  const isMuted = useVoiceSessionStore((s) => s.isMuted);
  const isVolumeMuted = useVoiceSessionStore((s) => s.isVolumeMuted);
  const isChatPanelOpen = useVoiceSessionStore((s) => s.isChatPanelOpen);
  const disconnect = useVoiceSessionStore((s) => s.disconnect);
  const clearScene = useVoiceSessionStore((s) => s.clearScene);
  const toggleMute = useVoiceSessionStore((s) => s.toggleMute);
  const toggleVolume = useVoiceSessionStore((s) => s.toggleVolume);
  const toggleChatPanel = useVoiceSessionStore((s) => s.toggleChatPanel);
  const activateMicrophone = useVoiceSessionStore((s) => s.activateMicrophone);
  const sendTextMessage = useVoiceSessionStore((s) => s.sendTextMessage);
  const reportAvatarConnectionFailure = useVoiceSessionStore((s) => s.reportAvatarConnectionFailure);

  // Avatar load state — used to gate the controls so nothing interactive appears
  // until the avatar is fully loaded and playing.
  const avatarEnabled = useVoiceSessionStore((s) => s.avatarEnabled);
  const avatarVisible = useVoiceSessionStore((s) => s.avatarVisible);
  const avatarVideoReady = useVoiceSessionStore((s) => s.avatarVideoReady);
  const avatarVideoTrack = useVoiceSessionStore((s) => s.avatarVideoTrack);
  const avatarVideoStalled = useVoiceSessionStore((s) => s.avatarVideoStalled);
  const reattachAvatarVideo = useVoiceSessionStore((s) => s.reattachAvatarVideo);
  const reportAvatarVideoStalled = useVoiceSessionStore((s) => s.reportAvatarVideoStalled);

  const isConnected = sessionState === 'connected';

  // The avatar is "fully loaded" only once its <video> element has actually
  // started playing (avatarVideoReady === true) — NOT when the LiveKit track is
  // first received ("Avatar worker track received" log), which fires before any
  // frame has decoded. When no avatar is enabled/visible there's nothing to wait
  // for, so the controls are ready as soon as the session connects.
  const avatarPending = isConnected && avatarEnabled && avatarVisible && !avatarVideoReady;

  // Safety-net fallback: if the avatar never reports a playing frame, reveal the
  // controls anyway so the user is never permanently blocked. This is a UI-only
  // concern — it does NOT imply the connection failed (see below).
  const [fallbackReady, setFallbackReady] = useState(false);
  const [showLeaveModal, setShowLeaveModal] = useState(false);
  const [showThankYou, setShowThankYou] = useState(false);
  useEffect(() => {
    if (!avatarPending) {
      setFallbackReady(false);
      return;
    }
    const timer = setTimeout(() => setFallbackReady(true), AVATAR_READY_FALLBACK_MS);
    return () => clearTimeout(timer);
  }, [avatarPending]);

  // Genuine avatar-connection-failure detection: only fires if the avatar's
  // video track was NEVER subscribed at all (the HeyGen worker never joined),
  // not merely because the browser hasn't rendered a frame yet. A track that
  // has arrived but is still decoding is healthy and must not be torn down —
  // doing so was killing in-progress (and in-progress-greeting) sessions and
  // forcing a full reconnect that re-dispatched a duplicate greeting.
  const avatarTrackMissing = isConnected && avatarEnabled && avatarVisible && !avatarVideoTrack;
  useEffect(() => {
    if (!avatarTrackMissing) return;
    const timer = setTimeout(() => {
      reportAvatarConnectionFailure();
    }, AVATAR_CONNECTION_FAILURE_MS);
    return () => clearTimeout(timer);
  }, [avatarTrackMissing, reportAvatarConnectionFailure]);

  // Video-health watchdog: fills the gap left by avatarTrackMissing above,
  // which stops watching the instant a track subscribes. Tracks whether a
  // subscribed video track ever renders a frame; if not, self-heals once,
  // then reports a stall for a non-blocking UI indicator (never a reconnect —
  // see the constants' comment above).
  const avatarVideoUnhealthy = isConnected && avatarEnabled && avatarVisible && !!avatarVideoTrack && !avatarVideoReady;
  useEffect(() => {
    if (!avatarVideoUnhealthy) return;
    const selfHealTimer = setTimeout(reattachAvatarVideo, AVATAR_VIDEO_SELF_HEAL_MS);
    const stalledTimer = setTimeout(reportAvatarVideoStalled, AVATAR_VIDEO_STALLED_MS);
    return () => {
      clearTimeout(selfHealTimer);
      clearTimeout(stalledTimer);
    };
  }, [avatarVideoUnhealthy, avatarVideoTrack, reattachAvatarVideo, reportAvatarVideoStalled]);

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

  // Onboarding tooltip on the Stop button — shown once controls become ready
  // (auto-dismissed after STOP_TOOLTIP_VISIBLE_MS), and again on any hover
  // that dwells for STOP_TOOLTIP_HOVER_DELAY_MS without a click. Rendered as
  // a fixed-position element measured off the button's own rect (rather than
  // absolutely positioned inside the header) because the header has
  // `overflow-hidden`, which would otherwise clip it.
  const stopButtonRef = useRef<HTMLDivElement>(null);
  const hoverTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [stopButtonCenterX, setStopButtonCenterX] = useState<number | null>(null);
  const [loadTooltipActive, setLoadTooltipActive] = useState(false);
  const [hoverTooltipActive, setHoverTooltipActive] = useState(false);
  const showStopTooltip = loadTooltipActive || hoverTooltipActive;

  useEffect(() => {
    if (!controlsReady) return;
    const measure = () => {
      const rect = stopButtonRef.current?.getBoundingClientRect();
      if (rect) setStopButtonCenterX(rect.left + rect.width / 2);
    };
    measure();
    window.addEventListener('resize', measure);
    setLoadTooltipActive(true);
    const timer = setTimeout(() => setLoadTooltipActive(false), STOP_TOOLTIP_VISIBLE_MS);
    return () => {
      window.removeEventListener('resize', measure);
      clearTimeout(timer);
    };
  }, [controlsReady]);

  const handleStopMouseEnter = () => {
    hoverTimerRef.current = setTimeout(() => setHoverTooltipActive(true), STOP_TOOLTIP_HOVER_DELAY_MS);
  };
  const handleStopMouseLeave = () => {
    if (hoverTimerRef.current) {
      clearTimeout(hoverTimerRef.current);
      hoverTimerRef.current = null;
    }
    setHoverTooltipActive(false);
  };

  const handleToggleChat = () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (window as any).adobeDataLayer?.push({
      event: 'link click',
      content: {
        eventAction: 'Control Bar',
        eventCategory: 'Chat',
        eventDestination: '',
        eventLabel: isChatPanelOpen ? 'Close chat' : 'Open chat',
      },
    });
    if (!isVolumeMuted) playUISound(isChatPanelOpen ? 'off' : 'on', 'chat');
    toggleChatPanel();
  };

  const handleToggleMute = () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (window as any).adobeDataLayer?.push({
      event: 'link click',
      content: {
        eventAction: 'Control Bar',
        eventCategory: 'Media Controls',
        eventDestination: '',
        eventLabel: isMuted ? 'Unmute mic' : 'Mute mic',
      },
    });
    if (!isVolumeMuted) playUISound(isMuted ? 'on' : 'off', 'mic');
    toggleMute();
  };

  const handleStopSpeaking = () => {
    // A click means the hover-dwell tooltip should never appear for this hover.
    if (hoverTimerRef.current) {
      clearTimeout(hoverTimerRef.current);
      hoverTimerRef.current = null;
    }
    setHoverTooltipActive(false);

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (window as any).adobeDataLayer?.push({
      event: 'link click',
      content: {
        eventAction: 'Control Bar',
        eventCategory: 'Media Controls',
        eventDestination: '',
        eventLabel: 'Stop speaking',
      },
    });
    if (!isVolumeMuted) playUISound('off', 'avatar');
    sendTextMessage('stop', { suppressSceneUpdate: true });
  };

  const handleToggleVolume = () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (window as any).adobeDataLayer?.push({
      event: 'link click',
      content: {
        eventAction: 'Control Bar',
        eventCategory: 'Media Controls',
        eventDestination: '',
        eventLabel: isVolumeMuted ? 'Unmute volume' : 'Mute volume',
      },
    });
    toggleVolume();
  };

  const handleDisconnect = async () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (window as any).adobeDataLayer?.push({
      event: 'link click',
      content: {
        eventAction: 'Control Bar',
        eventCategory: 'Navigation',
        eventDestination: '',
        eventLabel: 'End Conversation',
      },
    });
    if (!isVolumeMuted) playUISound('off', 'avatar');
    await disconnect();
    clearScene();
    setShowLeaveModal(true);
  };

  const handleLeave = (href: string) => {
    window.location.href = href;
  };

  const zIndex = isChatPanelOpen ? 'z-[100]' : 'z-[60]';

  return (
    <>
      <BeforeYouGoModal
        open={showLeaveModal}
        onClose={() => setShowLeaveModal(false)}
        onLeave={handleLeave}
        onFormSuccess={() => {
          setShowLeaveModal(false);
          setShowThankYou(true);
        }}
      />
      <ThankYouModal
        open={showThankYou}
        onClose={() => setShowThankYou(false)}
      />
      {isConnected && (
        <header
          data-no-chat-close
          className={`fixed top-0 left-0 right-0 ${zIndex} h-16 md:h-20 bg-transparent border-b border-cyan-800`}
        >
          <div className="h-full px-[var(--grid-margin)] flex items-center justify-between overflow-hidden">
            <a
              href="https://www.thoughtworks.com/"
              target="_blank"
              rel="noopener noreferrer"
              className="shrink-0"
            >
              <img
                src={assetPath('/images/logos/thoughtworks.svg')}
                alt="Thoughtworks"
                className="h-4 md:h-8 w-auto"
              />
            </a>

            {/* Interactive controls — hidden entirely until the avatar is fully
                loaded. Only the Thoughtworks logo shows while we wait. */}
            {controlsReady && (
              <div className="flex items-center gap-[8px] md:gap-[12px]">
                <ThinkingIndicator />

                {avatarVideoStalled && (
                  <div className="flex h-[33px] px-[17px] py-[9px] border border-white/0 backdrop-blur-[2px] items-center gap-[8px]">
                    <span className="hidden md:inline font-['Inter'] text-[14px] font-normal leading-[20px] whitespace-nowrap text-white">
                      Video unavailable — audio still active
                    </span>
                    <button
                      onClick={() => reattachAvatarVideo()}
                      className="font-['Inter'] text-[14px] font-normal leading-[20px] underline whitespace-nowrap text-white hover:opacity-80"
                    >
                      Retry
                    </button>
                  </div>
                )}

                {/* Stop speaking */}
                <div ref={stopButtonRef} onMouseEnter={handleStopMouseEnter} onMouseLeave={handleStopMouseLeave}>
                  <button
                    onClick={handleStopSpeaking}
                    aria-label="Stop speaking"
                    className="w-4 h-4 md:w-[35px] md:h-[35px] border border-white/0 backdrop-blur-[2px] flex items-center justify-center transition-colors hover:bg-[#001520]"
                  >
                    <IconStop />
                  </button>
                </div>

                {/* Volume toggle */}
                <button
                  onClick={handleToggleVolume}
                  className={`w-4 h-4 md:w-[35px] md:h-[35px] border border-white/0 backdrop-blur-[2px] flex items-center justify-center transition-colors hover:bg-[#001520] ${isVolumeMuted ? 'bg-[#001520]' : ''}`}
                  title={isVolumeMuted ? 'Unmute volume' : 'Mute volume'}
                >
                  {isVolumeMuted ? <IconSoundOff /> : <IconSoundOn />}
                </button>

                {/* Mic toggle */}
                <button
                  onClick={handleToggleMute}
                  className={`w-4 h-4 md:w-[33px] md:h-[33px] border border-white/0 backdrop-blur-[2px] flex items-center justify-center transition-colors hover:bg-[#001520] ${isMuted ? 'bg-[#001520]' : ''}`}
                  title={isMuted ? 'Unmute mic' : 'Mute mic'}
                >
                  {isMuted ? <IconMicOff /> : <IconMicOn />}
                </button>

                {/* Chat / waveform toggle */}
                <button
                  onClick={handleToggleChat}
                  className={`w-4 h-4 md:w-[33px] md:h-[33px] border border-white/0 backdrop-blur-[2px] flex items-center justify-center transition-colors hover:bg-[#001520] ${isChatPanelOpen ? 'bg-[#001520]' : ''}`}
                  title={isChatPanelOpen ? 'Close chat' : 'Open chat'}
                >
                  <IconChat />
                </button>

                {/* End Conversation */}
                <button
                  onClick={handleDisconnect}
                  className="h-4 md:h-[33px] px-[9px] md:px-[21px] py-[11px] border border-white/0 backdrop-blur-[2px] flex items-center gap-[8px] transition-colors hover:bg-[#001520]"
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
      )}

      {controlsReady && stopButtonCenterX !== null && (
        <div
          className={`fixed top-16 md:top-20 z-[70] transition-opacity duration-300 ${showStopTooltip ? 'opacity-100' : 'opacity-0 pointer-events-none'}`}
          style={{ left: stopButtonCenterX, transform: 'translateX(-50%)' }}
        >
          <div className="relative mt-2">
            <div className="absolute left-1/2 -translate-x-1/2 -top-[5px] w-0 h-0 border-l-[6px] border-l-transparent border-r-[6px] border-r-transparent border-b-[6px] border-b-[#edf1f3]" />
            <div className="bg-[#edf1f3] rounded-[8px] px-[12px] py-[8px] shadow-[0px_4px_6px_rgba(0,0,0,0.12)] w-fit">
              <p className="font-['Inter'] text-[14px] font-normal leading-normal text-black whitespace-nowrap">
                To interrupt a response, say &apos;<span className="font-bold">stop</span>&apos; or click here
              </p>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
