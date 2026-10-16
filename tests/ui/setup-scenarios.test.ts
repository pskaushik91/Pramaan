/**
 * The setup screen's state logic against the test-data folder (Phase 3): the live key check lines (SPEC §6.4), the
 * duplicate pop-up text (§6.5), Swap (§2), the aggregation function column (§4.5), saving and loading setups (§4.9)
 * and the Duplicate Review layout (§6.7), checked in Node. The e2e tests check the same scenarios in the browser.
 */
import { describe, expect, it } from 'vitest';
import { duplicateReview, startRun, displayText, readSheet } from '../../src/engine';
import { setupFileSchema, setupOfFile, type SetupFile } from '../../src/setup/setup-file';
import { aggregationLine, duplicatePopupText, exampleKeys, keyCheckLines, mergedCellsNote } from '../../src/ui/state/messages';
import { hasFilters, keyCheck } from '../../src/engine';
import { sideLabels, sideLabelsOf, type SideLabels } from '../../src/ui/state/labels';
import {
  movePair,
  removePair,
  addPair,
  restoreSetup,
  setAggregation,
  setDuplicateHandling,
  setPairFunction,
  setPairHeader,
  swap,
  toEngineSetup,
  toSetupFile,
  type SetupState,
} from '../../src/ui/state/setup';
import { expectedFiles } from '../engine/expect-run';
import { loadSetup, readTestFile } from '../engine/harness';
import { checkSides, testDataFolder, testHeadersOf } from './folder-model';

const folder = testDataFolder();
const load = (run: string): SetupState => {
  const restored = restoreSetup(loadSetup(run), folder, testHeadersOf);
  expect(restored.notRestored, `run ${run} restores fully`).toEqual([]);
  return restored.state;
};
const saved = (state: SetupState): SetupFile => {
  const result = toSetupFile(state);
  if (!result.ok) throw new Error(result.message);
  return setupFileSchema.parse(result.file);
};
/** The full side labels of the setup screen's choice (F26); the screen shows them shortened, equal for these runs. */
const labelsOf = (state: SetupState): SideLabels => sideLabelsOf(state, false)!;
const lines = (state: SetupState) => {
  const check = keyCheck(checkSides(state), toEngineSetup(state).keyPairs);
  return check ? keyCheckLines(check, labelsOf(state)).map((line) => line.text) : [];
};

const assertions = expectedFiles.flatMap((file) => (file.assertions ?? []).map((assertion) => ({ id: file.id, assertion })));

/**
 * True when a run's Setup has a row filter (F31). The setup state keeps no row filters until Task 6 of the row filters
 * plan, so the screen's key check and pop-up can't reflect them yet: those cases are skipped, and Task 6 turns them on.
 */
const filtered = (run: string) => hasFilters(setupOfFile(loadSetup(run)));

describe('live key check lines for every liveKeyCheck assertion (SPEC §6.4)', () => {
  const cases = assertions.flatMap(({ id, assertion }) => (assertion.type === 'liveKeyCheck' ? [{ id, run: assertion.run, want: assertion.lines }] : []));
  const check = ({ run, want }: (typeof cases)[number]) => {
    const got = lines(load(run));
    for (const line of want) expect(got).toContain(line);
  };
  it.each(cases.filter(({ run }) => !filtered(run)))('$id run $run', check);
  // Row filters (F31): Task 6 puts the filters into the setup state and turns these on.
  it.skip.each(cases.filter(({ run }) => filtered(run)))('$id run $run (row filters)', check);
});

describe('duplicate pop-up for every duplicatePopup assertion (SPEC §6.5)', () => {
  const cases = assertions.flatMap(({ id, assertion }) => (assertion.type === 'duplicatePopup' ? [{ id, run: assertion.run, text: assertion.text }] : []));
  const check = ({ run, text }: (typeof cases)[number]) => {
    const setup = loadSetup(run);
    const started = startRun(toEngineSetup(load(run)), {
      comparison: { name: setup.comparison.file, bytes: readTestFile(setup.comparison.file) },
      reference: { name: setup.reference.file, bytes: readTestFile(setup.reference.file) },
    });
    expect(started.ok).toBe(true);
    if (!started.ok) return;
    expect(started.duplicateCounts.total > 0 ? duplicatePopupText(started.duplicateCounts, sideLabels(setup)) : null).toBe(text);
  };
  it.each(cases.filter(({ run }) => !filtered(run)))('$id run $run', check);
  // Row filters (F31): Task 6 puts the filters into the setup state and turns these on.
  it.skip.each(cases.filter(({ run }) => filtered(run)))('$id run $run (row filters)', check);
});

