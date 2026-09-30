import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';

const mockSendTextMessage = vi.fn();
const mockStopAvatarSpeech = vi.fn();
const mockOpenContactModal = vi.fn();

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
    mockStopAvatarSpeech.mockClear();
    mockOpenContactModal.mockClear();
    vi.mocked(useVoiceSessionStore).mockImplementation((selector: any) => {
      const store = {
        sendTextMessage: mockSendTextMessage,
        stopAvatarSpeech: mockStopAvatarSpeech,
        openContactModal: mockOpenContactModal,
      };
      return selector(store);
    });
  });

  describe('feature-cards scrollbar visibility', () => {
    it('does not apply overflow-y-auto when there are exactly 3 features', () => {
      render(<ComponentDetailLayout cards={makeFeatures(3)} title="Test" />);
      const container = screen.getByTestId('feature-cards-container');
      expect(container).not.toHaveClass('overflow-y-auto');
      expect(container.className).toContain('lg:justify-between');
    });

    it('does not apply overflow-y-auto when there are fewer than 3 features', () => {
      render(<ComponentDetailLayout cards={makeFeatures(2)} title="Test" />);
      const container = screen.getByTestId('feature-cards-container');
      expect(container).not.toHaveClass('overflow-y-auto');
    });

    it('applies overflow-y-auto when there are more than 3 features', () => {
      render(<ComponentDetailLayout cards={makeFeatures(4)} title="Test" />);
      const container = screen.getByTestId('feature-cards-container');
      expect(container).toHaveClass('overflow-y-auto');
    });

    it('does not use lg:justify-between when overflow-y-auto is active', () => {
      render(<ComponentDetailLayout cards={makeFeatures(4)} title="Test" />);
      const container = screen.getByTestId('feature-cards-container');
      expect(container.className).not.toContain('lg:justify-between');
    });

    it('applies overflow-y-auto for a large number of features', () => {
      render(<ComponentDetailLayout cards={makeFeatures(9)} title="Test" />);
      const container = screen.getByTestId('feature-cards-container');
      expect(container).toHaveClass('overflow-y-auto');
    });
  });

  describe('reserved "contact an architect" card', () => {
    it('opens the contact modal instead of messaging the avatar when clicked', () => {
      const cards = [
        ...makeFeatures(1),
        { type: 'contact' as const, text: 'Talk to a Thoughtworks architect', name: 'Talk to a Thoughtworks architect' },
      ];
      render(<ComponentDetailLayout cards={cards} title="Test" context="aiworks" />);

      fireEvent.click(screen.getByText('Talk to a Thoughtworks architect'));

      expect(mockOpenContactModal).toHaveBeenCalledWith('aiworks');
      expect(mockSendTextMessage).not.toHaveBeenCalled();
    });

    it('still routes a normal feature pill to sendTextMessage', () => {
      const cards = [
        ...makeFeatures(1),
        { type: 'contact' as const, text: 'Talk to a Thoughtworks architect', name: 'Talk to a Thoughtworks architect' },
      ];
      render(<ComponentDetailLayout cards={cards} title="Test" context="aiworks" />);

      fireEvent.click(screen.getByText('Feature 1'));

      expect(mockSendTextMessage).toHaveBeenCalledWith('Query 1');
      expect(mockOpenContactModal).not.toHaveBeenCalled();
    });

    it('opens the contact modal when the model mis-emits it as a feature card with natural-language contact wording', () => {
      // Regression: the show-LLM sometimes still emits this as a `feature`
      // card (text + query) instead of the dedicated `contact` type, with
      // neither field matching the exact legacy literal `contact:architect`.
      const cards = [
        ...makeFeatures(1),
        { type: 'feature' as const, text: 'Talk to a Thoughtworks architect to explore further', query: 'Contact an architect' },
      ];
      render(<ComponentDetailLayout cards={cards} title="Test" context="aiworks" />);

      fireEvent.click(screen.getByText('Talk to a Thoughtworks architect to explore further'));

      expect(mockOpenContactModal).toHaveBeenCalledWith('aiworks');
      expect(mockSendTextMessage).not.toHaveBeenCalled();
    });
  });

  describe('hero image source (LLM output is untrusted)', () => {
    it('uses a local /images/ path from the scene', () => {
      render(<ComponentDetailLayout cards={makeFeatures(1)} title="Test" image="/images/components/custom.jpg" />);
      expect(screen.getByTestId('hero-image')).toHaveAttribute('src', '/images/components/custom.jpg');
    });

    it.each([
      'https://tracker.example.com/pixel.gif?leak=1',
      '//tracker.example.com/pixel.gif',
      'javascript:alert(1)',
    ])('falls back to the default hero for %j', (image) => {
      render(<ComponentDetailLayout cards={makeFeatures(1)} title="Test" image={image} />);
      expect(screen.getByTestId('hero-image')).toHaveAttribute('src', '/images/components/hero.jpg');
    });
  });
});
