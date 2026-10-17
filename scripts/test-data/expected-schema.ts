import { z } from 'zod';
import { EXCEL_ERROR_CODES, type ExcelErrorCode } from './model';

const errorCode = z.custom<ExcelErrorCode>(
  (v) => typeof v === 'string' && (EXCEL_ERROR_CODES as readonly string[]).includes(v),
  { message: 'not an Excel error code' },
);

export const valueSchema = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('blank') }),
  z.strictObject({ type: z.literal('text'), text: z.string() }),
  z.strictObject({ type: z.literal('number'), number: z.number(), display: z.string() }),
  z.strictObject({
    type: z.literal('date'),
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    time: z.string().regex(/^\d{2}:\d{2}$/).optional(),
    display: z.string(),
  }),
  z.strictObject({ type: z.literal('boolean'), boolean: z.boolean() }),
  z.strictObject({ type: z.literal('error'), error: errorCode }),
]);
export type Value = z.infer<typeof valueSchema>;

export const sideSchema = z.enum(['Comparison', 'Reference']);
export type Side = z.infer<typeof sideSchema>;

export const rowStatusSchema = z.enum([
  'Found',
  'Only in Comparison',
  'Only in Reference',
  'Duplicate (excluded)',
  'Duplicate (not used)',
]);
export type RowStatus = z.infer<typeof rowStatusSchema>;

export const dataIssueTypeSchema = z.enum([
  'Non-numeric value in aggregated column',
  'Excel error value',
  'Formula without cached value',
  'Blank key',
  'Partly blank key',
  'Long numeric ID',
  'Merged cell in compare column',
  'Possible decimal comma',
]);
export type DataIssueType = z.infer<typeof dataIssueTypeSchema>;

const valuesByHeader = z.record(z.string(), valueSchema);
const rowNumbers = z.array(z.number().int().positive());

const preparedRowSchema = z.strictObject({
  row: z.number().int().positive(),
  keyParts: z.array(z.string()),
  displayedKey: z.string(),
  status: rowStatusSchema,
  values: valuesByHeader, // every compare column of this side
});
export type PreparedRow = z.infer<typeof preparedRowSchema>;

const groupSchema = z.strictObject({
  displayedKey: z.string(),
  rows: rowNumbers,
  values: valuesByHeader, // aggregated
});

const sidePreparedSchema = z.strictObject({
  sourceRows: z.number().int().nonnegative(),
  skippedEmptyRows: rowNumbers,
  rows: z.array(preparedRowSchema),
  groups: z.array(groupSchema).optional(), // required iff side aggregated
  // Rows the side's row filters removed (F31), in source row order. Given on both sides exactly when the run's Setup
  // has a row filter on either side; `sourceRows` then counts the kept rows plus these.
  filteredOutRows: rowNumbers.optional(),
});
export type SidePrepared = z.infer<typeof sidePreparedSchema>;

const dataIssueSchema = z.strictObject({
  side: sideSchema,
  rows: rowNumbers,
  column: z.string(),
  value: valueSchema,
  type: dataIssueTypeSchema,
});
export type DataIssue = z.infer<typeof dataIssueSchema>;

const handlingSchema = z.enum(['Excluded', 'First row used', 'Last row used']);
const duplicateKeySchema = z.strictObject({
  displayedKey: z.string(),
  repeatsOn: z.array(sideSchema).min(1),
  rows: z.strictObject({ comparison: rowNumbers, reference: rowNumbers }),
  handling: z.strictObject({ comparison: handlingSchema.optional(), reference: handlingSchema.optional() }),
});
export type DuplicateKey = z.infer<typeof duplicateKeySchema>;

const gridColumnSchema = z.strictObject({
  column: z.string(), // Comparison header
  reference: valueSchema.nullable(),
  comparison: valueSchema,
  match: z.boolean().nullable(),
});

const gridRowSchema = z.strictObject({
  key: z.string(),
  keyStatus: z.enum(['Found', 'Only in Comparison']),
  duplicateNote: z.string(),
  allMatch: z.union([z.boolean(), z.literal('Only in Comparison')]),
  columns: z.array(gridColumnSchema),
  sourceRows: z.strictObject({ comparison: rowNumbers, reference: rowNumbers }),
});
export type GridRow = z.infer<typeof gridRowSchema>;

const exceptionRowSchema = z.strictObject({
  key: z.string(),
  sourceRows: rowNumbers,
  values: z.array(z.strictObject({ column: z.string(), reference: valueSchema })),
});

const sideCountsSchema = z.strictObject({
  sourceRows: z.number().int().nonnegative(),
  comparedRows: z.number().int().nonnegative(),
  duplicateKeys: z.number().int().nonnegative(),
  duplicateRows: z.number().int().nonnegative(),
  // Given on both sides exactly when the run's Setup has a row filter (F31): the rows removed by the side's row
  // filters, and the side's `Only in` keys that match only rows the other side's row filters removed (SPEC §6.4).
  filteredOutRows: z.number().int().nonnegative().optional(),
  strandedKeys: z.number().int().nonnegative().optional(),
});

const summarySchema = z.strictObject({
  comparison: sideCountsSchema,
  reference: sideCountsSchema,
  found: z.number().int().nonnegative(),
  onlyInComparison: z.number().int().nonnegative(),
  onlyInReference: z.number().int().nonnegative(),
  duplicateExcludedKeys: z.number().int().nonnegative(),
  duplicateNotUsedRows: z.number().int().nonnegative(),
  mismatchesByColumn: z.record(z.string(), z.number().int().nonnegative()), // every compare column
  allMatchFalse: z.number().int().nonnegative(),
  dataIssuesByType: z.partialRecord(dataIssueTypeSchema, z.number().int().positive()), // non-zero only
});
export type Summary = z.infer<typeof summarySchema>;

