/**
 * The setup file format (SPEC §4.9), format versions 1 and 2. It holds names and settings only, never data from the
 * input files. Phase 0 defined version 1 for the test data. Version 2 (F31) adds the row filters of each side. A
 * Setup with no row filters is written as version 1, exactly as before, so older copies of the app can still read it.
 * A version 2 file with the removed conditions `In list` or `Not in list` loads with `Equal to` or `Not equal to`
 * (owner ruling F31e).
 * Save setup writes `Pramaan.pramaan.json`; a folder's saved setups are found by content, whatever their names
 * (decision F22).
 */
import { z } from 'zod';
import { FILTER_CONDITIONS, cleanText, hasFilters, type FilterCondition, type RowFilter, type Setup } from '../engine';

export const SETUP_FORMAT = 'pramaan-setup';
export const SETUP_FORMAT_VERSIONS = [1, 2] as const;

/** The name Save setup gives a new setup file (decision F22: one setup per folder). */
export const SAVED_SETUP_FILE_NAME = 'Pramaan.pramaan.json';

/** Larger `.json` files are not read when the folder is scanned: no setup file comes close to this size. */
export const SETUP_FILE_MAX_BYTES = 1_000_000;

const sideSetup = {
  file: z.string(),
  sheet: z.string(),
  aggregation: z.enum(['None', 'Aggregate by key']),
  duplicateHandling: z.enum(['Exclude', 'First occurrence', 'Last occurrence']),
};

/**
 * The two list conditions that were removed (owner ruling F31e), and the conditions that now do the same: a setup
 * file saved with one of them still loads.
 */
const REMOVED_CONDITIONS = { 'In list': 'Equal to', 'Not in list': 'Not equal to' } as const satisfies Record<string, FilterCondition>;
type RemovedCondition = keyof typeof REMOVED_CONDITIONS;

/**
 * A row filter as stored. One with a removed list condition is read as `Equal to` or `Not equal to`, with its values
 * joined by `; ` into the one value those take (F31d), so none is lost.
 */
const rowFilter = z
  .strictObject({
    column: z.string().nullable(),
    condition: z.enum([...FILTER_CONDITIONS, ...(Object.keys(REMOVED_CONDITIONS) as RemovedCondition[])]),
    values: z.array(z.string()),
  })
  .transform(({ column, condition, values }): RowFilter => {
    if (!(condition in REMOVED_CONDITIONS)) return { column, condition: condition as FilterCondition, values };
    const joined = values.map(cleanText).filter((value) => value !== '').join('; ');
    return { column, condition: REMOVED_CONDITIONS[condition as RemovedCondition], values: joined === '' ? [] : [joined] };
  });

const headerOrNull = z.string().nullable();

/** Everything outside the two sides, the same in both versions. */
const body = {
  format: z.literal(SETUP_FORMAT),
  keyPairs: z.array(z.strictObject({ comparison: headerOrNull, reference: headerOrNull })),
  comparePairs: z.array(
    z.strictObject({
      comparison: headerOrNull,
      reference: headerOrNull,
      function: z.enum(['Sum', 'Count', 'Min', 'Max', 'Avg']).nullable(),
    }),
  ),
  threshold: z.number(), // may be negative in a validation scenario
  ignoreSign: z.boolean(),
};

const setupFileV1 = z.strictObject({
  format: body.format,
  formatVersion: z.literal(1),
  comparison: z.strictObject(sideSetup),
  reference: z.strictObject(sideSetup),
  keyPairs: body.keyPairs,
  comparePairs: body.comparePairs,
  threshold: body.threshold,
  ignoreSign: body.ignoreSign,
});

const setupFileV2 = z.strictObject({
  format: body.format,
  formatVersion: z.literal(2),
  comparison: z.strictObject({ ...sideSetup, filters: z.array(rowFilter) }),
  reference: z.strictObject({ ...sideSetup, filters: z.array(rowFilter) }),
  keyPairs: body.keyPairs,
  comparePairs: body.comparePairs,
  threshold: body.threshold,
  ignoreSign: body.ignoreSign,
});

export const setupFileSchema = z.discriminatedUnion('formatVersion', [setupFileV1, setupFileV2]);

export type SetupFile = z.infer<typeof setupFileSchema>;
/** A version 1 file (no row filters): what the Phase 0 test data holds. */
export type SetupFileV1 = z.infer<typeof setupFileV1>;

/** The engine's Setup for a setup file: a version 1 file has no row filters. */
export function setupOfFile(file: SetupFile): Setup {
  const side = (s: SetupFile['comparison']) => ({ ...s, filters: 'filters' in s ? s.filters : [] });
  const { keyPairs, comparePairs, threshold, ignoreSign } = file;
  return { comparison: side(file.comparison), reference: side(file.reference), keyPairs, comparePairs, threshold, ignoreSign };
}

/** The setup file for a Setup: version 1 (no `filters`) when neither side has a row filter, else version 2. */
export function setupFileOf(setup: Setup): SetupFile {
  const { comparison, reference, keyPairs, comparePairs, threshold, ignoreSign } = setup;
  const plain = ({ file, sheet, aggregation, duplicateHandling }: Setup['comparison']) => ({ file, sheet, aggregation, duplicateHandling });
  if (!hasFilters(setup)) {
    return { format: SETUP_FORMAT, formatVersion: 1, comparison: plain(comparison), reference: plain(reference), keyPairs, comparePairs, threshold, ignoreSign };
  }
  const withFilters = (side: Setup['comparison']) => ({ ...plain(side), filters: side.filters.map(({ column, condition, values }) => ({ column, condition, values })) });
  return {
    format: SETUP_FORMAT,
    formatVersion: 2,
    comparison: withFilters(comparison),
    reference: withFilters(reference),
    keyPairs,
    comparePairs,
    threshold,
    ignoreSign,
  };
}

export type SetupFileParse = { ok: true; setup: SetupFile } | { ok: false; message: string };

/** Reads the text of a setup file: checks it is JSON, a Pramaan setup, a supported format version and well formed. */
export function parseSetupFile(text: string): SetupFileParse {
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return { ok: false, message: 'This file is not a Pramaan setup file.' };
  }
  const header = z.object({ format: z.literal(SETUP_FORMAT), formatVersion: z.number() }).safeParse(json);
  if (!header.success) return { ok: false, message: 'This file is not a Pramaan setup file.' };
  if (!(SETUP_FORMAT_VERSIONS as readonly number[]).includes(header.data.formatVersion)) {
    return {
      ok: false,
      message: `This setup file has format version ${header.data.formatVersion}, which this version of Pramaan can't read.`,
    };
  }
  const parsed = setupFileSchema.safeParse(json);
  return parsed.success ? { ok: true, setup: parsed.data } : { ok: false, message: 'This setup file is damaged and can\'t be loaded.' };
}

/**
 * True when a file's text says it is a Pramaan setup (`"format": "pramaan-setup"`), even one this version can't
 * load. The folder scan lists such files as saved setups, whatever their names; loading one checks it in full.
 */
export function isSetupFileText(text: string): boolean {
  try {
    return z.object({ format: z.literal(SETUP_FORMAT) }).safeParse(JSON.parse(text)).success;
  } catch {
    return false;
  }
}

/** The text written to a setup file. */
export function serialiseSetupFile(setup: SetupFile): string {
  return `${JSON.stringify(setup, null, 2)}\n`;
}
