/**
 * The folder access layer (SPEC §3, §11): one small interface for listing, reading and writing files in the chosen
 * folder and checking write permission. Phase 3 adds its two implementations, chosen by feature detection:
 * live folder mode (`showDirectoryPicker`) and read-only folder mode (`<input type="file" webkitdirectory>`, with
 * writes saved as browser downloads). Apart from the folder panel's labels and note, nothing outside this layer
 * knows which mode is active.
 */
export type { FolderMode, FolderEntry, Folder, WriteOutcome } from './folder';
export { FolderReadError, FILE_CHANGED_MESSAGE, UNSUPPORTED_BROWSER_MESSAGE } from './folder';
export { type EntryKind, classifyEntry, isSetupFileName, SETUP_FILE_SUFFIX } from './classify';
