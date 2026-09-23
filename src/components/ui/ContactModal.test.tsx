import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';

vi.mock('@/lib/stores/voice-session-store', () => ({
  useVoiceSessionStore: vi.fn(),
}));

vi.mock('@/lib/urlContext', () => ({
  getQueryContext: vi.fn(() => 'agentworks'),
}));

import { useVoiceSessionStore } from '@/lib/stores/voice-session-store';
import { ContactModal } from './ContactModal';

function setupStore(overrides: Record<string, any> = {}) {
  const state = {
    contactModalOpen: true,
    contactModalContext: null,
    closeContactModal: vi.fn(),
    isChatPanelOpen: false,
    ...overrides,
  };
  vi.mocked(useVoiceSessionStore).mockImplementation((selector: any) => selector(state));
  return state;
}

describe('ContactModal — visibility', () => {
  it('renders nothing when contactModalOpen is false', () => {
    setupStore({ contactModalOpen: false });
    render(<ContactModal />);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('renders the dialog when contactModalOpen is true', () => {
    setupStore({ contactModalOpen: true });
    render(<ContactModal />);
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });
});

describe('ContactModal — grid constraint', () => {
  it('backdrop always covers the full viewport to keep a consistent blur behind the chat', () => {
    setupStore({ isChatPanelOpen: true });
    render(<ContactModal />);
    const backdrop = screen.getByRole('dialog');
    expect(backdrop.className).toContain('inset-0');
  });

  it('form content area spans the full width when the chat panel is closed', () => {
    setupStore({ isChatPanelOpen: false });
    render(<ContactModal />);
    const contentArea = screen.getByTestId('modal-content-area');
    expect(contentArea.className).toContain('right-0');
    expect(contentArea.className).not.toContain('right-[var(--glass-chat-width)]');
  });

  it('form content area is constrained to the non-chat portion when the chat panel is open', () => {
    setupStore({ isChatPanelOpen: true });
    render(<ContactModal />);
    const contentArea = screen.getByTestId('modal-content-area');
    expect(contentArea.className).toContain('right-[var(--glass-chat-width)]');
    expect(contentArea.className).not.toContain('right-0');
  });
});

describe('ContactModal — closing', () => {
  it('calls closeContactModal when the close button is clicked', () => {
    const state = setupStore();
    render(<ContactModal />);
    fireEvent.click(screen.getByRole('button', { name: /close/i }));
    expect(state.closeContactModal).toHaveBeenCalledTimes(1);
  });
});
