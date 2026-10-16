import { describe, expect, it } from 'vitest';
import { expectedFileSchema } from '../../scripts/test-data/expected-schema';
import { setupFileSchema } from '../../scripts/test-data/setup-schema';

const validSetup = {
  format: 'pramaan-setup',
  formatVersion: 1,
  comparison: { file: 'Comparison.xlsx', sheet: 'KY-01', aggregation: 'None', duplicateHandling: 'Exclude' },
  reference: { file: 'Reference.xlsx', sheet: 'KY-01', aggregation: 'None', duplicateHandling: 'Exclude' },
  keyPairs: [{ comparison: 'Trade ID', reference: 'Trade ID' }],
  comparePairs: [{ comparison: 'Notional', reference: 'Notional', function: null }],
  threshold: 0,
  ignoreSign: false,
};

const sideCounts = (n: number, c: number) => ({ sourceRows: n, comparedRows: c, duplicateKeys: 0, duplicateRows: 0 });

const fullRun = {
  run: 'KY-01',
  scope: 'full',
  prepared: {
    comparison: {
      sourceRows: 2,
      skippedEmptyRows: [],
      rows: [
        {
          row: 2,
          keyParts: ['00024'],
          displayedKey: '24',
          status: 'Found',
          values: { Notional: { type: 'number', number: 100, display: '100' } },
        },
        {
          row: 3,
          keyParts: ['00025'],
          displayedKey: '25',
          status: 'Only in Comparison',
          values: { Notional: { type: 'blank' } },
        },
      ],
    },
    reference: {
      sourceRows: 1,
      skippedEmptyRows: [],
      rows: [
        {
          row: 2,
          keyParts: ['00024'],
          displayedKey: '00024',
          status: 'Found',
          values: { Notional: { type: 'number', number: 100, display: '100' } },
        },
      ],
    },
  },
  dataIssues: [
    {
      side: 'Comparison',
      rows: [3],
      column: 'Notional',
      value: { type: 'text', text: '1,5' },
      type: 'Possible decimal comma',
    },
  ],
  duplicates: [],
  grid: [
    {
      key: '24',
      keyStatus: 'Found',
      duplicateNote: '',
      allMatch: true,
      columns: [
        {
          column: 'Notional',
          reference: { type: 'number', number: 100, display: '100' },
          comparison: { type: 'number', number: 100, display: '100' },
          match: true,
        },
      ],
      sourceRows: { comparison: [2], reference: [2] },
    },
  ],
  exceptions: [],
  summary: {
    comparison: sideCounts(2, 2),
    reference: sideCounts(1, 1),
    found: 1,
    onlyInComparison: 1,
    onlyInReference: 0,
    duplicateExcludedKeys: 0,
    duplicateNotUsedRows: 0,
    mismatchesByColumn: { Notional: 0 },
    allMatchFalse: 0,
    dataIssuesByType: { 'Possible decimal comma': 1 },
  },
};

