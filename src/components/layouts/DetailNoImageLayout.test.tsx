import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';

const mockSendTextMessage = vi.fn();
const mockStopAvatarSpeech = vi.fn();
const mockOpenContactModal = vi.fn();

vi.mock('@/lib/stores/voice-session-store', () => ({
  useVoiceSessionStore: vi.fn(),
}));

import { useVoiceSessionStore } from '@/lib/stores/voice-session-store';
import { DetailNoImageLayout } from './DetailNoImageLayout';

beforeEach(() => {
  mockSendTextMessage.mockClear();
  mockStopAvatarSpeech.mockClear();
  mockOpenContactModal.mockClear();
  vi.mocked(useVoiceSessionStore).mockImplementation((selector: any) =>
    selector({
      sendTextMessage: mockSendTextMessage,
      stopAvatarSpeech: mockStopAvatarSpeech,
      openContactModal: mockOpenContactModal,
    }),
  );
});

// `component` cards are what the two-product picker / off-topic decline
// scenes carry (see SceneManager's SUBSTITUTE_LAYOUT_FOR_CONTEXT) — they must
// render the same as `feature` cards once substituted into this layout.
const COMPONENT_CARDS = [
  {
    type: 'component' as const,
    name: 'AI/works™',
    desc: 'Build software with AI assistance, from legacy code to production',
    image: '—',
    query: 'Tell me about AI/works',
  },
  {
    type: 'component' as const,
    name: 'Agent/works',
    desc: 'Govern and run AI agents safely in production',
    image: '—',
    query: 'Tell me about Agent/works',
  },
];

describe('DetailNoImageLayout — component cards (substituted picker/decline scenes)', () => {
  it('renders each component card as a pill button labeled with its name', () => {
    render(<DetailNoImageLayout cards={COMPONENT_CARDS} title="I can help with AI/works or Agent/works" />);

    expect(screen.getByRole('button', { name: 'AI/works™' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Agent/works' })).toBeInTheDocument();
  });

  it('sends the card query when a component pill is clicked', () => {
    render(<DetailNoImageLayout cards={COMPONENT_CARDS} title="I can help with AI/works or Agent/works" />);

    fireEvent.click(screen.getByRole('button', { name: 'Agent/works' }));

    expect(mockSendTextMessage).toHaveBeenCalledWith('Tell me about Agent/works');
  });
});
