/**
 * Read-only folder mode (SPEC §3): `<input type="file" webkitdirectory>`, in browsers without `showDirectoryPicker`
 * (Safari). The browser gives read-only copies of the folder's files; the app uses the top-level files only and saves
 * the export and setup files as browser downloads.
 */
import { isTopLevel } from './classify';
import { saveAsDownload } from './download';
import { FolderReadError, type Folder, type FolderEntry, type WriteOutcome } from './folder';

const nfc = (name: string) => name.normalize('NFC');

class ReadOnlyFolder implements Folder {
  readonly mode = 'read-only' as const;
  readonly name: string;
  private readonly files: File[];

  constructor(name: string, files: File[]) {
    this.name = name;
    this.files = files;
  }

  async list(): Promise<FolderEntry[]> {
    return this.files.map((file) => ({ name: file.name, size: file.size, lastModified: file.lastModified }));
  }

  async read(name: string): Promise<Uint8Array> {
    const file = this.files.find((candidate) => nfc(candidate.name) === nfc(name));
    if (!file) throw new FolderReadError(name, 'missing');
    try {
      return new Uint8Array(await file.arrayBuffer());
    } catch {
      // The browser can no longer read its copy, typically because the file changed on disk (NotReadableError).
      throw new FolderReadError(name, 'changed');
    }
  }

  async exists(name: string): Promise<boolean> {
    return this.files.some((file) => nfc(file.name) === nfc(name));
  }

  async checkWritePermission(): Promise<boolean> {
    return false;
  }

  async write(name: string, data: Uint8Array, mimeType: string): Promise<WriteOutcome> {
    saveAsDownload(name, data, mimeType);
    return 'download';
  }
}

/** The folder the browser gave through the input: its top-level files only. */
export function readOnlyFolder(files: readonly File[]): Folder {
  const name = files.map((file) => file.webkitRelativePath.split('/')[0] ?? '').find((first) => first !== '') ?? 'Folder';
  return new ReadOnlyFolder(name, files.filter((file) => isTopLevel(file.webkitRelativePath)));
}

let input: HTMLInputElement | null = null;
let listener: ((folder: Folder) => void) | null = null;

/**
 * The hidden folder input. It is created once; every time the user chooses a folder through it, the registered
 * listener receives the folder.
 */
function folderInput(): HTMLInputElement {
  if (input) return input;
  input = document.createElement('input');
  input.type = 'file';
  input.setAttribute('webkitdirectory', '');
  input.multiple = true;
  input.style.display = 'none';
  input.dataset.testid = 'folder-input';
  input.addEventListener('change', () => {
    const files = Array.from(input!.files ?? []);
    input!.value = ''; // so choosing the same folder again fires another change
    if (files.length > 0) listener?.(readOnlyFolder(files));
  });
  document.body.appendChild(input);
  return input;
}

/** Registers the function that receives each folder chosen in read-only folder mode. */
export function onReadOnlyFolderChosen(callback: (folder: Folder) => void): void {
  listener = callback;
  folderInput();
}

/** Opens the browser's folder chooser. The folder arrives through `onReadOnlyFolderChosen`. */
export function openReadOnlyFolderChooser(): void {
  folderInput().click();
}
