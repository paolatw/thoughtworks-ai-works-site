import { test, expect } from '@playwright/test';

// Injects a scene directly into the store, bypassing the real scene_viewer
// tool call / LiveKit connection — see SceneManager.tsx for how `layout`
// resolves to a component (only 'components-overview' and 'component-detail'
// are recognized; anything else is coerced — see ALLOWED_LAYOUTS there).
async function injectScene(page: any, sceneData: Record<string, any>) {
  await page.waitForFunction(() => (window as any).__voiceSessionStore, { timeout: 10000 });
  await page.evaluate((scene: any) => {
    scene.timestamp = new Date(scene.timestamp);
    const store = (window as any).__voiceSessionStore;
    store.setState({
      sessionState: 'connected',
      avatarVideoTrack: null,
      sceneActive: true,
      currentScene: scene,
    });
  }, sceneData);
  await page.waitForTimeout(500);
}

test.describe('Component detail layout', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/');
    await page.waitForLoadState('networkidle');
  });

  test('renders title and feature cards', async ({ page }) => {
    await injectScene(page, {
      id: 'test-component-detail',
      layout: 'component-detail',
      title: 'Developer Portal in AI/works',
      subtitle: 'developer workflow and environments',
      cards: [
        { type: 'feature', text: 'Central developer portal for all capabilities', query: 'Tell me about the developer portal' },
        { type: 'feature', text: 'IDE environment for capturing requirements and generating code', query: 'How does the AI/works IDE work?' },
      ],
      timestamp: new Date().toISOString(),
    });

    await expect(page.getByText('Developer Portal in AI/works')).toBeVisible();
    await expect(page.getByText('Central developer portal for all capabilities')).toBeVisible();
    await expect(page.getByText('IDE environment for capturing requirements and generating code')).toBeVisible();
  });

  test('renders follow-up questions', async ({ page }) => {
    await injectScene(page, {
      id: 'test-followups',
      layout: 'component-detail',
      title: 'Test followups',
      cards: [
        { type: 'feature', text: 'A feature pill', query: 'Tell me more' },
      ],
      followupQuestions: ['First follow-up question?', 'Second follow-up question?'],
      timestamp: new Date().toISOString(),
    });

    await expect(page.getByText('Ask another question')).toBeVisible();
    await expect(page.getByText('First follow-up question?')).toBeVisible();
    await expect(page.getByText('Second follow-up question?')).toBeVisible();
  });

  test('renders the back button', async ({ page }) => {
    await injectScene(page, {
      id: 'test-back',
      layout: 'component-detail',
      title: 'Back button test',
      cards: [{ type: 'feature', text: 'A feature pill', query: 'Tell me more' }],
      timestamp: new Date().toISOString(),
    });

    await expect(page.getByRole('button', { name: 'Back' })).toBeVisible();
  });

  test('renders the page footer', async ({ page }) => {
    await injectScene(page, {
      id: 'test-footer',
      layout: 'component-detail',
      title: 'Footer test',
      cards: [{ type: 'feature', text: 'A feature pill', query: 'Tell me more' }],
      timestamp: new Date().toISOString(),
    });

    await expect(page.locator('img[alt*="AI/works"]')).toBeVisible();
  });
});

test.describe('Components overview layout', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/');
    await page.waitForLoadState('networkidle');
  });

  test('renders title and component cards', async ({ page }) => {
    await injectScene(page, {
      id: 'test-grid',
      layout: 'components-overview',
      title: 'Explore AI/works components',
      subtitle: 'The key components',
      cards: [
        { type: 'component', name: 'Reverse Engineering', desc: 'Legacy extraction', query: 'Show me reverse engineering' },
        { type: 'component', name: 'Spec-to-Code', desc: 'AI-assisted code gen', query: 'Show me spec-to-code' },
        { type: 'component', name: 'Control Plane', desc: 'Governance and security', query: 'Show me the control plane' },
      ],
      timestamp: new Date().toISOString(),
    });

    await expect(page.getByText('Explore AI/works components')).toBeVisible();
    await expect(page.getByText('Reverse Engineering')).toBeVisible();
    await expect(page.getByText('Spec-to-Code')).toBeVisible();
    await expect(page.getByText('Control Plane')).toBeVisible();
    await expect(page.getByText('Legacy extraction')).toBeVisible();
  });
});