describe('filter lines for every filterLines assertion (F31)', () => {
  const cases = assertions.flatMap(({ id, assertion }) => (assertion.type === 'filterLines' ? [{ id, run: assertion.run, side: assertion.side }] : []));
  // Task 6 turns these on: read the run's sheet for the side, build `filterCheck(sheet, setup.<side>.filters)` and word it
  // with `filterTotalLine(check, label)` (the assertion's `total`) and `filterEffectLines(check, filters)` (its `lines`).
  for (const { id, run, side } of cases) it.todo(`${id} run ${run}, ${side}`);
});

describe('setup transitions give the Setups the scenarios name', () => {
  it('UI-10: Swap gives UI-10-swapped, and Swap again gives UI-10', () => {
    const state = load('UI-10');
    expect(saved(swap(state))).toEqual(loadSetup('UI-10-swapped'));
    expect(saved(swap(swap(state)))).toEqual(loadSetup('UI-10'));
    // The aggregated file is on the Reference side after Swap, and its line still names it (F26).
    expect(lines(state)).toContain('Comparison.xlsx: 4 rows → 3 groups after aggregation');
    expect(lines(swap(state))).toContain('Comparison.xlsx: 4 rows → 3 groups after aggregation');
    expect(labelsOf(swap(state))).toEqual({ comparison: 'Reference.xlsx', reference: 'Comparison.xlsx' });
  });

  it('DU-09 and UI-12: [Aggregate this side] and the aggregation function column', () => {
    let state = load('UI-12');
    expect(state.comparePairs.map((pair) => pair.function)).toEqual([null, null]);
    state = setAggregation(state, 'comparison', 'Aggregate by key');
    expect(saved(state)).toEqual(loadSetup('DU-09-aggregated'));
    state = setAggregation(state, 'reference', 'Aggregate by key');
    state = setAggregation(state, 'comparison', 'None');
    expect(saved(state)).toEqual(loadSetup('UI-12-reference-aggregated'));
    state = setAggregation(state, 'reference', 'None');
    expect(saved(state)).toEqual(loadSetup('UI-12'));
    expect(saved(setAggregation(load('DU-09'), 'comparison', 'Aggregate by key'))).toEqual(loadSetup('DU-09-aggregated'));
  });

  it('UI-07: reordering and editing pairs gives the UI-07 Setup', () => {
    let state = load('Main');
    state = movePair(state, 'keyPairs', 1, 0);
    state = removePair(state, 'comparePairs', 0);
    state = addPair(state, 'comparePairs');
    state = setPairHeader(state, 'comparePairs', state.comparePairs.length - 1, 'comparison', 'Currency', testHeadersOf('Reference.xlsx', 'Main'));
    state = movePair(state, 'comparePairs', state.comparePairs.findIndex((pair) => pair.comparison === 'Rate'), 0);
    // UI-07's steps give Rate, Trade Date, Counterparty, Currency; its Setup also has Counterparty above Trade Date.
    state = movePair(state, 'comparePairs', state.comparePairs.findIndex((pair) => pair.comparison === 'Counterparty'), 1);
    expect(saved(state)).toEqual(loadSetup('UI-07'));
  });

  it('UI-14 and UI-24: the Setup built on screen saves as UI-14 and UI-24', () => {
    let state = load('Main');
    state = movePair(state, 'keyPairs', 1, 0);
    state = setDuplicateHandling(state, 'comparison', 'Last occurrence');
    state = setDuplicateHandling(state, 'reference', 'First occurrence');
    state = setAggregation(state, 'reference', 'Aggregate by key');
    const order = ['Rate', 'Notional', 'Counterparty', 'Trade Date'];
    for (const [to, header] of order.entries()) state = movePair(state, 'comparePairs', state.comparePairs.findIndex((pair) => pair.comparison === header), to);
    state = setPairFunction(state, 0, 'Avg');
    state = setPairFunction(state, 2, 'Count');
    state = setPairFunction(state, 3, 'Count');
    state = { ...state, threshold: '0.01', ignoreSign: true };
    expect(saved(state)).toEqual(loadSetup('UI-14'));
    expect(saved(state)).toEqual(loadSetup('UI-24'));
    expect(saved(restoreSetup(saved(state), folder, testHeadersOf).state)).toEqual(loadSetup('UI-14'));
  });

  it('UI-15: Load restores everything but the renamed header, and lists only it', () => {
    const restored = restoreSetup(loadSetup('UI-15 Renamed header'), folder, testHeadersOf);
    expect(restored.notRestored).toHaveLength(1);
    expect(restored.notRestored[0]).toContain('Notional Amount');
    const fixed = { ...restored.state, comparePairs: restored.state.comparePairs.map((pair, i) => (i === 0 ? { ...pair, reference: 'Notional Amt' } : pair)) };
    expect(saved(fixed)).toEqual(loadSetup('Main'));
  });

  it('UI-25: a Setup naming the file and sheets in NFD restores them in the folder\'s NFC spelling', () => {
    const restored = restoreSetup(loadSetup('UI-25 Société'), folder, testHeadersOf);
    expect(restored.notRestored).toEqual([]);
    expect(restored.state.comparison).toMatchObject({ file: 'Société.xlsx', sheet: 'Opérations' });
    expect(restored.state.reference).toMatchObject({ file: 'Société.xlsx', sheet: 'Référence' });
  });

  // Row filters (F31): Task 6 puts the filters into the setup state and turns this on.
  it.skip('RF-14: a version 2 Setup saves as loaded, Swap moves the row filters with their files, and Swap twice gives it back', () => {
    const file = loadSetup('RF-14');
    if (file.formatVersion !== 2) throw new Error('RF-14 is a version 2 Setup');
    const state = load('RF-14');
    expect(saved(state)).toEqual(file);
    const swapped = saved(swap(state));
    if (swapped.formatVersion !== 2) throw new Error('RF-14 swapped is a version 2 Setup');
    expect(swapped.comparison).toEqual(file.reference);
    expect(swapped.reference).toEqual(file.comparison);
    expect(saved(swap(swap(state)))).toEqual(file);
    // Swap, Save setup, Load, Swap (Review Focus 3): the filters stay with their files.
    expect(saved(swap(restoreSetup(swapped, folder, testHeadersOf).state))).toEqual(file);
  });

  it('UI-08: Load restores the unfilled header, the repeated header and the negative Threshold as saved', () => {
    expect(saved(load('UI-08'))).toEqual(loadSetup('UI-08'));
    expect(saved(load('UI-08-aggregation'))).toEqual(loadSetup('UI-08-aggregation'));
  });
});

