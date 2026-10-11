/**
 * The folder access layer (SPEC §3, §11): one small interface for listing, reading and writing files in the chosen
 * folder and checking write permission, with two implementations chosen by feature detection: live folder mode
 * (`showDirectoryPicker`) and read-only folder mode (`<input type="file" webkitdirectory>`, with writes saved as
 * browser downloads). Apart from the folder panel's labels and note, nothing outside this layer knows which mode is
 * active.
 */
import { detectFolderSupport, type FolderSupport } from './detect';
import type { Folder, FolderMode } from './folder';
import { chooseLiveFolder } from './live';
import { onReadOnlyFolderChosen, openReadOnlyFolderChooser } from './readonly';

export type { FolderMode, FolderEntry, Folder, WriteOutcome } from './folder';
export { FolderReadError, FILE_CHANGED_MESSAGE, UNSUPPORTED_BROWSER_MESSAGE } from './folder';
export { type EntryKind, classifyEntry, isSetupFileName, isTopLevel, SETUP_FILE_SUFFIX } from './classify';
export { type FolderSupport, detectFolderSupport } from './detect';

/** Shown in the folder panel in read-only folder mode (SPEC §3). */
export const READ_ONLY_NOTE =
  'Read-only folder access in this browser. Exports and setups go to your Downloads folder. To pick up changes to files, choose the folder again.';

/** The folder panel's labels for a mode: the refresh button is Rescan, or Choose folder again (SPEC §4.1). */
export function folderLabels(mode: FolderMode): { refresh: string; note: string | null } {
  return mode === 'live' ? { refresh: 'Rescan', note: null } : { refresh: 'Choose folder again', note: READ_ONLY_NOTE };
}

/**
 * Lets the user choose a folder. `onChosen` receives each folder chosen. In live folder mode `choose()` opens the
 * File System Access folder picker; in read-only folder mode it opens the browser's folder input.
 */
export interface FolderChooser {
  readonly support: FolderSupport;
  choose(): Promise<void>;
  /**
   * Rescan (live folder mode: the same folder is read again) or Choose folder again (read-only folder mode: the
   * browser's folder input opens again). The folder arrives through `onChosen` either way.
   */
  refresh(folder: Folder): Promise<void>;
}

export function createFolderChooser(onChosen: (folder: Folder) => void): FolderChooser {
  const support = detectFolderSupport();
  if (support === 'read-only') onReadOnlyFolderChosen(onChosen);
  return {
    support,
    async choose() {
      if (support === 'live') {
        const folder = await chooseLiveFolder();
        if (folder) onChosen(folder);
      } else if (support === 'read-only') {
        openReadOnlyFolderChooser();
      }
    },
    async refresh(folder) {
      if (folder.mode === 'live') onChosen(folder);
      else openReadOnlyFolderChooser();
    },
  };
}
