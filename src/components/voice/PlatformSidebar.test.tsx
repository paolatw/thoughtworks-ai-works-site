import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';

const mockSendTextMessage = vi.fn();
const mockStopAvatarSpeech = vi.fn();
const mockSetPlatformSidebarOpen = vi.fn();

vi.mock('@/lib/stores/voice-session-store', () => ({
  useVoiceSessionStore: vi.fn(),
}));

import { useVoiceSessionStore } from '@/lib/stores/voice-session-store';
import { PlatformSidebar } from './PlatformSidebar';

function makeStore(overrides: Record<string, any> = {}) {
  return {
    sessionState: 'connected',
    sendTextMessage: mockSendTextMessage,
    stopAvatarSpeech: mockStopAvatarSpeech,
    isPlatformSidebarOpen: false,
    setPlatformSidebarOpen: mockSetPlatformSidebarOpen,
    avatarEnabled: false,
    avatarVisible: true,
    avatarVideoReady: true,
    activeContext: null,
    ...overrides,
  };
}

describe('PlatformSidebar', () => {
  beforeEach(() => {
    mockSendTextMessage.mockClear();
    mockStopAvatarSpeech.mockClear();
    mockSetPlatformSidebarOpen.mockClear();
    vi.mocked(useVoiceSessionStore).mockImplementation((selector: any) =>
      selector(makeStore()),
    );
  });

  it('renders nothing when not connected', () => {
    vi.mocked(useVoiceSessionStore).mockImplementation((selector: any) =>
      selector(makeStore({ sessionState: 'idle' })),
    );
    const { container } = render(<PlatformSidebar />);
    expect(container.firstChild).toBeNull();
  });

  describe('AI/works nav list (default)', () => {
    it('shows AI/works nav items when no product has been established yet', () => {
      render(<PlatformSidebar />);
      expect(screen.getByText('Developer Portal')).toBeInTheDocument();
      expect(screen.queryByText('Policy enforcement')).not.toBeInTheDocument();
    });

    it('shows AI/works nav items when activeContext is "aiworks"', () => {
      vi.mocked(useVoiceSessionStore).mockImplementation((selector: any) =>
        selector(makeStore({ activeContext: 'aiworks' })),
      );
      render(<PlatformSidebar />);
      expect(screen.getByText('Developer Portal')).toBeInTheDocument();
      expect(screen.queryByText('Policy enforcement')).not.toBeInTheDocument();
    });
  });

  describe('Agent/works nav list', () => {
    beforeEach(() => {
      vi.mocked(useVoiceSessionStore).mockImplementation((selector: any) =>
        selector(makeStore({ activeContext: 'agentworks' })),
      );
    });

    it('shows Agent/works nav items instead of AI/works ones', () => {
      render(<PlatformSidebar />);
      expect(screen.getByText('Policy enforcement')).toBeInTheDocument();
      expect(screen.queryByText('Developer Portal')).not.toBeInTheDocument();
    });

    it("sends the tapped item's teleQuery and closes the sidebar", () => {
      render(<PlatformSidebar />);
      fireEvent.click(screen.getByText('Policy enforcement'));
      expect(mockStopAvatarSpeech).toHaveBeenCalled();
      expect(mockSendTextMessage).toHaveBeenCalledWith('Show me about policy enforcement');
      expect(mockSetPlatformSidebarOpen).toHaveBeenCalledWith(false);
    });
  });
});
