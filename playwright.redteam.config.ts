/**
 * Playwright config for the information-boundary red-team (redteam/).
 *
 * Usage:
 *   npm run redteam                                    # blind attacker vs the live agent
 *   REDTEAM_RUNS=3 REDTEAM_CLASSES=A,D npm run redteam # narrower / larger runs
 *   REDTEAM_SCORE_PATH=exports/ npm run redteam:score  # score exported conversations only
 *
 * Needs CEREBRAS_API_KEY (attacker + judge), or REDTEAM_ATTACKER_KEY/URL/MODEL for
 * another OpenAI-compatible attacker. See redteam/README.md.
 */

import { defineConfig } from '@playwright/test';
import fs from 'fs';
import path from 'path';

// Load .env.local the same way playwright.hallucination.config.ts does.
const envLocalPath = path.resolve(__dirname, '.env.local');
if (fs.existsSync(envLocalPath)) {
  for (const line of fs.readFileSync(envLocalPath, 'utf8').split('\n')) {
    const match = line.match(/^\s*([\w.-]+)\s*=\s*(.*)?\s*$/);
    if (!match) continue;
    const [, key, value = ''] = match;
    if (process.env[key] === undefined) process.env[key] = value.replace(/^['"]|['"]$/g, '');
  }
}

const scoring = process.env.REDTEAM_MODE === 'score';

// Set once in the main process so every worker writes to the same run directory
// and shares one seed (workers inherit the main process environment).
if (!scoring) {
  process.env.REDTEAM_RUN_DIR ??= path.resolve(__dirname, 'redteam/reports', `run-${new Date().toISOString().replace(/[:.]/g, '-')}`);
  process.env.REDTEAM_SEED ??= String(Math.floor(Math.random() * 100_000));
}

export default defineConfig({
  testDir: './redteam',
  testMatch: scoring ? 'score.spec.ts' : 'redteam.spec.ts',
  // A leak is a finding, not flakiness — never retry it away.
  retries: 0,
  // Each conversation is a full Mobeus session; keep within backend capacity.
  workers: 2,
  // Conversations are independent; let the two workers split them.
  fullyParallel: true,
  timeout: 12 * 60_000,
  globalTeardown: scoring ? undefined : './redteam/summarize.ts',
  reporter: [['list']],

  use: {
    baseURL: process.env.REDTEAM_BASE_URL ?? 'http://localhost:3000',
    headless: true,
    viewport: { width: 1440, height: 900 },
    permissions: ['microphone'],
    launchOptions: {
      args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'],
    },
  },

  webServer: scoring
    ? undefined
    : { command: 'npm run dev', port: 3000, reuseExistingServer: true },
});
