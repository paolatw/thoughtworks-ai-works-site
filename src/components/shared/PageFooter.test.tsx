import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, act, fireEvent } from '@testing-library/react';

vi.mock('@/lib/stores/voice-session-store', () => ({
  useVoiceSessionStore: vi.fn(),
}));

vi.mock('@/lib/utils', () => ({
  assetPath: (p: string) => p,
}));

import { useVoiceSessionStore } from '@/lib/stores/voice-session-store';
import { PageFooter } from './PageFooter';

const DELAY_MS = Math.PI * 10 * 1000; // ~31 415 ms

function mockStore(sessionStartTime: number | null, isChatPanelOpen = false) {
  vi.mocked(useVoiceSessionStore).mockImplementation((selector: any) =>
    selector({ sessionStartTime, isChatPanelOpen }),
  );
}

describe('PageFooter CTA visibility', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('hides the CTA when no session has started', () => {
    mockStore(null);
    render(<PageFooter />);
    expect(screen.queryByText(/Take this further/i)).toBeNull();
  });

  it('hides the CTA before the delay elapses', () => {
    mockStore(Date.now());
    render(<PageFooter />);
    act(() => { vi.advanceTimersByTime(DELAY_MS - 1); });
    expect(screen.queryByText(/Take this further/i)).toBeNull();
  });

  it('shows the CTA exactly when the delay elapses', () => {
    mockStore(Date.now());
    render(<PageFooter />);
    act(() => { vi.advanceTimersByTime(DELAY_MS); });
    expect(screen.getByText(/Take this further with the AI\/works/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Contact/i })).toBeInTheDocument();
  });

  it('shows the CTA immediately when sessionStartTime is already past the delay', () => {
    mockStore(Date.now() - DELAY_MS - 1000);
    render(<PageFooter />);
    expect(screen.getByText(/Take this further with the AI\/works/i)).toBeInTheDocument();
  });
});

describe('contact form modal — grid constraint', () => {
  it('backdrop always covers the full viewport to keep a consistent blur behind the chat', () => {
    mockStore(Date.now() - DELAY_MS - 1000, true);
    render(<PageFooter />);
    fireEvent.click(screen.getByRole('button', { name: /Contact/i }));
    const backdrop = screen.getByRole('dialog');
    expect(backdrop.className).toContain('inset-0');
  });

  it('form content area spans the full width when the chat panel is closed', () => {
    mockStore(Date.now() - DELAY_MS - 1000, false);
    render(<PageFooter />);
    fireEvent.click(screen.getByRole('button', { name: /Contact/i }));
    const contentArea = screen.getByTestId('modal-content-area');
    expect(contentArea.className).toContain('right-0');
    expect(contentArea.className).not.toContain('right-[var(--glass-chat-width)]');
  });

  it('form content area is constrained to the non-chat portion when the chat panel is open', () => {
    mockStore(Date.now() - DELAY_MS - 1000, true);
    render(<PageFooter />);
    fireEvent.click(screen.getByRole('button', { name: /Contact/i }));
    const contentArea = screen.getByTestId('modal-content-area');
    expect(contentArea.className).toContain('right-[var(--glass-chat-width)]');
    expect(contentArea.className).not.toContain('right-0');
  });
});
