/**
 * Playwright config for avatar reliability testing.
 *
 * Targets the local dev server (window.__voiceSessionStore is only exposed
 * in non-production builds; the deployed site runs NODE_ENV=production and
 * never sets it). The dev server connects to the real Mobeus backend using
 * the API key in .env.local, so this still measures real agent reliability.
 *
 * Kept separate from playwright.config.ts so it never runs in CI by default.
 *
 * Usage:
 *   npx playwright test e2e/avatar-reliability.spec.ts \
 *     --config=playwright.reliability.config.ts \
 *     --workers=10 \
 *     --repeat-each=4
 *
 * The spec has 5 queries; --repeat-each=4 gives 20 total runs, 10 at a time.
 * Results land in test-results/reliability-report.json.
 *
 * Environment variables:
 *   RELIABILITY_BASE_URL   Override target URL (default: http://localhost:3000)
 *   RELIABILITY_WORKERS    Parallel workers (default: 5; override via --workers)
 */

import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './e2e',
  testMatch: ['**/avatar-reliability.spec.ts'],

  // 120s per test: 60s for agent to reach listening + 45s for scene + 15s buffer
  timeout: 120_000,

  // No retries — retries hide the real failure rate, which is exactly what we're measuring
  retries: 0,

  workers: parseInt(process.env.RELIABILITY_WORKERS ?? '5', 10),

  reporter: [
    ['list'],
    ['json', { outputFile: 'test-results/reliability-report.json' }],
  ],

  use: {
    baseURL: process.env.RELIABILITY_BASE_URL ?? 'http://localhost:3000',
    headless: true,
    viewport: { width: 1440, height: 900 },

    // Grant microphone permission at context level so the app's consent modal
    // can be accepted without the browser blocking the getUserMedia call
    permissions: ['microphone'],

    // Fake media device — prevents headless failures when LiveKit tries to
    // acquire the microphone track (no real mic in CI/headless environments)
    launchOptions: {
      args: [
        '--use-fake-ui-for-media-stream',
        '--use-fake-device-for-media-stream',
      ],
    },
  },

  // Reuse an already-running dev server; start one if needed.
  // The dev server must have NEXT_PUBLIC_WIDGET_API_KEY set in .env.local.
  webServer: {
    command: 'npm run dev',
    port: 3000,
    reuseExistingServer: true,
  },
});