describe('Duplicate Review (SPEC §6.7, DU-12)', () => {
  const state = load('DU-12');
  const review = duplicateReview({ ...toEngineSetup(state), ...checkSides(state), settings: { threshold: 0, ignoreSign: false } })!;
  const sameLine = (key: number) => review.columns.filter((_, c) => review.keys[key]!.same[c]).map((column) => column.label);

  it('lists the duplicate keys with their row counts', () => {
    expect(review.keys.map((key) => `${key.displayedKey} — Comparison: ${key.counts.comparison}, Reference: ${key.counts.reference}`)).toEqual([
      'T9201 — Comparison: 2, Reference: 2',
      'T9203 — Comparison: 2, Reference: 1',
    ]);
  });

  it('lays out the columns and stacks the rows of T9201', () => {
    expect(review.columns.map((column) => column.label)).toEqual(['Trade ID', 'Notional / Notional Amt', 'Quantity', 'Counterparty', 'Book', 'Trader', 'Region', 'Status']);
    expect(review.keys[0]!.rows.map((row) => `${row.side} row ${row.row}`)).toEqual(['Comparison row 2', 'Comparison row 3', 'Reference row 2', 'Reference row 3']);
    expect(sameLine(0)).toEqual(['Trade ID', 'Quantity', 'Counterparty', 'Book', 'Region']);
    const notional = review.keys[0]!.rows.map((row) => displayText(row.values[1]!));
    expect(notional).toEqual(['1,000,000.00', '1,250,000.00', '1,000,000.00', '1000000']);
  });

  it('puts every column of T9203 in the Same line', () => {
    expect(sameLine(1)).toEqual(review.columns.map((column) => column.label));
    expect(review.keys[1]!.rows.map((row) => `${row.side} row ${row.row}`)).toEqual(['Comparison row 5', 'Comparison row 6', 'Reference row 5']);
  });
});

