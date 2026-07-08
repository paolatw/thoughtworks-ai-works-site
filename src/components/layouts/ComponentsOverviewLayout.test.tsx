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
      // h3 must be a descendant of the button that owns hover:underline
      const btn = h3.closest('button');
      expect(btn).not.toBeNull();
      expect(btn!.className).toContain('hover:underline');
    }
  });
});
