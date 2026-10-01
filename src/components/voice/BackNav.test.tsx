import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';

const mockNavigateSceneBack = vi.fn();
const mockStopAvatarSpeech = vi.fn();
const mockPlayUISound = vi.fn();
const mockSendTextMessage = vi.fn();

vi.mock('@/lib/stores/voice-session-store', () => ({
  useVoiceSessionStore: vi.fn(),
}));

vi.mock('@/utils/soundGenerator', () => ({
  playUISound: (...args: unknown[]) => mockPlayUISound(...args),
}));

import { useVoiceSessionStore } from '@/lib/stores/voice-session-store';
import { BackNav, BACK_INTERRUPT_MESSAGE } from './BackNav';

function makeStore(overrides: Record<string, any> = {}) {
  return {
    navigateSceneBack: mockNavigateSceneBack,
    currentScene: null,
    sceneActive: true,
    sessionState: 'connected',
    isMuted: false,
    isVolumeMuted: false,
    stopAvatarSpeech: mockStopAvatarSpeech,
    sendTextMessage: mockSendTextMessage,
    agentState: 'listening',
    avatarParticipant: null,
    isChatPanelOpen: false,
    ...overrides,
  };
}

describe('BackNav', () => {
  beforeEach(() => {
    mockNavigateSceneBack.mockClear();
    mockStopAvatarSpeech.mockClear();
    mockPlayUISound.mockClear();
    mockSendTextMessage.mockClear();
    vi.mocked(useVoiceSessionStore).mockImplementation((selector: any) =>
      selector(makeStore()),
    );
  });

  describe('when a scene is active', () => {
    it('silences the avatar (sound + stopAvatarSpeech) before navigating back, without messaging an idle agent', () => {
      render(<BackNav />);
      fireEvent.click(screen.getByText('Back'));

      expect(mockPlayUISound).toHaveBeenCalledWith('off', 'avatar');
      expect(mockStopAvatarSpeech).toHaveBeenCalled();
      expect(mockSendTextMessage).not.toHaveBeenCalled();
      expect(mockNavigateSceneBack).toHaveBeenCalled();
    });

    it.each([
      ['the agent is speaking', { agentState: 'speaking' }],
      ['the agent is thinking', { agentState: 'thinking' }],
      ['the avatar is still lip-syncing after the agent reports listening', { avatarParticipant: { isSpeaking: true } }],
    ])('interrupts with the hidden, silent-reply Back message when %s', (_label, overrides) => {
      vi.mocked(useVoiceSessionStore).mockImplementation((selector: any) =>
        selector(makeStore(overrides)),
      );
      render(<BackNav />);
      fireEvent.click(screen.getByText('Back'));

      expect(mockStopAvatarSpeech).toHaveBeenCalled();
      expect(mockSendTextMessage).toHaveBeenCalledWith(BACK_INTERRUPT_MESSAGE, {
        suppressSceneUpdate: true,
        hidden: true,
        silentReply: true,
      });
      expect(mockNavigateSceneBack).toHaveBeenCalled();
    });

    it('skips the sound cue when volume is muted, but still silences the avatar', () => {
      vi.mocked(useVoiceSessionStore).mockImplementation((selector: any) =>
        selector(makeStore({ isVolumeMuted: true })),
      );
      render(<BackNav />);
      fireEvent.click(screen.getByText('Back'));

      expect(mockPlayUISound).not.toHaveBeenCalled();
      expect(mockStopAvatarSpeech).toHaveBeenCalled();
      expect(mockNavigateSceneBack).toHaveBeenCalled();
    });
  });

  describe('when there is no scene (home page)', () => {
    it('does not silence the avatar or navigate — shows the leave modal instead', () => {
      vi.mocked(useVoiceSessionStore).mockImplementation((selector: any) =>
        selector(makeStore({ sceneActive: false, currentScene: null })),
      );
      render(<BackNav />);
      fireEvent.click(screen.getByText('Back'));

      expect(mockPlayUISound).not.toHaveBeenCalled();
      expect(mockStopAvatarSpeech).not.toHaveBeenCalled();
      expect(mockSendTextMessage).not.toHaveBeenCalled();
      expect(mockNavigateSceneBack).not.toHaveBeenCalled();
    });
  });
});
