'use client';

import { useEffect } from 'react';
import { useVoiceSessionStore } from '@/lib/stores/voice-session-store';
import { Button } from '@/components/ui/button';

export function SessionTimeoutModal() {
  const showTimeoutWarning = useVoiceSessionStore((state) => state.showTimeoutWarning);
  const showTimeoutModal = useVoiceSessionStore((state) => state.showTimeoutModal);
  const dismissTimeoutWarning = useVoiceSessionStore((state) => state.dismissTimeoutWarning);
  const refreshSession = useVoiceSessionStore((state) => state.refreshSession);
  const resetActivity = useVoiceSessionStore((state) => state.resetActivity);

  // Reset activity when user clicks anywhere (dismiss warning)
  useEffect(() => {
    if (showTimeoutWarning) {
      const handleActivity = () => {
        resetActivity();
        dismissTimeoutWarning();
      };

      // Listen for any user activity
      window.addEventListener('click', handleActivity);
      window.addEventListener('keydown', handleActivity);
      window.addEventListener('mousemove', handleActivity);

      return () => {
        window.removeEventListener('click', handleActivity);
        window.removeEventListener('keydown', handleActivity);
        window.removeEventListener('mousemove', handleActivity);
      };
    }
  }, [showTimeoutWarning, resetActivity, dismissTimeoutWarning]);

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
            Your session has been active for 10 minutes and will be refreshed automatically.
          </p>

          <div className="flex justify-center">
            <Button
              onClick={refreshSession}
              className="bg-blue-600 hover:bg-blue-700 text-white px-6"
            >
              Refresh Now
            </Button>
          </div>

          <p className="mt-4 text-center text-xs text-[var(--color-text-secondary)]">
            A new session will start automatically...
          </p>
        </div>
      </div>
    );
  }

  if (showTimeoutWarning) {
    return (
      <div className="fixed bottom-4 right-4 z-[9998] max-w-sm animate-in slide-in-from-bottom-2">
        <div className="rounded-lg bg-orange-500/10 border border-orange-500/30 p-4 shadow-lg backdrop-blur-sm">
          <div className="flex items-start gap-3">
            <div className="flex-shrink-0">
              <svg
                className="h-5 w-5 text-orange-500"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"
                />
              </svg>
            </div>
            <div className="flex-1">
              <h3 className="text-sm font-medium text-[var(--color-text)]">
                Session Timeout Warning
              </h3>
              <p className="mt-1 text-sm text-[var(--color-text-secondary)]">
                Your session will refresh in 1 minute. Click anywhere or interact to continue.
              </p>
            </div>
            <button
              onClick={() => {
                resetActivity();
                dismissTimeoutWarning();
              }}
              className="flex-shrink-0 text-[var(--color-text-secondary)] hover:text-[var(--color-text)] transition-colors"
              aria-label="Dismiss warning"
            >
              <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>
        </div>
      </div>
    );
  }

  return null;
}
