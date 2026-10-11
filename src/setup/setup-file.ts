/**
 * The setup file format (SPEC §4.9): `<name>.pramaan.json`, format version 1. It holds names and settings only,
 * never data from the input files. Phase 0 defined this schema for the test data; the app reads and writes the same.
 */
import { z } from 'zod';

export const SETUP_FORMAT = 'pramaan-setup';
export const SETUP_FORMAT_VERSION = 1;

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

/** The text written to a setup file. */
export function serialiseSetupFile(setup: SetupFile): string {
  return `${JSON.stringify(setup, null, 2)}\n`;
}
