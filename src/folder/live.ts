/**
 * Live folder mode (SPEC §3): the File System Access API, in browsers that have `showDirectoryPicker` (Chrome,
 * Edge). The app reads the folder's current contents and saves the export and setup files into it.
 */
import { saveAsDownload } from './download';
import { FolderReadError, type Folder, type FolderEntry, type WriteOutcome } from './folder';

type PermissionMode = { mode: 'read' | 'readwrite' };

/** The parts of a directory handle the app uses. Permission methods are optional: some handles lack them. */
export interface DirectoryHandle {
  readonly name: string;
  values(): AsyncIterable<FileSystemHandle>;
  getFileHandle(name: string, options?: { create?: boolean }): Promise<FileSystemFileHandle>;
  queryPermission?(descriptor: PermissionMode): Promise<PermissionState>;
  requestPermission?(descriptor: PermissionMode): Promise<PermissionState>;
}

type WritableFileHandle = FileSystemFileHandle & {
  createWritable(): Promise<{ write(data: BufferSource): Promise<void>; close(): Promise<void> }>;
};

declare global {
  interface Window {
    showDirectoryPicker?: (options?: { mode?: 'read' | 'readwrite'; id?: string }) => Promise<DirectoryHandle>;
  }
}

const nfc = (name: string) => name.normalize('NFC');

class LiveFolder implements Folder {
  readonly mode = 'live' as const;
  readonly name: string;
  private readonly handle: DirectoryHandle;

  constructor(handle: DirectoryHandle) {
    this.handle = handle;
    this.name = handle.name;
  }

  private async fileHandles(): Promise<FileSystemFileHandle[]> {
    const files: FileSystemFileHandle[] = [];
    for await (const entry of this.handle.values()) {
      if (entry.kind === 'file') files.push(entry as FileSystemFileHandle);
    }
    return files;
  }

  async list(): Promise<FolderEntry[]> {
    const entries: FolderEntry[] = [];
    for (const handle of await this.fileHandles()) {
      try {
        const file = await handle.getFile();
        entries.push({ name: handle.name, size: file.size, lastModified: file.lastModified });
      } catch {
        // A file that disappears or can't be opened while the folder is scanned is left out.
      }
    }
    return entries;
  }

  private async find(name: string): Promise<FileSystemFileHandle | null> {
    return (await this.fileHandles()).find((handle) => nfc(handle.name) === nfc(name)) ?? null;
  }

  async read(name: string): Promise<Uint8Array> {
    const handle = await this.find(name);
    if (!handle) throw new FolderReadError(name, 'missing');
    try {
      return new Uint8Array(await (await handle.getFile()).arrayBuffer());
    } catch {
      throw new FolderReadError(name, 'missing', `${name} can't be read from the folder.`);
    }
  }

  async exists(name: string): Promise<boolean> {
    return (await this.find(name)) !== null;
  }

  async checkWritePermission(): Promise<boolean> {
    const descriptor: PermissionMode = { mode: 'readwrite' };
    if (!this.handle.queryPermission) return true;
    try {
      const state = await this.handle.queryPermission(descriptor);
      if (state === 'granted') return true;
      if (state === 'denied' || !this.handle.requestPermission) return false;
      return (await this.handle.requestPermission(descriptor)) === 'granted';
    } catch {
      return false;
    }
  }

  async write(name: string, data: Uint8Array, mimeType: string): Promise<WriteOutcome> {
    if (await this.checkWritePermission()) {
      try {
        const existing = await this.find(name);
        const handle = (await this.handle.getFileHandle(existing?.name ?? name, { create: true })) as WritableFileHandle;
        const writable = await handle.createWritable();
        await writable.write(data.slice().buffer);
        await writable.close();
        return 'folder';
      } catch {
        // Write access was refused after all (for example NotAllowedError): fall back to a download.
      }
    }
    saveAsDownload(name, data, mimeType);
    return 'download';
  }
}

export function liveFolder(handle: DirectoryHandle): Folder {
  return new LiveFolder(handle);
}

/** Opens the folder chooser and asks for read and write access. Null when the user cancels. */
export async function chooseLiveFolder(): Promise<Folder | null> {
  try {
    const handle = await window.showDirectoryPicker!({ mode: 'readwrite' });
    return liveFolder(handle);
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') return null;
    throw error;
  }
}
