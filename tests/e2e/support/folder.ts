/**
 * The test folder behind the folder chooser, for both folder modes (SPEC §11 suggested tooling):
 *
 * - Live folder mode (Chromium): an init script replaces `showDirectoryPicker` with a function returning an Origin
 *   Private File System folder named `test-data`, which the test fills with copies of test-data files. The app's real
 *   File System Access code then runs against it. Denied write access is simulated by wrapping that handle (UI-16),
 *   and so is write access that the browser has yet to ask for (F30). The picker's options are recorded on
 *   `window.__PRAMAAN_E2E__.pickerOptions`.
 * - Read-only folder mode (WebKit, or Chromium with `showDirectoryPicker` deleted): a temporary copy of the folder on
 *   disk, given to the `webkitdirectory` input through Playwright's file chooser.
 *
 * Every test works on its own copy, so files can be added, replaced and removed (UI-02, UI-17, UI-18, UI-22).
 */
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { expect, type Page } from '@playwright/test';

export const TEST_DATA = path.resolve(import.meta.dirname, '../../../test-data');

export type Mode = 'live' | 'read-only' | 'unsupported';

/** Live folder mode: what the user answers when the browser asks for write access (F30), or false for no prompt. */
export type AskWrite = false | 'grant' | 'refuse';

/** What choosing the folder does with the load pop-up (decision F22): close it with Not now, or leave it up. */
export type Offer = 'dismiss' | 'keep';

/** Every top-level file of test-data/, plus the Archive subfolder's spreadsheet (IN-25, UI-21). */
export function topLevelFiles(): string[] {
  return readdirSync(TEST_DATA).filter((name) => statSync(path.join(TEST_DATA, name)).isFile());
}

const SUBFOLDER_FILES = ['Archive/Old Comparison.xlsx'];

/** Every file under the setups/ and expected/ subfolders, for UI-21 (the browser passes them all). */
function deepSubfolderFiles(): string[] {
  return ['setups', 'expected'].flatMap((dir) => readdirSync(path.join(TEST_DATA, dir)).map((name) => `${dir}/${name}`));
}

/**
 * Installs the init script for a folder mode. Must run before the page loads. Live folder mode only: `denyWrite`
 * refuses write access; with `askWrite` write access is `prompt` until `requestPermission`, where the user grants it
 * (`grant`) or refuses it (`refuse`, after which it stays `prompt`, as in Chrome). Requests are counted on
 * `window.__PRAMAAN_E2E__.writeRequests`.
 */
export async function installFolderMode(
  page: Page,
  mode: Mode,
  options: { denyWrite?: boolean; askWrite?: AskWrite } = {},
): Promise<void> {
  await page.addInitScript(
    ({ mode, denyWrite, askWrite }) => {
      const w = window as unknown as Record<string, unknown>;
      w.__PRAMAAN_E2E__ = {};
      if (mode !== 'live') {
        delete w.showDirectoryPicker;
        delete (Window.prototype as unknown as Record<string, unknown>).showDirectoryPicker;
      }
      if (mode === 'unsupported') delete (HTMLInputElement.prototype as unknown as Record<string, unknown>).webkitdirectory;
      if (mode === 'live') {
        const notAllowed = () => new DOMException('Write access was denied.', 'NotAllowedError');
        const deny = (dir: FileSystemDirectoryHandle) => ({
          kind: 'directory',
          name: dir.name,
          values: () => dir.values(),
          getFileHandle: async (name: string, options?: { create?: boolean }) => {
            if (options?.create) throw notAllowed();
            const file = await dir.getFileHandle(name);
            return { kind: 'file', name: file.name, getFile: () => file.getFile(), createWritable: async () => Promise.reject(notAllowed()) };
          },
          queryPermission: async ({ mode }: { mode: string }) => (mode === 'readwrite' ? 'denied' : 'granted'),
          requestPermission: async ({ mode }: { mode: string }) => (mode === 'readwrite' ? 'denied' : 'granted'),
        });
        const e2e = w.__PRAMAAN_E2E__ as Record<string, unknown>;
        const ask = (dir: FileSystemDirectoryHandle) => {
          let granted = false;
          e2e.writeRequests = 0;
          return {
            kind: 'directory',
            name: dir.name,
            values: () => dir.values(),
            getFileHandle: async (name: string, options?: { create?: boolean }) => {
              if (options?.create && !granted) throw notAllowed();
              return dir.getFileHandle(name, options);
            },
            queryPermission: async ({ mode }: { mode: string }) => (mode === 'readwrite' && !granted ? 'prompt' : 'granted'),
            requestPermission: async ({ mode }: { mode: string }) => {
              if (mode === 'readwrite') {
                e2e.writeRequests = (e2e.writeRequests as number) + 1;
                if (askWrite === 'refuse') return 'denied';
                granted = true;
              }
              return 'granted';
            },
          };
        };
        w.showDirectoryPicker = async (options?: unknown) => {
          e2e.pickerOptions = options ?? null;
          const root = await navigator.storage.getDirectory();
          const dir = await root.getDirectoryHandle('test-data', { create: true });
          return denyWrite ? deny(dir) : askWrite ? ask(dir) : dir;
        };
      }
      // UI-23: reading a chosen file fails as Safari's does when the file changed on disk after it was chosen.
      const arrayBuffer = Blob.prototype.arrayBuffer;
      Blob.prototype.arrayBuffer = function (this: Blob) {
        const failing = (window as unknown as { __PRAMAAN_FAIL_READ__?: string }).__PRAMAAN_FAIL_READ__;
        if (failing && this instanceof File && this.name === failing) {
          return Promise.reject(new DOMException('The file could not be read.', 'NotReadableError'));
        }
        return arrayBuffer.call(this);
      };
    },
    { mode, denyWrite: options.denyWrite ?? false, askWrite: options.askWrite ?? false },
  );
}

