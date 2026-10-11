import { describe, expect, it } from 'vitest';
import { isTopLevel } from './classify';

describe('read-only folder mode: top-level files only (SPEC §3, UI-21, IN-25)', () => {
  it('takes <folder>/<name> as top-level and anything deeper as a subfolder file', () => {
    expect(isTopLevel('test-data/Comparison.xlsx')).toBe(true);
    expect(isTopLevel('test-data/Archive/Old Comparison.xlsx')).toBe(false);
    expect(isTopLevel('test-data/setups/Main.pramaan.json')).toBe(false);
  });

  it('takes a file without a relative path as top-level', () => {
    expect(isTopLevel('')).toBe(true);
  });
});