export const validationProblemSchema = z.enum([
  'file-unreadable',
  'sheet-missing',
  'row1-empty',
  'row1-merged',
  'pair-missing-header',
  'header-not-found',
  'header-ambiguous',
  'no-key-pair',
  'no-compare-pair',
  'header-repeated-in-table',
  'header-in-both-tables',
  'threshold-invalid',
  'aggregation-function-missing',
  'aggregation-needs-numbers',
  'filter-missing-column',
  'filter-missing-value',
]);
export type ValidationProblem = z.infer<typeof validationProblemSchema>;

const validationFailureSchema = z.strictObject({
  problem: validationProblemSchema,
  table: z.enum(['Key Pairs', 'Compare Pairs', 'Settings', 'Comparison sheet', 'Reference sheet', 'Row filters']).optional(),
  row: z.number().int().positive().optional(), // the pair row, or the filter's number on its side
  side: sideSchema.optional(), // the side of a Row filters failure
  header: z.string().optional(),
  message: z.string().optional(), // only where SPEC quotes it verbatim
  mustMention: z.array(z.string()),
});
export type ValidationFailure = z.infer<typeof validationFailureSchema>;

const runExpectationSchema = z.discriminatedUnion('scope', [
  z.strictObject({
    run: z.string(),
    scope: z.literal('full'),
    prepared: z.strictObject({ comparison: sidePreparedSchema, reference: sidePreparedSchema }),
    dataIssues: z.array(dataIssueSchema),
    duplicates: z.array(duplicateKeySchema),
    grid: z.array(gridRowSchema),
    exceptions: z.array(exceptionRowSchema),
    summary: summarySchema,
  }),
  z.strictObject({ run: z.string(), scope: z.literal('summary'), summary: summarySchema }),
  z.strictObject({ run: z.string(), scope: z.literal('blocked'), validation: z.array(validationFailureSchema) }),
  z.strictObject({ run: z.string(), scope: z.literal('sameResultsAs'), sameResultsAs: z.string() }),
]);
export type RunExpectation = z.infer<typeof runExpectationSchema>;

const assertionSchema = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('message'), text: z.string() }),
  // Each list is a minimum, not a complete listing: `listed` files are shown and selectable; `unreadable` files are shown,
  // marked "Can't read this file" and not selectable; `notListed` files are absent. Files in none of the lists are not asserted.
  z.strictObject({
    type: z.literal('folderListing'),
    listed: z.array(z.string()),
    notListed: z.array(z.string()),
    unreadable: z.array(z.string()),
    savedSetups: z.array(z.string()).optional(),
  }),
  // The file's sheet names, complete and in workbook order (checked against the generated file).
  z.strictObject({ type: z.literal('workbookSheets'), file: z.string(), sheets: z.array(z.string()) }),
  // The exact row-1 header texts of a sheet, left to right, compared code unit for code unit (no trimming or case folding;
  // a CSV is decoded as the app does, stripping exactly one BOM). Checked against the generated file.
  z.strictObject({ type: z.literal('headers'), file: z.string(), sheet: z.string(), headers: z.array(z.string()) }),
  z.strictObject({ type: z.literal('validation'), run: z.string(), failures: z.array(validationFailureSchema) }),
  // `lines` must appear in the live key check; they are not a complete list (other lines may also be shown).
  z.strictObject({ type: z.literal('liveKeyCheck'), run: z.string(), lines: z.array(z.string()) }),
  z.strictObject({ type: z.literal('duplicatePopup'), run: z.string(), text: z.string().nullable() }),
  // One side's Row filters section for a run's Setup (F31, SPEC §4.2a): the total next to the side's heading and every
  // filter's effect line, in filter order (complete list).
  z.strictObject({
    type: z.literal('filterLines'),
    run: z.string(),
    side: sideSchema,
    total: z.string(),
    lines: z.array(z.string()),
  }),
  // Each side's label for a run's Setup (decision F26, SPEC §2), as the results and the export name the sides.
  z.strictObject({ type: z.literal('sideLabels'), run: z.string(), comparison: z.string(), reference: z.string() }),
  z.strictObject({ type: z.literal('exportFileName'), run: z.string(), pattern: z.string() }), // regex
  z.strictObject({ type: z.literal('exportSheets'), run: z.string(), sheets: z.array(z.string()) }),
  z.strictObject({ type: z.literal('sourceFilesUnchanged'), files: z.array(z.string()) }),
  z.strictObject({ type: z.literal('behaviour'), description: z.string() }), // checked by the phase's e2e test as described
]);
export type Assertion = z.infer<typeof assertionSchema>;

export const expectedFileSchema = z
  .strictObject({
    id: z.string(),
    kind: z.enum(['engine', 'ui', 'results-screen', 'export']),
    runs: z.array(runExpectationSchema),
    references: z.array(z.string()).optional(), // scenario IDs reused
    assertions: z.array(assertionSchema).optional(),
  })
  .superRefine((file, ctx) => {
    if (file.kind === 'engine') {
      if (file.runs.length < 1) {
        ctx.addIssue({ code: 'custom', path: ['runs'], message: "kind 'engine' requires at least one run" });
      }
    } else if ((file.assertions?.length ?? 0) < 1 && (file.references?.length ?? 0) < 1) {
      ctx.addIssue({
        code: 'custom',
        path: ['assertions'],
        message: `kind '${file.kind}' requires at least one assertion or reference`,
      });
    }
  });
export type ExpectedFile = z.infer<typeof expectedFileSchema>;
