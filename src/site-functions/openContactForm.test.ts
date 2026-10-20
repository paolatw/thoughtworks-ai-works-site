import { describe, it, expect, beforeEach } from 'vitest';
import { siteFunctionManifest, registerSiteFunctions } from './register';
import { useVoiceSessionStore } from '@/lib/stores/voice-session-store';

describe('openContactForm site function', () => {
  beforeEach(() => {
    useVoiceSessionStore.setState({
      contactModalOpen: false,
      contactModalContext: null,
      activeContext: 'aiworks',
      currentScene: null,
      _pendingSceneBaselineId: null,
      _suppressNextSceneUpdate: false,
    });
  });

  it('is in the manifest with an agent-facing description', () => {
    expect(siteFunctionManifest.openContactForm.description).toMatch(/contact form/i);
  });

  it('opens the contact form when the agent calls it', () => {
    registerSiteFunctions();

    const result = window.__siteFunctions.openContactForm({});

    const state = useVoiceSessionStore.getState();
    expect(result).toEqual({ success: true });
    expect(state.contactModalOpen).toBe(true);
    expect(state.contactModalContext).toBe('aiworks');
    expect(state._suppressNextSceneUpdate).toBe(true);
  });
});
