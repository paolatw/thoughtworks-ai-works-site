import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';

vi.mock('@/lib/stores/voice-session-store', () => ({
  useVoiceSessionStore: vi.fn(),
}));

vi.mock('@/lib/urlContext', () => ({
  getQueryContext: vi.fn(() => 'agentworks'),
}));

import { useVoiceSessionStore } from '@/lib/stores/voice-session-store';
import { getQueryContext } from '@/lib/urlContext';
import { BeforeYouGoModal } from './BeforeYouGoModal';

function setupStore(overrides: Record<string, any> = {}) {
  const state = { isChatPanelOpen: false, ...overrides };
  vi.mocked(useVoiceSessionStore).mockImplementation((selector: any) => selector(state));
}

function setupQueryContext(context: 'aiworks' | 'agentworks') {
  vi.mocked(getQueryContext).mockReturnValue(context);
}

const noop = () => {};

describe('BeforeYouGoModal — grid constraint', () => {
  it('backdrop always covers the full viewport to keep a consistent blur behind the chat', () => {
    setupStore({ isChatPanelOpen: true });
    render(<BeforeYouGoModal open onClose={noop} onLeave={noop} />);
    const backdrop = screen.getByRole('dialog');
    expect(backdrop.className).toContain('inset-0');
  });

  it('form content area spans the full width when the chat panel is closed', () => {
    setupStore({ isChatPanelOpen: false });
    render(<BeforeYouGoModal open onClose={noop} onLeave={noop} />);
    const contentArea = screen.getByTestId('modal-content-area');
    expect(contentArea.className).toContain('right-0');
    expect(contentArea.className).not.toContain('right-[var(--glass-chat-width)]');
  });

  it('form content area is constrained to the non-chat portion when the chat panel is open', () => {
    setupStore({ isChatPanelOpen: true });
    render(<BeforeYouGoModal open onClose={noop} onLeave={noop} />);
    const contentArea = screen.getByTestId('modal-content-area');
    expect(contentArea.className).toContain('right-[var(--glass-chat-width)]');
    expect(contentArea.className).not.toContain('right-0');
  });
});

describe('BeforeYouGoModal — "Back to..." button', () => {
  it('reads "Back to AI/works™" and leaves to the AI/works site when the query context is "aiworks"', () => {
    setupQueryContext('aiworks');
    const onLeave = vi.fn();
    render(<BeforeYouGoModal open onClose={noop} onLeave={onLeave} />);

    const button = screen.getByText('Back to AI/works™');
    fireEvent.click(button);

    expect(onLeave).toHaveBeenCalledWith('https://www.thoughtworks.com/ai/works');
  });

  it('reads "Back to Agent/works™" and leaves to the Agent/works site when the query context is "agentworks"', () => {
    setupQueryContext('agentworks');
    const onLeave = vi.fn();
    render(<BeforeYouGoModal open onClose={noop} onLeave={onLeave} />);

    const button = screen.getByText('Back to Agent/works™');
    fireEvent.click(button);

    expect(onLeave).toHaveBeenCalledWith('https://www.thoughtworks.com/what-we-do/enterprise-ai/agent/works');
  });

  it('defaults to Agent/works when no ?context= query param is present', () => {
    setupQueryContext('agentworks');
    render(<BeforeYouGoModal open onClose={noop} onLeave={noop} />);

    expect(screen.getByText('Back to Agent/works™')).toBeInTheDocument();
    expect(screen.queryByText('Back to AI/works™')).not.toBeInTheDocument();
  });
});

describe('BeforeYouGoModal — body copy', () => {
  it('names the AI/works team when the query context is "aiworks"', () => {
    setupQueryContext('aiworks');
    render(<BeforeYouGoModal open onClose={noop} onLeave={noop} />);

    expect(screen.getByText(/with the\s*AI\/works™ team\./)).toBeInTheDocument();
  });

  it('names the Agent/works team when the query context is "agentworks"', () => {
    setupQueryContext('agentworks');
    render(<BeforeYouGoModal open onClose={noop} onLeave={noop} />);

    expect(screen.getByText(/with the\s*Agent\/works™ team\./)).toBeInTheDocument();
  });
});
