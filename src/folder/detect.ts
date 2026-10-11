/** Which folder mode the browser supports (SPEC §3), by feature detection, never by browser name. */
import type { FolderMode } from './folder';

export type FolderSupport = FolderMode | 'unsupported';

export function detectFolderSupport(): FolderSupport {
  if (typeof window !== 'undefined' && 'showDirectoryPicker' in window) return 'live';
  if (typeof document !== 'undefined' && 'webkitdirectory' in document.createElement('input')) return 'read-only';
  return 'unsupported';
}
