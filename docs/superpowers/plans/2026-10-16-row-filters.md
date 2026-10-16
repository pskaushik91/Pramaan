# Row Filters Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let each side keep only the rows that pass a list of row filters, applied before keys are built (decision F31).

**Architecture:** A new pure engine module, `src/engine/filters.ts`, decides whether a cell passes a filter. It reuses
`valuesMatch`, `displayText`, `cleanText` and `isBlankValue`, and it measures each filter's effect for the setup
screen. `prepare` applies the filters after empty rows are skipped. Everything downstream (keys, duplicates,
aggregation, comparison, the key check) therefore sees only kept rows, with no change of its own. The setup file
gains format version 2. The UI adds a Row filters section (step 3), with Comparison and Reference side by side.
Results and the export read the new counts from the engine.

**Tech Stack:** TypeScript (strict), React 19, Mantine, Zustand, Zod, ExcelJS, Vitest, Playwright.

**Spec:** `docs/superpowers/specs/2026-10-16-row-filters-design.md` (read it first). Section numbers below, §n,
refer to it unless marked SPEC §n.

## Global Constraints

- Branch `row-filters`. End every commit message with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- With no row filters, every existing expected result, setup file, Summary line and export cell stays exactly as
  today. The only exception is IN-01's expected sheet lists, which gain the RF sheets (Task 5).
- Expected results in `test-data/expected/RF-*.json` are worked out by hand from the spec and from this plan's
  scenario data. Never produce them by running app code. Never change an expected result to make a test pass.
- Engine rules (CLAUDE.md): no DOM, no `Date`, `Date.parse`, `new Date(string)`, `Intl` or `toLocaleString` in
  `src/engine/`. `src/ui/state/`, `src/setup/` and `src/export/` use no DOM types.
- The ten condition names, stored and shown exactly: `Equal to`, `Not equal to`, `Contains`, `Does not contain`,
  `In list`, `Not in list`, `Is null`, `Is not null`, `Is null or empty`, `Is not null or empty`.
- The new row status is the literal `Filtered out`. The new validation table name is the literal `Row filters`.
- User-facing strings are exactly as written in this plan and in spec §6 and §7. Counts use `formatCount`
  (`src/ui/state/messages.ts`).
- After each task: `npm run typecheck`, `npm run lint` and `npm test` (both TZs) pass. Tasks 7 and 8 also run the
  e2e specs they add or touch.

## Review Focus

1. **A filter column that is also a key or compare column.** For example `Trade ID` Not equal to `T0001`. It must
   simply remove that row, with no validation error ("header in both tables" is about pairs only). Task 3 pins this
   with a unit test.
2. **Filters on a side whose sheet row 1 has the same header twice, while the filter uses another column.** Only the
   filter's own column matters for ambiguity. Task 3's validation test pins this (RF-13 has `Desk` twice; the pairs
   use `Trade ID` and `Notional`).
3. **Swap, then Save setup, then Load.** The filters must stay with their file, not with the role. Task 6 pins this
   with a round-trip test.
4. **A pasted list from Excel with a trailing newline, a blank line or `1,250.00`.** It must give one tag per
   non-blank line, with no split on commas. Task 6 pins this with a unit test of `parseListPaste`.
5. **Stranded keys whose key values are padded differently on each side** (`24` against `0024`). The count must use
   padding over all rows. Task 3 pins this with a unit test.

---

### Task 1: Amend SPEC.md, CLAUDE.md and record F31

**Files:**
- Modify: `SPEC.md` (§2, new §4.2a, §4.7, §4.8, §4.9, §6.4, §8.5, §9.1, §9.4)
- Modify: `CLAUDE.md` (Terminology; Owner rulings paragraph)
- Modify: `docs/phase-5-report.md` (new §4.11)

- [ ] **Step 1: SPEC §2.** Add the term **Row filter** (spec §4.1) to the terminology table. Add "the row filters"
  to Swap's list of things that belong to a side.
- [ ] **Step 2: SPEC new §4.2a "Row filters".** Put it after §4.2. It holds spec §4.2 (the conditions table with the
  owner's names in brackets), §4.3–§4.7, §7.1–§7.2 and §8 (screen layout), with an amendment note in the F30 style:
  `> **Added 2026-10-16 (owner ruling F31, docs/phase-5-report.md §4.11).**`. Change the opening of SPEC §4 so it no
  longer implies a fixed section count.
- [ ] **Step 3: SPEC §4.7.** Insert the new step 3.3, "Apply the row filters", between "Skip empty rows" and
  "Build composite keys", and add spec §5's consequences list.
- [ ] **Step 4: SPEC §4.8.** Add a **Row filters** group with spec §6's four messages, verbatim.
- [ ] **Step 5: SPEC §4.9.** Add "the row filters of each side" to the setup file contents, with the version rule
  (spec §9). Replace "never data from the input files" with spec §9's wording about filter values (owner confirmed
  2026-10-16).
- [ ] **Step 6: SPEC §6.4.** State that row counts are rows after row filters, and add the stranded-keys row to the
  table, with both singular and plural forms (spec §7.3).
- [ ] **Step 7: SPEC §8.5.** Add the row `Filtered out` (Applies to: Row). Change "five status values" in §2 and
  §8.5 to six. SPEC §9.1: add spec §7.4. SPEC §9.4: add spec §10's Annotated Comparison rule and the Summary lines.
- [ ] **Step 8: CLAUDE.md.**
  - In Terminology, change "The five status values" to six and append `` `Filtered out` `` (a row status, only in
    the Annotated Comparison sheet).
  - Append to the Owner rulings paragraph: "Then F31 (row filters per side, applied before keys are built; setup
    file format version 2 when filters exist; new row status `Filtered out`), recorded in §4.11; design in
    `docs/superpowers/specs/2026-10-16-row-filters-design.md`."