describe('setupFileSchema', () => {
  it('parses a valid setup', () => {
    expect(setupFileSchema.safeParse(validSetup).success).toBe(true);
  });
  it('accepts a negative threshold and null pair headers', () => {
    const s = { ...validSetup, threshold: -1, keyPairs: [{ comparison: null, reference: null }] };
    expect(setupFileSchema.safeParse(s).success).toBe(true);
  });
  it('rejects formatVersion 3', () => {
    expect(setupFileSchema.safeParse({ ...validSetup, formatVersion: 3 }).success).toBe(false);
  });
  it('parses a version 2 setup, which has filters on each side', () => {
    const filters = [{ column: 'Desk', condition: 'In list', values: ['FX', 'Rates'] }, { column: null, condition: 'Is null', values: [] }];
    const v2 = {
      ...validSetup,
      formatVersion: 2,
      comparison: { ...validSetup.comparison, filters },
      reference: { ...validSetup.reference, filters: [] },
    };
    expect(setupFileSchema.safeParse(v2).success).toBe(true);
  });
  it('rejects a version 2 setup with no filters on a side, and a version 1 setup with filters', () => {
    expect(setupFileSchema.safeParse({ ...validSetup, formatVersion: 2 }).success).toBe(false);
    const v1WithFilters = { ...validSetup, comparison: { ...validSetup.comparison, filters: [] } };
    expect(setupFileSchema.safeParse(v1WithFilters).success).toBe(false);
  });
  it('rejects an unknown filter condition and an extra key in a filter', () => {
    const side = (filter: object) => ({ ...validSetup.comparison, filters: [filter] });
    const v2 = (filter: object) => ({ ...validSetup, formatVersion: 2, comparison: side(filter), reference: { ...validSetup.reference, filters: [] } });
    expect(setupFileSchema.safeParse(v2({ column: 'Desk', condition: 'Starts with', values: [] })).success).toBe(false);
    expect(setupFileSchema.safeParse(v2({ column: 'Desk', condition: 'Is null', values: [], extra: 1 })).success).toBe(false);
  });
  it('rejects an extra key', () => {
    expect(setupFileSchema.safeParse({ ...validSetup, extra: 1 }).success).toBe(false);
  });
  it('rejects an extra key inside a side', () => {
    const s = { ...validSetup, comparison: { ...validSetup.comparison, extra: 1 } };
    expect(setupFileSchema.safeParse(s).success).toBe(false);
  });
});

describe('expectedFileSchema', () => {
  it('parses a full RunExpectation example', () => {
    const r = expectedFileSchema.safeParse({ id: 'KY-01', kind: 'engine', runs: [fullRun] });
    expect(r.success, JSON.stringify(r.error?.issues)).toBe(true);
  });
  it("rejects kind 'engine' with zero runs", () => {
    expect(expectedFileSchema.safeParse({ id: 'KY-01', kind: 'engine', runs: [] }).success).toBe(false);
  });
  it("rejects kind 'ui' with neither an assertion nor a reference", () => {
    expect(expectedFileSchema.safeParse({ id: 'UI-01', kind: 'ui', runs: [] }).success).toBe(false);
  });
  it('accepts a sideLabels assertion (F26)', () => {
    expect(
      expectedFileSchema.safeParse({
        id: 'LB-01',
        kind: 'results-screen',
        runs: [],
        assertions: [{ type: 'sideLabels', run: 'LB-01', comparison: 'Large Comparison', reference: 'Large Reference' }],
      }).success,
    ).toBe(true);
  });
  it("accepts kind 'ui' with a reference or an assertion", () => {
    expect(expectedFileSchema.safeParse({ id: 'RS-08', kind: 'results-screen', runs: [], references: ['KY-01'] }).success).toBe(true);
    expect(
      expectedFileSchema.safeParse({
        id: 'UI-01',
        kind: 'ui',
        runs: [],
        assertions: [{ type: 'behaviour', description: 'x' }],
      }).success,
    ).toBe(true);
  });
  it('rejects a number Value without display', () => {
    const bad = structuredClone(fullRun);
    bad.prepared.reference.rows[0].values.Notional = { type: 'number', number: 1 } as never;
    expect(expectedFileSchema.safeParse({ id: 'KY-01', kind: 'engine', runs: [bad] }).success).toBe(false);
  });
  it('rejects an unknown status string', () => {
    const bad = structuredClone(fullRun);
    bad.prepared.reference.rows[0].status = 'Duplicate' as never;
    expect(expectedFileSchema.safeParse({ id: 'KY-01', kind: 'engine', runs: [bad] }).success).toBe(false);
  });
  it('accepts blocked, summary and sameResultsAs runs', () => {
    const runs = [
      { run: 'a', scope: 'blocked', validation: [{ problem: 'no-key-pair', table: 'Key Pairs', mustMention: ['key'] }] },
      { run: 'b', scope: 'summary', summary: fullRun.summary },
      { run: 'c', scope: 'sameResultsAs', sameResultsAs: 'a' },
    ];
    expect(expectedFileSchema.safeParse({ id: 'IN-02', kind: 'engine', runs }).success).toBe(true);
  });
});
