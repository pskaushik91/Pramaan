import { expect, test } from '@playwright/test';

test('the page title names Pramaan', async ({ page }) => {
  await page.goto('/');
  await expect(page).toHaveTitle('Pramaan – Data compare for Excel and CSV files');
});

/**
 * F33: what search engines and link previews read. The page carries a description, a canonical URL, link-preview tags
 * and a short text about the app that the app replaces when it starts; robots.txt and sitemap.xml are real files.
 */
test('F33 the page describes itself to search engines, and the app replaces the text it shows before loading', async ({ page, request }) => {
  await page.goto('/');
  await expect(page.locator('meta[name="description"]')).toHaveAttribute('content', /^Compare two Excel or CSV files row by row on a key\./);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', 'https://pramaandatacompare.pages.dev/');
  await expect(page.locator('meta[property="og:image"]')).toHaveAttribute('content', 'https://pramaandatacompare.pages.dev/og-image.png');
  const data = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent()) ?? '');
  expect(data).toMatchObject({ '@type': 'WebApplication', name: 'Pramaan' });

  // Once the app has started, the text written for search engines is gone and the app's own header is there.
  await expect(page.getByRole('heading', { level: 1, name: 'Pramaan', exact: true })).toBeVisible();
  await expect(page.getByText('The Excel work it replaces')).toHaveCount(0);

  const robots = await request.get('/robots.txt');
  expect(await robots.text()).toContain('Sitemap: https://pramaandatacompare.pages.dev/sitemap.xml');
  const sitemap = await request.get('/sitemap.xml');
  expect(await sitemap.text()).toContain('<loc>https://pramaandatacompare.pages.dev/</loc>');
  for (const file of ['/favicon.svg', '/og-image.png']) expect((await request.get(file)).status(), file).toBe(200);
});
