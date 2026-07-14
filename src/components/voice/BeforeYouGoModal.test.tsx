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
  it('uses full-width backdrop when the chat panel is closed', () => {
    setupStore(false);
    render(<BeforeYouGoModal open onClose={noop} onLeave={noop} />);
    const backdrop = screen.getByRole('dialog');
    expect(backdrop.className).toContain('right-0');
    expect(backdrop.className).not.toContain('right-[var(--glass-chat-width)]');
  });

  it('constrains the backdrop to exclude the chat panel when it is open', () => {
    setupStore(true);
    render(<BeforeYouGoModal open onClose={noop} onLeave={noop} />);
    const backdrop = screen.getByRole('dialog');
    expect(backdrop.className).toContain('right-[var(--glass-chat-width)]');
    expect(backdrop.className).not.toContain('right-0');
  });
});
