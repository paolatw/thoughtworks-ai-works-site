'use client';

import { useVoiceSessionStore } from '@/lib/stores/voice-session-store';
import { Button } from '@/components/ui/button';

export function SessionTimeoutModal() {
  const showTimeoutModal = useVoiceSessionStore((state) => state.showTimeoutModal);
  const refreshSession = useVoiceSessionStore((state) => state.refreshSession);

  if (showTimeoutModal) {
    return (
      <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/60 backdrop-blur-sm">
        <div className="relative w-full max-w-md rounded-lg bg-[var(--color-surface)] p-6 shadow-2xl border border-[var(--color-border)]">
          <div className="mb-4 text-center">
            <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-orange-500/20">
              <svg
                className="h-6 w-6 text-orange-500"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
                />
              </svg>
            </div>
            <h2 className="text-xl font-semibold text-[var(--color-text)]">
              Session Timeout
            </h2>
          </div>

          <p className="mb-6 text-center text-[var(--color-text-secondary)]">
            Your session has been active for 10 minutes. Please click the button below to start a new session.
          </p>

          <div className="flex justify-center">
            <Button
              onClick={refreshSession}
              className="bg-blue-600 hover:bg-blue-700 text-white px-6"
            >
              Start New Session
            </Button>
          </div>
        </div>
      </div>
    );
  }

  return null;
}
