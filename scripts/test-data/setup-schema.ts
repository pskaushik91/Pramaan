import { z } from 'zod';

/** Setup file format, version 1. Phase 3 adopts this schema for `<name>.pramaan.json`. */
const sideSetup = z.strictObject({
  file: z.string(),
  sheet: z.string(),
  aggregation: z.enum(['None', 'Aggregate by key']),
  duplicateHandling: z.enum(['Exclude', 'First occurrence', 'Last occurrence']),
});

const headerOrNull = z.string().nullable();

export const setupFileSchema = z.strictObject({
  format: z.literal('pramaan-setup'),
  formatVersion: z.literal(1),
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
