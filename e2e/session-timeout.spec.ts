import { test, expect } from '@playwright/test';

/**
 * Session Timeout E2E Test
 * ────────────────────────────────────────────────────────────────────────────
 * Verifies that the "Session Timeout" modal appears after exactly 10 minutes
 * of an active voice session.
 *
 * Why keep-alive interactions matter
 * ───────────────────────────────────
 * HeyGen (the avatar provider) runs its own inactivity timer independently of
 * the app-level 10-minute timeout. If the avatar session goes quiet for too
 * long, HeyGen disconnects the avatar *before* the 10-minute mark fires —
 * which would prevent us from testing the real timeout. To avoid this we
 * send a text ping to the avatar every 2 minutes, exactly as a real user
 * interaction would.
 *
 * Strategy
 * ─────────
 * • Playwright's fake clock (page.clock) intercepts Date.now(), setInterval,
 *   and setTimeout so the 10-minute scenario completes in milliseconds of
 *   real time.
 * • The Zustand voice-session store is exposed on window.__voiceSessionStore
 *   in non-production mode (voice-session-store.ts), allowing the test to
 *   inject a "connected" state without a real LiveKit / HeyGen connection.
 * • The session timeout-check interval (replicating startTimeoutCheck() from
 *   the store) is wired up inside the fake-clock environment so it ticks
 *   correctly as we advance time.
 * • Every 2 simulated minutes the test sends a keep-alive text to the mock
 *   avatar room, mirroring the real interaction that would keep HeyGen alive.
 * • Intermediate assertions confirm the modal stays hidden until exactly the
 *   10-minute boundary.
 */

// ── Constants (mirror the values in voice-session-store.ts) ─────────────────
const SESSION_TIMEOUT_MS    = 10 * 60 * 1000;  // 10 minutes
const KEEPALIVE_INTERVAL_MS =  2 * 60 * 1000;  //  2 minutes between keep-alive pings
const CHECK_INTERVAL_MS     = 10 * 1000;        // 10-second check loop (matches store)
const KEEPALIVE_COUNT       = SESSION_TIMEOUT_MS / KEEPALIVE_INTERVAL_MS; // 5

/**
 * Natural-sounding phrases cycled through each keep-alive ping.
 * In a real HeyGen session these would be sent via the LiveKit data channel;
 * here they are delivered through the mock room's sendText() method.
 */
const KEEPALIVE_PHRASES = [
  'Are you still there?',
  'Tell me more about AI/works.',
  'What else can you show me?',
  'What are the main capabilities?',
  'Continue the conversation please.',
];

