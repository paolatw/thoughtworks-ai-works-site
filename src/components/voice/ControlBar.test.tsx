import { describe, it, expect, vi, afterEach } from 'vitest';
import { act, render } from '@testing-library/react';

vi.mock('@/lib/stores/voice-session-store', () => ({
  useVoiceSessionStore: vi.fn(),
}));

vi.mock('@/lib/utils', () => ({
  assetPath: (p: string) => p,
}));

vi.mock('@/utils/soundGenerator', () => ({
  playUISound: vi.fn(),
}));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn() }),
}));

import { useVoiceSessionStore } from '@/lib/stores/voice-session-store';
import { ControlBar } from './ControlBar';

function setupStore(overrides: Record<string, unknown> = {}) {
  const store = {
    sessionState: 'idle',
    isMuted: false,
    isVolumeMuted: false,
    isChatPanelOpen: false,
    disconnect: vi.fn(),
    clearScene: vi.fn(),
    toggleMute: vi.fn(),
    toggleVolume: vi.fn(),
    toggleChatPanel: vi.fn(),
    activateMicrophone: vi.fn(),
    avatarEnabled: false,
    avatarVisible: false,
    avatarVideoReady: false,
    agentState: 'idle',
    ...overrides,
  };
  vi.mocked(useVoiceSessionStore).mockImplementation((selector: any) => selector(store));
}

describe('ControlBar header background', () => {
  it('keeps a transparent background — scroll-behind-header is prevented by the scene overflow lock in globals.css, not by header color', () => {
    setupStore({ sessionState: 'connected' });
    const { container } = render(<ControlBar />);

    const header = container.querySelector('header');
    expect(header).not.toBeNull();
    expect(header!.className).toContain('bg-transparent');
  });
});

describe('avatar video health watchdog', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  function setupUnhealthyStore(overrides: Record<string, unknown> = {}) {
    const reattachAvatarVideo = vi.fn();
    const reportAvatarVideoStalled = vi.fn();
    setupStore({
      sessionState: 'connected',
      avatarEnabled: true,
      avatarVisible: true,
      avatarVideoTrack: { kind: 'video' },
      avatarVideoReady: false,
      reattachAvatarVideo,
      reportAvatarVideoStalled,
      reportAvatarConnectionFailure: vi.fn(),
      ...overrides,
    });
    return { reattachAvatarVideo, reportAvatarVideoStalled };
  }

  it('does not self-heal or report a stall before the self-heal threshold', () => {
    vi.useFakeTimers();
    const { reattachAvatarVideo, reportAvatarVideoStalled } = setupUnhealthyStore();
    render(<ControlBar />);

    act(() => {
      vi.advanceTimersByTime(8000);
    });

    expect(reattachAvatarVideo).not.toHaveBeenCalled();
    expect(reportAvatarVideoStalled).not.toHaveBeenCalled();
  });

  it('self-heals (reattaches) once the self-heal threshold passes', () => {
    vi.useFakeTimers();
    const { reattachAvatarVideo, reportAvatarVideoStalled } = setupUnhealthyStore();
    render(<ControlBar />);

    act(() => {
      vi.advanceTimersByTime(9000);
    });

    expect(reattachAvatarVideo).toHaveBeenCalledTimes(1);
    expect(reportAvatarVideoStalled).not.toHaveBeenCalled();
  });

  it('reports a stall once the stalled threshold passes without recovery', () => {
    vi.useFakeTimers();
    const { reportAvatarVideoStalled } = setupUnhealthyStore();
    render(<ControlBar />);

    act(() => {
      vi.advanceTimersByTime(18000);
    });

    expect(reportAvatarVideoStalled).toHaveBeenCalledTimes(1);
  });

  it('cancels both timers once avatarVideoReady is true (never fires afterwards)', () => {
    vi.useFakeTimers();
    const { reattachAvatarVideo, reportAvatarVideoStalled } = setupUnhealthyStore({ avatarVideoReady: true });
    render(<ControlBar />);

    act(() => {
      vi.advanceTimersByTime(18000);
    });

    expect(reattachAvatarVideo).not.toHaveBeenCalled();
    expect(reportAvatarVideoStalled).not.toHaveBeenCalled();
  });

  it('renders the "video unavailable" indicator with a working retry action once stalled', () => {
    const reattachAvatarVideo = vi.fn();
    setupStore({
      sessionState: 'connected',
      avatarVideoStalled: true,
      reattachAvatarVideo,
    });
    const { getByText } = render(<ControlBar />);

    expect(getByText(/video unavailable/i)).toBeTruthy();
    getByText('Retry').click();
    expect(reattachAvatarVideo).toHaveBeenCalledTimes(1);
  });
});