describe('example key under the Key Pairs table (decision F19)', () => {
  const check = (state: SetupState) => keyCheck(checkSides(state), toEngineSetup(state).keyPairs)!;

  it("shows each side's first displayed key, and grows as a Key Pair is added", () => {
    const main = load('Main');
    expect(exampleKeys(check(main))).toEqual([
      { side: 'Comparison', row: 2, key: 'T1001|FX-LDN' },
      { side: 'Reference', row: 2, key: 'T1001|FX-LDN' },
    ]);
    const referenceHeaders = testHeadersOf('Reference.xlsx', 'Main')!;
    const three = setPairHeader(addPair(main, 'keyPairs'), 'keyPairs', 2, 'comparison', 'Counterparty', referenceHeaders);
    expect(exampleKeys(check(three)).map((example) => example.key)).toEqual(['T1001|FX-LDN|Barclays', 'T1001|FX-LDN|Barclays']);
  });
});

describe('group count in the Aggregation section (decision F20)', () => {
  const cases = assertions.flatMap(({ id, assertion }) =>
    assertion.type === 'liveKeyCheck' ? assertion.lines.filter((line) => line.includes('groups after aggregation')).map((line) => ({ id, run: assertion.run, line })) : [],
  );

  it.each(cases)('$id run $run: $line', ({ run, line }) => {
    const state = load(run);
    const labels = labelsOf(state);
    const side = line.startsWith(`${labels.comparison}: `) ? 'Comparison' : 'Reference';
    expect(aggregationLine(keyCheck(checkSides(state), toEngineSetup(state).keyPairs), side, labels)).toBe(line);
  });

  it('is empty for a side that is not aggregated', () => {
    const main = load('Main');
    const check = keyCheck(checkSides(main), toEngineSetup(main).keyPairs);
    expect(aggregationLine(check, 'Comparison', labelsOf(main))).toBeNull();
    expect(aggregationLine(null, 'Comparison', labelsOf(main))).toBeNull();
    // No labels yet (a side has no file or sheet chosen): no line, even for an aggregated side.
    const aggregated = load('DU-09-aggregated');
    const aggregatedCheck = keyCheck(checkSides(aggregated), toEngineSetup(aggregated).keyPairs);
    expect(aggregationLine(aggregatedCheck, 'Comparison', labelsOf(aggregated))).toBe('Comparison.xlsx: 7 rows → 4 groups after aggregation');
    expect(aggregationLine(aggregatedCheck, 'Comparison', null)).toBeNull();
  });
});

describe('merged-cells note under a selected sheet (decision F24)', () => {
  const note = (file: string, sheet: string) => {
    const read = readSheet(file, readTestFile(file)!, sheet);
    if (!read.ok) throw new Error(`${file} ${sheet} can't be read`);
    return mergedCellsNote(read.sheet);
  };

  it.each([
    ['IN-16', 'C2:C4'],
    ['IN-17', 'B2:B4'],
  ])('%s names its merged range %s', (sheet, range) => {
    expect(note('Comparison.xlsx', sheet)).toBe(
      `This sheet has 1 merged range (${range}). Before comparing, it is unmerged and every cell in it is filled with the merged value.`,
    );
  });

  it('says nothing for merges in row 1 only (IN-20 has its own message) or a sheet without merges', () => {
    expect(note('Comparison.xlsx', 'IN-20')).toBeNull();
    expect(note('Comparison.xlsx', 'Main')).toBeNull();
  });
});