/** The chosen folder's contents for one test, as a map from relative path to bytes. */
export class TestFolder {
  readonly page: Page;
  readonly mode: Mode;
  private readonly files = new Map<string, Buffer>();
  private dir: string | null = null;

  constructor(page: Page, mode: Mode) {
    this.page = page;
    this.mode = mode;
  }

  /**
   * Fills the folder: by default every top-level test-data file plus Archive/Old Comparison.xlsx. `except` leaves
   * files out; `deepSubfolders` also adds setups/ and expected/ (UI-21).
   */
  async fill(options: { only?: string[]; except?: string[]; deepSubfolders?: boolean } = {}): Promise<void> {
    const names = options.only ?? [...topLevelFiles(), ...SUBFOLDER_FILES, ...(options.deepSubfolders ? deepSubfolderFiles() : [])];
    for (const name of names) {
      if (options.except?.includes(name)) continue;
      this.files.set(name, readFileSync(path.join(TEST_DATA, name)));
    }
    await this.sync([...this.files.keys()], []);
  }

  /** Adds a file, or replaces it, with the bytes of a test-data file (`source`, default the same name). */
  async put(name: string, source = name): Promise<void> {
    this.files.set(name, readFileSync(path.join(TEST_DATA, source)));
    await this.sync([name], []);
  }

  async putBytes(name: string, bytes: Buffer): Promise<void> {
    this.files.set(name, bytes);
    await this.sync([name], []);
  }

  async remove(name: string): Promise<void> {
    this.files.delete(name);
    await this.sync([], [name]);
  }

  /** The top-level file names as they are in the folder now (live folder mode reads them from OPFS). */
  async names(): Promise<string[]> {
    if (this.mode !== 'live') return [...this.files.keys()].filter((name) => !name.includes('/'));
    return this.page.evaluate(async () => {
      const root = await navigator.storage.getDirectory();
      const dir = await root.getDirectoryHandle('test-data', { create: true });
      const names: string[] = [];
      for await (const entry of dir.values()) if (entry.kind === 'file') names.push(entry.name);
      return names;
    });
  }

  /** A file's current bytes in the folder (read-only folder mode: the temporary copy on disk the browser was given). */
  async read(name: string): Promise<Buffer> {
    if (this.mode !== 'live') return this.dir ? readFileSync(path.join(this.dir, name)) : this.files.get(name)!;
    const base64 = await this.page.evaluate(async (fileName) => {
      const root = await navigator.storage.getDirectory();
      const dir = await root.getDirectoryHandle('test-data');
      const bytes = new Uint8Array(await (await (await dir.getFileHandle(fileName)).getFile()).arrayBuffer());
      let binary = '';
      for (const byte of bytes) binary += String.fromCharCode(byte);
      return btoa(binary);
    }, name);
    return Buffer.from(base64, 'base64');
  }

