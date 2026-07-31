import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';

const mockTellAgent = vi.fn();

vi.mock('@/lib/stores/voice-session-store', () => ({
  useVoiceSessionStore: vi.fn(),
}));

import { useVoiceSessionStore } from '@/lib/stores/voice-session-store';
import { ComponentsOverviewLayout } from './ComponentsOverviewLayout';

const MOCK_CARDS = [
  {
    type: 'component' as const,
    name: 'Developer experience',
    desc: 'Central developer portal for all capabilities',
    image: '',
    query: 'Tell me about developer experience',
  },
  {
    type: 'component' as const,
    name: 'Reverse engineering',
    desc: 'Legacy extraction with structural analysis',
    image: '',
    query: 'Tell me about reverse engineering',
  },
];

beforeEach(() => {
  mockTellAgent.mockClear();
  vi.mocked(useVoiceSessionStore).mockImplementation((selector: any) => {
    return selector({ tellAgent: mockTellAgent });
  });
});

describe('ComponentsOverviewLayout — card hover underline', () => {
  it('each card button carries hover:underline so text-decoration inherits on hover', () => {
    render(<ComponentsOverviewLayout cards={MOCK_CARDS} title="Explore" />);

    const buttons = screen.getAllByRole('button', { name: /developer experience|reverse engineering/i });
    buttons.forEach((btn) => {
      expect(btn.className).toContain('hover:underline');
    });
  });

  it('card titles are rendered inside the button so they inherit hover:underline', () => {
    render(<ComponentsOverviewLayout cards={MOCK_CARDS} title="Explore" />);

    for (const name of ['Developer experience', 'Reverse engineering']) {
      const h3 = screen.getByText(name);
      const btn = h3.closest('button');
      expect(btn).not.toBeNull();
      expect(btn!.className).toContain('hover:underline');
    }
  });
});

describe('ComponentsOverviewLayout — card info section style (Figma 1043-6809)', () => {
  it('info section has min-h-[111px] so all cards share the same height', () => {
    render(<ComponentsOverviewLayout cards={MOCK_CARDS} title="Explore" />);

    const infoSections = screen.getAllByTestId('component-card-info');
    infoSections.forEach((el) => {
      expect(el.className).toContain('min-h-[111px]');
    });
  });

  it('info section uses bg-ocean token', () => {
    render(<ComponentsOverviewLayout cards={MOCK_CARDS} title="Explore" />);

    const infoSections = screen.getAllByTestId('component-card-info');
    infoSections.forEach((el) => {
      expect(el.className).toContain('bg-ocean');
    });
  });

  it('info section has no gradient overlay', () => {
    render(<ComponentsOverviewLayout cards={MOCK_CARDS} title="Explore" />);

    const infoSections = screen.getAllByTestId('component-card-info');
    infoSections.forEach((el) => {
      const overlay = el.querySelector('div[style*="linear-gradient"]');
      expect(overlay).toBeNull();
    });
  });

  it('card wrapper has no border classes', () => {
    render(<ComponentsOverviewLayout cards={MOCK_CARDS} title="Explore" />);

    const cards = screen.getAllByTestId('component-card');
    cards.forEach((card) => {
      expect(card.className).not.toContain('border-cyan');
      expect(card.className).not.toContain('border border');
    });
  });

  it('card title and description have no relative positioning needed (no overlay)', () => {
    render(<ComponentsOverviewLayout cards={MOCK_CARDS} title="Explore" />);

    for (const text of ['Developer experience', 'Reverse engineering']) {
      const el = screen.getByText(text);
      expect(el.className).not.toContain('relative');
    }
  });

  it('card wrapper has no border or bg hover classes', () => {
    render(<ComponentsOverviewLayout cards={MOCK_CARDS} title="Explore" />);

    const cards = screen.getAllByTestId('component-card');
    cards.forEach((card) => {
      expect(card.className).not.toContain('hover:border');
      expect(card.className).not.toContain('hover:bg-');
    });
  });
});
