import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = resolve(fileURLToPath(new URL('../../', import.meta.url)));
const python = join(repoRoot, '.venv', 'bin', 'python');
const script = join(repoRoot, 'scripts', 'test-data', 'encrypt.py');

export const VENV_SETUP_COMMAND = 'python3 -m venv .venv && .venv/bin/pip install -r scripts/test-data/requirements.txt';

export class EncryptionToolError extends Error {}

function run(mode: 'encrypt' | 'decrypt', input: Uint8Array, password: string): Uint8Array {
  if (!existsSync(python)) {
    throw new EncryptionToolError(
      `${python} is missing. Password-protected test files need msoffcrypto-tool; set it up once with: ${VENV_SETUP_COMMAND}`,
    );
  }
  const result = spawnSync(python, [script, mode, password], { input, maxBuffer: 256 * 1024 * 1024 });
  if (result.error) throw new EncryptionToolError(`could not run ${python}: ${result.error.message}`);
  if (result.status !== 0) {
    throw new EncryptionToolError(`encrypt.py ${mode} failed (exit ${result.status}): ${result.stderr.toString('utf8').trim()}`);
  }
  return new Uint8Array(result.stdout);
}

/** Decrypts a password-protected workbook. Throws `EncryptionToolError` for a wrong password or an unprotected file. */
export function decryptXlsx(encrypted: Uint8Array, password: string): Uint8Array {
  return run('decrypt', encrypted, password);
}

const sameBytes = (a: Uint8Array, b: Uint8Array): boolean => a.length === b.length && Buffer.from(a).equals(Buffer.from(b));

/**
 * Encrypts `plain` with `password`. Encryption uses a random salt, so the output differs on every run;
 * when `existingPath` already holds a file that decrypts (with `password`) to exactly `plain`, that file's
 * bytes are returned unchanged (owner decision 2026-10-10: re-encrypt only when the decrypted content changed).
 */
export function encryptXlsx(plain: Uint8Array, password: string, existingPath: string | null): Uint8Array {
  if (existingPath !== null && existsSync(existingPath)) {
    const existing = new Uint8Array(readFileSync(existingPath));
    let decrypted: Uint8Array | null = null;
    try {
      decrypted = decryptXlsx(existing, password);
    } catch (e) {
      // A missing venv is a setup problem, not a stale file: fail instead of silently overwriting.
      if (!(e instanceof EncryptionToolError) || e.message.includes('is missing')) throw e;
    }
    if (decrypted !== null && sameBytes(decrypted, plain)) return existing;
  }
  return run('encrypt', plain, password);
}
