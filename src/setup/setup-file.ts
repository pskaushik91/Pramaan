/**
 * The setup file format (SPEC §4.9), format version 1. It holds names and settings only, never data from the input
 * files. Phase 0 defined this schema for the test data; the app reads and writes the same. Save setup writes
 * `Pramaan.pramaan.json`; a folder's saved setups are found by content, whatever their names (decision F22).
 */
import { z } from 'zod';

export const SETUP_FORMAT = 'pramaan-setup';
export const SETUP_FORMAT_VERSION = 1;

/** The name Save setup gives a new setup file (decision F22: one setup per folder). */
export const SAVED_SETUP_FILE_NAME = 'Pramaan.pramaan.json';

/** Larger `.json` files are not read when the folder is scanned: no setup file comes close to this size. */
export const SETUP_FILE_MAX_BYTES = 1_000_000;

const sideSetup = z.strictObject({
  file: z.string(),
  sheet: z.string(),
  aggregation: z.enum(['None', 'Aggregate by key']),
  duplicateHandling: z.enum(['Exclude', 'First occurrence', 'Last occurrence']),
});

const headerOrNull = z.string().nullable();

export const setupFileSchema = z.strictObject({
  format: z.literal(SETUP_FORMAT),
  formatVersion: z.literal(SETUP_FORMAT_VERSION),
  comparison: sideSetup,
  reference: sideSetup,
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
});

export type SetupFile = z.infer<typeof setupFileSchema>;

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
  if (header.data.formatVersion !== SETUP_FORMAT_VERSION) {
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
