/**
 * Folder access and the folder scan (SPEC §3, §4.1): UI-01, UI-02, UI-20, UI-21, IN-08, IN-09, IN-10, IN-25, and F30
 * (live folder mode asks for write access only when it first saves).
 */
import { expect, test } from './support/fixtures';
import { combo, loadSaved, options, pick, runToResults, saveSetup } from './support/app';
import { expectResults } from './support/expect-results';
import { exportAsDownload, exportToFolder } from './support/export';
import { TestFolder } from './support/folder';

const READ_ONLY_NOTE =
  'Read-only folder access in this browser. Exports and setups go to your Downloads folder. To pick up changes to files, choose the folder again.';

async function listedNames(folder: TestFolder) {
  const rows = folder.page.getByTestId('folder-file');
  const names = await rows.evaluateAll((elements) => elements.map((element) => [element.getAttribute('data-name'), element.getAttribute('data-readable')]));
  return {
    readable: names.filter(([, readable]) => readable === 'true').map(([name]) => name!),
    unreadable: names.filter(([, readable]) => readable === 'false').map(([name]) => name!),
  };
}

const savedSetups = (folder: TestFolder) => folder.page.getByTestId('saved-setup').evaluateAll((elements) => elements.map((element) => element.getAttribute('data-name')!));

test.describe('UI-01 unsupported browser', () => {
  test.use({ folderMode: 'unsupported' });
  test('shows the message naming Pramaan and offers no way to choose a folder', async ({ page, folder }) => {
    void folder;
    await expect(page.getByTestId('unsupported-browser')).toHaveText('Pramaan needs a current version of Chrome, Edge or Safari.');
    await expect(page.getByRole('button', { name: 'Choose folder' })).toHaveCount(0);
    await expect(page.locator('input[webkitdirectory]')).toHaveCount(0);
  });
});

