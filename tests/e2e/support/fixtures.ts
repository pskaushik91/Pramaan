/**
 * Playwright fixtures for the setup screen tests. Each project runs one folder mode by default: Chromium uses live
 * folder mode, WebKit read-only folder mode (SPEC §12 Phase 3). A test can ask for another mode with
 * `test.use({ folderMode: ... })`, for denied write access with `test.use({ denyWrite: true })`, or for write access the
 * browser asks for at the first save with `test.use({ askWrite: 'grant' | 'refuse' })` (F30).
 */
import { test as base } from '@playwright/test';
import { installFolderMode, TestFolder, type AskWrite, type Mode } from './folder';

interface Fixtures {
  folderMode: Mode | 'default';
  denyWrite: boolean;
  askWrite: AskWrite;
  folder: TestFolder;
}

export const test = base.extend<Fixtures>({
  folderMode: ['default', { option: true }],
  denyWrite: [false, { option: true }],
  askWrite: [false as AskWrite, { option: true }],
  folder: async ({ page, browserName, folderMode, denyWrite, askWrite }, provide) => {
    const mode: Mode = folderMode !== 'default' ? folderMode : browserName === 'chromium' ? 'live' : 'read-only';
    await installFolderMode(page, mode, { denyWrite, askWrite });
    await page.goto('/');
    const folder = new TestFolder(page, mode);
    await provide(folder);
    folder.dispose();
  },
});

export { expect } from '@playwright/test';
