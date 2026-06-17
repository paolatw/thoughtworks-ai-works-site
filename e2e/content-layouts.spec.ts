import { test, expect } from '@playwright/test';

async function injectScene(page: any, sceneData: Record<string, any>) {
  await page.waitForFunction(() => (window as any).__VOICE_STORE__, { timeout: 10000 });
  await page.evaluate((scene: any) => {
    scene.timestamp = new Date(scene.timestamp);
    const store = (window as any).__VOICE_STORE__;
    store.setState({
      sessionState: 'connected',
      avatarVideoTrack: null,
      sceneActive: true,
      currentScene: scene,
    });
  }, sceneData);
  await page.waitForTimeout(500);
}

test.describe('Content page layout', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/');
    await page.waitForLoadState('networkidle');
  });

  test('renders title, subtitle, and section headings', async ({ page }) => {
    await injectScene(page, {
      id: 'test-content-page',
      layout: 'layout:content-page',
      title: 'Developer experience in AI/works',
      subtitle: 'Deep dive into developer workflow',
      cards: [
        { type: 'section', heading: 'Developer portal', summary: 'Three access points.', body: 'Portal: Central;IDE: Code gen;Ops: Monitoring' },
        { type: 'section', heading: 'AI-assisted dev', summary: 'Intelligent code tools.', body: 'Review: Automated' },
      ],
      followupQuestions: ['How does the portal work?', 'Cost details?'],
      timestamp: new Date().toISOString(),
    });

    await expect(page.getByText('Developer experience in AI/works')).toBeVisible();
    await expect(page.getByText('Deep dive into developer workflow')).toBeVisible();
    await expect(page.getByText('Developer portal')).toBeVisible();
    await expect(page.getByText('AI-assisted dev')).toBeVisible();
    await expect(page.getByText('Three access points.')).toBeVisible();
  });

  test('renders follow-up questions', async ({ page }) => {
    await injectScene(page, {
      id: 'test-followups',
      layout: 'layout:content-page',
      title: 'Test followups',
      cards: [
        { type: 'section', heading: 'Heading', summary: 'Summary', body: 'Body text' },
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
      layout: 'layout:content-page',
      title: 'Back button test',
      cards: [{ type: 'section', heading: 'H', summary: 'S', body: 'B' }],
      timestamp: new Date().toISOString(),
    });

    await expect(page.getByRole('button', { name: 'Back' })).toBeVisible();
  });

  test('renders the page footer', async ({ page }) => {
    await injectScene(page, {
      id: 'test-footer',
      layout: 'layout:content-page',
      title: 'Footer test',
      cards: [{ type: 'section', heading: 'H', summary: 'S', body: 'B' }],
      timestamp: new Date().toISOString(),
    });

    await expect(page.locator('img[alt*="AI/works"]')).toBeVisible();
  });
});

test.describe('Component grid layout', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/');
    await page.waitForLoadState('networkidle');
  });

  test('renders title and component cards', async ({ page }) => {
    await injectScene(page, {
      id: 'test-grid',
      layout: 'layout:component-grid',
      title: 'Explore AI/works components',
      subtitle: 'The key components',
      cards: [
        { type: 'component', title: 'Reverse engineering', description: 'Legacy extraction' },
        { type: 'component', title: 'Forward engineering', description: 'AI-assisted code gen' },
        { type: 'component', title: 'Control Plane', description: 'Governance and security' },
      ],
      followupQuestions: ['Tell me about reverse engineering'],
      timestamp: new Date().toISOString(),
    });

    await expect(page.getByText('Explore AI/works components')).toBeVisible();
    await expect(page.getByText('Reverse engineering')).toBeVisible();
    await expect(page.getByText('Forward engineering')).toBeVisible();
    await expect(page.getByText('Control Plane')).toBeVisible();
    await expect(page.getByText('Legacy extraction')).toBeVisible();
  });

  test('renders follow-up cards for component grid', async ({ page }) => {
    await injectScene(page, {
      id: 'test-grid-followups',
      layout: 'layout:component-grid',
      title: 'Grid followups',
      cards: [
        { type: 'component', title: 'Component A', description: 'Description A' },
      ],
      followupQuestions: ['Grid follow-up one?', 'Grid follow-up two?'],
      timestamp: new Date().toISOString(),
    });

    await expect(page.getByText('Grid follow-up one?')).toBeVisible();
    await expect(page.getByText('Grid follow-up two?')).toBeVisible();
  });
});
