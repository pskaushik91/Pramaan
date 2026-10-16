import { describe, expect, it } from 'vitest';
import type { Setup } from '../engine';
import { parseSetupFile, serialiseSetupFile, setupFileOf, setupOfFile, type SetupFile } from './setup-file';

const v1: SetupFile = {
  format: 'pramaan-setup',
  formatVersion: 1,
  comparison: { file: 'Comparison.xlsx', sheet: 'Main', aggregation: 'None', duplicateHandling: 'Exclude' },
  reference: { file: 'Reference.xlsx', sheet: 'Main', aggregation: 'Aggregate by key', duplicateHandling: 'Last occurrence' },
  keyPairs: [{ comparison: 'Trade ID', reference: 'Trade ID' }],
  comparePairs: [{ comparison: 'Notional', reference: 'Notional', function: 'Sum' }],
  threshold: 0.5,
  ignoreSign: true,
};

const v2: SetupFile = {
  ...v1,
  formatVersion: 2,
  comparison: {
    ...v1.comparison,
    filters: [
      { column: 'Desk', condition: 'In list', values: ['FX', 'Rates'] },
      { column: null, condition: 'Is null', values: [] },
    ],
  },
  reference: { ...v1.reference, filters: [] },
};

const text = (file: unknown) => JSON.stringify(file);

describe('setup file format versions', () => {
  it('reads a version 1 file as a Setup with no filters', () => {
    const parsed = parseSetupFile(text(v1));
    expect(parsed).toEqual({ ok: true, setup: v1 });
    if (!parsed.ok) return;
    const setup = setupOfFile(parsed.setup);
    expect(setup.comparison).toEqual({ ...v1.comparison, filters: [] });
    expect(setup.reference).toEqual({ ...v1.reference, filters: [] });
    expect(setup).not.toHaveProperty('format');
    expect(setup).not.toHaveProperty('formatVersion');
    expect(setup.threshold).toBe(0.5);
  });

  it('reads a version 2 file and round-trips it through a Setup', () => {
    const parsed = parseSetupFile(text(v2));
    expect(parsed).toEqual({ ok: true, setup: v2 });
    if (!parsed.ok) return;
    const setup = setupOfFile(parsed.setup);
    expect(setup.comparison.filters).toEqual(v2.formatVersion === 2 ? v2.comparison.filters : []);
    expect(setupFileOf(setup)).toEqual(v2);
  });

  it('writes version 1, without a filters key, for a Setup with no filters', () => {
    const file = setupFileOf(setupOfFile(v1));
    expect(file).toEqual(v1);
    expect(file.formatVersion).toBe(1);
    expect(file.comparison).not.toHaveProperty('filters');
    expect(file.reference).not.toHaveProperty('filters');
    expect(serialiseSetupFile(file)).toBe(serialiseSetupFile(v1));
  });

  it('writes version 2 with filters on both sides when only one side has filters', () => {
    const base = setupOfFile(v1);
    const setup: Setup = { ...base, reference: { ...base.reference, filters: [{ column: 'Desk', condition: 'Equal to', values: ['FX'] }] } };
    const file = setupFileOf(setup);
    expect(file.formatVersion).toBe(2);
    expect(file).toMatchObject({ comparison: { filters: [] }, reference: { filters: [{ column: 'Desk', condition: 'Equal to', values: ['FX'] }] } });
  });

  it('keeps the key order of a version 1 file as before', () => {
    expect(Object.keys(setupFileOf(setupOfFile(v1)))).toEqual(Object.keys(v1));
    expect(Object.keys(setupFileOf(setupOfFile(v1)).comparison)).toEqual(Object.keys(v1.comparison));
  });

  it('does not read a version above 2', () => {
    expect(parseSetupFile(text({ ...v1, formatVersion: 3 }))).toEqual({
      ok: false,
      message: "This setup file has format version 3, which this version of Pramaan can't read.",
    });
  });

  it('calls a version 2 side without filters damaged', () => {
    const damaged = { ...v2, comparison: v1.comparison };
    expect(parseSetupFile(text(damaged))).toEqual({ ok: false, message: "This setup file is damaged and can't be loaded." });
  });

  it('calls a version 1 side with filters damaged, and an unknown condition damaged', () => {
    expect(parseSetupFile(text({ ...v1, comparison: { ...v1.comparison, filters: [] } })).ok).toBe(false);
    const bad = { ...v2, comparison: { ...v2.comparison, filters: [{ column: 'Desk', condition: 'Starts with', values: [] }] } };
    expect(parseSetupFile(text(bad)).ok).toBe(false);
  });
});
