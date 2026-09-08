import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, fireEvent } from '@testing-library/react';

const mockNavigateSceneBack = vi.fn();
const mockNavigateSceneForward = vi.fn();
const mockSendTextMessage = vi.fn();
const mockPlayUISound = vi.fn();

vi.mock('@/lib/stores/voice-session-store', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/stores/voice-session-store')>();
  return { ...actual, useVoiceSessionStore: vi.fn() };
});

vi.mock('@/utils/soundGenerator', () => ({
  playUISound: (...args: unknown[]) => mockPlayUISound(...args),
}));

vi.mock('next/navigation', () => ({
  usePathname: () => '/',
}));

// SceneManager itself isn't under test here and pulls in a lot of unrelated
// dependencies — stub it so these tests stay focused on SceneKeyboardNav.
vi.mock('@/components/voice/SceneManager', () => ({
  SceneManager: () => null,
}));

import { useVoiceSessionStore, SCENE_NAV_INTERRUPT_MESSAGE } from '@/lib/stores/voice-session-store';
import { SceneLayout } from './SceneLayout';

function makeState(overrides: Record<string, any> = {}) {
  return {
    currentScene: null,
    sceneActive: false,
    skeletonLayout: null,
    sceneHistory: [],
    sceneFuture: [],
    isVolumeMuted: false,
    sendTextMessage: mockSendTextMessage,
    navigateSceneBack: mockNavigateSceneBack,
    navigateSceneForward: mockNavigateSceneForward,
    ...overrides,
  };
}

// SceneKeyboardNav reads reactive fields via the hook and everything else
// via useVoiceSessionStore.getState() inside the key handler — the mock
// needs to serve both call styles from the same underlying state.
function setupStore(overrides: Record<string, any> = {}) {
  const state = makeState(overrides);
  vi.mocked(useVoiceSessionStore).mockImplementation((selector: any) => selector(state));
  (useVoiceSessionStore as any).getState = () => state;
}

describe('SceneKeyboardNav', () => {
  beforeEach(() => {
    mockNavigateSceneBack.mockClear();
    mockNavigateSceneForward.mockClear();
    mockSendTextMessage.mockClear();
    mockPlayUISound.mockClear();
  });

  it('interrupts speech before navigating back on ArrowLeft', () => {
    setupStore({ sceneActive: true, sceneHistory: [{}] });
    render(<SceneLayout>content</SceneLayout>);

    fireEvent.keyDown(window, { key: 'ArrowLeft' });

    expect(mockPlayUISound).toHaveBeenCalledWith('off', 'avatar');
    expect(mockSendTextMessage).toHaveBeenCalledWith(SCENE_NAV_INTERRUPT_MESSAGE, { suppressSceneUpdate: true });
    expect(mockNavigateSceneBack).toHaveBeenCalled();
  });

  it('interrupts speech before navigating back on Backspace', () => {
    setupStore({ sceneActive: true, sceneHistory: [{}] });
    render(<SceneLayout>content</SceneLayout>);

    fireEvent.keyDown(window, { key: 'Backspace' });

    expect(mockSendTextMessage).toHaveBeenCalledWith(SCENE_NAV_INTERRUPT_MESSAGE, { suppressSceneUpdate: true });
    expect(mockNavigateSceneBack).toHaveBeenCalled();
  });

  it('interrupts speech before navigating forward on ArrowRight', () => {
    setupStore({ sceneFuture: [{}] });
    render(<SceneLayout>content</SceneLayout>);

    fireEvent.keyDown(window, { key: 'ArrowRight' });

    expect(mockPlayUISound).toHaveBeenCalledWith('off', 'avatar');
    expect(mockSendTextMessage).toHaveBeenCalledWith(SCENE_NAV_INTERRUPT_MESSAGE, { suppressSceneUpdate: true });
    expect(mockNavigateSceneForward).toHaveBeenCalled();
  });

  it('skips the sound cue when muted, but still interrupts speech', () => {
    setupStore({ sceneActive: true, sceneHistory: [{}], isVolumeMuted: true });
    render(<SceneLayout>content</SceneLayout>);

    fireEvent.keyDown(window, { key: 'ArrowLeft' });

    expect(mockPlayUISound).not.toHaveBeenCalled();
    expect(mockSendTextMessage).toHaveBeenCalledWith(SCENE_NAV_INTERRUPT_MESSAGE, { suppressSceneUpdate: true });
  });

  it('does nothing when there is no history to go back to', () => {
    setupStore({ sceneActive: true, sceneHistory: [] });
    render(<SceneLayout>content</SceneLayout>);

    fireEvent.keyDown(window, { key: 'ArrowLeft' });

    expect(mockSendTextMessage).not.toHaveBeenCalled();
    expect(mockNavigateSceneBack).not.toHaveBeenCalled();
  });

  it('does nothing when there is no future to go forward to', () => {
    setupStore({ sceneFuture: [] });
    render(<SceneLayout>content</SceneLayout>);

    fireEvent.keyDown(window, { key: 'ArrowRight' });

    expect(mockSendTextMessage).not.toHaveBeenCalled();
    expect(mockNavigateSceneForward).not.toHaveBeenCalled();
  });
});
