/** The folder access interface. It uses no DOM types, so it can be implemented and tested anywhere. */

/** `live`: live folder mode (`showDirectoryPicker`); `read-only`: read-only folder mode (`webkitdirectory`). */
export type FolderMode = 'live' | 'read-only';

/** A file at the top level of the chosen folder. Subfolders and their files are never listed (SPEC §3). */
export interface FolderEntry {
  name: string;
  size: number;
  /** Milliseconds since the epoch, as the browser reports it. */
  lastModified: number;
}

/** Where a write went: into the chosen folder, or to the browser's downloads (read-only mode, or access denied). */
export type WriteOutcome = 'folder' | 'download';

export interface Folder {
  readonly mode: FolderMode;
  /** The folder's name, for the folder panel. */
  readonly name: string;
  /**
   * The files at the top level of the folder. In live folder mode this reads the folder's current contents; in
   * read-only folder mode it is the copy the browser gave when the folder was chosen.
   */
  list(): Promise<FolderEntry[]>;
  /**
   * The current bytes of a top-level file, found by name after Unicode NFC normalisation. Throws a
   * FolderReadError when the file is missing, or (read-only folder mode) has changed since the folder was chosen.
   */
  read(name: string): Promise<Uint8Array>;
  /** True when a top-level file with this name (after NFC normalisation) exists. */
  exists(name: string): Promise<boolean>;
  /**
   * True when files can be saved into the folder: live folder mode with write access granted. In live folder mode the
   * browser may ask the user for write access here (F30), so call it straight from the click that saves.
   */
  checkWritePermission(): Promise<boolean>;
  /**
   * Saves a file: into the folder when write access is granted, otherwise as a browser download with the same name.
   * The app writes only the export workbook and `<name>.pramaan.json` setup files; source files are never modified.
   */
  write(name: string, data: Uint8Array, mimeType: string): Promise<WriteOutcome>;
}

/** The message that stops the run when read-only folder mode can't read a file (SPEC §3). */
export const FILE_CHANGED_MESSAGE = 'A file has changed since you chose the folder. Choose the folder again.';

/** Shown when neither folder mode is available (SPEC §3). */
export const UNSUPPORTED_BROWSER_MESSAGE = 'Pramaan needs a current version of Chrome, Edge or Safari.';

export class FolderReadError extends Error {
  readonly fileName: string;
  /** `missing`: the file is not in the folder; `changed`: read-only folder mode can no longer read its copy. */
  readonly reason: 'missing' | 'changed';

  constructor(fileName: string, reason: 'missing' | 'changed', message?: string) {
    super(message ?? (reason === 'changed' ? FILE_CHANGED_MESSAGE : `${fileName} is not in the folder.`));
    this.name = 'FolderReadError';
    this.fileName = fileName;
    this.reason = reason;
  }
}
