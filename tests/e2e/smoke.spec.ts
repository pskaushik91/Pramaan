import { expect, test } from '@playwright/test';

test('the page title is Pramaan', async ({ page }) => {
  await page.goto('/');
  await expect(page).toHaveTitle('Pramaan');
});
