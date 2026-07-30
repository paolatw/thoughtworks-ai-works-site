/**
 * Avatar Reliability Test
 *
 * Runs real end-to-end sessions against the live Mobeus agent (no mocks).
 * Each test: connects, sends a query, waits for ShowLLM to call scene_viewer,
 * then validates the rendered scene shape.
 *
 * Run 5 queries × repeat-each for batch testing:
 *   npx playwright test e2e/avatar-reliability.spec.ts \
 *     --config=playwright.reliability.config.ts \
 *     --workers=10 \
 *     --repeat-each=4
 *
 * That produces 20 parallel sessions (5 queries × 4 repeats) and reports
 * the true pass/fail rate — matching the "20-30 parallel runs" pattern that
 * exposed the gpt-4o ~20% tool-call miss rate.
 *
 * Results are written to test-results/reliability-report.json.
 */

import { test, expect } from '@playwright/test';

const TEST_QUERIES = [
  'What are the AI/works components?',
  'Tell me about Reverse Engineering',
  'What is AI/works?',
  'How does Spec-to-Code work?',
  'Tell me about the Control Plane',
];

const VALID_LAYOUTS = new Set(['components-overview', 'component-detail']);

const AGENT_READY_TIMEOUT_MS = 60_000;
const SCENE_TIMEOUT_MS = 45_000;

test.describe.configure({ mode: 'parallel' });

for (const [i, query] of TEST_QUERIES.entries()) {
  test(`[${i + 1}/${TEST_QUERIES.length}] scene renders — "${query}"`, async ({ page }) => {
    await page.goto('/');

    // Wait for Zustand store to be exposed on window
    await page.waitForFunction(
      () => typeof (window as { __voiceSessionStore?: unknown }).__voiceSessionStore !== 'undefined',
      { timeout: 15_000 }
    );

    // Start the session through the real UI flow
    await page.getByRole('button', { name: 'Start conversation' }).click();
    const acceptBtn = page.getByRole('button', { name: 'Accept' });
    await expect(acceptBtn).toBeVisible({ timeout: 10_000 });
    await acceptBtn.click();

    // Wait for agentState === 'listening'.
    //
    // Why not sessionState:'connected' or agentParticipant?
    // - sessionState:'connected' fires when the LiveKit room connects, before the
    //   agent worker joins. LiveKit data messages are ephemeral — sending before
    //   the agent is present silently drops the message.
    // - agentParticipant is a LiveKit RemoteParticipant object (not JSON-serializable);
    //   page.evaluate always returns null for it even when it is set.
    //
    // agentState is a plain string set from the LiveKit participant attribute
    // 'lk.agent.state'. It transitions: initializing → speaking (greeting) → listening.
    // 'listening' confirms the agent has finished the greeting and is ready for input.
    await expect.poll(
      () => page.evaluate(
        () => (window as { __voiceSessionStore?: { getState: () => { agentState: string } } })
          .__voiceSessionStore?.getState().agentState
      ),
      {
        message: 'agent should reach listening state within 60s',
        timeout: AGENT_READY_TIMEOUT_MS,
        intervals: [500],
      }
    ).toBe('listening');

    // Send the query as a text message to the live agent
    await page.evaluate(
      (msg) => (window as { __voiceSessionStore?: { getState: () => { sendTextMessage: (m: string) => void } } })
        .__voiceSessionStore?.getState().sendTextMessage(msg),
      query
    );

    // Wait for ShowLLM to call scene_viewer and the DSL scene to land in the store
    await expect.poll(
      () => page.evaluate(
        () => (window as { __voiceSessionStore?: { getState: () => { currentScene: unknown } } })
          .__voiceSessionStore?.getState().currentScene
      ),
      {
        message: 'ShowLLM should call scene_viewer and scene should render within 30s',
        timeout: SCENE_TIMEOUT_MS,
        intervals: [500],
      }
    ).not.toBeNull();

    // Validate scene structure
    const scene = await page.evaluate(
      () => (window as { __voiceSessionStore?: { getState: () => { currentScene: { layout: string; title: string; cards: unknown[] } | null } } })
        .__voiceSessionStore?.getState().currentScene
    );

    expect(scene, 'scene must be non-null').not.toBeNull();

    expect(
      VALID_LAYOUTS.has(scene!.layout),
      `layout "${scene!.layout}" is not valid — expected one of: ${[...VALID_LAYOUTS].join(', ')}`
    ).toBe(true);

    expect(scene!.title?.trim(), 'scene title must be a non-empty string').toBeTruthy();

    expect(
      Array.isArray(scene!.cards) && scene!.cards.length > 0,
      'scene must contain at least one card'
    ).toBe(true);
  });
}
