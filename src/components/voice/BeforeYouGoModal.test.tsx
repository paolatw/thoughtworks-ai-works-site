import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';

vi.mock('@/lib/stores/voice-session-store', () => ({
  useVoiceSessionStore: vi.fn(),
}));

import { useVoiceSessionStore } from '@/lib/stores/voice-session-store';
import { BeforeYouGoModal } from './BeforeYouGoModal';

function setupStore(isChatPanelOpen: boolean) {
  vi.mocked(useVoiceSessionStore).mockImplementation((selector: any) =>
    selector({ isChatPanelOpen }),
  );
}

const noop = () => {};

describe('BeforeYouGoModal — grid constraint', () => {
  it('backdrop always covers the full viewport to keep a consistent blur behind the chat', () => {
    setupStore(true);
    render(<BeforeYouGoModal open onClose={noop} onLeave={noop} />);
    const backdrop = screen.getByRole('dialog');
    expect(backdrop.className).toContain('inset-0');
  });

  it('form content area spans the full width when the chat panel is closed', () => {
    setupStore(false);
    render(<BeforeYouGoModal open onClose={noop} onLeave={noop} />);
    const contentArea = screen.getByTestId('modal-content-area');
    expect(contentArea.className).toContain('right-0');
    expect(contentArea.className).not.toContain('right-[var(--glass-chat-width)]');
  });

  it('form content area is constrained to the non-chat portion when the chat panel is open', () => {
    setupStore(true);
    render(<BeforeYouGoModal open onClose={noop} onLeave={noop} />);
    const contentArea = screen.getByTestId('modal-content-area');
    expect(contentArea.className).toContain('right-[var(--glass-chat-width)]');
    expect(contentArea.className).not.toContain('right-0');
  });
});