- [ ] **Step 9: `docs/phase-5-report.md` §4.11** "Changes after owner request: row filters (2026-10-16)". Add F31 in
  the style of §4.10, with the minor calls M1–M5 from spec §14.
- [ ] **Step 10: Verify and commit.** Run `npm run check:test-data`. Expected: PASS. §13 rows are added in Task 5,
  because `check:test-data` fails for IDs that have no scenario.

```bash
git add SPEC.md CLAUDE.md docs/phase-5-report.md
git commit -m "SPEC: row filters per side (F31)"
```

---

### Task 2: Engine filter rules (`cellPasses`, `applyFilters`)

**Files:**
- Modify: `src/engine/types.ts`, `src/engine/sheet.ts`, `src/engine/prepare.ts` (only to call `dataRows`), `src/engine/index.ts`
- Create: `src/engine/filters.ts`
- Test: `src/engine/filters.test.ts`

**Interfaces:**
- Produces, in `types.ts`:
  - `FILTER_CONDITIONS` (the ten names, `as const`, in Global Constraints order)
  - `type FilterCondition`
  - `interface RowFilter { column: string | null; condition: FilterCondition; values: string[] }`
  - `SideSetup.filters: RowFilter[]` (required)
  - `ValidationFailure.side?: Side`
  - `ValidationTable` gains `'Row filters'`
  - `ValidationProblem` gains `'filter-missing-column' | 'filter-missing-value'`
- Produces, in `sheet.ts`: `dataRows(sheet: Sheet): { rows: { row: number; cells: Value[] }[]; skippedEmptyRows: number[] }`.
  This is the unmerge, fill and skip-empty loop, moved out of `draftSide` unchanged. `draftSide` calls it.
- Produces, in `filters.ts`:
  - `conditionValues(condition: FilterCondition): 'none' | 'one' | 'list'`
  - `filterValues(filter: RowFilter): string[]`: the values that count. Blank-after-`cleanText` values are dropped;
    a `'one'` condition uses only `values[0]`; a `'none'` condition gives `[]`.
  - `filterColumn(headers: readonly string[], filter: RowFilter): number | null`: the single matching column
    (`findHeaderColumns`), or null when there are 0 or 2+ matches, or the column is null or blank.
  - `isComplete(headers: readonly string[], filter: RowFilter): boolean`: column resolves, and values are present
    when needed.
  - `cellPasses(cell: Value, filter: RowFilter, date1904: boolean): boolean`
  - `applyFilters<R extends { cells: Value[] }>(rows: readonly R[], headers: readonly string[], filters: readonly RowFilter[], date1904: boolean): { kept: R[]; removed: R[] }`.
    It uses complete filters only; a row is kept when it passes all of them.

- [ ] **Step 1: Write failing tests in `src/engine/filters.test.ts`.** Build `Value`s directly. Each `it` asserts
  `cellPasses` for one condition across these cells:
  - `blank`
  - `blank` with `uncachedFormula`
  - text `'   '`
  - text `'N/A'`, text `'nil'`
  - text `'-'`
  - text `'FX-LDN'`
  - number 1000 (display `'1,000.00'`)
  - number 0.05 (display `'5%'`)
  - date `2027-03-15` (display `'15/03/2027'`)
  - text `'15/03/2027'`
  - boolean true
  - error `#N/A`

  Pinned expectations:
  - `Equal to ['1,000']` passes number 1000; `['fx-ldn']` passes `'FX-LDN'`; `['2027-03-15']` passes both the date
    cell and text `'15/03/2027'`; `['5%']` passes number 0.05; `['TRUE']` passes boolean true; `['#N/A']` passes the
    error. No value passes blank.
  - `Not equal to ['FX-LDN']` passes blank, `'   '` and `'N/A'`.
  - `Contains ['ldn']` passes `'FX-LDN'`; `['1,000']` passes number 1000 (display `'1,000.00'`); `['1000']` does not;
    `['5%']` passes display `'5%'`; `['%LDN']` does not pass `'FX-LDN'`. `Does not contain ['ldn']` passes blank.
  - `In list ['EQ', 'fx-ldn']` passes `'FX-LDN'`. `Not in list` is its exact negation on every cell above.
  - `Is null` passes only `blank` and `uncachedFormula`. `Is null or empty` passes those two, `'   '`, `'N/A'` and
    `'nil'`, but not `'-'` or `#N/A`. The two `Is not …` conditions are the negations.
  - `applyFilters`: two complete filters are ANDed; an incomplete filter (null column, or `Equal to` with
    `values: ['  ']`) is ignored; a filter whose column appears twice in `headers` is ignored.
- [ ] **Step 2: Run them to see them fail.** Run `TZ=UTC npx vitest run src/engine/filters.test.ts`. Expected: FAIL
  (module not found).
- [ ] **Step 3: Implement.**
  - Equal to: `valuesMatch({ value: { type: 'text', text }, date1904 }, { value: cell, date1904 }, { threshold: 0, ignoreSign: false })`.
  - Contains: `cleanText(displayText(cell)).toLowerCase().includes(cleanText(text).toLowerCase())`.
  - Is null: `cell.type === 'blank'`.
  - Is null or empty: `isBlankValue(cell)`.
  - The NOT forms negate. In list and Not in list use `.some` over `filterValues`.
  - Add `filters: []` to every `Setup` literal in existing tests and in `keycheck.ts` `checkSetup` (both sides).
  - Export the new names from `src/engine/index.ts`.
- [ ] **Step 4: Run the tests.** Run `npm test`. Expected: PASS, and every existing test is unchanged.
- [ ] **Step 5: Commit** with the message `Engine: row filter rules (F31)`.

---

### Task 3: Engine integration: prepare, validation, key check, results, filter check

**Files:**
- Modify: `src/engine/prepare.ts`, `src/engine/validate.ts`, `src/engine/keycheck.ts`, `src/engine/results.ts`, `src/engine/filters.ts`, `src/engine/index.ts`
- Test: `src/engine/filters.test.ts`, `src/engine/prepare.test.ts`, `src/engine/validate.test.ts`, `src/engine/keycheck.test.ts`, `src/engine/results.test.ts`

