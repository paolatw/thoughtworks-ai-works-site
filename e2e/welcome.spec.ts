import { test, expect } from '@playwright/test';

test.describe('Welcome page', () => {
  test.beforeEach(async ({ page }) => {
    // Context defaults to 'agentworks' (see resolveContextFromSearch in
    // src/lib/urlContext.ts) when no ?context= param is present. Pin it to
    // 'aiworks' explicitly so these assertions test a specific, named product
    // rather than depending on whatever the implicit default happens to be.
    await page.goto('/?context=aiworks');
  });

  test('page loads with agent greeting heading', async ({ page }) => {
    const heading = page.locator('h1');
    await expect(heading).toBeVisible();
    await expect(heading).toContainText('your AI guide to AI/works');
  });

  test('shows the Start conversation button', async ({ page }) => {
    const button = page.getByRole('button', { name: 'Start conversation' });
    await expect(button).toBeVisible();
  });

  test('clicking Start conversation begins connecting', async ({ page }) => {
    // There is no in-app microphone consent modal — connect() is called
    // directly (see WelcomeLanding.tsx) and the browser's native getUserMedia
    // prompt (if any) happens later, once the mic is actually activated.
    await page.locator('text=Start conversation').click();

    const button = page.getByRole('button', { name: /Connecting|Connected/ });
    await expect(button).toBeVisible({ timeout: 10000 });
    await expect(button).toBeDisabled();
  });

  test('displays the Thoughtworks logo', async ({ page }) => {
    const logo = page.locator('img[alt="Thoughtworks"]');
    await expect(logo).toBeVisible();
  });

  test('displays the AI/works footer logo', async ({ page }) => {
    const logo = page.locator('img[alt*="AI/works"]');
    await expect(logo).toBeVisible();
  });

  test('displays the Back button', async ({ page }) => {
    const backButton = page.getByRole('button', { name: 'Back' });
    await expect(backButton).toBeVisible();
  });
});
