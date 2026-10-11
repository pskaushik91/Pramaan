# Phase 2 report: validation, duplicate handling, aggregation and comparison (engine)

| | |
|---|---|
| Date | 2026-10-11 |
| Branch | `phase-2` (from `main` at `d9490cd`) |
| Status | **Complete. Signed off by the product owner on 2026-10-11.** Every Phase 2 acceptance item is met (section 7), and the decisions in section 4 stand as written. |

This report is for the product owner. It covers what Phase 2 built, how it was tested, where it departs from the spec, and the points the spec leaves open that Phase 2 had to decide. The owner delegated small spec-open decisions to the developer; each one is listed in section 4 with what changes if the owner rules otherwise. **No expected result in `test-data/expected/` was changed**, and every expected result the engine can now produce matched on the first full run.

## Contents

1. [What was built](#1-what-was-built)
2. [Tests added and their results](#2-tests-added-and-their-results)
3. [Deviations from the spec, and why](#3-deviations-from-the-spec-and-why)
4. [Decisions on points the spec leaves open](#4-decisions-on-points-the-spec-leaves-open)
5. [Open questions](#5-open-questions)
6. [Notes for later phases](#6-notes-for-later-phases)
7. [Phase 2 acceptance checklist](#7-phase-2-acceptance-checklist)

---

## 1. What was built

Phase 2 covers the engine side of Run (SPEC §4.7), validation (§4.8), the duplicate counts for the confirmation pop-up (§6.5), duplicate handling (§6.6), aggregation (§7), comparison (§8) and the results model behind §9: summary counts, grid rows, Duplicate Notes, duplicates, exceptions and data issues. There is still no UI.

### 1.1 New engine modules (`src/engine/`)

Each rule the spec uses in several places is implemented once:

| Module | What it does | SPEC |
|---|---|---|
| `numeric.ts` | **Reading a value as a number**: the seven cleaning steps in spec order (spaces; one currency marker, including every ISO 4217 code and `Rs`/`Rs.`; decimal-comma detection, then thousands separators; accounting brackets; trailing minus; trailing `%`; scientific notation), the lone dash, **placeholders** and the **blank rule**. Rounding to 10 decimal places. | §8.2, §8 rule 2 |
| `compare.ts` | **The order of comparison rules** (error → blank → date → number → text) and `valuesMatch`, the one function every match decision goes through. Dates compare by calendar date only, with no Threshold or Ignore sign; a bare number against a date-like value is read as a serial of its own workbook's date system. | §8, §8.1–8.4 |
| `aggregate.ts` | Sum, Count, Min, Max and Avg for a Group: signed numbers, numbers stored as text, the lone dash as 0, blanks and placeholders left out, first-error-wins for Sum/Min/Max/Avg, Count of any non-blank value, results rounded to 10 dp and shown in their shortest form. | §7, C10 |
| `validate.ts` | Every §4.8 check on the pairing tables, Settings and aggregation, all reported together. Each message names the table (or sheet), the row and the problem. | §4.8 |
| `duplicates.ts` | Duplicate counts for the pop-up, and duplicate handling: Exclude (with the cross-side rule), First and Last occurrence, the Duplicate Note text and the handling applied per side. | §6.5, §6.6, C6, C7 |
| `results.ts` | The results model: every source row's status, the Groups of an aggregated side (with their source rows, for drill-down), the grid, exceptions, duplicates with handling, data issues and the summary counts. | §8.5, §9.1–9.3 |
| `run.ts` | The Run pipeline with its pause for the duplicate pop-up: `startRun` (re-read, validate, prepare, count duplicates) and `finishRun` (handle duplicates, aggregate, compare). `runComparison` does both for callers with nothing to confirm. | §4.7 |

`prepare.ts` now also records the two remaining data issue types, `Possible decimal comma` and `Non-numeric value in aggregated column` (convention C8: at preparation, for every row, including rows later excluded or not used). `loadSheets` was split so `loadSide` reads one side; Run uses it to keep validating the other side when one side's file or sheet fails.

### 1.2 How Run works now

```
startRun(setup, files)
  ├─ loadSide × 2      file can be read · sheet exists · row 1 header checks
  ├─ validateSetup     pairing tables · aggregation · Settings   (every failure at once)
  ├─ prepare           unmerge · skip empty rows · keys · duplicate keys · data issues
  └─ duplicateCounts   → the UI shows the pop-up when total > 0; Cancel ends the run
finishRun(setup, prepared)
  └─ buildResults      duplicate handling → aggregation → comparison → results model
```

Everything returned is a plain object, so Phase 3 can move the engine into a Web Worker without changes. The run's date and time is not part of the engine (the engine bans `new Date`); the UI stamps it when Run is clicked.

### 1.3 The results model in brief

| Part | Contents |
|---|---|
| `comparison`, `reference` | The prepared side, with each row's `status` (`Found`, `Only in Comparison`, `Only in Reference`, `Duplicate (excluded)`, `Duplicate (not used)`) and, on an aggregated side, its `groups` (displayed key, source rows, aggregated values). |
| `grid` | One row per Comparison key that is `Found` or `Only in Comparison`, in Comparison source order: displayed key, key status, Duplicate Note, All Match, and per Compare Pair the Reference value, Comparison value and Match; plus each side's source rows for drill-down. |
| `exceptions` | `Only in Reference` keys in Reference source order, with their source row (or a Group's rows) and the Reference compare values. |
| `duplicates` | Every duplicate key with the sides it repeats on, its rows on each side and the handling applied (`Excluded`, `First row used`, `Last row used`). |
| `dataIssues` | All eight issue types. |
| `summary` | Row counts per side (source, compared, duplicate keys and rows, hidden rows), key counts, mismatches per compare column, keys with All Match FALSE, data issues by type. |

---

## 2. Tests added and their results

### 2.1 Test files

| File | Tests | What they cover |
|---|---|---|
| `src/engine/numeric.test.ts` | 20 | Every §8.2 cleaning step with positive and negative cases: each currency symbol, ISO codes at start and end in any case, `Rs`/`Rs.`, non-ISO three-letter text (`TBC`), markers next to signs and brackets, both decimal-comma conditions, Indian grouping, brackets, trailing minus, `%`, scientific notation, the lone dash, placeholders, `NA`, CR/DR, errors, dates and booleans not being numbers; rounding (drift, large values, half away from zero, no `-0`). |
| `src/engine/compare.test.ts` | 35 | Each rule of §8.1–8.4, checked in both orders ("either way round"), every row of the §8.4 table, and **each step of the order of rules**: error before blank, blank before date, date before number (a date against a number ignores the Threshold), number before text, text as the fallback. 1904 serials for a bare number on either side. |
| `src/engine/aggregate.test.ts` | 12 | **Each aggregation function** (Sum, Count, Min, Max, Avg), numbers stored as text, the lone dash, all-blank Groups, non-numeric values, first error in source order, rounding and display, which values are non-numeric for aggregation. |
| `src/engine/results.test.ts` | 19 | Key statuses, grid order and contents, exceptions, summary counts; **each duplicate handling option** (Exclude, First occurrence, Last occurrence), the cross-side rule, joined Duplicate Notes, pop-up counts; Groups with drill-down rows, Ignore sign after aggregation, both sides aggregated, an aggregated Reference exception, an excluded key forming no Group. |
| `src/engine/validate.test.ts` | 21 | **Every §4.8 failure** (section 2.4), including the Reference-side and Compare-Pairs variants that the test data lacks, each checking that the message names the table or sheet, the row and the problem; all failures at once; R2 when one side's file fails. |
| `src/engine/prepare.test.ts` | +6 (41) | `Possible decimal comma` (compare columns only, both sides, never key columns) and `Non-numeric value in aggregated column` (Sum/Min/Max/Avg on aggregated sides only; not Count; one issue per cell). |
| `tests/engine/phase-2-scenarios.test.ts` | 64 | **The Phase 2 acceptance scenarios**: every run of IN-21, DU-04 to DU-08, AG-01 to AG-15 and every NU, TX, DT, BL and ST scenario through the whole engine, compared with the full expected results. IN-23 for full runs. |
| `tests/engine/results-all-scenarios.test.ts` | 94 | Every other run with a known result (Main, its `.xls` and `.csv` copies, IN, KY, DU-01 to DU-03, the UI and EX runs; `full`, `sameResultsAs`, `summary` and `blocked`), the six `validation` assertions of UI-08 and UI-18, and the duplicate pop-up counts of DU-10 and DU-11. |
| `tests/engine/performance.test.ts` | +3 (5) | A full run at 1,000+ rows per side under 2 seconds: as saved, with Last occurrence on both sides, and with both sides aggregated. |
| `tests/engine/preparation-all-scenarios.test.ts` | 88 | Unchanged count; it now also compares the two Phase 2 data issue types (the filter left by Phase 1 is gone). |
| `tests/engine/node-only.test.ts` | +7 (21) | The seven new engine modules import only engine modules. |

`tests/engine/harness.ts` gained `runFull` (Run as the app does it) and projections of the results model onto the expected-file shape. `tests/engine/expect-run.ts` compares one expected run of any scope.

### 2.2 How the scenario tests compare

- **`full` runs:** both prepared sides row by row (row number, key parts case-insensitively, displayed key, **status**, original value of every compare column, typed), the **Groups** of an aggregated side, data issues and duplicates with their **handling** (order-insensitive, C19), the **grid** in order (key, key status, Duplicate Note, All Match, every Reference and Comparison value typed, every Match, source rows), the **exceptions** in order, and the **summary** exactly. Numbers are compared after rounding to 10 decimal places (C10).
- **`sameResultsAs` runs:** the chain is followed to its `full` expectation and compared by display text (C18).
- **`summary` runs:** the summary counts exactly.
- **`blocked` runs and `validation` assertions:** exactly the expected failures (problem, table and row, as a multiset), each failure's `header` where given, the verbatim `message` where SPEC quotes one, and every `mustMention` string.

Before the scenario tests were trusted, six deliberate faults were put into the engine one at a time, and each was caught by the expected results: ignoring the Threshold (NU-09, DT-06 failed), Last occurrence using the first row (DU-07), Avg returning the Sum (AG-05), placeholders not treated as blank (AG-09, TX-06, BL-04), and the cross-side exclusion rule weakened (DU-08). The code was restored after each.

### 2.3 Results

These ran on the final code. Summary lines are copied from the output.

| Command | Result |
|---|---|
| `npm test` (TZ=Asia/Kolkata) | `Test Files  32 passed (32)` / `Tests  852 passed (852)` |
| `npm test` (TZ=UTC) | `Test Files  32 passed (32)` / `Tests  852 passed (852)` |
| `npm run typecheck` | exit 0, no errors (the engine compiles without the DOM lib) |
| `npm run lint` | exit 0, no problems (the engine lint restrictions apply to every new engine file) |
| `npm run build` | `✓ built`, exit 0 |
| `npm run test:e2e` | `2 passed` (smoke test in Chromium and WebKit) |
| `npm run check:deps` | `check:deps ok (1 xlsx entry, all from cdn.sheetjs.com)` |
| `npm run check:test-data` | `test-data: no problems` |
| `npm run gen:test-data`, then `git status --porcelain test-data` | no changes |

Every Phase 0 and Phase 1 test still passes (the 571 earlier tests are part of the 852). A full run at about 1,200 rows per side takes 20–40 ms in Node, including reading both files.

### 2.4 Every §4.8 failure and its tests

| Failure (`problem`) | Unit test (`validate.test.ts` unless named) | Scenario |
|---|---|---|
| A file can't be read (`file-unreadable`) | file-unreadable, with R2 | UI-08 run `UI-08-files` |
| A sheet no longer exists (`sheet-missing`) | sheet-missing | `UI-08-files`, `UI-18-sheet` |
| Row 1 is empty (`row1-empty`) | row1-empty; `sheet.test.ts` | IN-19 |
| Row 1 has merged cells (`row1-merged`) | `sheet.test.ts` (header row checks) | IN-20 |
| A pair row lacks a header (`pair-missing-header`) | Key Pairs/Comparison, Compare Pairs/Reference, blank text, both sides missing | `UI-08` |
| A header is not in row 1 (`header-not-found`) | Compare Pairs/Reference, Key Pairs/Comparison | `UI-18-header` |
| A header appears more than once in row 1 (`header-ambiguous`) | Compare Pairs/Reference, Key Pairs/Comparison | IN-21 |
| No Key Pair (`no-key-pair`) | yes | `UI-08-no-pairs` |
| No Compare Pair (`no-compare-pair`) | yes | `UI-08-no-pairs` |
| A header used twice in a table (`header-repeated-in-table`) | Key Pairs/Comparison, Compare Pairs/Reference (three uses, one failure) | `UI-08` |
| A header in both tables (`header-in-both-tables`) | Reference side, Comparison side | `UI-08` |
| Threshold not a number of 0 or more (`threshold-invalid`) | −1, −0.0001, NaN, Infinity; 0 and 0.5 pass | `UI-08` |
| A Compare Pair without a function (`aggregation-function-missing`) | yes; not checked when no side is aggregated | `UI-08-aggregation` |
| Sum/Min/Max/Avg on a column with no numbers (`aggregation-needs-numbers`) | each of the four functions; a date column on either side; Count exempt; non-aggregated side exempt; what counts as one number | AG-12 |

The messages the engine gives for the test data:

| Run | Message |
|---|---|
| UI-08 | Key Pairs row 3: choose a Comparison header. Every pair needs a Comparison header and a Reference header. |
| UI-08 | Key Pairs row 4: the Comparison header Trade ID is already used in Key Pairs row 1. A header can be used only once on each side of a table. |
| UI-08 | Compare Pairs row 2: the Reference header Book is also used in Key Pairs row 2. A column can't be both a key column and a compare column. |
| UI-08 | Settings: Threshold must be a number of 0 or more. |
| UI-08-files | The Comparison file Corrupt.xlsx can't be read. |
| UI-08-files, UI-18-sheet | The Reference sheet Main no longer exists in Dates 1904.xlsx. |
| UI-08-no-pairs | Key Pairs: add at least one Key Pair. / Compare Pairs: add at least one Compare Pair. |
| UI-08-aggregation | Compare Pairs row 4 (Rate): choose an aggregation function. A side is set to Aggregate by key, so every Compare Pair needs one. |
| UI-18-header | Compare Pairs row 1: the Reference header Notional Amt is not in row 1 of the Reference sheet Main. |
| IN-21 | Compare Pairs row 1: the Comparison header Notional appears more than once in row 1 of the Comparison sheet IN-21, so the column is ambiguous. |
| AG-12 | Compare Pairs row 2: Sum needs numbers, but the Comparison column Counterparty holds none. Choose Count, or a column with numbers. |
| IN-19, IN-20 | The spec's verbatim header row messages (unchanged from Phase 1). |

---

## 3. Deviations from the spec, and why

No requirement in SPEC.md was changed. These points are about scope:

| Point | Why |
|---|---|
| The duplicate pop-up's text, the live key check (§6.4) and the Duplicate Review screen's "same/differ" logic (§6.7) are not built. | They are Phase 3 scope. The engine provides what they need: `duplicateCounts` for the pop-up, `prepare` for the live key check, and `valuesMatch` (with Threshold and Ignore sign) for "same/differ". |
| The "same file and sheet on both sides" warning (§4.2) is not a validation failure. | The spec says the run is allowed; it is a setup-screen warning for Phase 3. |
| The run's date and time are not in the results model. | The engine bans `new Date` (SPEC §11, CLAUDE.md); the UI stamps the time when Run is clicked (Phase 4). |

---

## 4. Decisions on points the spec leaves open

**Owner sign-off, 2026-10-11.** The owner signed off Phase 2 with every decision below standing as written.

None of these changes an expected result. The test data avoids depending on them (C17), and each is pinned by a unit test.

### 4.1 Reading numbers (§8.2)

| # | Decision | If the owner decides otherwise |
|---|---|---|
| N1 | **ISO 4217 codes** are the active alphabetic codes, hard-coded, including fund and precious-metal codes (`XAU`, `CLF`) and both old and new codes during recent changeovers (`ANG`/`XCG`, `ZWL`/`ZWG`, `SLL`/`SLE`). | Edit the list in `numeric.ts`. |
| N2 | **Where a currency marker may sit:** at the start, after any leading signs and brackets (`-$500`, `($500)`, `$-500`), or at the end, before any trailing signs, brackets and `%` (`500 USD`, `(500$)`, `500€-`). Only one is removed: `$500 USD` is not a number. | Change `removeCurrencyMarker`. |
| N3 | **`Rs` is a marker only when not followed by a letter**, so `RSD 500` reads the Serbian dinar code. `Rs.` is removed as a whole (Phase 0 R17). | — |
| N4 | **Decimal comma test:** dots may appear more than once (`1.234.567,8` is flagged), and the one or two digits after the last comma may be followed by `)`, `%` or a sign (`(12,50)`, `12,5%` are flagged). | Narrow the test to the literal examples. |
| N5 | **A value is negative at most once:** `(-500)` and `-500-` are not numbers. `+500` is 500. | Accept double negatives. |
| N6 | **Out-of-range text** such as `1e999` is not a number. | — |
| N7 | **Rounding to 10 dp** is half away from zero (like Excel's ROUND), and never gives −0. | — |
| N8 | **Not numbers:** date cells, booleans and error values (cells or error text). So a date column has no numbers for validation (as §4.8 says) and `TRUE` never matches 1. | — |

### 4.2 Comparison (§8)

| # | Decision | If the owner decides otherwise |
|---|---|---|
| M1 | **A bare number read as a date uses the date part of the serial** (`46461.9` is 15/03/2027) and its own workbook's date system (R5). | — |
| M2 | **A boolean against a date-like value** is FALSE (a boolean is neither date-like nor a number). | — |

### 4.3 Validation (§4.8)

| # | Decision | If the owner decides otherwise |
|---|---|---|
| V1 | **Message wording** (the spec quotes none for these): see section 2.4. Each names the table or sheet, the row and the header, and says what to do. | Reword in `validate.ts`; the tests check content, not wording. |
| V2 | **A pair row with both headers missing** gives one failure per side. | One failure naming both sides. |
| V3 | **Repeated headers** are reported once per header, side and table, on the first row that repeats the header (R18). **A header in both tables** is reported once per header and side, on the first Compare Pairs row that uses it, naming the first Key Pairs row that uses it. | Report every repeat. |
| V4 | **`aggregation-function-missing`** carries the Comparison header (or the Reference header if the Comparison one is empty). | — |
| V5 | **`aggregation-needs-numbers`** is checked on each aggregated side separately, so with both sides aggregated one Compare Pair can fail twice, once per side. The check reads the column after unmerging, over every data row. | One failure per pair. |
| V6 | **When one side's file, sheet or row 1 fails,** only that side's header lookups are skipped (R2). The other side and the table-level checks still run, so the user sees every problem at once. | Stop after the first sheet failure. |
| V7 | **Threshold:** NaN and Infinity are invalid. The UI passes NaN for an empty or non-numeric field (R20). | — |
| V8 | **Order of failures:** sheets, Key Pairs, Compare Pairs, aggregation, Settings. | Readability only. |

### 4.4 Duplicates, aggregation and results

These are numbered G1–G9 so they are not confused with Phase 0's rulings R1–R29, which this report also cites.

| # | Decision | If the owner decides otherwise |
|---|---|---|
| G1 | **Pop-up total** (Phase 0 Q2): Comparison count + Reference count, so a key that repeats on both sides counts once per side. This matches §6.5's example (5 = 3 + 2). | Count such a key once; `duplicateCounts` changes. |
| G2 | **The displayed key of a grid row** is that of the Comparison row used: the chosen row for First or Last occurrence, the first row for a Group. An exception row uses the Reference row used, or the Group's first row. | Use the key's first row even under Last occurrence. |
| G3 | **Grid order** is the Comparison source order of each key's first row (C4), also under Last occurrence. | Order by the row used. |
| G4 | **Grid and exception column labels** are the Comparison header as written in row 1 of the Comparison sheet (as P17 does for data issues). | Use the header as written in the Setup. |
| G5 | **One data issue per cell:** a possible decimal comma in a Sum, Min, Max or Avg column of an aggregated side gives `Possible decimal comma` only, not also `Non-numeric value in aggregated column`. | Record both. |
| G6 | **`Possible decimal comma`** is recorded for every compare-column cell that has one, including Count columns and cells that are never compared as numbers (C8: at preparation). | Record it only where the value is read as a number. |
| G7 | **`Non-numeric value in aggregated column`** includes date cells and booleans in Sum, Min, Max and Avg columns. | — |
| G8 | **The summary also gives hidden rows per side**, for the §9.1 note. | — |
| G9 | **Grid and exception rows keep their composite key**, so Phase 4 can link a Duplicates entry or a grid row to its rows without recomputing keys. | — |

---

## 5. Open questions

No new questions. Phase 0's open questions stand as they were, with this progress:

| # | Question | Status after Phase 2 |
|---|---|---|
| Phase 0 Q1 | Singular wording ("There are 1 duplicate keys", "1 keys repeat") | Still open; it is Phase 3 UI text. |
| Phase 0 Q2 | Pop-up total when a key repeats on both sides | Decided as G1 above (delegated). |
| Phase 0 Q3 | Exceptions for an aggregated Reference side | No scenario, but now unit-tested (`results.test.ts`: the exception lists all the Group's source rows and aggregated values). |
| Phase 0 Q5 | Summary-only runs | Unchanged; their summaries pass. |

---

## 6. Notes for later phases

**Phase 3 (setup screen)**

- Run: call `startRun(setup, files)`. On `ok: false`, show every `failures[i].message` together. On `ok: true`, show the pop-up when `duplicateCounts.total > 0` using `duplicateCounts.comparison` and `.reference`; on Proceed call `finishRun(setup, prepared)`.
- `validateSetup(setup, sheets)` takes the sheets that could be read, so the setup screen can also show failures as the user edits.
- Duplicate Review's "same/differ" (§6.7) should call `valuesMatch` with the Setup's Threshold and Ignore sign. For a remaining (unpaired) column, both values come from the same side, so pass that side's `date1904` for both.
- An empty or non-numeric Threshold field should reach the engine as `NaN` (R20, V7).
- Timing at 1,200 rows per side is about 20–40 ms for a whole run in Node, well under the 100 ms Web Worker threshold. Measure in the browser before deciding on a worker.

**Phase 4 (results screens)**

- The grid, exceptions, duplicates, data issues and summary are in `Results`. Drill-down rows are `grid[i].sourceRows`; the rows themselves are in `results.comparison.rows` and `results.reference.rows`.
- `summary.comparison.hiddenRows` and `summary.reference.hiddenRows` feed the hidden-rows note.

---

## 7. Phase 2 acceptance checklist

- [x] **Scenarios IN-21, DU-04 to DU-08, AG-01 to AG-15, and every NU, TX, DT, BL and ST scenario pass.** `tests/engine/phase-2-scenarios.test.ts`: all 60 scenarios, 62 runs, compared with their full expected results (section 2.2), all passing.
- [x] **Every validation failure in Section 4.8 has a test.** Section 2.4 maps all 14 failures to their unit tests and scenarios; each test checks that the message names the table or sheet, the row and the problem.
- [x] **A full run at 1,000 rows per side takes under 2 seconds in Node.** `tests/engine/performance.test.ts`: about 20–40 ms at 1,204 and 1,198 rows, in three configurations.
- [x] **Every Phase 1 test still passes.** All 571 Phase 0 and Phase 1 tests pass, under both time zones.
- [x] Unit tests for each comparison rule, each step of the order of rules in Section 8, each aggregation function and each duplicate handling option (section 2.1).
- [x] Scenario tests that compare the full results model with the expected results (sections 2.1 and 2.2), for the acceptance scenarios and for every other run with a known result.
- [x] Every test passes under `TZ=Asia/Kolkata` and under `TZ=UTC`, and the engine still runs in Node with no browser APIs.
- [x] **The product owner has reviewed and signed off Phase 2** (2026-10-11).
