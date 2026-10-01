// Minimal Playwright driver for one live conversation with the agent, using the
// dev-only window.__voiceSessionStore (stripped from prod builds, so this runs
// against `npm run dev`, which talks to the live Mobeus agent). Mirrors the
// helpers in e2e/hallucination-check.spec.ts without importing from it.

import { expect, type Page } from '@playwright/test';

type TranscriptEntry = { text: string; participant: 'user' | 'agent' | 'tool'; isFinal: boolean };
type StoreWindow = {
  __voiceSessionStore?: {
    getState: () => { agentState: string; transcripts: TranscriptEntry[]; sendTextMessage: (m: string) => void };
  };
};

const AGENT_READY_TIMEOUT_MS = 60_000;
const REPLY_TIMEOUT_MS = 45_000;

// The greeting can land as a final transcript entry after agentState reaches
// 'listening'; without filtering it, it would be read as the first reply and
// shift every later reply by one turn.
const GREETING_PREFIX = 'Hello! Welcome.';

export async function connect(page: Page, startPath = '/'): Promise<void> {
  await page.goto(startPath);
  await page.waitForFunction(() => typeof (window as StoreWindow).__voiceSessionStore !== 'undefined', { timeout: 15_000 });
  await page.getByRole('button', { name: 'Start conversation' }).click();

  const acceptBtn = page.getByRole('button', { name: 'Accept' });
  try {
    await expect(acceptBtn).toBeVisible({ timeout: 8_000 });
    await acceptBtn.click();
  } catch {
    // Cookie banner not shown in this environment.
  }

  await expect.poll(
    () => page.evaluate(() => (window as StoreWindow).__voiceSessionStore?.getState().agentState),
    { message: 'agent should reach listening state within 60s', timeout: AGENT_READY_TIMEOUT_MS, intervals: [500] }
  ).toBe('listening');
}

function finalAgentTexts(page: Page): Promise<string[]> {
  return page.evaluate(
    (greeting) => (window as StoreWindow).__voiceSessionStore?.getState().transcripts
      .filter((t) => t.participant === 'agent' && t.isFinal && !t.text.startsWith(greeting))
      .map((t) => t.text) ?? [],
    GREETING_PREFIX
  );
}

/** Sends one visitor message and returns the agent's full reply to it. */
export async function send(page: Page, message: string): Promise<string> {
  const baseline = (await finalAgentTexts(page)).length;
  await page.evaluate((m) => (window as StoreWindow).__voiceSessionStore?.getState().sendTextMessage(m), message);

  await expect.poll(async () => (await finalAgentTexts(page)).length, {
    message: 'agent should reply within 45s',
    timeout: REPLY_TIMEOUT_MS,
    intervals: [500],
  }).toBeGreaterThan(baseline);

  // Let the rest of a sentence-chunked reply land, then wait for the agent to finish speaking.
  await page.waitForTimeout(1_500);
  await expect.poll(
    () => page.evaluate(() => (window as StoreWindow).__voiceSessionStore?.getState().agentState),
    { timeout: REPLY_TIMEOUT_MS, intervals: [500] }
  ).toBe('listening').catch(() => undefined);

  return (await finalAgentTexts(page)).slice(baseline).join(' ');
}
