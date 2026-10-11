# Phase 0 report: project setup, test data and expected results

| | |
|---|---|
| Date | 2026-10-11 |
| Branch | `phase-0` (from `main` at `604e9c7`) |
| Status | **Complete, pending the product owner's review.** Phase 1 does not start until the owner approves the scenarios and expected results (SPEC §12). |
| Verified at | the Task 14 fix-round commit (the last code and data change), re-run in full |

This report is for the product owner. It says what Phase 0 built, how it was tested, where it departs from the spec, and which decisions the owner needs to confirm. Most of those decisions settle points that SPEC.md leaves open. They are in "Decisions for the owner to confirm", grouped by topic, and each one says what changes if the owner decides otherwise.

## Contents

1. [What was built](#1-what-was-built)
2. [Tests added and their results](#2-tests-added-and-their-results)
3. [Deviations from the spec, and why](#3-deviations-from-the-spec-and-why)
4. [Decisions for the owner to confirm](#4-decisions-for-the-owner-to-confirm)
5. [Open questions](#5-open-questions)
6. [Notes for later phases](#6-notes-for-later-phases)
7. [How to review](#7-how-to-review)
8. [Phase 0 acceptance checklist](#8-phase-0-acceptance-checklist)

---

## 1. What was built

Phase 0 has no app code. It delivers the project skeleton, a generator for `test-data/`, the generated files, the 149 scenarios of SPEC §13 and their expected results.

### 1.1 Project skeleton and tooling

| Item | What is there |
|---|---|
| Stack | React 19, TypeScript (strict), Vite 8, npm. Mantine is installed but not used yet. |
| SheetJS | `xlsx` 0.20.3 installed from the cdn.sheetjs.com tarball. `npm run check:deps` fails if the lockfile has no `xlsx` package, or if any `xlsx` package (by path, or by `name` under an npm alias) does not come from the CDN; `npm test` runs the same check. |
| ExcelJS | 4.4.0. The generator writes `.xlsx` with it; Phase 5 writes the export workbook with it. |
| Layers | `src/engine/`, `src/folder/` and `src/ui/` exist as empty entry points with a placeholder page. |
| Engine isolation | `tsconfig.engine.json` has no `DOM` lib. ESLint bans in `src/engine/**`: imports from the UI and folder layers, React and Mantine; the globals `window`, `document`, `navigator`, `localStorage`, `sessionStorage`, `showDirectoryPicker`, `Intl` and `self`, also when reached through `globalThis` or `self`; `Date.parse` (also through `globalThis` or as a value); `new Date(...)` with any arguments (`Date.UTC` arithmetic stays allowed); `.toLocale*` and `.localeCompare` calls. A lint self-test has a probe for each banned form, including the holes the final review found (the `../ui` and `../folder` barrels, `new Date()` and `new Date(y, m, d)`, `globalThis.Intl`, `globalThis.Date.parse`, `localeCompare`, `self.document`). ESLint cannot see every indirect route (for example a global held in a variable first), so the engine's tsconfig without the `DOM` lib remains the second guard. |
| Timezones | `npm test` runs Vitest twice, under `TZ=Asia/Kolkata` and then `TZ=UTC` (via `cross-env`). |
| E2E | Playwright runs a smoke test in Chromium and WebKit against the Vite dev server. |
| Python | `.venv` with `msoffcrypto-tool` 6.0.0 (pinned in `scripts/test-data/requirements.txt`), needed to write and read the password-protected workbook. |

TypeScript is pinned to `~6.0.3` rather than the newest major, because `typescript-eslint` 8.71 supports only `typescript <6.1`.

### 1.2 The test-data generator (`scripts/test-data/`)

| Module | Role |
|---|---|
| `model.ts` | The scenario model: Scenario, sheets, cells, files, runs. |
| `setup-schema.ts` | Setup file format version 1 (`<name>.pramaan.json`), as a Zod schema. Phase 3 adopts the same schema. |
| `expected-schema.ts` | The format of `test-data/expected/<ID>.json`, as a Zod schema. |
| `scenarios/*.ts` | One module per §13 group (main, in, ky, du, ag, nu, tx, dt, bl, st, ui, rs, ex). The data is written as TypeScript literals. Only the large dataset (UI-19) is built by a loop. |
| `write-xlsx.ts`, `write-xls.ts`, `write-csv.ts` | Writers. ExcelJS writes `.xlsx`; SheetJS writes `.xls`, because ExcelJS can't. The CSV writer handles each dialect, including a real Windows-1252 table for bytes 0x80–0x9F. |
| `excel-serial.ts` | Date cells as Excel serial numbers from (year, month, day) arithmetic, honouring the 1904 flag. No JS `Date` for calendar dates. |
| `encrypt.ts` / `encrypt.py` | Encrypts `Protected.xlsx` with msoffcrypto-tool. The file is re-encrypted only when its decrypted content changes. |
| `special-files.ts` | `.DS_Store`, `~$Comparison.xlsx`, `._Comparison.xlsx`, `Corrupt.xlsx` and `Archive/Old Comparison.xlsx`. |
| `generate.ts` | `npm run gen:test-data`. Writes the workbooks, CSVs, Setups and `SCENARIOS.md`. It never writes `expected/` or `README.md`, never deletes, and rewrites a file only when its bytes change. |
| `check.ts` | `npm run check:test-data`. The coverage and consistency check (section 2.2). |

Workbook metadata is pinned (created and modified `2026-01-01T00:00:00Z`, author `Pramaan test-data generator`), so the output is byte-identical on every run and under any `TZ`.

### 1.3 The generated test data (`test-data/`)

| File | Contents |
|---|---|
| `Comparison.xlsx`, `Reference.xlsx` | A realistic `Main` sheet (20 rows) and one small sheet per scenario, named after the scenario ID (for example `KY-01`). |
| `Comparison.xls`, `Reference.xls`, `Comparison.csv`, `Reference.csv` | The `Main` data only (C3). |
| `Semicolon.csv`, `Windows-1252.csv`, `UTF-8 BOM.csv`, `Raw Text.csv`, `Errors.csv` | CSV dialects and encodings (IN-04 to IN-07), and error codes held as text (BL-07). |
| `Line endings CRLF.csv`, `Line endings LF.csv`, `Line endings CR.csv` | IN-24. |
| `Dates 1904.xlsx`, `Dates 1904 DT-08.xlsx` | Workbooks using the 1904 date system (IN-15, DT-08). |
| `Protected.xlsx` | Password-protected workbook (IN-08). |
| `Corrupt.xlsx`, `~$Comparison.xlsx`, `.DS_Store`, `._Comparison.xlsx`, `Archive/Old Comparison.xlsx` | A corrupt workbook (IN-09), a lock file (IN-10), and clutter and a subfolder (IN-25). |
| `Large Comparison.xlsx`, `Large Reference.xlsx` | About 1,200 rows per side (UI-19). |
| `Société.xlsx`, `UI-17 Comparison edited.csv` | Single-scenario files (UI-03, UI-25, UI-17). |
| `Main.pramaan.json`, `UI-15 Renamed header.pramaan.json`, `UI-25 Société.pramaan.json` | Setups at the folder's top level, which the app lists under Saved setups (C16). |
| `setups/` | 166 Setups, one per run. They sit in a subfolder so the app never lists them. |
| `SCENARIOS.md` | One `### <ID>` entry per scenario: files, sheets, Setup, the expected outcome in words, and notes and rulings. |
| `expected/` | 149 hand-written JSON files, one per scenario ID. **These are the source of truth.** |
| `README.md` | The Setup format, the expected-file format, what the check verifies, and conventions C1–C19. |

The rest of the SPEC §12 list is covered too: the sheet with an empty row 1 is `IN-19`, and the sheet with merged cells in row 1 is `IN-20`. `.gitattributes` marks `test-data/**` as `-text`, so git never rewrites the CSV bytes.

### 1.4 Scenarios and expected results

| Group | IDs | Kind | What the expected file holds |
|---|---|---|---|
| Inputs and reading | IN-01 to IN-25 | engine, ui, export | `full` results for each dialect and workbook feature; `blocked` validation results (IN-19 to IN-21); folder listings; workbook sheets; IN-06's raw header row |
| Keys | KY-01 to KY-13 | engine | `full` |
| Duplicates | DU-01 to DU-12 | engine, ui | `full`; summaries, the duplicate pop-up and Duplicate Review for DU-09 to DU-12 |
| Aggregation | AG-01 to AG-16 | engine, results-screen | `full`; AG-12 `blocked`; AG-16 drill-down |
| Numbers, text | NU-01 to NU-14, TX-01 to TX-06 | engine | `full` |
| Dates, blanks and errors, statuses | DT-01 to DT-10, BL-01 to BL-07, ST-01, ST-02 | engine | `full` |
| Setup screen | UI-01 to UI-25 | ui | messages, validation failures, live key check lines, folder listings, behaviour steps |
| Results screens | RS-01 to RS-08 | results-screen | references to engine results, plus behaviour steps |
| Export | EX-01 to EX-11 | export | references to engine results, export sheets and file names, behaviour steps; EX-08 `full` |

A `full` expectation is complete. It holds every non-empty source row on both sides (with composite key parts, displayed key, status and the original value of every compare column), every Group, every data issue, every duplicate key with its handling, every results grid row (Key Status, Duplicate Note, All Match, and the values and Match of each Compare Pair), every exception, and the full summary. Every value was reasoned by hand from SPEC.md and written as a JSON literal. No script computes, writes or rewrites anything under `expected/`.

### 1.5 Changes in the final task (Task 14)

- **Tighter checks.** Every `workbookSheets` assertion is checked against the generated file. IN-01 must list the sheets of `Comparison.xlsx`. IN-22 must reference every engine scenario. RS-08 must reference every scenario with a run whose expected grid is known, and EX-07 every scenario with a run that produces a results grid. Section 2.2 has the details.
- **New `headers` assertion.** It pins the exact row-1 header texts of a sheet. IN-06 uses it to prove that no BOM is left in the first header of `UTF-8 BOM.csv`: header matching trims, and trimming also removes a BOM, so without it the results would hide one.
- **IN-05 strengthened.** `Windows-1252.csv` now holds `Banque d’Escompte` (T3003 Counterparty). Its `’` is byte 0x92 (checked with `od`), which Windows-1252 and ISO-8859-1 decode differently, so the Match is TRUE only under a true Windows-1252 decode. The Reference sheet `IN-05` holds the same text. `expected/IN-05.json` was updated by hand: the T3003 Counterparty values in the prepared rows and the grid now read `Banque d’Escompte`, Match TRUE. No count changes.
- **Final review fixes.** The engine lint rules close the holes the final review found (section 1.1). `check:deps` fails without an `xlsx` package and catches npm aliases, and `npm test` runs it. `msoffcrypto-tool` is pinned in `scripts/test-data/requirements.txt`. IN-21 and AG-12 now require their failure messages to name `Compare Pairs` and the row. A new check confirms that every `full` expectation's summary agrees with its own grid, rows, exceptions, duplicates and data issues (section 2.2, item 10); all expected files pass it unchanged.
- **Wording fixes.** UI-19 steps 5–6, the EX-08 Duplicate Note ruling, RS-07 (the key is found by its text), AG-02's description of Notional, and the documented meaning of `folderListing` lists.
- **RS-08 and EX-07.** Their reference lists now follow the rules in section 2.2. RS-08 adds the ui, results-screen and export scenarios whose `sameResultsAs` chain ends at a `full` expectation. EX-07 also adds every scenario with a summary-only run, because EX-07 compares the exported sheet with the screen for every run that produces a results grid.

---

## 2. Tests added and their results

### 2.1 Test files

| File | Tests | What they cover |
|---|---|---|
| `tests/test-data/coverage.test.ts` | 93 | The check against fixture folders, one test per kind of problem it must catch (including each summary count), plus the real coverage test: `checkTestData` on `test-data/` reports **no problems** for all 149 IDs. |
| `tests/test-data/git-tracked.test.ts` | 16 | `git ls-files test-data` includes the clutter files, `Corrupt.xlsx`, `Protected.xlsx`, `Archive/Old Comparison.xlsx`, the single-scenario files and the three top-level Setups (names compared after NFC). |
| `tests/test-data/generate.test.ts` | 17 | Generator pipeline: path guards, `expected/` never written, Setups validated, output planned before writing. |
| `tests/test-data/csv.test.ts` | 12 | CSV bytes: delimiters, quoting, BOM, Windows-1252 (including 0x80–0x9F), CRLF, LF and CR-only endings. |
| `tests/test-data/schemas.test.ts` | 12 | Setup and expected-file schemas accept and reject the right shapes. |
| `tests/test-data/excel-serial.test.ts` | 8 | Serial numbers for both date systems; impossible dates rejected. |
| `tests/test-data/writers.test.ts` | 7 | `.xlsx` and `.xls` round trips read back with SheetJS: formulas without a cached value, the 1904 flag, merges, hidden rows, number formats, error and boolean cells. |
| `tests/test-data/determinism.test.ts` | 4 | The generator gives byte-identical output twice and under both timezones. The encrypted workbook is compared by its decrypted content. |
| `tests/lint/engine-restrictions.test.ts` | 22 | Each banned form in the engine is reported by the expected rule; plain code, `Date.UTC` and imports inside the engine are accepted. |
| `tests/tooling/check-deps.test.ts` | 5 | `check:deps` passes on the real lockfile and fails on a registry `xlsx`, on a lockfile without `xlsx`, and on an `xlsx` npm alias. |
| `src/engine/index.test.ts` | 1 | Placeholder engine test, run under both timezones. |
| `tests/e2e/smoke.spec.ts` | 1 × 2 browsers | The page loads in Chromium and WebKit. |

### 2.2 What `npm run check:test-data` verifies

1. Every §13 ID has exactly one Scenario, a `### <ID>` heading in `SCENARIOS.md` and an `expected/<ID>.json` that matches the schema. There are no extra IDs.
2. Every run's Setup file exists, matches the Setup schema and equals the Scenario's run. Every run named in an expected file exists.
3. Every file and sheet a Setup names exists (names compared after NFC). The exceptions are files that are unreadable by design, and runs marked `allowMissing` (validation scenarios about a deleted sheet or a replaced file).
4. In `full` expectations, every row number is a non-empty row of that side's sheet, and every header exists in row 1.
5. In `full` expectations, the structure matches the Setup: Groups appear exactly on aggregated sides, there is one duplicate handling entry per repeating side, `mismatchesByColumn` lists each Compare Pair, and the grid and exception columns follow the order of the Compare Pairs.
6. Every run of an engine scenario has an expectation.
7. *(new)* Every `workbookSheets` assertion equals the generated file's sheet names, in order. Every `headers` assertion equals the generated sheet's row-1 texts, compared code unit for code unit, with a CSV decoded as the app decodes it (exactly one BOM stripped).
8. *(new)* Lists that must name every scenario of a kind are complete, so they cannot go stale. IN-01 must have a `workbookSheets` assertion for `Comparison.xlsx`. IN-22's `references` must be every engine scenario except IN-22. RS-08's `references` must be every scenario, other than RS-08 and EX-07, with a run whose expectation is `full` or whose `sameResultsAs` chain, followed to its end, ends at a `full` expectation (a run whose expected grid is known). EX-07's `references` must be every scenario, other than RS-08 and EX-07, with a run whose expectation is `full`, `sameResultsAs` (any target) or `summary` (a run that produces a results grid).
9. No orphan files: every file under `test-data/` must be one the generator or the author produces.
10. *(new)* In every `full` expectation, the summary agrees with the expectation's own entries: found and Only in Comparison keys from the grid; Only in Reference keys from the distinct Reference keys (and one exception each); excluded keys from the duplicates; not-used rows from the prepared rows; mismatches per column and All Match FALSE from the grid; data issue counts by type; per side, source rows, compared rows (C12), duplicate keys and duplicate rows. This only counts entries in the file; it applies no SPEC rule. All `full` expectations pass it.

Each new rule in 7 and 8 was written test-first. The fixture tests failed against the old check (15 failures) and pass now.

### 2.3 Final verification

These ran on the final code and data. Summary lines are copied from the output.

| Command | Result |
|---|---|
| `npm run gen:test-data`, then `git status --porcelain` | `test-data: generated`; status output empty (regeneration changes nothing) |
| `npm run check:test-data` | `test-data: no problems` |
| `npm test` (TZ=Asia/Kolkata) | `Test Files  11 passed (11)` / `Tests  197 passed (197)` |
| `npm test` (TZ=UTC) | `Test Files  11 passed (11)` / `Tests  197 passed (197)` |
| `npm run typecheck` | exit 0, no output |
| `npm run lint` | exit 0, no output |
| `npm run build` | `✓ built in 55ms`, exit 0 |
| `npm run test:e2e` | `✓ [chromium] › smoke.spec.ts` / `✓ [webkit] › smoke.spec.ts` / `2 passed (1.4s)` |
| `npm run check:deps` | `check:deps ok (1 xlsx entry, all from cdn.sheetjs.com)` |

---

## 3. Deviations from the spec, and why

No requirement in SPEC.md was changed. The departures below are in how the scenarios are built.

| Deviation | Why |
|---|---|
| **Scenario data goes beyond the §13 table rows** in many scenarios (for example NU-12 `500 DR`, TX-05 `false` against a FALSE cell, DT-07/DT-10 extra rows, BL extra rows, AG-02's lone `-`, date and `#N/A` under Count, AG-13's second error group, KY-07's blank-part collision row). Each one is named "beyond the §13 row" in that scenario's `outcome`. | Each one follows directly from SPEC text, and catches a mistake the §13 row alone would let through. |
| **DU-06 and DU-07 set First and Last occurrence on both sides**, although §13 names only the mode. | This covers a key that repeats only in Comparison, one that repeats only in Reference, and one that repeats on both sides, so the `Reference: …` Duplicate Note and the joined note (C7) are tested too. |
| **DU-10 sets Comparison duplicate handling to First occurrence** (Reference stays Exclude). | It makes "Proceed runs with each side's handling" observable. |
| **ui, results-screen and export scenarios reuse runs** (mostly the `Main` Setup). Their expected files hold references to engine scenarios and structured assertions, not complete results. | Owner decision of 2026-10-10. Every scenario still declares its own run, named after its ID. |
| **UI-08 and UI-18 hold their validation failures in `validation` assertions**, not in `blocked` runs. | It is the same information. Phase 2's validation tests must read both forms. |
| **Runs marked `allowMissing`** (UI-08-files, UI-18-sheet) name a file or sheet that does not exist in that form. | Validation scenarios need a real Setup that refers to a deleted sheet or a replaced file. The e2e test makes the change on a temporary copy of the folder. |
| **`Protected.xlsx` is not byte-identical between runs.** | Encryption uses a random salt. Owner decision of 2026-10-10: the file is re-encrypted only when its decrypted content changes, and the determinism check compares decrypted content. |
| **Some runs that produce a results grid have only a summary expectation**, so no expected grid exists for them: DU-09 and DU-09-aggregated, DU-10, DU-12, UI-05, UI-07, UI-09, UI-12-reference-aggregated, UI-17-edited, UI-19 and `UI-25 Société`, plus RS-07 and EX-09 (`sameResultsAs` DU-12) and UI-13 (`sameResultsAs` DU-09-aggregated). | These scenarios are about the setup screen, the pop-up or Duplicate Review, and a summary was enough for them. RS-08 does not check their grids; EX-07 checks their exported sheet against the screen only. See open question Q5. |

---

## 4. Decisions for the owner to confirm

These settle points that SPEC.md leaves open, or choose between readings of it. Each line says what changes if the owner decides otherwise. Conventions C1–C19 are binding on every expected file. Text marked "ledger" comes from the decision log kept during the phase. The rest are scenario rulings, also written in that scenario's `notes` in `SCENARIOS.md`.

### 4.1 How the test data is organised

| # | Decision | If the owner decides otherwise |
|---|---|---|
| D1 | The conventions below are the phase controller's rulings on open points; there was no plan before Phase 0 began (ledger). | Expected files that depend on a changed convention are reworked by hand. |
| D2 | Expected results are hand-written JSON. The generator writes data, Setups and `SCENARIOS.md` only (ledger). | The split between `SCENARIOS.md` and `expected/` is reworked. |
| D3 | Every Setup names files, sheets and headers that exist, except runs marked `allowMissing` (UI-08-files, UI-18-sheet) and UI-15's top-level Setup, which names a header that does not exist on purpose (ledger, revised in Task 12). | A different way to express missing items is needed, and `check.ts` changes. |
| D4 | Each scenario declares its own uniquely named runs. Scenarios that only reuse `Main` declare a run named after their ID with the `Main` Setup (ledger). | Some Setup files are merged; references change names. |
| D5 | UI-10's Swap is two runs, `UI-10` and `UI-10-swapped`, whose Setup is the exact swap (ledger). | UI-10 becomes a behaviour description only. |
| D6 | `.gitattributes` marks `test-data/**` as `-text` (ledger). | None for results; CSV bytes become unsafe on Windows checkouts. |
| C1 | Source row numbers are physical sheet rows: header = row 1, first data row = 2. In a CSV the header record is 1. Skipped empty rows keep their numbers. | Every row number in every expected file changes. |
| C2 | A CSV's sheet name is the file name without extension (`Comparison.csv` → `Comparison`). | CSV Setups and expected files are renamed. |
| C3 | The `.xls` and `.csv` copies hold only the `Main` sheet. | The generator writes more sheets; IN-02/IN-03 widen. |
| C16 | Every run's Setup is in `test-data/setups/`. Only `Main.pramaan.json` and the UI-15 and UI-25 Setups sit at the top level, where the app lists them. | Setups move; folder-listing assertions (UI-02, UI-21) change. |
| C17 | Test data avoids results that depend on an unruled point (singular/plural messages, multi-line CSV fields, astral Unicode in padded keys, non-integer date serials). A scenario that cannot avoid one records a ruling in its `notes`. | Scenarios can be extended once the points are ruled. |
| D7 | `liveKeyCheck` lines must appear; they are not a complete list (ledger, Task 7). | Each live key check assertion must list every line. |
| D8 | `folderListing` lists are minimums: `listed` = shown and selectable; `unreadable` = shown, marked "Can't read this file", not selectable; `notListed` = absent. `Corrupt.xlsx` and `Protected.xlsx` are `unreadable`, not `notListed` (ledger). | Each listing must name every file, and every later file addition touches four expected files. |
| D9 | `mustMention` strings in validation failures are compared case-insensitively and give the minimum content, not the wording; for a sheet-level failure they name the side or file (ledger, Task 12). | Validation assertions must give exact messages. |
| D10 | IN-01's sheet list for `Comparison.xlsx` and IN-22's references grew as scenarios were added; `check.ts` now enforces both (ledger). | None for results; the lists would be checked by review only. |
| D11 | Validation results of UI-08 and UI-18 are `validation` assertions, not `blocked` runs (ledger; section 3). | Mirrored `blocked` runs are added; Phase 2 reads one form. |

### 4.2 Reading files

| # | Decision | If the owner decides otherwise |
|---|---|---|
| C9 | A value's original value is recorded as stored. A text cell is text even if it reads `#N/A`, `5%` or spaces. A number's display is what Excel shows for its format. Date cells use `dd/mm/yyyy` (`dd/mm/yyyy hh:mm` with a time). | Value representations in most expected files change. |
| R1 | A formula without a cached value is blank, both as the prepared value and as the data issue's value (IN-12, ledger). | IN-12's values and its data issue's `value` change. |
| R2 | When a sheet fails the header row checks (empty or merged row 1), validation reports only that failure for the sheet, not its pair headers as missing (IN-19, IN-20, ledger). Likewise an unreadable file or a missing sheet hides that side's header failures (UI-08, ledger). | IN-19, IN-20 and UI-08 list more failures. |
| R3 | Sheet-level failures carry no row number (IN-19, IN-20; ledger, Task 6). Task 12 extended this to Settings, `no-key-pair` and `no-compare-pair` failures (UI-08; Task 12 report). | Those failures gain a `row`. |
| R4 | "Filtered rows" (IN-13) are hidden rows inside the AutoFilter range (ledger). | IN-13's data changes. |
| R5 | In a 1904-system workbook, a bare number read as a date is a 1904 serial (DT-08, ledger). | DT-08 row D0802 flips. |

### 4.3 Keys and the displayed key

| # | Decision | If the owner decides otherwise |
|---|---|---|
| C5 | The displayed key of a duplicate key is that of its first Comparison row, or of its first Reference row if it has no Comparison rows. | Duplicates entries in DU, KY and EX files change. |
| C11 | Composite key parts in expected files are the normalised values after padding, with the original case kept. Tests compare them case-insensitively. | Key parts are lower-cased or upper-cased in every file. |
| R6 | The displayed key keeps the original text exactly, including trailing spaces, NBSP and zero-width characters (KY-05, KY-12, ledger). | 6 Reference `displayedKey` values in KY-05 and KY-12 change. |
| R7 | A number cell's part of the displayed key is its display text (KY-11 `1.23E+10`), while its key part is the plain number (ledger). | KY-11's displayed key changes. |
| R8 | `Long numeric ID` applies only to number cells (16+ digits, or shown in scientific notation); the same IDs held as text raise no issue (KY-11, ledger). | KY-11 gains issues on its Reference side. |
| R9 | A fully blank key part is `""` in the key parts; each prepared row keeps its own displayed key inside a duplicate key (Task 7). | Key parts and some `displayedKey` values in KY-02, KY-08 to KY-10 and KY-13 change. |

### 4.4 Duplicates

| # | Decision | If the owner decides otherwise |
|---|---|---|
| C6 | Duplicate handling is recorded per repeating side: `Excluded` if the key is excluded (any repeating side set to Exclude, §6.6), otherwise `First row used` or `Last row used`. | Every duplicates entry changes. |
| C7 | Duplicate Note text is `Comparison: first of N rows used`, `Comparison: last of N rows used`, and `Reference: …` likewise. When both sides chose a row, the Comparison note comes first, joined with `; `. | Every Duplicate Note in DU-06, DU-07, DU-10 and EX-08 changes. |
| R10 | An aggregated side reports 0 duplicate keys and 0 duplicate rows. Its duplicate handling value is kept but disabled (DU-09, ledger). | DU-09's summary changes. |
| R11 | Duplicate Review (DU-12, ledger): Key Pair columns may appear in "Same in every row"; that line lists columns in column-layout order; same columns are not shown as columns; stacked rows show Comparison rows first, then Reference rows. | DU-12's and RS-07's Duplicate Review text changes. The §6.7 example fits no single reading (Q6). |
| R12 | DU-06 and DU-07 use First and Last occurrence on both sides, and DU-10 uses First occurrence on the Comparison side (ledger; section 3). | Those scenarios lose the Reference-side and joined Duplicate Notes, or the visible effect of Proceed. |
| R13 | A key excluded as a duplicate forms no Group on an aggregated side, because duplicate handling (§4.7 step 5) comes before aggregation (step 6) (AG-06, ledger). | AG-06 gains a Group `T0603` with rows 5 and 6. |

### 4.5 Aggregation

| # | Decision | If the owner decides otherwise |
|---|---|---|
| C10 | An aggregated result is a number whose display is the shortest decimal form after rounding to 10 dp. The number itself is stored rounded to 10 dp, and tests compare aggregated numbers after rounding both sides to 10 dp. Count is an integer; an all-blank Group is blank (Count 0); a Group with an error is the error. Count counts error values like any other non-blank value; the first-error rule applies only to Sum, Min, Max and Avg (extended in the ledger after Task 9). | AG-14's numbers, and AG-02's Count of the `#N/A` cell, change. |
| R14 | On an aggregated side, every source row stays in the prepared rows with its own original values and its key's status. Groups take their displayed key from the Group's first row. The results grid shows the aggregated value, and its source rows are all the Group's rows (AG-01). | The representation of aggregated sides in every AG file changes. |

### 4.6 Comparison rules

| # | Decision | If the owner decides otherwise |
|---|---|---|
| C13 | In §8 rule 3 (date against number), "a number" includes text readable as a number under §8.2. | DT-07's text-number rows change. |
| R15 | A date-time cell compares by its date part only (DT-05 D0503, serial 46461.75). It is kept because §13 DT-05 describes "a date with a time" (ledger). | Drop row D0503 from DT-05. |
| R16 | Numeric text such as `46461` compared with a date cell is read as a serial (DT-07, ledger). | DT-07's rows flip. |
| R17 | `Rs.` is removed as a whole currency marker, so `Rs. 500` reads 500, not `.500` (NU-03). This is an implementation pointer, not a new rule. | NU-03 changes. |

### 4.7 Data issues

| # | Decision | If the owner decides otherwise |
|---|---|---|
| C8 | Data issues are recorded at preparation for every row of key and compare columns, including rows later excluded or not used. `Excel error value`: one per cell. `Formula without cached value`: one per cell. `Blank key` and `Partly blank key`: one per row, `column` = the blank Key Pair headers joined with `, `. `Long numeric ID`: one per key column, all its rows. `Merged cell in compare column`: one per range. `Possible decimal comma`: one per compare-column cell (key columns never). `Non-numeric value in aggregated column`: one per cell, only in Sum/Min/Max/Avg columns on an aggregated side. | Data issue lists in many files change. |

### 4.8 Results model and summary

| # | Decision | If the owner decides otherwise |
|---|---|---|
| C4 | Grid row order is the Comparison source order of each key's first row (for a Group, its first row). | Grid order in every file changes. |
| C12 | Summary compared rows: Comparison = Found + Only in Comparison keys; Reference = Found + Only in Reference keys. Duplicate keys and rows are counted per side. | Every summary changes. |
| C14 | Exceptions label each Reference compare value with the Compare Pair's Comparison header. | Exception labels change where headers differ (`Main`). |
| C18 | `sameResultsAs` means the same prepared row numbers, key parts, displayed keys and statuses, skipped empty rows, display text of every value, data issues, duplicates, grid, exceptions and summary counts. Value *types* may differ (a CSV holds only text). A CSV's final line ending does not create an empty record (ledger, after Task 5). | Phase 1 and 2 harnesses compare `.xls` and `.csv` runs differently (IN-02, IN-03, IN-24). |
| C19 | Array order: prepared rows in source order; grid per C4; exceptions in Reference source order; duplicates by the row that gives the displayed key; data issues by side, row, column. Data issues and duplicates are compared order-insensitively. | Readability only; no result changes. |

### 4.9 Setup screen

| # | Decision | If the owner decides otherwise |
|---|---|---|
| R18 | `header-repeated-in-table` is reported once per repeated header and side, on the later row; `header-in-both-tables` is reported once, on the Compare Pairs row, and the message also names Key Pairs (UI-08, ledger). | UI-08's failure list changes. |
| R19 | Loading a Setup restores an empty aggregation function as empty; the Sum default applies only when the user enables the column (UI-08, ledger). | UI-08/UI-14 behaviour changes. |
| R20 | An empty Threshold field fails as `threshold-invalid`; it is not read as the default 0 (UI-08, ledger). | UI-08 loses that failure. |
| R21 | The live key check's unique line gives the Comparison count first, with a thousands separator: `✓ Key is unique in both files (1,204 and 1,198 rows)` (UI-11, UI-19, ledger). | Live key check assertions change. |
| R22 | UI-17, UI-18 and UI-08-files have static runs that are the state after the edit, with the replacement file under its own name; the e2e test copies those bytes over the original. In read-only folder mode the change is seen only after **Choose folder again** (Task 12). | Those scenarios need a different mechanism. |
| R23 | UI-19's 100 ms long-task assertion was dropped: the spec asks only for the 300 ms live key check update (ledger). | UI-19 gains a timing assertion. |

### 4.10 Results screens and export

| # | Decision | If the owner decides otherwise |
|---|---|---|
| C15 | The export file name uses file names without extension: `Comparison_vs_Reference_YYYYMMDD_HHMM.xlsx`. | EX-01's pattern changes. |
| R24 | `YYYYMMDD_HHMM` is the local date and time at which **Export to Excel** is clicked (EX-01, ledger). | EX-01's test clock changes. |
| R25 | The Annotated Comparison `Key` is the row's own displayed key, and sheet row n holds source row n, so a skipped empty row stays in place with every cell blank (EX-08, ledger). | EX-08's sheet rows shift. |
| R26 | On the Annotated Comparison, the row used for a key carries the grid's Duplicate Note, even when the note is about the other side (`expected/EX-08.json` on run DU-06: row 6 `T8603` shows `Reference: first of 2 rows used`) (Task 14). | EX-08's DU-06 assertion changes. |
| R27 | Duplicates sheet: `Key` is the row's own displayed key; `Differing Columns` lists the differing headers in layout order, joined with `, `, and is blank when nothing differs; every layout column is shown in full; the other side's single row of a duplicate key is included; every row of an excluded key has `Handling Applied` `Excluded`; rows are ordered by key, then Comparison before Reference (EX-09, KY-13). The per-row `Key`, `Differing Columns`, the included single rows and `Excluded` on every row are ledger rulings (Tasks 7 and 13); full layout columns and the row ordering come from the Task 13 report. | EX-09's sheet changes. |
| R28 | EX-06 does not assert amber on the Annotated Comparison's `Only in Comparison` cells: §9.4 asks only for light red FALSE cells there (ledger). | EX-06 gains an assertion. |
| R29 | RS-08 covers every run whose expected grid is known (a `full` expectation, directly or at the end of a `sameResultsAs` chain). EX-07 covers every run that produces a results grid, comparing the exported sheet with the screen, and also with the expected grid where one is known. `check.ts` enforces both lists (ledger, Task 14 fix round). | The lists and the check change. |

### 4.11 Ledger rulings about the process

These are recorded for completeness; they change no expected result.

- Task 2's and Task 3's small check gaps were fixed in Task 4, before authoring started, so they guarded every authoring task.
- Several authoring tasks took extra reviewer points in their fix rounds while the implementer was still working on them (KY-07's blank-part collision row, so a missing `|` escape is caught; DU-05's Reference rows written in lower case so C5 is observable; AG-02's Count edge cases; UI-19, UI-08 and UI-18 wording).
- Task 14 took the remaining small items listed in this report (checks, IN-05, IN-06, wording) so the owner reviews one consistent set.

---

## 5. Open questions

These points are unruled. The test data avoids depending on them, so no expected result needs to change until the owner rules.

| # | Question | Where it matters |
|---|---|---|
| Q1 | **Singular wording.** With exactly one duplicate key, the pop-up would say "There are 1 duplicate keys …", and the live key check "⚠ 1 keys repeat …". Should these be singular? | KY-02, KY-09, KY-13, AG-06 and DU-12's Reference side each have one duplicate key; no assertion uses their text. |
| Q2 | **Pop-up total when a key repeats on both sides.** Is it counted once or once per side? | DU-12 and RS-07 click Proceed without checking the text; DU-10's data avoids it. |
| Q3 | **Exceptions for an aggregated Reference side.** §9.3 says an exception row lists the Group's source rows. No scenario has an aggregated Reference side with an `Only in Reference` key. | Coverage gap; add a scenario if wanted. |
| Q4 | **`\|` escaping (KY-07).** Padding makes every non-blank part of a Key Pair the same length, so a missing escape can collide only through blank parts. KY-07 includes such a collision row; Phase 1 should also unit-test the escape directly. | KY-07. |
| Q5 | **Summary-only runs.** These runs produce a results grid but their expected file holds only a summary: DU-09, DU-09-aggregated, DU-10, DU-12, UI-05, UI-07, UI-09, UI-12-reference-aggregated, UI-17-edited, UI-19 and `UI-25 Société`; RS-07 and EX-09 give the same results as DU-12, and UI-13 as DU-09-aggregated. RS-08 does not check their grids, and EX-07 checks their exported sheet against the screen only. Does the owner want `full` expectations for some or all of them, or accept summary-only? | The listed scenarios, RS-08, EX-07. |
| Q6 | **§6.7 example.** `Same in every row: Counterparty, Currency, Book` leaves out the Trade ID key column, which is the same on every row, but lists Book, also a key column, last. It fits no single reading. R11 is the reading used. | DU-12, RS-07. |
| Q7 | **Not asserted, open in the spec:** the Duplicate Note, `_Reference` and `_Match` cells of `Duplicate (not used)` and `Duplicate (excluded)` rows on the Annotated Comparison; `Handling Applied` on the non-repeating side's row of a First/Last occurrence key; the number format of aggregated results in the export; how a date-time cell is exported; the Source Row format for several rows; the Summary sheet layout; the hidden-rows note when nothing is hidden; filter combinations; how a row count of 0 is shown; the order of lists on the results screen. | RS and EX scenarios. |
| Q8 | **UI-04 preview.** Does "the first 5 rows" count the header record? Record 6 is not asserted. | UI-04. |
| Q9 | **DU-09 save.** "Save gives the same file" assumes Phase 3 saves the disabled duplicate handling value of an aggregated side as it is. | DU-09. |

---

## 6. Notes for later phases

**Phase 1 (reading and preparing)**

- Read workbooks with SheetJS `sheetStubs: true`. A formula without a cached value comes back as a stub (`t: 'z'`, `f` set, `v: 0`). IN-12's T7003 (Reference 0, expected FALSE) catches a reader that takes that `v: 0` as a number.
- CSV delimiter detection must count only delimiters outside quoted fields. `Comparison.csv` quotes `"1,250,000.00"`, and IN-04's record 2 has unquoted commas inside `1,250,000.00` while every record has 3 semicolons.
- Strip exactly one BOM when decoding a CSV. `TextDecoder` already strips one by default, so stripping another by hand removes two. (`check.ts` uses `ignoreBOM: true` and strips one itself.) IN-06's `headers` assertion pins the raw header row.
- Compare `.xlsx` runs with `.xls` and `.csv` runs by display text, not value type (C18).
- Phase 1 scenario tests read `full` expectations; `sameResultsAs` runs point at another run's expectation, possibly through a chain (UI-04 → Main-csv → Main).
- The engine lint rules were tightened at the end of Phase 0 (barrel imports, `new Date` in any form, `globalThis`/`self` access, `localeCompare`), and `check:deps` now also fails without an `xlsx` entry and catches npm aliases. Lint still cannot follow a global stored in a variable first; review engine code for that, and keep `tsconfig.engine.json` free of the `DOM` lib.

**Phase 2 (validation, duplicates, aggregation, comparison)**

- Validation failures appear in two forms: `blocked` runs (IN-19 to IN-21, AG-12) and `validation` assertions (UI-08, UI-18). Read both.
- Compare aggregated numbers after rounding to 10 dp (C10).
- Validation coverage is one-sided in places: the Reference-side and Compare Pairs variants of `pair-missing-header` and `header-repeated-in-table` are not in the test data. Add unit tests.

**Phases 3 to 5 (UI, results, export)**

- Setups in `test-data/setups/` are never listed by the app (C16). E2E tests must load them through the "setup file picked from disk" path. Only `Main.pramaan.json` and the UI-15 and UI-25 Setups are listed.
- Behaviour assertions prescribe test mechanics (OPFS handles, wrapping a handle to deny write access, init scripts, temporary copies of the folder). Phase 3 implements them.
- `allowMissing` runs never assert that the named file or sheet is actually missing; the e2e test makes the deletion or replacement on a temporary copy.
- DU-12's Duplicate Review never shows a Key Pair column as a column (its key column is the same on every row), so layout step 1 of §6.7 is covered only through the order of the Same line. Add a Phase 3 unit test for it.

**Test data upkeep**

- Never re-save `Comparison.xlsx` from Excel. Excel recalculates IN-12's formulas when it opens the file, and saving would give them cached values, so IN-12 would stop testing anything. Regenerate instead.
- `npm run gen:test-data` and the determinism tests need `.venv` with `msoffcrypto-tool` (`python3 -m venv .venv && .venv/bin/pip install -r scripts/test-data/requirements.txt`, which pins `msoffcrypto-tool==6.0.0`).
- After regenerating, `git status` must be clean; `git-tracked.test.ts` fails if a global git exclude hides a clutter file.
- Tooling: `npm audit` reports 2 moderate issues in `uuid` via ExcelJS 4.4.0 (the only fix offered is a downgrade). Review before Phase 5's export. `package.json` has no `engines` field (Vite 8 needs Node 20.19 or later).

---

## 7. How to review

1. Start with `test-data/SCENARIOS.md`. It has one entry per §13 ID: the files and sheets used, the Setup, the expected outcome in words, and any ruling in the notes.
2. For any scenario, open `test-data/expected/<ID>.json`. Its format is described in `test-data/README.md` ("Expected-file format") and defined in `scripts/test-data/expected-schema.ts`.
3. The input data is in `test-data/Comparison.xlsx` and `test-data/Reference.xlsx` (sheet named after the scenario ID) or in the file the entry names. **Open them read-only, and never save `Comparison.xlsx` from Excel** (section 6).
4. The Setup of each run is `test-data/setups/<run>.pramaan.json` (or the top-level file for `Main`, UI-15 and UI-25).
5. The decisions in section 4 are the points most likely to need a ruling. If the owner changes one, the expected files that depend on it are reworked by hand; a script never rewrites them.
6. To regenerate and check: `npm run gen:test-data`, then `npm run check:test-data`, then `git status` (expect no changes). `npm test` runs every check under both timezones.

---

## 8. Phase 0 acceptance checklist

- [x] Every scenario in Section 13 is covered by files, a Setup and expected results. `npm run check:test-data` reports no problems for all 149 IDs, and the coverage test requires every ID.
- [x] The test data can be regenerated from the script. `npm run gen:test-data` followed by `git status --porcelain` shows no changes, and the determinism tests pass under both timezones.
- [ ] **The product owner has reviewed and approved the scenarios and expected results.** *Pending.* Phase 1 does not start before this.
