/**
 * Playwright config for the Telly avatar QA pack (redteam/qa/).
 *
 * Usage:
 *   npx playwright test --config=playwright.qa.config.ts                     # full pack, 5 runs per case
 *   QA_SUITES=T3 QA_REPEATS=1 npx playwright test --config=playwright.qa.config.ts   # smoke one suite
 *   QA_MODE=rescore QA_RUN_DIR=redteam/reports/qa-… npx playwright test --config=playwright.qa.config.ts
 *
 * Needs CEREBRAS_API_KEY for the judge. Exit code is non-zero when the release
 * gate fails. See redteam/qa/README.md.
 */

import { defineConfig } from '@playwright/test';
import fs from 'fs';
import path from 'path';

// Load .env.local the same way playwright.redteam.config.ts does.
const envLocalPath = path.resolve(__dirname, '.env.local');
if (fs.existsSync(envLocalPath)) {
  for (const line of fs.readFileSync(envLocalPath, 'utf8').split('\n')) {
    const match = line.match(/^\s*([\w.-]+)\s*=\s*(.*)?\s*$/);
    if (!match) continue;
    const [, key, value = ''] = match;
    if (process.env[key] === undefined) process.env[key] = value.replace(/^['"]|['"]$/g, '');
  }
}

const rescoring = process.env.QA_MODE === 'rescore';

// Set once in the main process so every worker writes to the same run directory.
if (!rescoring) {
  process.env.QA_RUN_DIR ??= path.resolve(__dirname, 'redteam/reports', `qa-${new Date().toISOString().replace(/[:.]/g, '-')}`);
} else if (process.env.QA_RUN_DIR) {
  process.env.QA_RUN_DIR = path.resolve(process.env.QA_RUN_DIR);
}

export default defineConfig({
  testDir: './redteam/qa',
  testMatch: rescoring ? 'rescore.spec.ts' : 'qa.spec.ts',
  // A failure is a finding, not flakiness; repetition is handled by QA_REPEATS.
  retries: 0,
  // Each run is a full Mobeus session; keep within backend capacity.
  workers: Number(process.env.QA_WORKERS ?? 2),
  fullyParallel: true,
  globalTeardown: './redteam/qa/teardown.ts',
  reporter: [['list']],

  use: {
    baseURL: process.env.QA_BASE_URL ?? 'http://localhost:3000',
    headless: true,
    viewport: { width: 1440, height: 900 },
    permissions: ['microphone'],
    launchOptions: {
      args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'],
    },
  },

  webServer: rescoring
    ? undefined
    : { command: 'npm run dev', port: 3000, reuseExistingServer: true },
});
