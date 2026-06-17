# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: content-layouts.spec.ts >> Content page layout >> renders title, subtitle, and section headings
- Location: e2e/content-layouts.spec.ts:24:7

# Error details

```
Test timeout of 30000ms exceeded.
```

```
Error: page.waitForFunction: Test timeout of 30000ms exceeded.
```

# Page snapshot

```yaml
- generic [active] [ref=e1]:
  - generic [ref=e3]:
    - banner [ref=e4]:
      - img "Thoughtworks" [ref=e6]
    - navigation [ref=e7]:
      - button "Back" [ref=e8]:
        - img [ref=e9]
        - text: Back
    - main [ref=e11]:
      - heading "Hello, I’m Catherine, your AI guide to AI/works™" [level=1] [ref=e12]:
        - text: Hello, I’m Catherine,
        - text: your AI guide to AI/works™
      - paragraph [ref=e13]: Ask me anything about the Thoughtworks Agentic Development Platform, its capabilities, its architecture, and how it fits your organization.
      - button "Start conversation" [ref=e15]
    - contentinfo [ref=e16]:
      - img "AI/works — Agentic Development Platform" [ref=e17]
      - paragraph [ref=e18]: Our assistant helps you find content about AI/works. By asking a question, you acknowledge that we will process your data in accordance with our Privacy Policy, and consent to de-identified tracking of your conversation to help us improve the experience. Please close this page if you don't agree to these conditions. While we strive for accuracy, AI responses may be inaccurate.
      - generic [ref=e19]:
        - generic [ref=e20]: Privacy PolicyModern slavery statementCode of conductIntegrity helplineSpeakup PolicySustainable procurement policy
        - generic [ref=e21]: Powered by Mobeus|© 2025 Thoughtworks, Inc.
  - generic:
    - generic:
      - generic:
        - textbox "Speak or Type your questions...." [disabled]
        - button [disabled]:
          - img
```

# Test source

```ts
  1   | import { test, expect } from '@playwright/test';
  2   | 
  3   | async function injectScene(page: any, sceneData: Record<string, any>) {
> 4   |   await page.waitForFunction(() => (window as any).__VOICE_STORE__, { timeout: 10000 });
      |              ^ Error: page.waitForFunction: Test timeout of 30000ms exceeded.
  5   |   await page.evaluate((scene: any) => {
  6   |     scene.timestamp = new Date(scene.timestamp);
  7   |     const store = (window as any).__VOICE_STORE__;
  8   |     store.setState({
  9   |       sessionState: 'connected',
  10  |       avatarVideoTrack: null,
  11  |       sceneActive: true,
  12  |       currentScene: scene,
  13  |     });
  14  |   }, sceneData);
  15  |   await page.waitForTimeout(500);
  16  | }
  17  | 
  18  | test.describe('Content page layout', () => {
  19  |   test.beforeEach(async ({ page }) => {
  20  |     await page.goto('/');
  21  |     await page.waitForLoadState('networkidle');
  22  |   });
  23  | 
  24  |   test('renders title, subtitle, and section headings', async ({ page }) => {
  25  |     await injectScene(page, {
  26  |       id: 'test-content-page',
  27  |       layout: 'layout:content-page',
  28  |       title: 'Developer experience in AI/works',
  29  |       subtitle: 'Deep dive into developer workflow',
  30  |       cards: [
  31  |         { type: 'section', heading: 'Developer portal', summary: 'Three access points.', body: 'Portal: Central;IDE: Code gen;Ops: Monitoring' },
  32  |         { type: 'section', heading: 'AI-assisted dev', summary: 'Intelligent code tools.', body: 'Review: Automated' },
  33  |       ],
  34  |       followupQuestions: ['How does the portal work?', 'Cost details?'],
  35  |       timestamp: new Date().toISOString(),
  36  |     });
  37  | 
  38  |     await expect(page.getByText('Developer experience in AI/works')).toBeVisible();
  39  |     await expect(page.getByText('Deep dive into developer workflow')).toBeVisible();
  40  |     await expect(page.getByText('Developer portal')).toBeVisible();
  41  |     await expect(page.getByText('AI-assisted dev')).toBeVisible();
  42  |     await expect(page.getByText('Three access points.')).toBeVisible();
  43  |   });
  44  | 
  45  |   test('renders follow-up questions', async ({ page }) => {
  46  |     await injectScene(page, {
  47  |       id: 'test-followups',
  48  |       layout: 'layout:content-page',
  49  |       title: 'Test followups',
  50  |       cards: [
  51  |         { type: 'section', heading: 'Heading', summary: 'Summary', body: 'Body text' },
  52  |       ],
  53  |       followupQuestions: ['First follow-up question?', 'Second follow-up question?'],
  54  |       timestamp: new Date().toISOString(),
  55  |     });
  56  | 
  57  |     await expect(page.getByText('Ask another question')).toBeVisible();
  58  |     await expect(page.getByText('First follow-up question?')).toBeVisible();
  59  |     await expect(page.getByText('Second follow-up question?')).toBeVisible();
  60  |   });
  61  | 
  62  |   test('renders the back button', async ({ page }) => {
  63  |     await injectScene(page, {
  64  |       id: 'test-back',
  65  |       layout: 'layout:content-page',
  66  |       title: 'Back button test',
  67  |       cards: [{ type: 'section', heading: 'H', summary: 'S', body: 'B' }],
  68  |       timestamp: new Date().toISOString(),
  69  |     });
  70  | 
  71  |     await expect(page.getByRole('button', { name: 'Back' })).toBeVisible();
  72  |   });
  73  | 
  74  |   test('renders the page footer', async ({ page }) => {
  75  |     await injectScene(page, {
  76  |       id: 'test-footer',
  77  |       layout: 'layout:content-page',
  78  |       title: 'Footer test',
  79  |       cards: [{ type: 'section', heading: 'H', summary: 'S', body: 'B' }],
  80  |       timestamp: new Date().toISOString(),
  81  |     });
  82  | 
  83  |     await expect(page.locator('img[alt*="AI/works"]')).toBeVisible();
  84  |   });
  85  | });
  86  | 
  87  | test.describe('Component grid layout', () => {
  88  |   test.beforeEach(async ({ page }) => {
  89  |     await page.goto('/');
  90  |     await page.waitForLoadState('networkidle');
  91  |   });
  92  | 
  93  |   test('renders title and component cards', async ({ page }) => {
  94  |     await injectScene(page, {
  95  |       id: 'test-grid',
  96  |       layout: 'layout:component-grid',
  97  |       title: 'Explore AI/works components',
  98  |       subtitle: 'The key components',
  99  |       cards: [
  100 |         { type: 'component', title: 'Reverse engineering', description: 'Legacy extraction' },
  101 |         { type: 'component', title: 'Forward engineering', description: 'AI-assisted code gen' },
  102 |         { type: 'component', title: 'Control Plane', description: 'Governance and security' },
  103 |       ],
  104 |       followupQuestions: ['Tell me about reverse engineering'],
```