  private async sync(written: string[], removed: string[]): Promise<void> {
    if (this.mode === 'live') {
      for (const name of written) {
        await this.page.evaluate(
          async ({ name, base64 }) => {
            const parts = name.split('/');
            const root = await navigator.storage.getDirectory();
            let dir = await root.getDirectoryHandle('test-data', { create: true });
            for (const part of parts.slice(0, -1)) dir = await dir.getDirectoryHandle(part, { create: true });
            const binary = atob(base64);
            const bytes = new Uint8Array(binary.length);
            for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
            const writable = await (await dir.getFileHandle(parts.at(-1)!, { create: true })).createWritable();
            await writable.write(bytes);
            await writable.close();
          },
          { name, base64: this.files.get(name)!.toString('base64') },
        );
      }
      for (const name of removed) {
        await this.page.evaluate(async (fileName) => {
          const root = await navigator.storage.getDirectory();
          const dir = await root.getDirectoryHandle('test-data', { create: true });
          await dir.removeEntry(fileName);
        }, name);
      }
      return;
    }
    // Read-only folder mode: a fresh temporary copy each time; the browser sees it when the folder is chosen again.
    if (this.dir) rmSync(path.dirname(this.dir), { recursive: true, force: true });
    this.dir = path.join(mkdtempSync(path.join(os.tmpdir(), 'pramaan-e2e-')), 'test-data');
    for (const [name, bytes] of this.files) {
      mkdirSync(path.dirname(path.join(this.dir, name)), { recursive: true });
      writeFileSync(path.join(this.dir, name), bytes);
    }
  }

  /** Clicks a button that opens the folder chooser; in read-only folder mode, gives the input the folder. */
  /**
   * After a scan: the load pop-up (decision F22) is up when the folder holds a saved setup not offered before. Most
   * tests don't use it, so it is closed with Not now unless `offer` is `keep`.
   */
  private async settleOffer(offer: Offer): Promise<void> {
    const panel = this.page.getByTestId('folder-panel');
    if (offer === 'keep' || (await panel.getAttribute('data-setup-offer')) !== 'true') return;
    await this.page.getByRole('dialog', { name: 'Load a saved setup?' }).getByRole('button', { name: 'Not now' }).click();
    await expect(panel).toHaveAttribute('data-setup-offer', 'false');
  }

  private async chooseWith(buttonName: string, offer: Offer): Promise<void> {
    const button = this.page.getByRole('button', { name: buttonName, exact: true });
    const panel = this.page.getByTestId('folder-panel');
    const scans = Number(await panel.getAttribute('data-scans'));
    if (this.mode === 'live') {
      await button.click();
    } else {
      const chooser = this.page.waitForEvent('filechooser');
      await button.click();
      await (await chooser).setFiles(this.dir!);
    }
    await expect(panel).toHaveAttribute('data-scans', String(scans + 1));
    await this.settleOffer(offer);
  }

  /**
   * Choose folder. In read-only folder mode, Playwright's WebKit occasionally stalls for 40 seconds or more while
   * giving a folder to the file chooser (about 1 in 100 uploads with parallel workers). When the first choice of a
   * test stalls, the page is loaded again and the folder chosen once more; nothing has happened in the app yet.
   */
  async choose(offer: Offer = 'dismiss'): Promise<void> {
    if (this.mode === 'live' || this.dir === null) return this.chooseWith('Choose folder', offer);
    const panel = this.page.getByTestId('folder-panel');
    if ((await panel.getAttribute('data-scans')) !== '0') return this.chooseWith('Choose folder', offer);
    const chooser = this.page.waitForEvent('filechooser');
    await this.page.getByRole('button', { name: 'Choose folder', exact: true }).click();
    const upload = (await chooser).setFiles(this.dir).then(() => 'done' as const);
    const stalled = new Promise<'stalled'>((resolve) => setTimeout(() => resolve('stalled'), 10_000));
    if ((await Promise.race([upload, stalled])) === 'done') {
      await expect(panel).toHaveAttribute('data-scans', '1');
      await this.settleOffer(offer);
      return;
    }
    upload.catch(() => undefined);
    console.warn('The folder upload stalled in the file chooser; loading the page again and choosing the folder once more.');
    await this.page.reload();
    await this.chooseWith('Choose folder', offer);
  }

  /** Rescan (live folder mode) or Choose folder again (read-only folder mode). */
  async refresh(offer: Offer = 'dismiss'): Promise<void> {
    await this.chooseWith(this.mode === 'live' ? 'Rescan' : 'Choose folder again', offer);
  }

  dispose(): void {
    if (this.dir) rmSync(path.dirname(this.dir), { recursive: true, force: true });
  }
}
