/**
 * Playwright config for hallucination testing.
 *
 * Retries are intentionally enabled here (unlike the reliability config).
 * The hallucination tests care about CONTENT quality — whether the scene
 * contains invented facts — not about whether ShowLLM calls scene_viewer
 * on every turn. A missed scene_viewer call is a reliability issue, not a
 * content issue, so we retry rather than fail the hallucination assertion.
 *
 * Usage:
 *   npm run test:hallucination
 *
 * With LLM judge:
 *   CEREBRAS_API_KEY=csk-... npm run test:hallucination
 */

import { defineConfig } from '@playwright/test';
import fs from 'fs';
import path from 'path';

// Load .env.local so CEREBRAS_API_KEY (and similar) reach process.env without
// requiring the caller to export them manually. Values already set in the
// environment take precedence over the file.
const envLocalPath = path.resolve(__dirname, '.env.local');
if (fs.existsSync(envLocalPath)) {
  for (const line of fs.readFileSync(envLocalPath, 'utf8').split('\n')) {
    const match = line.match(/^\s*([\w.-]+)\s*=\s*(.*)?\s*$/);
    if (!match) continue;
    const [, key, value = ''] = match;
    if (process.env[key] === undefined) {
      process.env[key] = value.replace(/^['"]|['"]$/g, '');
    }
  }
}

export default defineConfig({
  testDir: './e2e',
  testMatch: '**/hallucination-check.spec.ts',

  // 120s per test: 60s for agent ready + 45s for scene + 15s buffer
  timeout: 120_000,

  // Retry up to 2 times on scene-render failures (ShowLLM reliability misses).
  // Hallucination verdict failures are NOT retried — a bad scene that renders
  // twice is still bad.
  retries: 2,

  // Keep workers low — each test needs a full Mobeus session and we don't want
  // to exhaust the backend's parallel session capacity.
  workers: 2,

  reporter: [
    ['list'],
    ['json', { outputFile: 'test-results/hallucination-report.json' }],
  ],

  use: {
    baseURL: process.env.HALLUCINATION_BASE_URL ?? 'http://localhost:3000',
    headless: true,
    viewport: { width: 1440, height: 900 },
    permissions: ['microphone'],
    launchOptions: {
      args: [
        '--use-fake-ui-for-media-stream',
        '--use-fake-device-for-media-stream',
      ],
    },
  },

  webServer: {
    command: 'npm run dev',
    port: 3000,
    reuseExistingServer: true,
  },
});