**Interfaces:**
- Consumes: Task 2's `applyFilters`, `isComplete`, `filterColumn`, `filterValues`, `dataRows`.
- Produces:
  - `PreparedSide.filteredOutRows: { row: number; cells: Value[]; displayedKey: string }[]`
  - `PreparedSide.strandedKeys: string[]`: composite keys (run form) of this side's kept rows (spec §7.3)
  - `PreparedSide.sourceRows`: unchanged meaning (kept + filtered out)
  - `KeyCheckSide.rows`: now `prepared.<side>.rows.length`
  - `KeyCheckSide.strandedKeys: number`
  - `CheckSide.filters: RowFilter[]`
  - `SideSummary.filteredOutRows: number`, `SideSummary.strandedKeys: number`
  - `hasFilters(setup: Setup): boolean` (in `filters.ts`): any filter on either side, complete or not
  - `filterCheck(sheet: Sheet, filters: readonly RowFilter[]): FilterCheck`, where:
    ```ts
    interface FilterEffect {
      incomplete: 'column' | 'value' | null; // null = complete
      kept: number;                // rows passing this filter alone (0 when incomplete)
      missingValues: string[];     // Equal to / Not equal to / In list / Not in list values that equal no cell of the column
      conflictsWith: { filter: number; value: string } | null; // 1-based earlier Equal to filter, its value
      wildcardHint: boolean;       // Contains/Does not contain, kept === 0, value starts or ends with % * _ ?
    }
    interface FilterCheck { rows: number; kept: number; filters: FilterEffect[] }
    ```
    `rows` is the rows after empty rows are skipped. `kept` counts all complete filters together.
  - `columnSuggestions(sheet: Sheet, header: string): { value: string; rows: number }[]` (spec §8.3; at most 200).

