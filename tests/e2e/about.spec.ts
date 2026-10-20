/**
 * F32: the About Pramaan button in the header plays the product demo in a dialog. The video is one of the app's own
 * files, bundled with it (EX-10 checks that no other origin is asked for, also when the dialog is open). The test checks
 * the dialog and the file it points at, not playback: Playwright's Chromium has no H.264 decoder.
 */
import { expect, test } from './support/fixtures';
import { runSetupToResults } from './support/app';
import { setupPath } from './support/expect-results';

test('F32 About Pramaan opens a dialog that plays the demo video, from the app’s own files', async ({ page, folder }) => {
  void folder;
  const button = page.getByRole('banner').getByRole('button', { name: 'About Pramaan' });
  await expect(button).toBeVisible();
  // The video is not loaded until the dialog opens.
  await expect(page.getByTestId('about-video')).toHaveCount(0);

  await button.click();
  const dialog = page.getByRole('dialog', { name: 'About Pramaan' });
  await expect(dialog).toBeVisible();
  const video = dialog.getByTestId('about-video');
  await expect(video).toHaveAttribute('controls', '');
  const source = await video.evaluate((element: HTMLVideoElement) => ({ src: element.currentSrc || element.src, poster: element.poster, muted: element.muted }));
  expect(source.muted).toBe(true);
  const src = new URL(source.src);
  expect(src.origin).toBe(new URL(page.url()).origin);
  expect(src.pathname).toMatch(/pramaan-demo(-[\w-]+)?\.mp4$/);
  expect(new URL(source.poster).pathname).toMatch(/pramaan-demo-poster(-[\w-]+)?\.jpg$/);
  const response = await page.request.get(source.src);
  expect(response.status()).toBe(200);
  expect(response.headers()['content-type']).toContain('video/mp4');
  expect((await response.body()).length).toBeGreaterThan(1_000_000);

  // Closing the dialog removes the video, which stops it.
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(page.getByTestId('about-video')).toHaveCount(0);
});

test('F32 the About Pramaan button stays in the header on the results screen', async ({ page, folder }) => {
  await folder.fill({ only: ['Comparison.xlsx', 'Reference.xlsx'] });
  await folder.choose();
  await runSetupToResults(page, setupPath('Main'));
  await page.getByRole('banner').getByRole('button', { name: 'About Pramaan' }).click();
  await expect(page.getByRole('dialog', { name: 'About Pramaan' }).getByTestId('about-video')).toBeVisible();
});
