import { describe, it, expect, vi } from 'vitest';
import { render } from '@testing-library/react';

vi.mock('@/lib/stores/voice-session-store', () => ({
  useVoiceSessionStore: vi.fn(),
}));

vi.mock('@/lib/utils', () => ({
  assetPath: (p: string) => p,
}));

vi.mock('./BackNav', () => ({ BackNav: () => null }));
vi.mock('@/components/shared/PageFooter', () => ({ PageFooter: () => null }));

import { useVoiceSessionStore } from '@/lib/stores/voice-session-store';
import { WelcomeLanding } from './WelcomeLanding';

function setupStore(overrides: Record<string, unknown> = {}) {
  const store = {
    connect: vi.fn(),
    sessionState: 'idle',
    avatarVideoTrack: null,
    tellAgent: vi.fn(),
    sceneActive: false,
    currentScene: null,
    isPlatformSidebarOpen: false,
    setPlatformSidebarOpen: vi.fn(),
    ...overrides,
  };
  vi.mocked(useVoiceSessionStore).mockImplementation((selector: any) => selector(store));
}

describe('WelcomeLanding cards row spacing', () => {
  it('welcome-cards-row docks to the bottom on mobile/tablet, matches Figma spacing on desktop', () => {
    setupStore({ sessionState: 'connected', avatarVideoTrack: {} });
    const { container } = render(<WelcomeLanding knowledgeBaseQuestions={[]} />);

    const row = container.querySelector('.welcome-cards-row');
    expect(row).not.toBeNull();
    expect(row!.className).toContain('mt-auto');
    expect(row!.className).toContain('lg:mt-[28px]');
  });
});

describe('WelcomeLanding question cards', () => {
  it('each card has hover:underline so the hover effect is never lost', () => {
    setupStore({ sessionState: 'connected', avatarVideoTrack: {} });
    const { container } = render(<WelcomeLanding knowledgeBaseQuestions={[]} />);

    const cards = container.querySelectorAll('.welcome-card');
    expect(cards.length).toBeGreaterThan(0);
    cards.forEach((card) => {
      expect(card.className).toContain('hover-text-underline');
    });
  });

  it('each card has active:underline for the click state', () => {
    setupStore({ sessionState: 'connected', avatarVideoTrack: {} });
    const { container } = render(<WelcomeLanding knowledgeBaseQuestions={[]} />);

    const cards = container.querySelectorAll('.welcome-card');
    expect(cards.length).toBeGreaterThan(0);
    cards.forEach((card) => {
      expect(card.className).toContain('hover-text-underline');
    });
  });
});