// ── Test suite ───────────────────────────────────────────────────────────────
test.describe('Session timeout', () => {
  /**
   * The fake clock makes the entire 10-minute scenario complete in a few real
   * seconds. 60 s is a generous safety budget.
   */
  test.setTimeout(60_000);

  test(
    'shows Session Timeout modal after 10 minutes with keep-alive avatar interactions every 2 minutes',
    async ({ page }) => {

      // ── Step 1: Install the fake clock BEFORE navigation ───────────────
      //
      // page.clock intercepts Date.now(), setInterval, and setTimeout in the
      // browser page. requestAnimationFrame is NOT intercepted by default, so
      // React rendering continues to work normally.
      //
      // The clock is frozen at the current real time and does NOT advance
      // automatically — only explicit fastForward() calls move it forward.
      await page.clock.install({ time: Date.now() });

      // ── Step 2: Mock all backend API endpoints ─────────────────────────
      //
      // Return HTTP 503 on the pre-warm "prepare" call so voice-session-store
      // never creates a real LiveKit Room in the background. This avoids any
      // WebSocket connection attempts and keeps the test hermetic.
      await page.route('**/api/widget/session/prepare', (route) =>
        route.fulfill({ status: 503, body: 'Mocked – pre-warm disabled for E2E test' })
      );

      // The activate and session endpoints are only reached through the real
      // connect() flow, which we bypass entirely in this test. They are mocked
      // as a safety net in case the routing falls through.
      await page.route('**/api/widget/session/activate', (route) =>
        route.fulfill({
          contentType: 'application/json',
          body: JSON.stringify({ success: true }),
        })
      );
      await page.route('**/api/widget/session', (route) =>
        route.fulfill({
          contentType: 'application/json',
          body: JSON.stringify({
            sessionId: 'e2e-session',
            wsUrl: 'wss://mock.livekit.io',
            token: 'mock-token',
            roomName: 'e2e-room',
            agent: { name: 'Catherine' },
            templates: [],
            defaults: {
              avatarEnabled: false,
              avatarVisible: false,
              micMuted: true,
              volumeMuted: false,
              avatarAvailable: false,
              avatarThumbnailUrl: null,
            },
          }),
        })
      );

      // ── Step 3: Navigate to the app ────────────────────────────────────
      await page.goto('/');

      // ── Step 4: Wait for the Zustand store to be available on window ───
      //
      // voice-session-store.ts attaches useVoiceSessionStore to
      // window.__voiceSessionStore when NODE_ENV !== 'production'.
      // This happens synchronously when the module is first imported (i.e.
      // during React hydration shortly after page load).
      await page.waitForFunction(
        () => typeof (window as any).__voiceSessionStore !== 'undefined',
        { timeout: 15_000 }
      );

      // ── Step 5: Inject a "connected" session state + start timeout check ─
      //
      // We bypass the real connect() flow (which requires LiveKit / HeyGen)
      // and write directly to the Zustand store. We then call the REAL
      // startTimeoutCheck() via window.__startSessionTimeoutCheck so that the
      // production implementation — not a test-side replica — is what fires
      // showTimeoutModal after 10 fake minutes.
      const setup = await page.evaluate(() => {
        const store   = (window as any).__voiceSessionStore;
        const startTC = (window as any).__startSessionTimeoutCheck;

        if (!store)   return { ok: false, error: '__voiceSessionStore not found on window' };
        if (!startTC) return { ok: false, error: '__startSessionTimeoutCheck not found on window' };

        // ── Minimal LiveKit-compatible mock room ─────────────────────────
        // Only the methods actually called during keep-alive and timeout
        // paths need to be implemented; everything else is a no-op.
        const mockRoom: any = {
          state: 'connected',
          remoteParticipants: new Map(),
          localParticipant: {
            identity: 'e2e-test-user',
            /** Called by toggleMute and setMicrophoneEnabled paths */
            setMicrophoneEnabled: () => Promise.resolve(),
            /**
             * Called by the keep-alive loop to simulate a real avatar
             * interaction. In a real HeyGen session this would go over the
             * LiveKit data channel; here it just resolves immediately.
             */
            sendText: (_text: string, _opts?: unknown) =>
              Promise.resolve({ id: `msg-${Date.now()}` }),
            /** Called by RPC paths (not needed here, kept for completeness) */
            performRpc: (_args: unknown) =>
              Promise.resolve(JSON.stringify({ success: true })),
            registerRpcMethod: (_method: string, _handler: unknown) => {},
          },
          on: () => mockRoom,
          off: () => mockRoom,
          once: () => mockRoom,
          removeAllListeners: () => mockRoom,
          disconnect: () => Promise.resolve(),
        };

        // Anchor sessionStartTime to the fake clock's current Date.now().
        // Because the clock has not been advanced yet, this equals the
        // initial time passed to page.clock.install().
        const sessionStartTime = Date.now();

        // Put the store into a fully connected state.
        store.setState({
          sessionState: 'connected',
          sessionId: 'e2e-session',
          sessionStartTime,
          room: mockRoom,
          agentState: 'listening',
          showTimeoutModal: false,
          _timeoutCheckInterval: null,
        });

        // ── Call the REAL startTimeoutCheck() from the production store ────
        // This is the actual function that runs in production — not a replica.
        // It registers a setInterval against the fake clock (installed in
        // Step 1) so fastForward() will drive it correctly.
        startTC();

        return { ok: true };
      });

      if (!setup.ok) {
        throw new Error(`Store setup failed: ${setup.error}`);
      }

      // Baseline: the modal must be hidden at time 0.
      await expect(
        page.getByText('Session Timeout'),
        'Timeout modal should NOT be visible at the start of the session'
      ).not.toBeVisible();

      // ── Step 6: Keep-alive loop — advance 2 min × 5 = 10 simulated minutes
      //
      // Each fastForward(2 min) call:
      //   • Advances the fake Date.now() by 2 minutes.
      //   • Fires every setInterval/setTimeout callback that falls within
      //     that 2-minute window (our 10-second check runs 12 times per step).
      //   • Does NOT consume any real wall-clock time.
      //
      // After each advance we:
      //   a) Send a keep-alive text to the avatar (mirrors what a real
      //      integration would do to prevent HeyGen's own inactivity timeout).
      //   b) Assert the modal is still hidden (until the 10-minute mark).
      for (let i = 1; i <= KEEPALIVE_COUNT; i++) {
        const elapsedMinutes = i * 2;

        // Advance the fake clock by 2 minutes
        await page.clock.fastForward(KEEPALIVE_INTERVAL_MS);

        // ── Keep-alive interaction ──────────────────────────────────────────
        // Calls sendText() on the mock room with a natural-sounding phrase,
        // exactly as the real keep-alive mechanism would send to HeyGen.
        // topic: 'lk.chat' matches the routing used by sendTextMessage() in
        // the store, so the code path is as close to production as possible.
        await page.evaluate(
          ({ phrase }) => {
            const store = (window as any).__voiceSessionStore;
            const { room, sessionState } = store.getState();
            if (sessionState !== 'connected' || !room?.localParticipant) return;

            room.localParticipant
              .sendText(phrase, { topic: 'lk.chat' })
              .catch(() => { /* swallow errors in mocked environment */ });
          },
          { phrase: KEEPALIVE_PHRASES[(i - 1) % KEEPALIVE_PHRASES.length] }
        );

        if (elapsedMinutes < 10) {
          // ── Intermediate assertion: modal must stay hidden ──────────────
          await expect(
            page.getByText('Session Timeout'),
            `Timeout modal should NOT be visible at ${elapsedMinutes} min (< 10 min)`
          ).not.toBeVisible();
        }
      }
      // At this point exactly 10 simulated minutes have elapsed.
      // The timeout-check interval has fired 60 times total; on the last
      // batch (elapsed = 10 min) it sets showTimeoutModal = true, which
      // triggers a React re-render of SessionTimeoutModal.

      // ── Step 7: Assert the Session Timeout modal is now visible ────────
      await expect(
        page.getByText('Session Timeout'),
        'Session Timeout heading should be visible after 10 simulated minutes'
      ).toBeVisible({ timeout: 5_000 });

      await expect(
        page.getByText(/Your session has been active for 10 minutes/),
        'Modal body should explain the 10-minute session limit'
      ).toBeVisible();

      await expect(
        page.getByRole('button', { name: 'Start New Session' }),
        '"Start New Session" CTA button should be present in the modal'
      ).toBeVisible();
    }
  );
});
