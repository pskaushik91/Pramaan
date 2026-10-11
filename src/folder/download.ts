/**
 * Saving a file as a browser download (SPEC §3, §11): used in read-only folder mode, and in live folder mode when
 * write access is denied. An object URL on an `<a download>` link works in Safari as well as in Chrome and Edge.
 */
export function saveAsDownload(name: string, data: Uint8Array, mimeType: string): void {
  const url = URL.createObjectURL(new Blob([data.slice().buffer], { type: mimeType }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  link.remove();
  // Safari starts the download asynchronously; keep the URL alive for a while before releasing it.
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
