import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';

const mockSendTextMessage = vi.fn();

vi.mock('@/lib/stores/voice-session-store', () => ({
  useVoiceSessionStore: vi.fn(),
}));

vi.mock('@/lib/utils', () => ({
  assetPath: (p: string) => p,
}));

vi.mock('@/lib/componentImages', () => ({ resolveComponentImages: () => undefined }));

import { useVoiceSessionStore } from '@/lib/stores/voice-session-store';
import { ComponentDetailLayout } from './ComponentDetailLayout';

const makeFeatures = (count: number) =>
  Array.from({ length: count }, (_, i) => ({
    type: 'feature' as const,
    text: `Feature ${i + 1}`,
    query: `Query ${i + 1}`,
  }));

describe('ComponentDetailLayout', () => {
  beforeEach(() => {
    mockSendTextMessage.mockClear();
    vi.mocked(useVoiceSessionStore).mockImplementation((selector: any) => {
      const store = { sendTextMessage: mockSendTextMessage };
      return selector(store);
    });
  });

  describe('feature-cards scrollbar visibility', () => {
    it('does not apply feature-cards-scrollable when there are exactly 3 features', () => {
      render(<ComponentDetailLayout cards={makeFeatures(3)} title="Test" />);
      const container = screen.getByTestId('feature-cards-container');
      expect(container).not.toHaveClass('feature-cards-scrollable');
      expect(container.className).toContain('lg:justify-between');
    });

    it('does not apply feature-cards-scrollable when there are fewer than 3 features', () => {
      render(<ComponentDetailLayout cards={makeFeatures(2)} title="Test" />);
      const container = screen.getByTestId('feature-cards-container');
      expect(container).not.toHaveClass('feature-cards-scrollable');
    });

    it('applies feature-cards-scrollable when there are more than 3 features', () => {
      render(<ComponentDetailLayout cards={makeFeatures(4)} title="Test" />);
      const container = screen.getByTestId('feature-cards-container');
      expect(container).toHaveClass('feature-cards-scrollable');
    });

    it('does not use lg:justify-between when feature-cards-scrollable is active', () => {
      render(<ComponentDetailLayout cards={makeFeatures(4)} title="Test" />);
      const container = screen.getByTestId('feature-cards-container');
      expect(container.className).not.toContain('lg:justify-between');
    });

    it('applies feature-cards-scrollable for a large number of features', () => {
      render(<ComponentDetailLayout cards={makeFeatures(9)} title="Test" />);
      const container = screen.getByTestId('feature-cards-container');
      expect(container).toHaveClass('feature-cards-scrollable');
    });
  });
});