test('UI-01 without the init script the message is not shown', async ({ page, folder }) => {
  void folder;
  await expect(page.getByTestId('unsupported-browser')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Choose folder' })).toBeVisible();
});

test('UI-20 folder mode follows feature detection', async ({ page, folder, browserName }) => {
  await folder.fill();
  await folder.choose();
  if (browserName === 'chromium') {
    await expect(page.getByRole('button', { name: 'Rescan', exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Choose folder again' })).toHaveCount(0);
    await expect(page.getByTestId('read-only-note')).toHaveCount(0);
  } else {
    await expect(page.getByRole('button', { name: 'Choose folder again', exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Rescan' })).toHaveCount(0);
    await expect(page.getByTestId('read-only-note')).toHaveText(READ_ONLY_NOTE);
  }
});

test.describe('UI-20 Chromium without showDirectoryPicker', () => {
  test.use({ folderMode: 'read-only' });
  test('uses read-only folder mode with the same label and note as WebKit', async ({ page, folder, browserName }) => {
    test.skip(browserName !== 'chromium', 'Chromium with showDirectoryPicker deleted');
    await folder.fill();
    await folder.choose();
    await expect(page.getByRole('button', { name: 'Choose folder again', exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Rescan' })).toHaveCount(0);
    await expect(page.getByTestId('read-only-note')).toHaveText(READ_ONLY_NOTE);
  });
});

test('UI-02 files and sheets are listed; a new file appears after Rescan or Choose folder again', async ({ page, folder }) => {
  await folder.fill({ except: ['Large Reference.xlsx'] });
  await folder.choose();
  let listed = await listedNames(folder);
  for (const name of ['Comparison.xlsx', 'Reference.xlsx', 'Comparison.xls', 'Reference.xls', 'Comparison.csv', 'Reference.csv', 'Dates 1904.xlsx', 'Large Comparison.xlsx']) {
    expect(listed.readable).toContain(name);
  }
  expect(listed.readable).not.toContain('Large Reference.xlsx');
  expect(listed.unreadable.sort()).toEqual(['Corrupt.xlsx', 'Protected.xlsx']);
  expect((await savedSetups(folder)).sort()).toEqual(['Main.pramaan.json', 'UI-15 Renamed header.pramaan.json', 'UI-25 Société.pramaan.json']);

  await folder.put('Large Reference.xlsx');
  await folder.refresh();
  listed = await listedNames(folder);
  expect(listed.readable).toContain('Large Reference.xlsx');
  expect(listed.readable).toContain('Comparison.xlsx');
  await expect(page.locator('[data-testid=folder-file][data-name="Large Reference.xlsx"]')).toContainText('1 sheet');
  expect(await options(page, 'Reference file')).toContain('Large Reference.xlsx');
  await pick(page, 'Reference file', 'Large Reference.xlsx');
  expect(await options(page, 'Reference sheet')).toEqual(['Trades']);

  await loadSaved(page, 'Main.pramaan.json');
  expectResults(await runToResults(page), 'Main');
});

for (const [id, file, kind] of [
  ['IN-08', 'Protected.xlsx', 'unreadable'],
  ['IN-09', 'Corrupt.xlsx', 'unreadable'],
  ['IN-10', '~$Comparison.xlsx', 'not listed'],
  ['IN-25', '.DS_Store', 'not listed'],
] as const) {
  test(`${id} ${file} is ${kind}`, async ({ page, folder }) => {
    await folder.fill();
    await folder.choose();
    const listed = await listedNames(folder);
    expect(listed.readable).toEqual(expect.arrayContaining(['Comparison.xlsx', 'Reference.xlsx']));
    const fileOptions = await options(page, 'Comparison file');
    if (kind === 'unreadable') {
      expect(listed.unreadable).toContain(file);
      await expect(page.locator(`[data-testid=folder-file][data-name="${file}"]`)).toContainText("Can't read this file");
      // Shown in the dropdown, disabled: it cannot be chosen.
      await combo(page, 'Comparison file').click();
      const option = page.getByRole('option', { name: `${file} (Can't read this file)` });
      await expect(option).toBeVisible();
      await expect(option).toHaveAttribute('data-combobox-disabled', 'true');
      await option.click({ force: true });
      await page.keyboard.press('Escape');
      await expect(combo(page, 'Comparison file')).toHaveValue('');
    } else {
      const all = [...listed.readable, ...listed.unreadable];
      for (const hidden of id === 'IN-25' ? ['.DS_Store', '._Comparison.xlsx', 'Old Comparison.xlsx', 'Archive'] : [file]) {
        expect(all).not.toContain(hidden);
        expect(fileOptions.join('|')).not.toContain(hidden);
      }
      await expect(page.getByTestId('folder-panel')).not.toContainText(file);
    }
    await loadSaved(page, 'Main.pramaan.json');
    expectResults(await runToResults(page), 'Main');
  });
}

test('UI-21 read-only folder mode lists top-level files only and shows the note', async ({ page, folder, browserName }) => {
  test.skip(browserName !== 'webkit', 'UI-21 names read-only folder mode (WebKit)');
  await folder.fill({ deepSubfolders: true });
  await folder.choose();
  const listed = await listedNames(folder);
  expect(listed.readable).toEqual(expect.arrayContaining(['Comparison.xlsx', 'Reference.xlsx', 'Comparison.xls', 'Reference.xls', 'Comparison.csv', 'Reference.csv']));
  expect([...listed.readable, ...listed.unreadable]).not.toContain('Old Comparison.xlsx');
  await expect(page.getByTestId('folder-panel')).not.toContainText('Old Comparison');
  expect((await options(page, 'Comparison file')).join('|')).not.toContain('Old Comparison');
  expect((await savedSetups(folder)).sort()).toEqual(['Main.pramaan.json', 'UI-15 Renamed header.pramaan.json', 'UI-25 Société.pramaan.json']);
  await expect(page.getByTestId('read-only-note')).toHaveText(READ_ONLY_NOTE);
  await loadSaved(page, 'Main.pramaan.json');
  expectResults(await runToResults(page), 'Main');
});

test('the setup screen and a run request only the app\'s own files (no network use, SPEC §3, §11)', async ({ page, folder }) => {
  const origins = new Set<string>();
  page.on('request', (request) => origins.add(new URL(request.url()).origin));
  await page.reload();
  await folder.fill();
  await folder.choose();
  await loadSaved(page, 'Main.pramaan.json');
  await runToResults(page);
  const own = new URL(page.url()).origin;
  expect([...origins].filter((origin) => origin !== own && !origin.startsWith('blob:') && origin !== 'null')).toEqual([]);
});

const e2e = (page: TestFolder['page']) =>
  page.evaluate(() => {
    const { pickerOptions, writeRequests } = (window as unknown as { __PRAMAAN_E2E__: { pickerOptions: unknown; writeRequests: number } }).__PRAMAAN_E2E__;
    return { pickerOptions, writeRequests };
  });

test.describe('F30 live folder mode asks for write access only when it first saves', () => {
  test.use({ askWrite: 'grant' });
  test.beforeEach(({ browserName }) => {
    test.skip(browserName !== 'chromium', 'live folder mode runs in Chromium');
  });

  test('choosing the folder asks for read access; Save setup asks for write access once and saves into the folder', async ({ page, folder }) => {
    await folder.fill();
    await folder.choose();
    await loadSaved(page, 'Main.pramaan.json');
    expect(await e2e(page)).toEqual({ pickerOptions: { mode: 'read' }, writeRequests: 0 });
    await folder.refresh();
    expect((await e2e(page)).writeRequests, 'Rescan asks for nothing').toBe(0);
    await saveSetup(page, 'folder', 'Main.pramaan.json');
    expect((await e2e(page)).writeRequests).toBe(1);
    await runToResults(page);
    await exportToFolder(page, folder);
    expect((await e2e(page)).writeRequests, 'write access is asked for once').toBe(1);
  });

  test('Export to Excel asks for write access and saves into the folder', async ({ page, folder }) => {
    await folder.fill();
    await folder.choose();
    await loadSaved(page, 'Main.pramaan.json');
    await runToResults(page);
    expect((await e2e(page)).writeRequests).toBe(0);
    await exportToFolder(page, folder);
    expect((await e2e(page)).writeRequests).toBe(1);
  });
});

test.describe('F30 write access refused when the browser asks', () => {
  test.use({ askWrite: 'refuse' });
  test.beforeEach(({ browserName }) => {
    test.skip(browserName !== 'chromium', 'live folder mode runs in Chromium');
  });

  test('Save setup and Export to Excel each ask once, then save as downloads; nothing is written to the folder', async ({ page, folder }) => {
    await folder.fill();
    await folder.choose();
    await loadSaved(page, 'Main.pramaan.json');
    const before = (await folder.names()).sort();
    await saveSetup(page, 'download');
    expect((await e2e(page)).writeRequests).toBe(1);
    await runToResults(page);
    await exportAsDownload(page);
    expect((await e2e(page)).writeRequests, 'one prompt per click, not a second one before the download').toBe(2);
    expect((await folder.names()).sort()).toEqual(before);
  });
});

test('F30 the Choose folder description says choosing it gives view-only access', async ({ page, folder }) => {
  void folder;
  await expect(page.getByTestId('folder-panel')).toContainText(
    'Pick the local folder that holds the Comparison and Reference files. Choosing it gives Pramaan view-only access. Pramaan reads them in this browser and never sends them anywhere.',
  );
});
