/**
 * EX-10: the built app (served by `vite preview` on localhost, see playwright.config.ts) makes no request other than
 * for its own files, from the first page load through the About Pramaan demo video (F32) and the Pramaan MCP dialog (F36), choosing the folder, a run,
 * the results screens and Export to Excel. Every request to another origin is blocked and recorded; none may be attempted. Chromium runs live folder
 * mode, WebKit read-only folder mode.
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import { openResultsTab, readResultsGrid, readTableWithRows, runSetupToResults } from './support/app';
import { setupPath } from './support/expect-results';
import { EXPORT_TIME_ZONE, exportAsDownload, exportToFolder, fixExportClock, sha256, sourceHashes } from './support/export';
import { installFolderMode, TEST_DATA, TestFolder } from './support/folder';

const PREVIEW = 'http://localhost:4173';
const SOURCES = ['Comparison.xlsx', 'Reference.xlsx'];

test.use({ baseURL: PREVIEW, timezoneId: EXPORT_TIME_ZONE });

test('EX-10 makes no request other than for the app’s own files, through a full run and an export', async ({ page, context, browserName }) => {
  const requests: string[] = [];
  const blocked: string[] = [];
  context.on('request', (request) => requests.push(request.url()));
  await context.route(
    (url) => url.origin !== PREVIEW && url.protocol !== 'blob:' && url.protocol !== 'data:',
    (route) => {
      blocked.push(route.request().url());
      return route.abort();
    },
  );

  const mode = browserName === 'chromium' ? 'live' : 'read-only';
  await installFolderMode(page, mode);
  await fixExportClock(page);
  await page.goto('/');
  // F32: the demo video and its poster are the app's own files.
  await page.getByRole('button', { name: 'About Pramaan' }).click();
  await expect(page.getByRole('dialog', { name: 'About Pramaan' }).getByTestId('about-video')).toBeVisible();
  await expect.poll(() => requests.some((url) => /\/assets\/pramaan-demo-[\w-]+\.mp4$/.test(url)), { message: 'the demo video was requested from the app' }).toBe(true);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog', { name: 'About Pramaan' })).toHaveCount(0);
  // F36: the Pramaan MCP dialog requests nothing; its links open only when clicked.
  await page.getByRole('button', { name: 'Pramaan MCP' }).click();
  await expect(page.getByRole('dialog', { name: 'Pramaan MCP' }).getByTestId('mcp-formats')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog', { name: 'Pramaan MCP' })).toHaveCount(0);
  const folder = new TestFolder(page, mode);
  try {
    await folder.fill({ only: SOURCES });
    await folder.choose();
    await runSetupToResults(page, setupPath('EX-10'));
    // Every part of the results screens is rendered.
    await expect(page.getByTestId('summary-panel')).toBeVisible();
    await readResultsGrid(page);
    await openResultsTab(page, 'Duplicates');
    await openResultsTab(page, 'Exceptions');
    await readTableWithRows(page, 'exceptions-table', 2);
    await openResultsTab(page, 'Data issues');
    await openResultsTab(page, 'Results grid');
    if (mode === 'live') await exportToFolder(page, folder);
    else await exportAsDownload(page);

    expect(blocked, 'requests to other origins').toEqual([]);
    const foreign = requests.filter((url) => {
      const parsed = new URL(url);
      return parsed.protocol !== 'blob:' && parsed.protocol !== 'data:' && parsed.origin !== PREVIEW;
    });
    expect(foreign, 'requests to other origins').toEqual([]);
    // Same-origin requests are for the app's own built files only (no request carries file contents).
    // blob: URLs are in memory, not requests; WebKit's media player reads the demo video through one (F32).
    const ownRequests = requests.filter((candidate) => {
      const parsed = new URL(candidate);
      return parsed.protocol !== 'blob:' && parsed.protocol !== 'data:' && parsed.origin === PREVIEW;
    });
    for (const url of ownRequests) {
      expect(new URL(url).pathname, url).toMatch(/^\/($|index\.html$|assets\/[\w.-]+\.(js|css|woff2?|svg|png|ico|mp4|jpg)$|[\w.-]+\.(svg|ico|png)$)/);
    }
    expect(requests.some((url) => /\/assets\/workbook-[\w-]+\.js$/.test(url)), 'the export chunk was loaded from the app').toBe(true);

    // The source files are unchanged (IN-23).
    const original = Object.fromEntries(SOURCES.map((name) => [name, sha256(readFileSync(path.join(TEST_DATA, name)))]));
    expect(await sourceHashes(folder, SOURCES)).toEqual(original);
  } finally {
    folder.dispose();
  }
});