- [ ] **Step 1: Write failing tests.**
  - `prepare.test.ts`:
    - Comparison filter `Desk Equal to FX-LDN` on 4 rows. Expect `rows` to be the 2 kept, `filteredOutRows` to give
      the other row numbers with `displayedKey`, `sourceRows === 4`, and no data issue from a filtered-out `#N/A`
      in the compare column.
    - A side whose filters keep nothing prepares without error (`rows: []`, `duplicates: []`).
    - Filtering out one row of a repeated key leaves no duplicate.
    - Stranded keys with padding: Comparison key values `24` (kept) and `0024` (filtered out), Reference `0024`.
      Expect Reference `strandedKeys` to be `[]`, because the Comparison side still keeps `24`, which matches. A
      second case where Comparison keeps nothing for that key expects the Reference `strandedKeys` length to be 1.
  - `validate.test.ts`: the RF-13 set of failures (Task 5's table). Assert `problem`, `table: 'Row filters'`,
    `row` (filter number), `side` and the exact messages from spec §6:
    - `Row filters, Comparison filter 1: choose a column.`
    - `Row filters, Comparison filter 2: the column Region is not in row 1 of RF-13.`
    - `Row filters, Comparison filter 3: the column Desk appears more than once in row 1 of RF-13.`
    - `Row filters, Reference filter 1: enter a value for Equal to.`
    - `Row filters, Reference filter 2: enter at least one value for In list.`

    Also: a filter on a Key Pair column validates cleanly.
  - `keycheck.test.ts`: `rows` reflects kept rows; `strandedKeys` excludes keys that the side will exclude as
    duplicates (side not aggregated, `Exclude`).
  - `results.test.ts`:
    - `summary.<side>.filteredOutRows`
    - `strandedKeys` counts only `Only in …` keys of that side whose key is in `strandedKeys`
    - grid and exceptions hold kept rows only.
  - `filters.test.ts` (`filterCheck`): RF-17's effects, with sheet data built in the test as Task 5 gives it:
    - kept counts 2, 1, 4, 0, 0
    - `conflictsWith: { filter: 1, value: 'FX-LDN' }` on filter 2
    - `missingValues: ['Swap']` on filter 5
    - `wildcardHint` on filter 4
    - incomplete `'column'` and `'value'` on filters 6 and 7
    - total kept 0.

    `columnSuggestions`: counts, order by count then case-insensitive text, `FX-LDN`/`fx-ldn` grouped under the
    first row's text, blanks omitted, cap at 200.
- [ ] **Step 2: Run them to see them fail.** Run `TZ=UTC npx vitest run src/engine`. Expected: FAIL on the new tests.
- [ ] **Step 3: Implement.**
  - **`draftSide`**: after `dataRows`, `applyFilters`. Kept rows go on as today; removed rows keep `cells` and
    `keyValues`. Pad lengths stay computed over kept rows. A filtered-out row's `displayedKey` is
    `displayedKey(keyValues, keyTexts padded to the same lengths)`. `displayedKey` only reads the parts to detect an
    all-blank key.
  - **Stranded keys** (only when either side has filters):
    1. For each Key Pair, compute `allLength = padLength(all key texts, kept and removed, both sides)`.
    2. Build `allKey = compositeKey(padded parts)` for every row.
    3. `strandedKeys(S)` = the unique `compositeKey` of the kept rows of S whose `allKey` is in the removed set of the
       other side and not in its kept set.
  - **Validation**: run after the pair checks, side by side, filter by filter. Report one failure per filter:
    missing column, then not found or ambiguous, then missing value. Spec §6 gives the messages; `<sheet>` is the
    sheet name. Skip a side whose sheet is null.
  - **`filterCheck`**: `dataRows`, then per filter count `cellPasses` over the column.
    - `missingValues`: the `filterValues` of `Equal to`, `Not equal to`, `In list` and `Not in list` that equal no
      cell. Use one pass that collects the `interpret()` forms of the column, then compare with `valuesMatch` against
      one representative per form.
    - `conflictsWith`: the earliest earlier complete `Equal to` filter on the same column (header matching rule)
      whose value does not equal this one's under §4.3.
  - **Key check**: for `KeyCheckSide.strandedKeys`, take `prepared.<side>.strandedKeys` and remove the keys in
    `prepared.duplicates` that repeat on this side, when the side is not aggregated and its handling is `Exclude`.
  - **Results**: `strandedKeys` counts grid rows with `keyStatus 'Only in Comparison'` (Comparison) or exceptions
    (Reference) whose `compositeKey` is in that side's `strandedKeys`.
  - Export `filterCheck`, `columnSuggestions`, `hasFilters` and the types from `index.ts`.
- [ ] **Step 4: Run the tests.** Run `npm test`. Expected: PASS. All existing scenario tests are unchanged:
  `filteredOutRows` and `strandedKeys` are not yet projected by the harness, so existing expectations aren't affected.
- [ ] **Step 5: Commit** with the message `Engine: row filters in prepare, validation, key check and results (F31)`.

---

### Task 4: Setup file format version 2

**Files:**
- Modify: `src/setup/setup-file.ts`, `scripts/test-data/setup-schema.ts`, `scripts/test-data/check.ts`, `tests/engine/harness.ts`, `src/ui/state/setup.ts` (only `toSetupFile` and `restoreSetup` signatures)
- Test: `tests/test-data/schemas.test.ts`, `src/setup/setup-file.test.ts` (new)

**Interfaces:**
- Produces, in `setup-file.ts`:
  - `SETUP_FORMAT_VERSIONS = [1, 2] as const`
  - `setupFileSchema`: a discriminated union on `formatVersion`. Version 1 is today's schema. Version 2 is the same,
    with `filters: z.array(z.strictObject({ column: z.string().nullable(), condition: z.enum(FILTER_CONDITIONS), values: z.array(z.string()) }))`
    on each side object.
  - `type SetupFile`
  - `setupOfFile(file: SetupFile): Setup`: version 1 gives `filters: []` per side; drops `format`/`formatVersion`.
  - `setupFileOf(setup: Setup): SetupFile`: version 1 without `filters` when `!hasFilters(setup)`, else version 2.
  - `parseSetupFile` accepts 1 and 2. For a version above 2 it gives the existing "can't read" message.

- [ ] **Step 1: Write failing tests** in `src/setup/setup-file.test.ts`:
  - a version 1 file parses and `setupOfFile` gives `filters: []`
  - a version 2 file round-trips `setupFileOf(setupOfFile(f))` to equal `f`
  - `setupFileOf` of a filter-free Setup has `formatVersion: 1` and no `filters` key
  - version 3 gives the "format version 3" message
  - a version 2 side without `filters` is "damaged".
- [ ] **Step 2: Run them to see them fail.** Run `TZ=UTC npx vitest run src/setup`. Expected: FAIL.
- [ ] **Step 3: Implement.**
  - `toSetupFile` uses `setupFileOf`. `restoreSetup` reads sides through `setupOfFile`; filter restoring itself is
    Task 6.
  - `tests/engine/harness.ts`: `runSetup` and `runFull` pass `setupOfFile(loadSetup(run))` to the engine.
  - `check.ts`: also check that each non-null filter column exists in its sheet, unless the run is `allowMissing`.
- [ ] **Step 4: Run the tests.** Run `npm test`. Expected: PASS. Every `test-data/setups/*.pramaan.json` still parses,
  and save/load tests still produce version 1 files byte for byte.
- [ ] **Step 5: Commit** with the message `Setup file format version 2 with row filters (F31)`.

---

### Task 5: RF scenarios, expected results and scenario tests

**Files:**
- Create: `scripts/test-data/scenarios/rf.ts`, `test-data/expected/RF-*.json` (hand-written)
- Modify: `scripts/test-data/scenarios/index.ts` (add `...rfScenarios` **after** `...exScenarios`, so the RF sheets are appended after `EX-08`), `scripts/test-data/expected-schema.ts`, `test-data/expected/IN-01.json`, `SPEC.md` §13 (new "Row filters (RF)" table), `tests/engine/harness.ts`, `tests/ui/setup-scenarios.test.ts`
- Generated: `test-data/Comparison.xlsx`, `Reference.xlsx`, `.xls` copies, `test-data/setups/RF-*.pramaan.json`, `test-data/SCENARIOS.md`

**Interfaces:**
- Consumes: Task 3's `filterCheck` and summary fields, and Task 4's `setupOfFile`.
- Produces, in `expected-schema.ts`:
  - optional `filteredOutRows: rowNumbers` in `sidePreparedSchema`
  - optional `filteredOutRows` and `strandedKeys` in `sideCountsSchema`
  - `validationFailureSchema`: optional `side`, table enum gains `'Row filters'`
  - `validationProblemSchema` gains the two new problems
  - a new assertion `{ type: 'filterLines', run, side: 'Comparison' | 'Reference', total: string, lines: string[] }`

  The harness projects `filteredOutRows` and `strandedKeys` **only when `hasFilters(setup)`**, so that existing
  expectations stay unchanged. `expectFailures` adds `side` to its matching key.

**Scenario data.** One sheet per ID, named after the ID, in both workbooks. Every Key Pair is `Trade ID`/`Trade ID`
and every Compare Pair is `Notional`/`Notional`. Numbers are General unless noted. Settings are the §13 defaults
(neither side aggregated, Exclude, Threshold 0). `C:` and `R:` list data rows from row 2. Labels are
`Comparison.xlsx` / `Reference.xlsx` (role-word rule).

| ID / runs | Columns (C; R) | Data | Filters | Outcome to derive by hand |
|---|---|---|---|---|
| RF-01 | Trade ID, Desk, Type, Notional; Trade ID, Desk, Notional | C: T0101 FX-LDN Spot 100, T0102 IR-LDN Spot 200, T0103 FX-LDN Fwd 300, T0104 IR-NYC Spot 400. R: T0101 FX-LDN 100, T0102 IR-LDN 250, T0103 FX-LDN 300, T0104 IR-NYC 400 | both: Desk Equal to `FX-LDN` | Found T0101, T0103 (TRUE); filtered out rows 3, 5 on each side; T0102's mismatch never compared |
| RF-02 | Trade ID, Type, Notional; Trade ID, Notional | C (Aggregate by key, Sum): T0201 Spot 100, T0201 Fwd 50, T0201 Spot 25, T0202 Fwd 70. R: T0201 125, T0202 70 | C: Type Equal to `Spot` | T0201 group rows 2, 4 = 125, TRUE; T0202 Only in Reference, Reference stranded 1 |
| RF-03 | Trade ID, Desk, Type, Notional; Trade ID, Notional | C: T0301 FX-LDN Spot 10, T0302 FX-LDN Fwd 20, T0303 IR-LDN Spot 30, T0304 FX-LDN Spot 40. R: T0301 10, T0304 40 | C: Desk Equal to `FX-LDN`; Type Equal to `Spot` | Found 2 TRUE; filtered out rows 3, 4 |
| RF-04 | Trade ID, Desk, Notional; same | C: T0401 FX-LDN 1, T0402 IR-LDN 2, T0403 FX-LDN 3. R: T0401 FX-LDN 1, T0402 IR-LDN 2, T0403 FX-LDN 3, T0404 IR-NYC 4 | C: Desk Equal to `FX-LDN` | Found T0401, T0403; Exceptions T0402, T0404; Reference stranded 1; liveKeyCheck `✓ Key is unique in both files (2 and 4 rows)` and `⚠ 1 key in Reference.xlsx matches only rows that the row filters removed from Comparison.xlsx. It will show as Only in Reference.xlsx.` |
| RF-05 | Trade ID, Status, Notional; Trade ID, Notional | C: T0501 Live 100, T0501 Cancelled 999, T0502 Live 200. R: T0501 100, T0502 200 | C: Status Not equal to `Cancelled` | no duplicates; duplicatePopup null; Found 2 TRUE |
| RF-06 | Trade ID, Ref, Notional; Trade ID, Notional | C Ref: T0601 number 1000, T0602 date 2027-03-15, T0603 `FX-LDN`, T0604 number 0.05 format `0%`, T0605 `1000.5`, T0606 `14/03/2027`, T0607 `FX-LDNX`, T0608 blank; Notional 1–8. R: T0601–T0604, Notional 1–4 | C: Ref In list [`1,000`, `15/03/2027`, `fx-ldn`, `5%`] | C keeps T0601–T0604; Found 4 TRUE; no exceptions |
| RF-07 | Trade ID, Status, Notional; same | C: T0701 Live 1, T0702 Cancelled 2, T0703 blank 3, T0704 `   ` 4, T0705 `N/A` 5. R: T0701 Live 1, T0702 Void 2, T0703 blank 3 | C: Status Not equal to `Cancelled`. R: Status Not in list [`Cancelled`, `Void`] | Found T0701, T0703; Only in Comparison T0704, T0705; stranded 0 on both sides |
| RF-08 (runs `RF-08`, `RF-08-not`, `RF-08-percent`) | Trade ID, Desk, Notional (format `#,##0.00`); Trade ID, Notional (`#,##0.00`) | C: T0801 `FX-LDN` 1250000, T0802 `fx-ldn-2` 1250, T0803 `IR-NYC` 1250000, T0804 `5% Desk` 10, T0805 blank 20. R: same keys and Notionals | `RF-08`: C Desk Contains `ldn`, R Notional Contains `1,250,000`. `RF-08-not`: C Desk Does not contain `LDN`. `RF-08-percent`: C Desk Contains `5%` | `RF-08`: Found T0801; Only in Comparison T0802 (Comparison stranded 1); Exceptions T0803 (Reference stranded 1). `-not`: C keeps T0803–T0805. `-percent`: C keeps T0804 |
| RF-09 | Trade ID, Desk, Notional; same | both: T0901 FX-LDN 1, T0902 IR-LDN 2, T0903 IR-NYC 3, T0904 FX-LDN 4 | C: Desk In list [`FX-LDN`, `EQ-TKY`]. R: Desk Not in list [`IR-NYC`, `CR-HKG`] | Found T0901, T0904; Exceptions T0902 (Reference stranded 1). filterLines C: total `Keeps 2 of 4 rows`, line `⚠ 1 of 2 values is not in Desk: EQ-TKY. Keeps 2 of 4 rows.`; R: `Keeps 3 of 4 rows`, `⚠ 1 of 2 values is not in Desk: CR-HKG. Keeps 3 of 4 rows.` |
| RF-10 (runs `RF-10-null`, `RF-10-not-null`, `RF-10-null-or-empty`, `RF-10-not-null-or-empty`) | Trade ID, Note, Notional; Trade ID, Notional | C Note: T1001 empty, T1002 `   `, T1003 `N/A`, T1004 `nil`, T1005 `-`, T1006 error `#N/A`, T1007 `x`; Notional 1–7. R: T1001–T1007, Notional 1–7 | C: Note with the run's condition | keeps T1001 / T1002–T1007 / T1001–T1004 / T1005–T1007; the other keys are exceptions and stranded; no data issue for the `#N/A` (not a key or compare column) |
| RF-11 | Trade ID, Desk, Notional; Trade ID, Notional | C: B2:B4 merged `FX-LDN`; T1101 1, T1102 2, T1103 3, T1104 `IR-LDN` 4. R: T1101 1, T1102 2, T1103 3 | C: Desk Equal to `FX-LDN` | C keeps rows 2–4; Found 3 TRUE; no data issue |
| RF-12 | Trade ID, Desk, Notional; Trade ID, Notional | C: T1201 FX-LDN 1, T1202 IR-LDN 2. R: T1201 1, T1202 2 | C: Desk Equal to `ZZ` | grid empty; Exceptions both; Comparison filteredOutRows 2, comparedRows 0; Reference stranded 2 |
| RF-13 (blocked; `allowMissing`) | Trade ID, Desk, Desk, Notional; Trade ID, Desk, Notional | one row each: T1301 | C: 1 {null, Equal to, [`x`]}, 2 {Region, Equal to, [`x`]}, 3 {Desk, Equal to, [`FX-LDN`]}. R: 1 {Desk, Equal to, []}, 2 {Desk, In list, []} | the five failures of Task 3 |
| RF-14 (kind `ui`, reuses the RF-09 sheets) | — | — | C: Desk In list [`FX-LDN`, `EQ-TKY`]; Desk Is not null. R: Desk Not in list [`IR-NYC`] | behaviour: the Setup saves identical to its file after load; Swap twice gives it back; after one Swap the Comparison side has R's filter |
| RF-15 | Trade ID, Desk, Notional; same | C: T1501 FX-LDN 100, T1502 IR-LDN error `#N/A`. R: same | both: Desk Equal to `FX-LDN` | Found 1 TRUE; `dataIssues: []` |
| RF-16 (kind `export`, run `RF-16` = RF-04's Setup, expected run `sameResultsAs: RF-04`) | — | — | as RF-04 | behaviour: Annotated Comparison row 3 has Key `T0402`, Key Status `Filtered out`, blank Duplicate Note, `Notional_Reference.xlsx` and `Notional_Match`, no fill. The Summary rows of Task 8 |
| RF-17 (kind `ui`) | Trade ID, Desk, Type, Notional; Trade ID, Notional | C: T1701 FX-LDN Spot 1, T1702 IR-LDN Spot 2, T1703 FX-LDN Fwd 3, T1704 IR-NYC Spot 4. R: T1701–T1704, Notional 1–4 | C: 1 Desk Equal to `FX-LDN`; 2 Desk Equal to `IR-LDN`; 3 Desk Is not null; 4 Desk Contains `%LDN`; 5 Type Equal to `Swap`; 6 {null, Equal to, []}; 7 Type Equal to []. R: none | filterLines C, below; R: total `All 4 rows`, no lines; liveKeyCheck `⚠ 4 keys in Reference.xlsx match only rows that the row filters removed from Comparison.xlsx. They will show as Only in Reference.xlsx.` |

RF-17 Comparison `filterLines`: total `⚠ The row filters keep no rows of Comparison.xlsx.`, and lines in order:
1. `✓ Keeps 2 of 4 rows.`
2. `⚠ Filter 1 also needs Desk to equal FX-LDN, so no row can pass both. Use In list to keep rows with either value. Keeps 1 of 4 rows.`
3. `ⓘ Removes no rows.`
4. `⚠ No row passes this filter. It removes all 4 rows. Contains finds the text anywhere. %, *, _ and ? are not wildcards.`
5. `⚠ Swap is not in Type. No row passes this filter. It removes all 4 rows.`
6. `Choose a column.`
7. `Enter a value.`

- [ ] **Step 1: Add the SPEC §13 "Row filters (RF)" table**, RF-01 to RF-17, one line each from the table above.
  Write the scenarios in `rf.ts`, following `ag.ts` (sheet helper) and `lb.ts` (runs that reuse Setups), each with
  `title` (the §13 cell, verbatim), `kind` (`engine` unless noted), `outcome` and `notes`.
- [ ] **Step 2: Generate.** Run `npm run gen:test-data`. Expected: new sheets and setups, plus a changed
  `SCENARIOS.md`. Check `git status` for unexpected changes.
- [ ] **Step 3: Hand-write `test-data/expected/RF-*.json`.**
  - Use `full` scope for each engine run. Give `filteredOutRows` per side and `filteredOutRows`/`strandedKeys` in
    the summary counts.
  - Use `blocked` for RF-13, with `side` on every failure.
  - Use `filterLines` and `liveKeyCheck` assertions for RF-09 and RF-17, and `behaviour` for RF-14 and RF-16.
  - Add the RF sheet names (RF-01 … RF-13, RF-15, RF-17) to both `workbookSheets` lists in `IN-01.json`, after `EX-08`.
- [ ] **Step 4: Extend the tests.**
  - The schema and harness changes above.
  - In `tests/ui/setup-scenarios.test.ts`, add a `describe('filter lines for every filterLines assertion (F31)')`.
    It builds each side's `filterCheck` from the run's sheet and Setup and words it with Task 6's
    `filterTotalLine`/`filterEffectLines`. Until Task 6 lands, mark it `it.todo`; Task 6 turns it on.
  - Add an RF-14 round-trip test beside the existing Swap and save/load tests.
- [ ] **Step 5: Run the tests.** Run `npm run check:test-data && npm test`. Expected: PASS. The engine scenario tests
  (`results-all-scenarios.test.ts`) pick up the RF runs automatically.
- [ ] **Step 6: Commit** with the message `Scenarios RF-01 to RF-17: row filters (F31)`.

---

### Task 6: Setup state, store, hooks and messages

**Files:**
- Modify: `src/ui/state/setup.ts`, `src/ui/state/messages.ts`, `src/ui/store.ts`, `src/ui/hooks.ts`
- Test: `src/ui/state/setup.test.ts`, `src/ui/state/messages.test.ts`, `tests/ui/setup-scenarios.test.ts` (enable Task 5's `filterLines` cases)

**Interfaces:**
- Produces, in `setup.ts`:
  - `interface FilterRow extends RowFilter { id: string }`
  - `SideState.filters: FilterRow[]`, with `initialSetup` giving `[]`
  - `addFilter(state, side)`: column null, `Equal to`, `values: []`
  - `removeFilter(state, side, index)`
  - `setFilterColumn(state, side, index, column: string | null)`
  - `setFilterCondition(state, side, index, condition)`: keeps the values when both take values; from list to one
    keeps the first; to `'none'` keeps nothing
  - `setFilterValues(state, side, index, values: string[])`: drops entries that are blank after `cleanText`
  - `parseListPaste(text: string): string[]`: splits on `\r\n`, `\n` or `\r` only; trims nothing else; drops blank lines
  - `copyTarget(state, side, index, otherHeaders: readonly string[] | null): string | null`: the other sheet's
    spelling of the column, or null
  - `copyFilter(state, side, index, otherHeaders)`: appends to the other side; no-op when `copyTarget` is null
  - `keepPairsWhereHeadersExist`, `clearSide` and `reconcileWithFolder` also keep or empty filter columns
  - `toEngineSetup` maps filters without `id`
  - `restoreSetup` restores filters and pushes `` `${SIDE_LABEL[side]} filter ${n}: column ${column}` `` to
    `notRestored` for a missing column
  - Swap needs no change (sides are swapped whole), but gets a test
- Produces, in `messages.ts`:
  - `filterEffectLines(check: FilterCheck, filters: readonly RowFilter[]): string[]`
    (spec §7.1 composition; the examples in Task 5)
  - `filterTotalLine(check: FilterCheck, label: string): string`. `All N rows` with no complete filters (`1 row`
    for one), `Keeps K of N rows`, or `⚠ The row filters keep no rows of <label>.`
  - `keyCheckLines` gains `{ kind: 'stranded'; side; text }` lines, Comparison first, after the side lines and
    before the long-numeric-ID lines, with the singular and plural wording of spec §7.3.
- Produces, in `store.ts`: the actions `addFilter(side)`, `removeFilter(side, index)`,
  `setFilterColumn(side, index, column)`, `setFilterCondition(side, index, condition)`,
  `setFilterValues(side, index, values)` and `copyFilter(side, index)`, each through `update`.
- Produces, in `hooks.ts`:
  - `useCheckSides` adds `filters` per side
  - the `cachedKeyCheck` inputs add both filter lists
  - `useFilterCheck(side): FilterCheck | null` (memoised on sheet and filters)
  - `useColumnSuggestions(side, column): { value: string; rows: number }[]`

- [ ] **Step 1: Write failing tests.**
  - The transitions above, including the Review Focus case for `parseListPaste`: `'FX-LDN\n1,250.00\n\nIR-LDN\n'`
    gives `['FX-LDN', '1,250.00', 'IR-LDN']`.
  - A sheet change keeps `Desk` (respelt `desk` → the sheet's `Desk`) and empties a missing column.
  - Swap, then `toSetupFile`, then `restoreSetup`, then Swap gives the original Setup (Review Focus 3).
  - `messages.test.ts`: RF-17's seven lines and totals, the `1 row` total, and both stranded forms.
- [ ] **Step 2: Run them to see them fail.** Run `TZ=UTC npx vitest run src/ui/state`. Expected: FAIL.
- [ ] **Step 3: Implement**, then enable the `filterLines` cases in `tests/ui/setup-scenarios.test.ts`.
- [ ] **Step 4: Run the tests.** Run `npm test`. Expected: PASS, including every existing `liveKeyCheck` assertion.
- [ ] **Step 5: Commit** with the message `Setup state, store and messages for row filters (F31)`.

---

### Task 7: Row filters section on the setup screen

**Files:**
- Create: `src/ui/components/FiltersPanel.tsx`
- Modify: `src/ui/App.tsx` (place it after `FilesPanel`), the `step` props (`App.tsx` Key Pairs 4 and Compare Pairs 6; `SettingsPanels.tsx` Aggregation 5 and Settings 7; `RunPanel.tsx` 8)
- Test: `tests/e2e/filters.spec.ts` (new), `tests/e2e/support/app.ts` (helpers)

**Interfaces:**
- Consumes: Task 6's store actions and hooks, `RoleWithTag`, `useSideLabels` and `useHeaderOptions`.
- Produces test ids for e2e:
  - `filters-panel`
  - `filters-<side>` (each column)
  - `filters-total-<side>`
  - `filter-<side>-<n>` (each block)
  - `filter-effect-<side>-<n>`
  - `filter-add-<side>`

- [ ] **Step 1: Write failing e2e tests in `tests/e2e/filters.spec.ts`** (Chromium and WebKit), each choosing the
  test folder and loading the RF-09 or RF-17 setups through the existing helpers:
  - the section is step 3 and shows `No filters. Every row of Comparison.xlsx is compared.` before any filter is added
  - adding `Desk` / `Equal to` / `FX-LDN` on Comparison (RF-04 sheets) shows `✓ Keeps 2 of 3 rows.`, the total
    `Keeps 2 of 3 rows`, and the stranded line in the key check
  - loading RF-17 shows its seven effect lines and both totals (Task 5's strings)
  - In list: pasting `"FX-LDN\nEQ-TKY"` gives two tags, and the RF-09 line shows
  - Copy is disabled on RF-17's `Type` filter (Reference has no `Type`), with tooltip
    `Reference.xlsx has no column named Type.`; Copy on `Desk` (RF-09) adds the filter to Reference
  - the value box is hidden for `Is null`
  - Swap moves the filters.
- [ ] **Step 2: Run them to see them fail.** Run `npx playwright test tests/e2e/filters.spec.ts --project=chromium`.
  Expected: FAIL.
- [ ] **Step 3: Implement `FiltersPanel`** following spec §8:
  - a `Section step={3} title="Row filters"` with an `Optional` badge in `actions` and the spec's description
  - a `SimpleGrid cols={{ base: 1, sm: 2 }}`
  - per side: the heading `RoleWithTag` and total
  - an empty state, `Choose a sheet first.` when headers are null, the filter blocks and `Add filter`.

  The `FilterBlock` has:
  - Column: a searchable `Select` of `useHeaderOptions(side)`
  - Condition: a `Select` with `renderOption` showing the hint (spec §4.2/§4.4/§4.5 hints, verbatim)
  - Value control:
    - `Autocomplete` with `renderOption` showing `value · count`, storing only the value
    - or `TagsInput` with `splitChars={[]}` and `onPaste` using `parseListPaste`
    - or `TextInput`
  - Copy as an `ActionIcon` with a `Tooltip`, label `` `Copy to ${otherRole}` `` or the disabled text
  - Remove as an `ActionIcon`, label `` `Remove filter ${n}` ``
  - the effect line as `Text size="xs"`, coloured `orange.9` when it starts with `⚠` and dimmed when it starts with
    `ⓘ` or is incomplete.

  Add `Add filter` focus behaviour (spec §8.2). Renumber the steps.
- [ ] **Step 4: Run the tests.** Run `npx playwright test tests/e2e/filters.spec.ts tests/e2e/keycheck.spec.ts tests/e2e/pairs.spec.ts`
  in both projects, then `npm test`, `npm run typecheck` and `npm run lint`. Expected: PASS. Check the section in the
  browser preview (`.claude/launch.json`) at desktop and 375 px widths, and in dark mode if the theme supports it.
- [ ] **Step 5: Commit** with the message `Row filters section on the setup screen (F31)`.

---

### Task 8: Results Summary and Excel export

**Files:**
- Modify: `src/ui/state/results.ts`, `src/ui/components/results/SummaryPanel.tsx`, `src/export/workbook.ts`
- Test: `src/ui/state/results.test.ts`, `tests/export/export-scenarios.test.ts`, `tests/e2e/filters.spec.ts`

**Interfaces:**
- Consumes: Task 3's `SideSummary.filteredOutRows` and `strandedKeys`, `ResultsSide.filteredOutRows` and
  `hasFilters`.
- Produces, in `results.ts` (`summaryModel`), when `hasFilters(setup)`:
  - in each side's `lines`, `{ label: 'Removed by row filters' }` after `Source rows`, and the label
    `Hidden or filtered rows` becomes `Hidden or filtered in Excel`
  - `keyCounts` entries gain an optional `sub: true`. After each `Only in <label>` line, when its stranded count is
    above 0, add a line labelled `of which match rows the row filters removed from <other label>`
  - `hiddenRowsNote` uses spec §7.4's two texts
  - `settings.filters: { side: Side; number: number; text: string }[]`, where the text is
    `<column> <condition>`, then ` <value>` for one value, or ` <v1>; <v2>` for a list
  - `rowStatusText` accepts `'Filtered out'` and returns it as written.

  Without filters, the model is identical to today's.

- [ ] **Step 1: Write failing tests.**
  - `results.test.ts`: the model for RF-04 (lines, sub-line `of which match rows the row filters removed from Comparison.xlsx` = 1,
    note `Neither sheet has rows hidden or filtered in Excel. The row filters were then applied.`, filter
    `{ side: 'Comparison', number: 1, text: 'Desk Equal to FX-LDN' }`), and an unchanged model for Main.
  - `export-scenarios.test.ts`: RF-16's behaviour, plus the Summary rows below:
    - `Row counts` / `Comparison.xlsx: Removed by row filters` = 1
    - `Key counts` / `Only in Reference.xlsx, of which match rows the row filters removed from Comparison.xlsx` = 1
    - `Run settings` / `Row filter 1: Comparison (Comparison.xlsx)` = `Desk Equal to FX-LDN`, after the Compare Pair
      rows
    - `Note` / `Hidden and filtered rows` = the new note text.
- [ ] **Step 2: Run them to see them fail.** Run `TZ=UTC npx vitest run src/ui/state/results.test.ts tests/export`.
  Expected: FAIL.
- [ ] **Step 3: Implement.**
  - **Export Summary**: refactor `summaryTable` to write `model.rowCounts` and `model.keyCounts` instead of its own
    copies. The labels are identical today, so existing output doesn't change. Write a sub-line as
    `<parent label>, <sub label>`. Add the filter rows.
  - **Annotated Comparison**: look rows up in `side.rows` and then `side.filteredOutRows`. A filtered-out row writes
    `text(displayedKey)`, `text('Filtered out')` and `empty`, then its own `cells`, with blank inserted cells and no
    highlight.
  - **`SummaryPanel`**: indented sub-lines, and a "Row filters" block in Run settings, per side with `RoleWithTag`.
- [ ] **Step 4: Add the e2e checks.** Extend `tests/e2e/filters.spec.ts`: run RF-04 from the screen, check the
  Summary lines and Run settings, export, and read the Annotated Comparison row 3 and the Summary rows with
  `tests/export/read-export.ts`. Run `npm test` and `npx playwright test tests/e2e/filters.spec.ts tests/e2e/results.spec.ts tests/e2e/export.spec.ts`
  in both projects. Expected: PASS.
- [ ] **Step 5: Commit** with the message `Results Summary and export for row filters (F31)`.

---

### Task 9: Docs and full verification

**Files:**
- Modify: `README.md` (feature list), `docs/manual-test-checklist.md` (a Row filters block covering RF-04, RF-09 and RF-17 by hand, and the export), `CLAUDE.md` (Commands: mention `tests/e2e/filters.spec.ts` and the RF scenario group), `docs/phase-5-report.md` §4.11 (tests added and results)

- [ ] **Step 1: Update the docs** listed above.
- [ ] **Step 2: Run the full suite.** Run `npm run check:deps && npm run typecheck && npm run lint && npm test && npm run check:test-data && npm run test:e2e`.
  Expected: all PASS. Then run `npm run gen:test-data && git status`. Expected: clean.
- [ ] **Step 3: Check by hand in the dev server preview:**
  - add Desk Equal to FX-LDN on Comparison only
  - see the stranded-keys line
  - run, and check the Summary and Run settings
  - export, and open the Annotated Comparison sheet.

  Record the outcome in the report.
- [ ] **Step 4: Commit** with the message `Docs and checklist: row filters (F31)`.
