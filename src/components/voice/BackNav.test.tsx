import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';

const mockNavigateSceneBack = vi.fn();
const mockSendTextMessage = vi.fn();
const mockPlayUISound = vi.fn();

vi.mock('@/lib/stores/voice-session-store', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/stores/voice-session-store')>();
  return { ...actual, useVoiceSessionStore: vi.fn() };
});

vi.mock('@/utils/soundGenerator', () => ({
  playUISound: (...args: unknown[]) => mockPlayUISound(...args),
}));

import { useVoiceSessionStore, SCENE_NAV_INTERRUPT_MESSAGE } from '@/lib/stores/voice-session-store';
import { BackNav } from './BackNav';

function makeStore(overrides: Record<string, any> = {}) {
  return {
    navigateSceneBack: mockNavigateSceneBack,
    currentScene: null,
    sceneActive: true,
    sessionState: 'connected',
    isMuted: false,
    isVolumeMuted: false,
    sendTextMessage: mockSendTextMessage,
    isChatPanelOpen: false,
    ...overrides,
  };
}

describe('BackNav', () => {
  beforeEach(() => {
    mockNavigateSceneBack.mockClear();
    mockSendTextMessage.mockClear();
    mockPlayUISound.mockClear();
    vi.mocked(useVoiceSessionStore).mockImplementation((selector: any) =>
      selector(makeStore()),
    );
  });

  describe('when a scene is active', () => {
    it('interrupts the avatar (sound + stop message) before navigating back', () => {
      render(<BackNav />);
      fireEvent.click(screen.getByText('Back'));

      expect(mockPlayUISound).toHaveBeenCalledWith('off', 'avatar');
      expect(mockSendTextMessage).toHaveBeenCalledWith(SCENE_NAV_INTERRUPT_MESSAGE, { suppressSceneUpdate: true });
      expect(mockNavigateSceneBack).toHaveBeenCalled();
    });

    it('skips the sound cue when volume is muted, but still interrupts speech', () => {
      vi.mocked(useVoiceSessionStore).mockImplementation((selector: any) =>
        selector(makeStore({ isVolumeMuted: true })),
      );
      render(<BackNav />);
      fireEvent.click(screen.getByText('Back'));

      expect(mockPlayUISound).not.toHaveBeenCalled();
      expect(mockSendTextMessage).toHaveBeenCalledWith(SCENE_NAV_INTERRUPT_MESSAGE, { suppressSceneUpdate: true });
      expect(mockNavigateSceneBack).toHaveBeenCalled();
    });
  });

  describe('when there is no scene (home page)', () => {
    it('does not interrupt speech or navigate — shows the leave modal instead', () => {
      vi.mocked(useVoiceSessionStore).mockImplementation((selector: any) =>
        selector(makeStore({ sceneActive: false, currentScene: null })),
      );
      render(<BackNav />);
      fireEvent.click(screen.getByText('Back'));

      expect(mockPlayUISound).not.toHaveBeenCalled();
      expect(mockSendTextMessage).not.toHaveBeenCalled();
      expect(mockNavigateSceneBack).not.toHaveBeenCalled();
    });
  });
});
