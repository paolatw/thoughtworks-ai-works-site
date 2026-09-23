import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';

const mockSendTextMessage = vi.fn();
const mockStopAvatarSpeech = vi.fn();
const mockSetPlatformSidebarOpen = vi.fn();
const { mockGetState, mockSubscribe } = vi.hoisted(() => ({
  mockGetState: vi.fn(),
  mockSubscribe: vi.fn(),
}));

vi.mock('@/lib/stores/voice-session-store', () => {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const useVoiceSessionStore: any = vi.fn();
  useVoiceSessionStore.getState = mockGetState;
  useVoiceSessionStore.subscribe = mockSubscribe;
  return { useVoiceSessionStore };
});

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
    agentState: 'listening',
    ...overrides,
  };
}

describe('PlatformSidebar', () => {
  beforeEach(() => {
    mockSendTextMessage.mockClear();
    mockStopAvatarSpeech.mockClear();
    mockSetPlatformSidebarOpen.mockClear();
    mockGetState.mockReset().mockReturnValue(makeStore());
    mockSubscribe.mockReset().mockReturnValue(() => {});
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

  describe('AI/works nav list', () => {
    it('shows AI/works nav items when activeContext is "aiworks"', () => {
      vi.mocked(useVoiceSessionStore).mockImplementation((selector: any) =>
        selector(makeStore({ activeContext: 'aiworks' })),
      );
      render(<PlatformSidebar />);
      expect(screen.getByText('Developer Portal')).toBeInTheDocument();
      expect(screen.queryByText('Model Catalog')).not.toBeInTheDocument();
    });
  });

  describe('Agent/works nav list (default)', () => {
    it('shows Agent/works nav items when no product has been established yet', () => {
      render(<PlatformSidebar />);
      expect(screen.getByText('Model Catalog')).toBeInTheDocument();
      expect(screen.queryByText('Developer Portal')).not.toBeInTheDocument();
    });

    it('shows Agent/works nav items when activeContext is "agentworks"', () => {
      vi.mocked(useVoiceSessionStore).mockImplementation((selector: any) =>
        selector(makeStore({ activeContext: 'agentworks' })),
      );
      render(<PlatformSidebar />);
      expect(screen.getByText('Model Catalog')).toBeInTheDocument();
      expect(screen.queryByText('Developer Portal')).not.toBeInTheDocument();
    });

    it("sends the tapped item's teleQuery and closes the sidebar when the agent isn't speaking", async () => {
      render(<PlatformSidebar />);
      fireEvent.click(screen.getByText('Model Catalog'));
      expect(mockStopAvatarSpeech).toHaveBeenCalled();
      expect(mockSetPlatformSidebarOpen).toHaveBeenCalledWith(false);
      await waitFor(() =>
        expect(mockSendTextMessage).toHaveBeenCalledWith('Show me about the model catalog'),
      );
    });

    it('defers sending the teleQuery until the agent stops speaking', async () => {
      mockGetState.mockReturnValue(makeStore({ agentState: 'speaking' }));
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      let capturedListener: ((state: any) => void) | undefined;
      mockSubscribe.mockImplementation((listener: (state: ReturnType<typeof makeStore>) => void) => {
        capturedListener = listener;
        return () => {};
      });

      render(<PlatformSidebar />);
      fireEvent.click(screen.getByText('Model Catalog'));
      expect(mockStopAvatarSpeech).toHaveBeenCalled();

      // Still "speaking" — the query must not have been sent yet.
      await new Promise((resolve) => setTimeout(resolve, 0));
      expect(mockSendTextMessage).not.toHaveBeenCalled();

      // Agent finishes its prior turn.
      act(() => {
        capturedListener?.(makeStore({ agentState: 'listening' }));
      });

      await waitFor(() =>
        expect(mockSendTextMessage).toHaveBeenCalledWith('Show me about the model catalog'),
      );
    });
  });
});
