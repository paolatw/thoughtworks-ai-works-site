import { describe, it, expect, vi } from 'vitest';
import { render } from '@testing-library/react';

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
