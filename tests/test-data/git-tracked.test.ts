import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

/**
 * Deliberate clutter files (IN-08 to IN-10, IN-25) are easily caught by global git excludes (`.DS_Store`, `~$*`, `._*`),
 * and a file that is generated but never committed silently disappears from a fresh checkout. Each file below must be
 * tracked by git. Names are compared after Unicode NFC normalisation (macOS may store `Société` decomposed).
 */
const MUST_BE_TRACKED = [
  // clutter, unreadable and subfolder files (SPEC section 12, Phase 0 deliverables)
  '.DS_Store',
  '~$Comparison.xlsx',
  '._Comparison.xlsx',
  'Corrupt.xlsx',
  'Protected.xlsx',
  'Archive/Old Comparison.xlsx',
  // files owned by single scenarios
  'Large Comparison.xlsx',
  'Large Reference.xlsx',
  'Société.xlsx',
  'UI-17 Comparison edited.csv',
  'Dates 1904.xlsx',
  'Dates 1904 DT-08.xlsx',
  'Errors.csv',
  // Setups at the test-data root (C16), listed by the app under Saved setups
  'Main.pramaan.json',
  'UI-15 Renamed header.pramaan.json',
  'UI-25 Société.pramaan.json',
];

const repoRoot = fileURLToPath(new URL('../../', import.meta.url));

function trackedTestData(): Set<string> {
  const out = execFileSync('git', ['-c', 'core.quotePath=false', 'ls-files', '-z', '--', 'test-data'], {
    cwd: repoRoot,
    encoding: 'utf8',
  });
  return new Set(
    out
      .split('\0')
      .filter((p) => p !== '')
      .map((p) => p.replace(/^test-data\//, '').normalize('NFC')),
  );
}

describe('git tracks the test-data files that are easy to lose', () => {
  const tracked = trackedTestData();

  it.each(MUST_BE_TRACKED)('tracks %s', (name) => {
    expect(tracked.has(name.normalize('NFC'))).toBe(true);
  });
});
