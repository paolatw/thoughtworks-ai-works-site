import { test, expect } from '@playwright/test';

test.describe('Welcome page', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/');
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

  test('clicking Start conversation opens the microphone consent modal', async ({ page }) => {
    await page.locator('text=Start conversation').click();
    await page.waitForTimeout(500);

    await expect(page.getByText('Allow microphone access')).toBeVisible({ timeout: 10000 });
    await expect(page.getByRole('button', { name: 'Accept' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Decline' })).toBeVisible();
  });

  test('clicking Decline closes the modal', async ({ page }) => {
    await page.locator('text=Start conversation').click();
    await expect(page.getByText('Allow microphone access')).toBeVisible({ timeout: 10000 });

    await page.getByRole('button', { name: 'Decline' }).click();
    await expect(page.getByText('Allow microphone access')).not.toBeVisible();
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
