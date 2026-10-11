# Phase 1 report: reading and preparing data (engine)

| | |
|---|---|
| Date | 2026-10-11 |
| Branch | `phase-1` (from `main` at `73bc677`) |
| Status | **Complete. Signed off by the product owner on 2026-10-11.** The owner ruled on Q1–Q3 and delegated P1–P19 (section 4); the code follows those rulings. |

This report is for the product owner. It covers what Phase 1 built, how it was tested, where it departs from the spec, and the points the spec leaves open that Phase 1 had to decide. Each decision says what changes if the owner rules otherwise. No expected result in `test-data/expected/` was changed.

## Contents

1. [What was built](#1-what-was-built)
2. [Tests added and their results](#2-tests-added-and-their-results)
3. [Deviations from the spec, and why](#3-deviations-from-the-spec-and-why)
4. [Decisions for the owner to confirm](#4-decisions-for-the-owner-to-confirm)
5. [Open questions](#5-open-questions)
6. [Notes for later phases](#6-notes-for-later-phases)
7. [Phase 1 acceptance checklist](#7-phase-1-acceptance-checklist)

---

## 1. What was built

Phase 1 covers SPEC §3 (reading files), the header row checks and header matching rule (§4.2), merged cells (§5), keys and duplicate detection (§6.1–6.3, §6.8), and the data issues these steps record. It also defines the folder access layer interface. There is still no UI.

### 1.1 The engine (`src/engine/`)

The engine is pure TypeScript. Its only import outside itself is SheetJS. Each rule the spec uses in several places is implemented once, in one module:

| Module | What it does | SPEC |
|---|---|---|
| `types.ts` | Original values (`blank`, `text`, `number` with display text and number format, `date` with calendar date, optional time, display text and serial, `boolean`, `error`). Also the Setup, data issues and validation failures. | §2, §8.6 |
| `text.ts` | **Text cleaning** (non-breaking spaces and tabs become spaces, zero-width characters removed, spaces trimmed, internal spaces kept). **Header matching rule.** NFC name comparison. | §8.1, §4.2, §4.9 |
| `errors.ts` | **Excel error detection**: error cells, and text exactly matching one of the ten codes. | §8.4 |
| `dates.ts` | Calendar dates from Excel serials and the 1904 flag, by integer arithmetic (no JS `Date`). **Date-like text detection** for the three §8.3 formats with an optional time. | §8.3, §11 |
| `numbers.ts` | Number cells as key text (shortest exact form, never scientific notation). Long numeric ID helpers. | §6.1, §6.8 |
| `csv.ts` | CSV decoding (strict UTF-8 with one BOM removed, else Windows-1252), delimiter detection (comma, semicolon, tab, counted outside quotes), and parsing with SheetJS with all type conversion off. | §3, §11 |
| `workbook.ts` | Reading `.xlsx`, `.xlsm`, `.xls` and `.csv` with SheetJS into sheets of original values: cached formula values, formulas without a cached value, number formats and displayed text, date cells, booleans, error cells, merged ranges, hidden rows and the 1904 flag. `listSheets` for the folder scan; `readSheet` for Run. Unreadable files give "Can't read this file". | §3, §11 |
| `sheet.ts` | Header row checks (empty row 1, merged cells in row 1, with the spec's messages verbatim). Unmerge and fill on an in-memory copy. | §4.2, §5 |
| `keys.ts` | Key normalisation steps 1–3, `\|` escaping, composite keys (case-insensitive) and displayed keys. | §6.1, §6.2 |
| `prepare.ts` | `loadSheets` re-reads both files at Run and reports unreadable files, missing sheets and header row failures all at once. `prepare` unmerges, skips empty rows, builds keys (padding each Key Pair across both sides), detects duplicate keys and records data issues. | §4.7 step 3, §6.3, §6.8, §8.6 |

What `prepare` returns, per side: the headers; the key and compare columns; source rows after empty rows are skipped; the skipped rows; hidden rows; and every prepared row. A prepared row holds its row number, every cell after unmerging, its key values, its key parts, its composite key, its displayed key and its compare values. It also returns the key columns that hold long numeric IDs (for the live key check), the data issues and the duplicate keys. Everything is a plain object, so Phase 3 can move the engine into a Web Worker without changes.

Data issues recorded in Phase 1: `Excel error value`, `Formula without cached value`, `Blank key`, `Partly blank key`, `Long numeric ID` and `Merged cell in compare column`. `Possible decimal comma` and `Non-numeric value in aggregated column` depend on reading values as numbers (§8.2) and on aggregation (§7), so they come in Phase 2.

### 1.2 The folder access layer (`src/folder/`)

- `folder.ts`: the `Folder` interface (`list`, `read`, `exists`, `checkWritePermission`, `write`), `FolderReadError`, and the two messages SPEC §3 quotes ("A file has changed since you chose the folder. Choose the folder again." and "Pramaan needs a current version of Chrome, Edge or Safari.").
- `classify.ts`: which top-level files the scan lists. Lock files (`~$…`) and hidden files (`.…`, including `._…`) are ignored. Supported spreadsheets are listed (any case of `.xlsx`, `.xlsm`, `.xls`, `.csv`), and `*.pramaan.json` files are listed as saved setups. Whether a listed spreadsheet can be read is decided by reading it with the engine.

The two implementations, live folder mode and read-only folder mode, belong to Phase 3, whose scope names "both folder modes (Section 3)". Phase 1's scope is "the folder access layer interface, without UI".

---

## 2. Tests added and their results

### 2.1 Test files

| File | Tests | What they cover |
|---|---|---|
| `src/engine/text.test.ts` | 28 | Cleaning (NBSP, tabs, zero-width characters, trimming spaces and line breaks, internal spaces kept), blank text, the header matching rule, ambiguous and blank headers, NFC names. |
| `src/engine/dates.test.ts` | 45 | Day numbers (round trip over 1899–2101), 1900 serials including Excel's 29 February 1900, 1904 serials, time parts, every §8.3 text format with and without a time, and 14 texts that must not read as dates (non-existent dates, two-digit years, other separators). |
| `src/engine/numbers.test.ts` | 5 | Number key text (whole numbers, shortest form, no scientific notation), digit counts, scientific display. |
| `src/engine/errors.test.ts` | 4 | The ten error codes, error cells, error text, and texts that are not errors. |
| `src/engine/csv.test.ts` | 19 | UTF-8, exactly one BOM removed, the Windows-1252 fallback (including byte 0x92), delimiter detection (quotes, IN-04's commas inside values, every line ending), raw text (`00123`, `03/04/2027`, `1.5E+06`, `TRUE`, `5%`, `=1+1`), CRLF/LF/CR-only endings, quoted fields, blank fields, text SheetJS would sniff as HTML. |
| `src/engine/workbook.test.ts` | 22 | Every cell type from generated `.xlsx` files, all ten error codes (`.xlsx`) and the seven BIFF8 codes (`.xls`), merges, hidden rows, the 1904 flag, row 1 when the used range starts lower, `.xls` against `.xlsx`, sheet listing, password-protected, corrupt and non-workbook bytes, missing sheets, NFC sheet names, file types. |
| `src/engine/sheet.test.ts` | 10 | Header row checks and their messages, A1 references, unmerge and fill (vertical, horizontal, block; the sheet itself unchanged). |
| `src/engine/keys.test.ts` | 27 | Each key normalisation step, the §6.1 padding example table, `\|` counted once, `\|` and `\` escaping (Phase 0 Q4), case-insensitive keys, displayed keys. |
| `src/engine/prepare.test.ts` | 35 | Empty rows, merged-cell issues, padding across both sides, blank and partly blank keys, long numeric IDs, error and formula issues, duplicate keys (exact copies, Reference only, both sides, blank keys, padding, aggregated sides, ordering), header lookup, re-read failures. |
| `src/folder/classify.test.ts` | 20 | Listed, saved-setup and ignored file names (IN-08 to IN-10, IN-25). |
| `tests/engine/phase-1-scenarios.test.ts` | 55 | **The Phase 1 acceptance scenarios**, see 2.2. |
| `tests/engine/preparation-all-scenarios.test.ts` | 88 | Preparation of every other run with a known expected result: the AG, NU, TX, DT, BL, ST, DU-04 to DU-12, UI, RS and EX runs. |
| `tests/engine/performance.test.ts` | 2 | Reading and preparing the large workbooks (1,204 and 1,198 rows) in under 1 second. |
| `tests/engine/node-only.test.ts` | 14 | The engine runs in Node with no `window` or `document`, and each engine source file imports only engine modules and SheetJS. |

`tests/engine/harness.ts` loads a run's Setup, reads its files from `test-data/`, prepares it, and projects the result onto the shape of `test-data/expected/`.

### 2.2 How the scenario tests compare

For each Phase 1 scenario the test runs every run in its expected file:

- **`full` runs:** the prepared rows of both sides are compared exactly with the expected rows: source rows, skipped empty rows, row numbers, key parts (case-insensitively, C11), displayed keys and the original value of every compare column, typed. Data issues and duplicate keys are compared regardless of order (C19).
- **`sameResultsAs` runs** (IN-01 to IN-03, IN-08 to IN-10, IN-22 to IN-25): the chain is followed to its `full` expectation, and the comparison uses display text (C18), because a CSV holds only text.
- **`blocked` runs** (IN-19, IN-20): problem, table, the exact message and every `mustMention` string.
- **Assertions:** `workbookSheets` (IN-01, IN-03), `headers` (IN-06, the raw first header without a BOM), `folderListing` (IN-08 to IN-10, IN-25, the top-level scan of `test-data/` with name classification and readability), and "Can't read this file" (IN-08, IN-09).
- **IN-22:** the whole suite runs under both time zones, and a dedicated test checks that Main row 2 keeps Trade Date `2027-03-01` (`01/03/2027`) under each.
- **IN-23:** `Comparison.xlsx` and `Reference.xlsx` are hashed before the scenario tests and again after every Phase 1 run has been prepared; the hashes must match.

What Phase 1 does not compare yet: each row's `status`, the duplicates' `handling`, the grid, the exceptions and the summary. All of them need duplicate handling (§6.6), aggregation (§7) or comparison (§8), which are Phase 2. Phase 2's scenario tests will compare the full expected files.

Before the tests were trusted, removing the zero-padding was checked to make KY-01, KY-02, KY-07 and KY-13 fail, and it did.

### 2.3 Results

These ran on the final code. Summary lines are copied from the output.

| Command | Result |
|---|---|
| `npm test` (TZ=Asia/Kolkata) | `Test Files  25 passed (25)` / `Tests  571 passed (571)` |
| `npm test` (TZ=UTC) | `Test Files  25 passed (25)` / `Tests  571 passed (571)` |
| `npm run typecheck` | exit 0, no output (the engine compiles without the DOM lib) |
| `npm run lint` | exit 0, no output (the engine lint restrictions apply to every new engine file) |
| `npm run build` | `✓ built`, exit 0 |
| `npm run test:e2e` | `2 passed` (smoke test in Chromium and WebKit) |
| `npm run check:deps` | `check:deps ok (1 xlsx entry, all from cdn.sheetjs.com)` |
| `npm run check:test-data` | `test-data: no problems` |
| `npm run gen:test-data`, then `git status --porcelain test-data` | no changes |

Every Phase 0 test still passes (the 197 Phase 0 tests are part of the 571). Preparing the large workbooks takes about 20–40 ms, including reading both files.

---

## 3. Deviations from the spec, and why

No requirement in SPEC.md was changed. These points are about scope:

| Point | Why |
|---|---|
| The folder layer has its interface and the name rules, but not its two implementations. | Phase 1's scope is "the folder access layer interface, without UI"; Phase 3's scope names "both folder modes". The implementations need the DOM and are tested end to end in Phase 3. |
| Phase 1 scenario tests do not compare row statuses, duplicate handling, grids, exceptions or summaries. | They need Phase 2 rules (§6.6, §7, §8). Section 2.2 lists exactly what is compared. |
| `prepare` throws if a Setup header does not name exactly one column. | Validation (§4.8) is Phase 2. From then on Run validates before preparing, so this point is never reached with an invalid Setup. |

---

## 4. Decisions on points the spec leaves open

These settle points SPEC.md leaves open. None of them changes an expected result; the test data avoids depending on them (C17).

**Owner rulings, 2026-10-11.** The owner ruled on Q1–Q3 (section 5) and asked the developer to decide P1–P19. All of P1–P8 and P11–P19 stand as written. P9 is replaced by the ruling on Q1. P10 is confirmed by the ruling on Q2. The "If the owner decides otherwise" column is kept as a record of what each choice affects.

### 4.1 Reading files

| # | Decision | If the owner decides otherwise |
|---|---|---|
| P1 | **Excel files must start with a ZIP or compound-file signature**, or they are marked "Can't read this file". SheetJS otherwise reads arbitrary bytes, such as `._Comparison.xlsx`, as text and makes up a sheet. An `.xls` file that is really HTML or XML (as some systems export) is therefore unreadable. | Allow other `.xls` content through SheetJS's text readers; the risk is listing junk files as readable. |
| P2 | **CSV delimiter detection:** delimiters are counted outside quotes in up to 50 records. The delimiter that appears in the header and has the same count in the most records wins; ties go to the larger header count, then comma, semicolon, tab. A file with none is one column. | Change the rule in `csv.ts`. |
| P3 | **SheetJS sniffing:** a sentinel record is put before the CSV text and dropped after parsing, so a CSV whose first character is `<` is not read as HTML. | None for users; an implementation detail. |
| P4 | **A UTF-8 BOM on a file that falls back to Windows-1252 is removed** (it would otherwise appear as `ï»¿` in the first header). | Keep the three characters. |
| P5 | **A text cell holding an empty string** (for example a formula whose cached result is `""`) is blank. | Keep it as empty text; it would still count as blank in every rule. |
| P6 | **A negative serial with a date format** is read as a number, as Excel shows `#####` for it. Serial 60 in the 1900 system is Excel's non-existent 29 February 1900 and is kept as that date, so no other date shifts. | Rule otherwise. |
| P7 | **A date-time cell's time** is kept to the minute (`hh:mm`, seconds dropped), as C9 describes. | Keep seconds. |

### 4.2 Cleaning, keys and data issues

| # | Decision | If the owner decides otherwise |
|---|---|---|
| P8 | **Which characters count.** Non-breaking spaces are U+00A0, U+202F (narrow) and U+2007 (figure space). Zero-width characters are U+200B, U+200C, U+200D, U+2060 and U+FEFF. | Change the two character sets in `text.ts`. |
| P9 | **Trimming removes spaces and line breaks** (CR, LF, U+2028, U+2029) from both ends, after non-breaking spaces and tabs become spaces. A line break inside a value is kept. *Owner ruling Q1.* The header matching rule trims the same way. | — |
| P10 | **Placeholders in key columns are ordinary text.** A key cell holding `N/A`, `NULL` or `nil` is the key text `N/A`, not a blank part. A row holding only placeholders is not an empty row. *Owner ruling Q2.* | — |
| P11 | **Error text** is text that equals one of the ten codes after surrounding spaces are trimmed. Case matters: `#n/a` is ordinary text. | Match case-insensitively. |
| P12 | **Key padding counts characters as Unicode code points**, so an emoji counts once (C17 kept such data out of the test data). | Count UTF-16 code units. |
| P13 | **`\|` escaping:** in the composite key, `\` becomes `\\` and `\|` becomes `\\|` before the parts are joined. The composite key is internal; it is never shown. | None for users. |
| P14 | **Long numeric ID:** a number cell (not a date) whose integer part has more than 15 digits, or whose displayed text is in scientific notation. This includes a General-format cell that Excel shows as `1.23457E+15`. | Use digits only, or the number format only. |
| P15 | **A date-time cell in a key** shows only its date in the displayed key (`dd/mm/yyyy`, as §6.2 says for date cells). | Show the time too. |
| P16 | **A merged range across several compare columns** gives one `Merged cell in compare column` issue (§5: one per range), whose column names them all, joined with `, ` (as C8 does for blank keys). | One issue per column. |
| P17 | **A data issue's column** is the header text in row 1 of that side's sheet. | Use the header as written in the Setup (they differ only in case or spaces). |
| P18 | **Empty rows after the last data row** are not listed as skipped empty rows. A sheet's used range often runs past the data, and those rows are not part of it. Empty rows between data rows are listed (IN-14). | List them too; IN-14 is unaffected. |

### 4.3 Run-time messages

| # | Decision | If the owner decides otherwise |
|---|---|---|
| P19 | When Run re-reads the files, an unreadable or missing file shows "The Comparison file `<file>` can't be read." and a missing sheet shows "The Reference sheet `<sheet>` no longer exists in `<file>`." The spec gives no wording. These meet UI-08's and UI-18's `mustMention` lists. Phase 2's validation may still refine them. | Reword. |

---

## 5. Open questions, and the owner's rulings

No questions are open. The owner ruled on all three on 2026-10-11:

| # | Question | Ruling | What changed |
|---|---|---|---|
| Q1 | Should trimming (§6.1, §8.1) also remove line breaks at the ends of a value, such as a stray Alt+Enter after an ID? | **Yes.** | `cleanText` and the header matching rule trim CR, LF, U+2028 and U+2029 at both ends as well as spaces (P9). Tests in `text.test.ts`, `keys.test.ts` and `dates.test.ts`. |
| Q2 | Should `N/A`, `NULL` and `nil` in a key column count as blank key parts? | **No: in a key column they are ordinary text.** | Nothing; this was already the behaviour (P10). A test in `keys.test.ts` pins it. |
| Q3 | A text date followed by an impossible time, such as `15/03/2027 25:00`, was not date-like. | **Treat it as a date.** | The time after a text date is never checked, only matched in form (`h:mm`, with optional seconds, fractions, AM/PM, `T`, `Z` or offset). Only the date part is used, as §8.3 says. Tests in `dates.test.ts`. |

Phase 0's open question Q4 (`\|` escaping) is answered: the escape is unit-tested directly in `keys.test.ts`.

---

## 6. Notes for later phases

**Phase 2**

- The run pipeline is: `loadSheets` (re-read, file, sheet and header row failures) → validation (§4.8; Phase 2) → `prepare` → duplicate handling → aggregation → comparison. R2 still applies: a sheet that fails `loadSheets` hides that side's header failures.
- `prepare` gives everything §6.6, §7 and §8 need. Each prepared row keeps its original values (`values`, in Compare Pairs order). Each side keeps its `date1904` flag (R5: a bare number from a 1904 workbook is a 1904 serial). Date values keep their `serial`.
- §8.2 (reading a value as a number) and the order of comparison rules go in their own engine modules, next to `text.ts`, `dates.ts` and `errors.ts`. `Possible decimal comma` and `Non-numeric value in aggregated column` are then recorded in `prepare`'s data issues.
- `tests/engine/preparation-all-scenarios.test.ts` leaves those two issue types out; drop that filter in Phase 2. Phase 2's scenario tests should compare the full expected files (statuses, handling, grid, exceptions, summary), reusing `tests/engine/harness.ts`.

**Phase 3**

- The folder scan is `Folder.list()` → `classifyEntry` → `listSheets` for each spreadsheet. `listSheets` reads only the workbook's sheet list (SheetJS `bookSheets`), so scanning stays fast.
- Preparation takes about 20–40 ms at 1,200 rows per side in Node, well under the 100 ms Web Worker threshold. The live key check (UI-19, 300 ms) should be measured in the browser before deciding on a worker.
- `PreparedSide.longNumericIdColumns` feeds the live key check's long numeric ID line.
- `readSheet` reads the workbook twice: once for the sheet list (NFC matching), once for the one sheet. Cache the file's bytes per scan, not the parsed workbook.

---

## 7. Phase 1 acceptance checklist

- [x] **Scenarios IN-01 to IN-20, IN-22 to IN-25, KY-01 to KY-13 and DU-01 to DU-03 pass at engine level.** `tests/engine/phase-1-scenarios.test.ts`: 55 tests, all passing (section 2.2 lists what is compared).
- [x] **Every test passes under `TZ=Asia/Kolkata` and under `TZ=UTC`.** `npm test` runs the whole suite under each: 571 of 571 pass both times.
- [x] **The engine runs in Node with no browser APIs.** Vitest runs it in a plain Node environment. `tests/engine/node-only.test.ts` checks that the engine imports only itself and SheetJS. `tsconfig.engine.json` compiles it without the DOM lib, and the engine ESLint rules pass.
- [x] **Preparing 1,000 rows per side takes under 1 second in Node.** `tests/engine/performance.test.ts`: 1,204 and 1,198 rows read and prepared in about 20–40 ms.
- [x] Unit tests for every reading and normalisation rule: each CSV dialect and encoding, merged-cell filling, each key normalisation step, padding, `|` escaping and the displayed key (section 2.1).
- [x] Every Phase 0 test still passes.
- [x] **The product owner has reviewed and signed off Phase 1** (2026-10-11).
