'use client';

import { useCallback, useEffect } from 'react';
import { useVoiceSessionStore } from '@/lib/stores/voice-session-store';
import { assets } from '@/assets';
import { alwaysWarn } from '@/lib/observability';

export function BackgroundLayer() {
  const sessionState = useVoiceSessionStore((s) => s.sessionState);
  const agentState = useVoiceSessionStore((s) => s.agentState);
  const avatarVideoTrack = useVoiceSessionStore((s) => s.avatarVideoTrack);
  const avatarVideoReady = useVoiceSessionStore((s) => s.avatarVideoReady);
  const avatarVideoReattachNonce = useVoiceSessionStore((s) => s.avatarVideoReattachNonce);
  const avatarEnabled = useVoiceSessionStore((s) => s.avatarEnabled);
  const avatarVisible = useVoiceSessionStore((s) => s.avatarVisible);
  const avatarThumbnailUrl = useVoiceSessionStore((s) => s.avatarThumbnailUrl);
  const setAvatarVideoReady = useVoiceSessionStore((s) => s.setAvatarVideoReady);

  const isConnected = sessionState === 'connected';
  const isConnecting = sessionState === 'connecting';
  const showPulse = isConnecting || (isConnected && agentState === 'thinking');
  const showAvatarVideo = avatarEnabled && avatarVisible && !!avatarVideoTrack;
  const bgImage = avatarThumbnailUrl || assets.backgroundHero;

  // Diagnostic only — lets a broken fallback image be told apart from a
  // broken avatar video track purely from console output, since both would
  // otherwise look like the same "dark blank area" symptom.
  useEffect(() => {
    const img = new window.Image();
    img.onerror = () => alwaysWarn('fallback hero image failed to load', { src: bgImage });
    img.src = bgImage;
  }, [bgImage]);

  // Shared by the avatar <video> and its backdrop <video> — both render the
  // same track.
  const videoRef = useCallback(
    (el: HTMLVideoElement | null) => {
      if (el && avatarVideoTrack) {
        avatarVideoTrack.attach(el);
      }
    },
    // avatarVideoReattachNonce is a dependency purely to force this ref
    // callback to re-run (React detaches then reattaches) as a cheap self-heal
    // when the video track has stalled — see ControlBar.tsx's reattachAvatarVideo.
    [avatarVideoTrack, avatarVideoReattachNonce]
  );

  return (
    <>
      {/* Base hero background — fallback when avatar video is not active */}
      <div
        style={{
          position: 'fixed',
          inset: 0,
          zIndex: -1,
          pointerEvents: 'none',
          backgroundColor: 'var(--avatar-bg-fallback-color)',
          backgroundImage: `url(${bgImage})`,
          backgroundPosition: 'var(--avatar-bg-pos)',
          backgroundRepeat: 'no-repeat',
          backgroundSize: 'var(--avatar-bg-size)',
          minWidth: '100vw',
          minHeight: '100vh',
          opacity: showAvatarVideo && avatarVideoReady ? 0 : isConnected ? 1 : 0.8,
          filter: `brightness(var(--theme-video-brightness)) saturate(var(--theme-video-saturate))`,
          transition: 'opacity 0.6s ease, filter 0.6s ease',
        }}
      />

      {/* Avatar video — laid over the hero image's avatar (same face position
          and size), visible through the glass chat panel. Size/position live in
          globals.css (.avatar-video) — don't add inline sizing here, it would
          override it. Hidden until the first frame so the hero fallback above
          stays up instead of the container's flat backdrop. */}
      {showAvatarVideo && (
        <div
          className="avatar-video-container"
          style={{ opacity: avatarVideoReady ? 1 : 0, transition: 'opacity 0.6s ease' }}
        >
          {/* Page backdrop drawn from the stream's own background — see
              .avatar-video-backdrop in globals.css for why it isn't a colour. */}
          <video
            ref={videoRef}
            autoPlay
            playsInline
            muted
            aria-hidden
            className="avatar-video avatar-video-backdrop"
            style={{
              filter: `brightness(var(--theme-video-brightness)) saturate(var(--theme-video-saturate))`,
            }}
          />
          <video
            ref={videoRef}
            autoPlay
            playsInline
            muted
            poster={bgImage}
            className="avatar-video"
            onPlaying={() => setAvatarVideoReady(true)}
            onLoadedData={() => setAvatarVideoReady(true)}
            onError={(e) => {
              const el = e.currentTarget;
              alwaysWarn('<video> element error', { code: el.error?.code, message: el.error?.message });
              setAvatarVideoReady(false);
            }}
            onStalled={() => {
              // Diagnostic only — onStalled also fires transiently on healthy
              // streams (brief buffering), so it must not flip avatarVideoReady
              // itself. ControlBar.tsx's watchdog decides "never recovered."
              alwaysWarn('<video> playback stalled (no data for expected interval)');
            }}
            style={{
              filter: `brightness(var(--theme-video-brightness)) saturate(var(--theme-video-saturate))`,
            }}
          />
        </div>
      )}

      {/* Pulsing overlay — visible while connecting or thinking */}
      {showPulse && !showAvatarVideo && (
        <div
          className="hero-pulse-overlay"
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: -1,
            pointerEvents: 'none',
            backgroundImage: `url(${bgImage})`,
            backgroundPosition: 'var(--avatar-bg-pos)',
            backgroundRepeat: 'no-repeat',
            backgroundSize: 'var(--avatar-bg-size)',
            minWidth: '100vw',
            minHeight: '100vh',
            filter: `brightness(var(--theme-video-brightness)) saturate(var(--theme-video-saturate))`,
          }}
        />
      )}
    </>
  );
}
