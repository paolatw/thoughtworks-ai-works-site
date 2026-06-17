# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: welcome.spec.ts >> Welcome page >> clicking Start conversation opens the microphone consent modal
- Location: e2e/welcome.spec.ts:19:7

# Error details

```
Error: expect(locator).toBeVisible() failed

Locator: getByText('Allow microphone access')
Expected: visible
Timeout: 5000ms
Error: element(s) not found

Call log:
  - Expect "toBeVisible" with timeout 5000ms
  - waiting for getByText('Allow microphone access')

```

# Page snapshot

```yaml
- generic [ref=e1]:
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
      - button "Start conversation" [active] [ref=e15]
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
  1  | import { test, expect } from '@playwright/test';
  2  | 
  3  | test.describe('Welcome page', () => {
  4  |   test.beforeEach(async ({ page }) => {
  5  |     await page.goto('/');
  6  |   });
  7  | 
  8  |   test('page loads with agent greeting heading', async ({ page }) => {
  9  |     const heading = page.locator('h1');
  10 |     await expect(heading).toBeVisible();
  11 |     await expect(heading).toContainText('your AI guide to AI/works');
  12 |   });
  13 | 
  14 |   test('shows the Start conversation button', async ({ page }) => {
  15 |     const button = page.getByRole('button', { name: 'Start conversation' });
  16 |     await expect(button).toBeVisible();
  17 |   });
  18 | 
  19 |   test('clicking Start conversation opens the microphone consent modal', async ({ page }) => {
  20 |     const ctaButton = page.locator('.tw-cta-button');
  21 |     await expect(ctaButton).toBeVisible();
  22 |     await ctaButton.click();
  23 | 
> 24 |     await expect(page.getByText('Allow microphone access')).toBeVisible({ timeout: 5000 });
     |                                                             ^ Error: expect(locator).toBeVisible() failed
  25 |     await expect(page.getByRole('button', { name: 'Accept' })).toBeVisible();
  26 |     await expect(page.getByRole('button', { name: 'Decline' })).toBeVisible();
  27 |   });
  28 | 
  29 |   test('clicking Decline closes the modal', async ({ page }) => {
  30 |     const ctaButton = page.locator('.tw-cta-button');
  31 |     await ctaButton.click();
  32 |     await expect(page.getByText('Allow microphone access')).toBeVisible({ timeout: 5000 });
  33 | 
  34 |     await page.getByRole('button', { name: 'Decline' }).click();
  35 |     await expect(page.getByText('Allow microphone access')).not.toBeVisible();
  36 |   });
  37 | 
  38 |   test('displays the Thoughtworks logo', async ({ page }) => {
  39 |     const logo = page.locator('img[alt="Thoughtworks"]');
  40 |     await expect(logo).toBeVisible();
  41 |   });
  42 | 
  43 |   test('displays the AI/works footer logo', async ({ page }) => {
  44 |     const logo = page.locator('img[alt*="AI/works"]');
  45 |     await expect(logo).toBeVisible();
  46 |   });
  47 | 
  48 |   test('displays the Back button', async ({ page }) => {
  49 |     const backButton = page.getByRole('button', { name: 'Back' });
  50 |     await expect(backButton).toBeVisible();
  51 |   });
  52 | });
  53 | 
```