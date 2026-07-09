import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, act } from '@testing-library/react';

vi.mock('@/lib/stores/voice-session-store', () => ({
  useVoiceSessionStore: vi.fn(),
}));

vi.mock('@/lib/utils', () => ({
  assetPath: (p: string) => p,
}));

import { useVoiceSessionStore } from '@/lib/stores/voice-session-store';
import { PageFooter } from './PageFooter';

const DELAY_MS = Math.PI * 10 * 1000; // ~31 415 ms

function mockStore(sessionStartTime: number | null) {
  vi.mocked(useVoiceSessionStore).mockImplementation((selector: any) =>
    selector({ sessionStartTime }),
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
    expect(screen.getByRole('link', { name: /Contact/i })).toBeInTheDocument();
  });

  it('shows the CTA immediately when sessionStartTime is already past the delay', () => {
    mockStore(Date.now() - DELAY_MS - 1000);
    render(<PageFooter />);
    expect(screen.getByText(/Take this further with the AI\/works/i)).toBeInTheDocument();
  });
});
