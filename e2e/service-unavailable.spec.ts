import { test, expect } from '@playwright/test';

/**
 * Service Unavailable E2E Test
 * ────────────────────────────────────────────────────────────────────────────
 * Verifies the safeguard added for external-provider failures (Mobeus session
 * API / LiveKit room / HeyGen avatar worker):
 *   1. An unexpected connection failure shows the "Service temporarily
 *      unavailable" modal.
 *   2. The app auto-retries up to 3 times (RECONNECT_RETRY_DELAY_MS apart),
 *      re-hitting the session endpoint each time.
 *   3. Once retries are exhausted, it gives up and returns to the landing
 *      screen instead of retrying forever.
 *   4. An avatar-only failure (HeyGen's video track never even gets
 *      subscribed) shows the same blocking modal, per the explicit design
 *      decision to treat it like any other provider outage rather than
 *      silently degrading to audio-only. A video track that arrives but is
 *      merely slow to render its first frame is NOT a failure and must not
 *      trigger the modal or a reconnect (that used to tear down a healthy,
 *      in-progress-greeting session and force a duplicate greeting).
 *
 * Strategy mirrors session-timeout.spec.ts: Playwright's fake clock drives the
 * RECONNECT_RETRY_DELAY_MS / AVATAR_READY_FALLBACK_MS / AVATAR_CONNECTION_FAILURE_MS
 * timers instantly, and window.__voiceSessionStore (exposed in non-production
 * builds) lets the avatar-failure test inject a "connected" state without a
 * real LiveKit/HeyGen connection.
 */

test.describe('Service unavailable', () => {
  test.setTimeout(60_000);

  test('shows the modal on a failed connection, retries 3 times, then returns to landing', async ({ page }) => {
    // Fake clock drives the 3s RECONNECT_RETRY_DELAY_MS between attempts
    // instantly instead of costing ~9s of real wall-clock time per run.
    await page.clock.install({ time: Date.now() });

    // Disable pre-warm so connect() always takes the slow path below.
    await page.route('**/api/widget/session/prepare', (route) =>
      route.fulfill({ status: 503, body: 'Mocked – pre-warm disabled for E2E test' })
    );

    // Every session-creation attempt fails, simulating a Mobeus/provider outage.
    let sessionAttempts = 0;
    await page.route('**/api/widget/session', (route) => {
      sessionAttempts += 1;
      return route.fulfill({
        status: 500,
        contentType: 'application/json',
        body: JSON.stringify({ error: 'mock provider outage' }),
      });
    });

    await page.goto('/');
    await page.getByRole('button', { name: 'Start conversation' }).click();

    // First (manual) attempt fails — modal should appear immediately.
    await expect(
      page.getByText('Service temporarily unavailable'),
      'modal should appear after the first failed connection attempt'
    ).toBeVisible({ timeout: 10_000 });
    await expect.poll(() => sessionAttempts, { timeout: 5_000 }).toBe(1);

    // 3 automatic retries follow, ~3s apart, each re-hitting the endpoint.
    for (const expectedAttempts of [2, 3, 4]) {
      await page.clock.fastForward(3_100);
      await expect
        .poll(() => sessionAttempts, {
          message: `expected retry to bring session attempts to ${expectedAttempts}`,
          timeout: 5_000,
        })
        .toBe(expectedAttempts);
    }

    // All retries exhausted (1 initial + 3 retries = 4 total) — give up and
    // return to the landing screen rather than retrying forever.
    await expect(
      page.getByText('Service temporarily unavailable'),
      'modal should close once retries are exhausted'
    ).not.toBeVisible({ timeout: 5_000 });
    await expect(
      page.getByRole('button', { name: 'Start conversation' }),
      'landing screen should be back, ready for a manual retry'
    ).toBeVisible();

    // Confirm it actually stopped — no 5th attempt shows up later.
    await page.clock.fastForward(5_000);
    expect(sessionAttempts).toBe(4);
  });

  test('a slow-to-render avatar video does not trigger a false failure, but a never-subscribed avatar track does', async ({ page }) => {
    await page.clock.install({ time: Date.now() });

    // Not exercised in this test (avatar failure is injected directly into a
    // mock "connected" session), but mocked as a safety net in case the app
    // attempts a real pre-warm/session call at any point.
    await page.route('**/api/widget/session/prepare', (route) =>
      route.fulfill({ status: 503, body: 'Mocked – pre-warm disabled for E2E test' })
    );
    await page.route('**/api/widget/session', (route) =>
      route.fulfill({
        status: 500,
        contentType: 'application/json',
        body: JSON.stringify({ error: 'mock provider outage' }),
      })
    );

    await page.goto('/');

    await page.waitForFunction(
      () => typeof (window as any).__voiceSessionStore !== 'undefined',
      { timeout: 15_000 }
    );

    // Inject a connected session with the avatar enabled but never ready —
    // mirrors session-timeout.spec.ts's mock-room approach so ControlBar's
    // AVATAR_READY_FALLBACK_MS effect runs against a real "connected" state
    // without a real LiveKit/HeyGen connection.
    await page.evaluate(() => {
      const store = (window as any).__voiceSessionStore;
      const mockRoom: any = {
        state: 'connected',
        remoteParticipants: new Map(),
        localParticipant: {
          identity: 'e2e-test-user',
          setMicrophoneEnabled: () => Promise.resolve(),
          sendText: (_text: string, _opts?: unknown) => Promise.resolve({ id: 'msg-1' }),
          performRpc: (_args: unknown) => Promise.resolve(JSON.stringify({ success: true })),
          registerRpcMethod: (_method: string, _handler: unknown) => {},
        },
        on: () => mockRoom,
        off: () => mockRoom,
        once: () => mockRoom,
        removeAllListeners: () => mockRoom,
        disconnect: () => Promise.resolve(),
      };

      store.setState({
        sessionState: 'connected',
        sessionId: 'e2e-session',
        room: mockRoom,
        agentState: 'listening',
        avatarEnabled: true,
        avatarVisible: true,
        avatarVideoReady: false,
      });
    });

    await expect(
      page.getByText('Service temporarily unavailable'),
      'modal should not appear before the avatar fallback window elapses'
    ).not.toBeVisible();

    // Advance past ControlBar's AVATAR_READY_FALLBACK_MS (8s) — this only
    // reveals the controls; a video track that simply hasn't rendered a frame
    // yet must NOT be treated as a connection failure.
    await page.clock.fastForward(9_000);
    await expect(
      page.getByText('Service temporarily unavailable'),
      'a slow-to-render (but subscribed) avatar video must not be misdiagnosed as a failure'
    ).not.toBeVisible();

    // Advance past AVATAR_CONNECTION_FAILURE_MS (20s total) — the avatar video
    // track was never subscribed at all, a genuine sign the HeyGen worker
    // never joined, so reportAvatarConnectionFailure() fires.
    await page.clock.fastForward(12_000);
    await expect(
      page.getByText('Service temporarily unavailable'),
      'an avatar track that never arrives at all should show the same blocking modal as a full connection failure'
    ).toBeVisible({ timeout: 5_000 });
  });
});
