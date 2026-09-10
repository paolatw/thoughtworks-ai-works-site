import { test, expect } from '@playwright/test';

/**
 * Visual + smoke check for the Figma-derived component layouts:
 *   • components-overview (Figma 1043-6782)
 *   • component-detail    (Figma 1043-6097)
 *
 * Injects a parsed scene straight into the Zustand store (exposed on
 * window.__voiceSessionStore in dev), mirroring exactly what parseDSL →
 * voice-session-store produces from a ===CONTENT=== block — so this exercises
 * the real SceneManager → LAYOUT_MAP → layout render path (no live agent needed).
 *
 * Run:  npx playwright test e2e/component-layouts.spec.ts
 * Screenshots land in test-results/.
 */

// Match the Figma comps: 1440-wide desktop (3-column grid needs the lg breakpoint).
test.use({ viewport: { width: 1440, height: 900 } });

async function injectScene(page: import('@playwright/test').Page, scene: Record<string, unknown>) {
  await page.waitForFunction(
    () => typeof (window as unknown as { __voiceSessionStore?: unknown }).__voiceSessionStore !== 'undefined',
    { timeout: 20_000 },
  );
  await page.evaluate((s) => {
    const store = (window as unknown as { __voiceSessionStore: { setState: (p: Record<string, unknown>) => void } }).__voiceSessionStore;
    store.setState({
      sessionState: 'connected',
      avatarEnabled: false,
      avatarVideoTrack: null,
      skeletonLayout: null,
      sceneActive: true,
      currentScene: { ...s, timestamp: new Date() },
      // PageFooter's "Take this further..." CTA only appears once 2 minutes
      // have elapsed since sessionStartTime (see PageFooter.tsx) — back-date it
      // so the CTA is visible immediately instead of only after a real wait.
      sessionStartTime: Date.now() - (2 * 60 * 1000 + 5_000),
    });
  }, scene);
  await page.waitForTimeout(800); // let fonts + placeholder images settle
}

const OVERVIEW = {
  id: 'preview-overview',
  badge: 'AI/works Components',
  title: 'Explore AI/works™ components',
  subtitle: 'The 11 key components driving AI/works™',
  layout: 'components-overview',
  cards: [
    { type: 'component', name: 'Reverse Engineering', desc: 'Legacy extraction & understanding with CodeConcise', query: 'Show me reverse engineering capabilities' },
    { type: 'component', name: 'Requirements Capture & Enrichment', desc: 'Turning business needs into clear specifications', query: 'Show me requirements capture and enrichment' },
    { type: 'component', name: 'Context Library', desc: 'The curated knowledge agents draw on', query: 'Show me about the context library' },
    { type: 'component', name: 'Capabilities & Industry Solutions', desc: 'Reusable, production-proven IP', query: 'Show me capabilities and industry solution library' },
    { type: 'component', name: 'Components Library', desc: 'Technical building blocks: services, data, agents', query: 'Show me about the components library' },
    { type: 'component', name: 'Dynamic Spec Development', desc: 'Creating the machine-readable Super Spec', query: 'Show me dynamic spec development' },
    { type: 'component', name: 'Spec-to-Code', desc: 'Generating, assembling and testing the code', query: 'Show me spec-to-code execution' },
    { type: 'component', name: 'Runtime Operations', desc: 'AIOps: monitor, regenerate, secure', query: 'Show me about runtime operations' },
    { type: 'component', name: 'Control Plane', desc: 'Orchestration, governance and guardrails', query: 'Show me the control plane' },
    { type: 'component', name: 'LLMs & SLMs', desc: 'The heterogeneous AI engine', query: 'Show me the LLMs and SLMs' },
    { type: 'component', name: 'Developer Portal', desc: 'Unified access: Portal, IDE, AIOps', query: 'Show me about the developer portal' },
  ],
};

const DETAIL = {
  id: 'preview-detail',
  badge: 'Developer Portal',
  title: 'Developer Portal in AI/works™',
  subtitle: 'Learn more about developer workflow and environments',
  layout: 'component-detail',
  cards: [
    { type: 'feature', text: 'Central developer portal for all platform capabilities', query: 'Show me about the context library' },
    { type: 'feature', text: 'IDE environment for capturing requirements and generating code', query: 'Show me dynamic spec development' },
    { type: 'feature', text: 'Operations environment for monitoring and incident response', query: 'Show me about runtime operations' },
  ],
};

test.describe('Figma component layouts', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/');
  });

  test('components-overview: grid of 11 cards + CTA', async ({ page }) => {
    await injectScene(page, OVERVIEW);

    await expect(page.getByRole('heading', { name: 'Explore AI/works™ components' })).toBeVisible();
    await expect(page.getByText('The 11 key components driving AI/works™')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Reverse Engineering' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Developer Portal' })).toBeVisible();
    await expect(page.getByText('Take this further with the AI/works™ team.')).toBeVisible();
    // first thumbnail uses the rotating placeholder
    await expect(page.locator('[data-testid="component-card"] img').first()).toBeVisible();

    await page.screenshot({ path: 'test-results/component-overview.png', fullPage: true });
  });

  test('component-detail: hero image + feature pills', async ({ page }) => {
    await injectScene(page, DETAIL);

    await expect(page.getByRole('heading', { name: 'Developer Portal in AI/works™' })).toBeVisible();
    await expect(page.getByText('Learn more about developer workflow and environments')).toBeVisible();
    await expect(page.getByText('Central developer portal for all platform capabilities')).toBeVisible();
    await expect(page.getByText('Operations environment for monitoring and incident response')).toBeVisible();
    await expect(page.locator('[data-testid="hero-image"]')).toBeVisible();

    await page.screenshot({ path: 'test-results/component-detail.png', fullPage: true });
  });
});
