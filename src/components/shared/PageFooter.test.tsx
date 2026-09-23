import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, act, fireEvent } from '@testing-library/react';

vi.mock('@/lib/stores/voice-session-store', () => ({
  useVoiceSessionStore: vi.fn(),
}));

vi.mock('@/lib/utils', () => ({
  assetPath: (p: string) => p,
}));

vi.mock('@/lib/urlContext', () => ({
  getQueryContext: vi.fn(() => 'agentworks'),
}));

import { useVoiceSessionStore } from '@/lib/stores/voice-session-store';
import { getQueryContext } from '@/lib/urlContext';
import { PageFooter } from './PageFooter';

const DELAY_MS = 2 * 60 * 1000; // 120 000 ms

function mockStore(
  sessionStartTime: number | null,
  isChatPanelOpen = false,
  openContactModal = vi.fn(),
) {
  vi.mocked(useVoiceSessionStore).mockImplementation((selector: any) =>
    selector({ sessionStartTime, isChatPanelOpen, openContactModal }),
  );
}

function setupQueryContext(context: 'aiworks' | 'agentworks') {
  vi.mocked(getQueryContext).mockReturnValue(context);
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
    expect(screen.getByText(/Take this further with the Agent\/works/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Contact/i })).toBeInTheDocument();
  });

  it('shows the CTA immediately when sessionStartTime is already past the delay', () => {
    mockStore(Date.now() - DELAY_MS - 1000);
    render(<PageFooter />);
    expect(screen.getByText(/Take this further with the Agent\/works/i)).toBeInTheDocument();
  });
});

describe('PageFooter CTA team label', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('reads "Take this further with the Agent/works™ team" when the query context is agentworks', () => {
    setupQueryContext('agentworks');
    mockStore(Date.now() - DELAY_MS - 1000, false);
    render(<PageFooter />);
    expect(screen.getByText(/Take this further with the Agent\/works™ team\./)).toBeInTheDocument();
  });

  it('reads "Take this further with the Agent/works™ team" when no ?context= query param is present', () => {
    setupQueryContext('agentworks');
    mockStore(Date.now() - DELAY_MS - 1000, false);
    render(<PageFooter />);
    expect(screen.getByText(/Take this further with the Agent\/works™ team\./)).toBeInTheDocument();
  });

  it('reads "Take this further with the AI/works™ team" when the query context is aiworks', () => {
    setupQueryContext('aiworks');
    mockStore(Date.now() - DELAY_MS - 1000, false);
    render(<PageFooter />);
    expect(screen.getByText(/Take this further with the AI\/works™ team\./)).toBeInTheDocument();
  });
});

describe('PageFooter "Contact" button', () => {
  it('opens the shared contact modal instead of rendering its own', () => {
    const openContactModal = vi.fn();
    mockStore(Date.now() - DELAY_MS - 1000, false, openContactModal);
    render(<PageFooter />);
    fireEvent.click(screen.getByRole('button', { name: /Contact/i }));
    expect(openContactModal).toHaveBeenCalledTimes(1);
    // PageFooter no longer renders a dialog itself — that's ContactModal's job now.
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});
