# Phase 5 report: Excel export and handover

| | |
|---|---|
| Date | 2026-10-11 |
| Branch | `phase-5` (from `main` at `bdcc16b`) |
| Status | **Complete. Signed off by the product owner on 2026-10-12.** Every Phase 5 acceptance item is met (section 7). The owner tested the app (including in Safari on macOS and the exported workbook in Excel), asked for the changes in §4.4 and §4.5, and signed off. |

This report is for the product owner. It covers what Phase 5 built, how it was tested, where it departs from the spec, and the spec-open points Phase 5 decided under the owner's delegation (section 4). **No expected result in `test-data/expected/` was changed**, and no expected result looked wrong.

## Contents

1. [What was built](#1-what-was-built)
2. [Tests added and their results](#2-tests-added-and-their-results)
3. [Deviations from the spec, and why](#3-deviations-from-the-spec-and-why)
4. [Decisions on points the spec leaves open](#4-decisions-on-points-the-spec-leaves-open)
5. [Open questions](#5-open-questions)
6. [Handover](#6-handover)
7. [Phase 5 acceptance checklist](#7-phase-5-acceptance-checklist)

---

## 1. What was built

Phase 5 adds SPEC §9.4, **Export to Excel**, and the handover documents: the README and a manual test checklist.

### 1.1 Export to Excel

The results screen has an **Export to Excel** button next to **Back to setup**. It writes an `.xlsx` workbook named `<ComparisonFileName>_vs_<ReferenceFileName>_YYYYMMDD_HHMM.xlsx`:

- **Live folder mode with write access:** into the chosen folder. If a file with that name is already there, `_2`, `_3` and so on are added before `.xlsx`, so an earlier export is never overwritten.
- **Read-only folder mode, or write access denied:** as a browser download with the same name.

A notice under the header says where the workbook went: `Exported <name> to the folder.` or `Exported <name> as a download.` If the export fails, it says "The workbook could not be exported. Try again." and the results stay on screen.

The workbook's sheets, in order:

| Sheet | Contents |
|---|---|
| **Summary** | Columns Section, Item, Value. Every count of the Summary panel (row counts per side, key counts, mismatches per compare column, keys where All Match is FALSE, data issues by type), the hidden-rows note, and the run settings: files and sheets, Key Pairs, Compare Pairs with their functions, aggregation and duplicate handling per side, Threshold, Ignore sign and the date and time of the run. Counts and Threshold are number cells. |
| **Results** | The results grid: the same columns, rows, order and highlighting as on screen. |
| **Annotated Comparison** | Only when the Comparison side is not aggregated. A copy of the Comparison sheet after unmerging, with Key, Key Status and Duplicate Note at the front and `<Column>_Reference` and `<Column>_Match` after each compared column (` (2)` added when the sheet already has that header). Sheet row n holds source row n, so empty rows stay in place with blank added columns. |
| **Duplicates** | Every row of every duplicate key from both sides: Side, Source Row, Key, Key Status, Handling Applied, Differing Columns, then the Duplicate Review layout of §6.7 (Key Pair columns, Compare Pair columns, then each sheet's remaining columns). |
| **Exceptions** | The `Only in Reference` keys: Key, Source Row, then the Reference compare values, headed with the Comparison headers (C14). |
| **Data Issues** | Every data issue: Side, Source Row, Column, Original Value, Issue Type. |

**Values** are original values with their original types: numbers as numbers with the source number format, dates as real dates formatted `dd/mm/yyyy`, text as text, booleans as booleans and Excel errors as the text of the code. Aggregated results are numbers. Match and All Match cells are booleans, except `Only in Comparison`, which is text. **Formatting:** light red `#FFC7CE` and light amber `#FFEB9C` as on screen; on every sheet row 1 is bold, frozen and has a filter.

### 1.2 Code

| Where | What |
|---|---|
| `src/export/workbook.ts` | **New.** Builds the workbook with ExcelJS from a finished run (its results, the time Run was clicked, and the sheets it read). It applies no comparison rule: values and matches come from the engine's results model, the Summary lines and grid headers from `src/ui/state/results.ts`, and the Duplicates layout from the engine's `duplicateReview`. No DOM code, so Node tests run it. |
| `src/export/file-name.ts` | **New.** The file name, the time stamp and the `_2`, `_3` suffixes, as pure functions. |
| `src/ui/store.ts` | `exportResults()`: the file name from the local time of the click, write permission checked first (while the click still counts as the user's, since the browser may prompt), the next free name, then the workbook built and written through the folder layer. ExcelJS is loaded only on the first export (`import()`), so it is its own 259 kB (gzipped) chunk and the first page load does not pay for it. |
| `src/ui/components/ResultsView.tsx` | The **Export to Excel** button and the export notice. |
| `vite.config.ts` | `optimizeDeps.include: ['exceljs']`, so the dev server doesn't discover ExcelJS on the first export and reload the page (which would lose the results on screen). |
| `README.md` | **New.** SPEC §11's contents (section 6). |
| `docs/manual-test-checklist.md` | **New.** The manual checklist (section 6). |

No engine or folder-layer code changed. The folder layer already had everything the export needs (`exists`, `checkWritePermission`, and `write` with its download fallback, from Phase 3's setup saving).

---

## 2. Tests added and their results

### 2.1 Unit and scenario tests (Vitest, Node)

| File | Tests | What they cover |
|---|---|---|
| `src/export/file-name.test.ts` | 4 | The file name and time stamp, extensions dropped (C15), the `_2`/`_3` numbering, and picking the first free name. |
| `tests/export/export-scenarios.test.ts` | 168 | Each run's workbook is built as the app builds it, opened with ExcelJS and checked: **EX-04** (the sheets of runs EX-04, UI-12-reference-aggregated, AG-01 and EX-08 in order; header-only sheets; the Summary contents and run settings; Exceptions of EX-04 and EX-08; Data Issues of EX-08). **EX-05** (cell types, values and number formats of Main, BL-06, TX-05, DT-01, AG-01 and EX-08). **EX-06** (exactly the 15 filled cells of Main's Results sheet and the 6 of its Annotated Comparison, EX-08's 2; the F18 header bands and borders; bold, frozen, filtered header rows on every sheet of Main and AG-01). **EX-07** (the Results sheet of all 141 runs with a grid against the screen's text and highlight rules, and against the expected grid where one exists). **EX-08** (Annotated Comparison of EX-08 cell by cell, DU-06, DU-04, IN-16, IN-14). **EX-09** (Duplicates of EX-09 cell by cell, DU-06). |
| `tests/export/read-export.ts` | — | Shared helpers for the Node and e2e tests: a cell's type, value, number format, display text (numbers through SheetJS's number formatter) and fill. |

The Node tests run under both `TZ=Asia/Kolkata` and `TZ=UTC`, like every other Vitest test, which checks that date cells don't shift with the time zone. A mutation check (dropping number formats from the export) made 38 of them fail, so they do detect a wrong workbook. Building the workbook of UI-19 (1,204 grid rows, every sheet) takes about 70 ms in Node, so the export needs no Web Worker.

### 2.2 End-to-end tests (Playwright)

| Spec | Scenarios |
|---|---|
| `export.spec.ts` | **EX-01** (Chromium: written into the folder as `Comparison_vs_Reference_20270401_0930.xlsx` with the browser clock fixed at 09:30 on 1 April 2027 in Asia/Kolkata; exactly one new file; no download; the workbook equals, cell by cell, the one Node builds for the same run; sources unchanged). **EX-02** (Chromium: `_2` and `_3` within the same minute with earlier files byte-identical; and `_2` when the name is already in the folder). **EX-03** (Chromium with write access denied: a download with the same name, the folder unchanged, no error, the same workbook). **EX-11** (WebKit: a download with the same name and the same cells as live folder mode, nothing written to the folder). **IN-23** (both browsers: source file hashes unchanged after a run and an export, and equal to the originals). |
| `network.spec.ts` | **EX-10** (both browsers, against the **built** app served by `vite preview`): from the first page load through choosing the folder, a run, every results tab and Export to Excel, every request is for the app's own files on its own origin (including the lazily loaded export chunk); requests to any other origin are blocked and none is attempted; sources unchanged. |
| `export-results.spec.ts` | **EX-07** (Chromium, as `expected/EX-07.json` says): one test per referenced scenario, 134 scenarios and 141 runs. Each run is loaded from its setup file, run, read from the screen and exported into the folder. The Results sheet must equal the rendered grid cell by cell (text, typed Match cells, fill against the cell's on-screen background), and the expected grid where one is known. UI-19's 1,204-row grid is read by scrolling the grid. |

Test-harness changes: `TestFolder.read` reads the temporary folder on disk in read-only folder mode (so IN-23 hashes the files the browser was given); `readTable` returns each row's index; `readWholeResultsGrid` reads a grid that scrolls in its frame. `playwright.config.ts` starts a second web server: the app built into `dist-e2e/` and served by `vite preview` on port 4173, for EX-10.

### 2.3 Results

Full regression of every phase:

| Command | Result |
|---|---|
| `npm test` (TZ=Asia/Kolkata) | `Test Files  42 passed (42)` / `Tests  1152 passed (1152)` |
| `npm test` (TZ=UTC) | `Test Files  42 passed (42)` / `Tests  1152 passed (1152)` |
| `npm run test:e2e` | `502 passed`, `146 skipped` (Chromium and WebKit, 3.9 min; includes `usability.spec.ts` for F17 and F19 to F21, and the F16 drill-down test). The skips are scenarios that run in one folder mode only: Phase 3's 7, and Phase 5's EX-01 to EX-03 and EX-11 in the other browser and EX-07 in WebKit. |
| `npm run typecheck` | exit 0 (four tsconfigs) |
| `npm run lint` | exit 0 |
| `npm run build` | `✓ built`. Main bundle 540 kB gzipped (unchanged); the export chunk 259 kB gzipped, loaded on the first export. |
| `npm run check:deps` | `check:deps ok (1 xlsx entry, all from cdn.sheetjs.com)` |
| `npm run check:test-data` | no problems |

Every Phase 0–4 test still passes: the 971 earlier unit and scenario tests are among the 1,152, and Phase 3's and Phase 4's e2e tests are among the e2e total.

---

## 3. Deviations from the spec, and why

No requirement was changed.

| Point | Why |
|---|---|
| In read-only folder mode (and when write access is denied) a second export in the same minute is saved with the **same** name, not `_2`. | The app can't see the Downloads folder, so it can't know a file of that name is there (EX-02 tests live folder mode only, for this reason). Browsers add their own suffix to a repeated download name, for example `(1)`. The README and the manual checklist say so. |

---

## 4. Decisions on points the spec leaves open

These were decided under the owner's delegation. None changes an expected result.

### 4.1 File name and where the workbook goes

| # | Decision | If the owner decides otherwise |
|---|---|---|
| F1 | **The time stamp** is the local date and time at which Export to Excel is clicked (the EX-01 ruling), not the time of the run. | Use the run's time: `exportResults` in `store.ts`. |
| F2 | **`_2`, `_3` are added only when the workbook goes into the folder.** The app checks the folder for the name (after Unicode NFC normalisation, as for every file name) only when it has write access. A download always gets the plain name (section 3). | — |
| F3 | **Write permission is checked first**, before the workbook is built, so a browser that needs to ask still sees the click as the user's. If the user refuses, or a write fails with `NotAllowedError`, the workbook is downloaded (the folder layer's existing fallback). | — |
| F4 | **The export notice** reads `Exported <name> to the folder.` or `Exported <name> as a download.`, like the setup notice. It closes with its button, and clears on a new run or on Back to setup. | Other wording. |

### 4.2 Sheets

| # | Decision | If the owner decides otherwise |
|---|---|---|
| F5 | **Summary layout** (unruled): three columns, Section, Item and Value, so the sheet has a real header row to make bold, frozen and filtered (EX-06 asks for that on every sheet). Sections: Row counts, Key counts, Results, Data issues, Note, Run settings. Counts and Threshold are numbers; a Key Pair or Compare Pair is one text cell, `Comparison: Notional; Reference: Notional Amt` (with `; Function: Sum` when a side is aggregated). With no data issues the sheet says `No data issues` with 0. The run's date and time is `dd/mm/yyyy hh:mm` in local time, as on screen (E4). | Another layout. |
| F6 | **Highlighting** on the Results and Annotated Comparison sheets uses the screen's rule (E12): a cell showing FALSE is light red, a cell showing `Only in Comparison` light amber. So the Results sheet always matches the screen (EX-07), a compared value that is itself FALSE (a boolean, as in TX-05) is red as on screen, and the Annotated Comparison's `Only in Comparison` Key Status cells are amber (EX-06 leaves this open). | Fill only Match and All Match cells: `addTable` in `workbook.ts`. |
| F7 | **Annotated Comparison, duplicate rows:** a `Duplicate (excluded)` or `Duplicate (not used)` row has a blank Duplicate Note, `_Reference` and `_Match` (EX-08 leaves them open). The row used for a key carries the grid's Duplicate Note, even when the note is about the Reference side (EX-08 ruling 4). | — |
| F8 | **Annotated Comparison, header clash:** "already exists" uses the header matching rule (§4.2: case and surrounding spaces ignored), checked against the sheet's own headers and the headers already inserted. If ` (2)` is also taken, ` (3)` is used, and so on. | Exact text only. |
| F9 | **Annotated Comparison, skipped rows:** a row skipped as empty keeps its source cells as read (blank, or only spaces) and blank added columns. | — |
| F10 | **Duplicates, Handling Applied** on a row of the side where the key does not repeat: `Excluded` when the key is excluded (EX-09 ruling 4); otherwise blank, because no handling is applied on that side (EX-09 leaves this open). | Show the other side's handling. |
| F11 | **Duplicates, layout:** the Duplicate Review's columns and labels, every column in full (EX-09 ruling 2). When both sheets have a remaining column with the same header (Main's `Currency`), it appears twice, once per side, as on the Duplicate Review screen. | — |
| F12 | **Source Row with several rows** (an aggregated Group in Exceptions, or a merged range in Data Issues): a text cell, the row numbers joined with `, ` as on screen. A single row is a number cell (EX-04). | One row per source row. |

### 4.3 Cell values

| # | Decision | If the owner decides otherwise |
|---|---|---|
| F13 | **Dates** are written as an Excel serial in the 1900 date system with a date number format, so they are real dates without any JavaScript `Date` (§11). The serial is worked out from the calendar date, so dates from a 1904 workbook are converted. A date with a time part keeps it and is formatted `dd/mm/yyyy hh:mm` (EX-05 leaves this open). | Drop the time. |
| F14 | **Number formats:** a number keeps its source format; `General` is not written (Excel's default). Aggregated results have no number format (EX-05 leaves this open). | Give aggregated results the source column's format. |
| F15 | **Column widths** are set from the longest value in each column, between 10 and 60 characters, so the workbook is readable when opened. | — |

### 4.4 Changes after the owner's first test run (2026-10-12)

The owner tested the app and asked for three changes. None changes an expected result.

| # | Change | Why |
|---|---|---|
| F16 | **The drill-down opens on every run**, not only when a side is aggregated. This replaces Phase 4 decision E10, which the owner found looked unreliable: clicking a row opened the panel in one run and not in another, depending on whether a side was aggregated. A side that is not aggregated shows its single source row, as §9.2 says. Clicking any cell of a row opens it, including the pinned Key cell, and so does Enter on a selected row. The hint above the grid now always shows. A new e2e test clicks each kind of cell twice, closing the panel in between, in both browsers. | Owner request. SPEC §9.2 requires the drill-down when a side is aggregated and does not forbid it otherwise; AG-16 still passes. |
| F17 | **The Exceptions section explains itself** (reworded after the second test run to be simpler). In bold: "Keys found only in the Reference sheet". Then: "These keys are in Reference.xlsx · Main but not in Comparison.xlsx · Main, so there was nothing to compare them with. That is why they are not in the Results grid." and "Source Row is the key's row number in the Reference sheet. The other columns show its Reference values for the compared columns." (with the run's own file and sheet names). When the Reference side is aggregated, the last line says Source Row lists the Reference rows that share the key and the values are combined (aggregated). | Owner request: the old one-line description, and the first rewrite, did not make clear what an exception is. |
| F18 | **Results sheet colour coding** (owner ruling, 2026-10-12): the header cells of each compared column's `_Reference`, `_Comparison` and `_Match` columns share a pale colour (blue, green, lavender, teal, then again), and a medium border frames those three columns from the header to the last row. The Annotated Comparison sheet does the same for each compared column and its two inserted columns. Data cells keep only the light red and light amber highlights, so EX-06 and EX-07 hold as written. | Owner request. The owner chose header bands over tinting whole columns, which would have needed EX-06 and EX-07 amended. |

### 4.5 Changes after the owner's second test run (2026-10-12)

| # | Change | Why |
|---|---|---|
| F19 | **An example key under the Key Pairs table.** "Example key", the parts in order (`2 parts, joined with \|: Trade ID \| Book`), then the displayed key of each side's first row with its row number (`T1001\|FX-LDN`, Comparison row 2). It follows the Key Pairs as they are added, removed or reordered: a third Key Pair shows `T1001\|FX-LDN\|Barclays`. | Owner request: show what the composite key will look like. |
| F20 | **The group count in the Aggregation section** (owner ruling: show it in both places). A side set to Aggregate by key shows `Comparison: 20 rows → 20 groups after aggregation` under its toggle. The live key check under Key Pairs keeps the same line, as SPEC §6.4 and the UI-10, UI-11, UI-19 and DU-09 expected results require. The live key check is now worked out once per change and shared by the three places that show part of it, so UI-19's 300 ms limit is unaffected. | Owner request: the message belongs next to the toggle that causes it. |
| F21 | **Scrolling on the results screen.** A new run opens at the top of the page (before, it kept the setup screen's scroll position, so it opened part-way down). Choosing a results tab brings the tab bar to the top of the window with that tab's content below it; the tabs card is at least a window tall, so a short tab no longer makes the page jump. Back to setup opens the setup screen at the top. | Owner request: the page landed mid-way after Run and jumped when tabs were changed. |

While building F21, a one-line React effect returned the result of `window.scrollTo`, which current Chromium returns as a Promise; React then failed on load in Chromium only. The full e2e run caught it before it reached the owner, and it was fixed (the effect now has a block body).

### 4.6 Changes after the owner's third test run (2026-10-12)

The owner asked for three more changes, and ruled on the choices they raised. F22 replaces parts of SPEC §4.9; none of the three changes an expected result in `test-data/expected/`.

| # | Change | Why |
|---|---|---|
| F22 | **One setup per folder, offered when the folder is chosen** (replaces §4.9's "asks for a name" and "ask before overwriting it", and its "lists setup files" by name). Save setup no longer asks for a name. It writes the setup in use (the one last loaded from, or saved to, this folder), else the folder's only setup, else `Pramaan.pramaan.json`, and overwrites it without asking. A folder's saved setups are found **by content**: any top-level `.json` file of 1 MB or less whose `format` is `pramaan-setup`, whatever its name, so a download the browser numbered (`Pramaan.pramaan-2.json`, `Pramaan.pramaan (1).json`) and then moved into the folder is still found. When a folder is chosen and holds saved setups, a pop-up, "Load a saved setup?", asks whether to load the one setup, or which of several to load (newest first, the newest chosen), with **Not now**. Rescan and Choose folder again ask again only when a setup file is new or has changed. Saved setups are listed newest first, with when each was saved, and the one in use is marked. The notice says where the file went: `Saved Pramaan.pramaan.json to the folder <folder>.`, or, in read-only folder mode or with write access denied, that it went to the Downloads folder and should be moved into the folder (replacing any older setup file) before clicking Choose folder again or Rescan. Load setup from disk is unchanged, as §4.9 requires. | Owner request: Save setup did not make clear what it did, and a folder should have one setup that the app offers to load. Browsers number repeated downloads whatever the name, so the app finds setups by content instead of by name (owner ruling). In read-only folder mode the browser can't write into the folder at all, so there the notice is the fix. |
| F23 | **Sheets in the folder panel are a count**: each readable file shows `93 sheets` (or `1 sheet`) as plain text instead of a pill per sheet, which looked clickable. The sheets are listed in step 2's sheet picker. A file that can't be read shows "Can't read this file" as red text. | Owner request: the pills were chunky and looked clickable. The owner chose the count over a collapsible list. |
| F24 | **A note on merged cells.** When the sheet chosen on a side has merged cells outside row 1, a note under the sheet picker says so: `This sheet has 1 merged range (C2:C4). Before comparing, it is unmerged and every cell in it is filled with the merged value.` At most five ranges are named, then `and N more`. Merges in row 1 are left out, because they already block the run with their own message (§4.2). The `Merged cell in compare column` data issue (§5) is unchanged. | Owner request: the app handled merged cells as SPEC §5 says, but did not tell the user. The note is shown when a sheet is chosen, since that sheet's merged ranges are already read then; scanning every sheet of every workbook when the folder is chosen would be slow. |

Tests: unit tests for the save target, the offer rule and the two messages (`src/ui/state/`); scenario tests for the merged-cells note on IN-16, IN-17 and IN-20 (`tests/ui/setup-scenarios.test.ts`); e2e tests for the load pop-up (one setup, several, Not now, none), overwriting without asking, a numbered download found by content (UI-14, UI-24 and three new tests in `setups.spec.ts`), the sheet count and the merged-cells note (`usability.spec.ts`). The e2e folder helper closes the pop-up with Not now unless a test keeps it, because `test-data/` holds three saved setups.

Results after F22 to F24: `npm test` 1,165 tests in each time zone, all passing; `npm run test:e2e` `512 passed`, `146 skipped` (Chromium and WebKit, 4.3 min); type-check and lint clean.

### 4.7 Changes after the owner's fourth review (2026-10-13)

| # | Change | Why |
|---|---|---|
| F25 | **Save setup sits next to Run** (step 7), not in the folder panel's Saved setups. What it saves is unchanged (SPEC §4.9 as amended by F22: files, sheets, Key Pairs, Compare Pairs with their functions, aggregation and duplicate handling per side, Threshold, Ignore sign). Its notice (where the file went, or why it could not be saved) is shown under the two buttons; the load notice stays in Saved setups. The folder panel keeps the list of saved setups, Load, and Load setup from disk, since loading is done right after choosing a folder. | Owner request: Save setup belongs where the setup is complete. Placed at the top, it was offered before any sheet or pair was chosen. |

Tests: `usability.spec.ts` checks that Save setup is in the Run section only, that Load setup from disk stays in the folder panel, and that the save notice appears in the Run section. The e2e `saveSetup` helper reads the notice by its new test id, `save-setup-notice`.

Results after F25: `npm run test:e2e` `514 passed`, `146 skipped` (Chromium and WebKit, 4.3 min); `npm test` 1,164 of 1,165 passing in each time zone. The one failure is the determinism check on `test-data/.DS_Store`, which macOS Finder rewrote in the working copy before this change; the committed file is unchanged. Type-check and lint clean.


### 4.8 Changes after owner feedback (2026-10-14)

| # | Change | Why |
|---|---|---|
| F26 | **Side labels name the files.** Wherever the app or the export describes one side's data, it names the side by a *side label* derived from its file name, instead of the role words: `Only in Q3 Trades`, `Notional_Ledger`, `Q3 Trades: first of 3 rows used`, `⚠ 2 keys repeat in Q3 Trades (5 rows)`, the Side columns, the Duplicates section, Duplicate Review, the drill-down and the Exceptions heading. The label is the file name without its extension; a name that is `Comparison` or `Reference` keeps its extension; names that differ only by extension use the full name; one workbook on both sides adds ` · <sheet>`, and the same file and sheet add ` (Comparison)` / ` (Reference)`. On screen a label over 24 characters is shortened in the middle, with the full label on hover; the export writes it in full. A legend above the results and at the top of the Summary sheet names the file and sheet behind each role. Unchanged: the stored statuses and engine results, the setup screen's headings and field names, Run settings, the export's sheet names and file name, and the setup file format. Design: `docs/superpowers/specs/2026-10-14-side-labels-design.md`. | User feedback: `Only in Comparison` and `Only in Reference` did not say which file was meant, especially after Swap, when the same words stood for the other file. |


Tests: six new scenarios LB-01 to LB-06 (SPEC §13, Side labels; §13 now has 155 IDs). The expected texts that quote setup-screen messages (DU-09, DU-10, DU-12, UI-10, UI-11, UI-19) were rewritten by hand from the amended SPEC; engine-level expected results are unchanged. EX-08's Comparison sheet column `Notional_Reference` is now `Notional_Reference.xlsx`, so the inserted `<Column>_<Reference side label>` header still clashes and keeps the ` (2)` rule tested. A compared value that is itself FALSE stays light red (F6); amber follows the status only.

Results after F26: `npm test` 1,200 of 1,200 passing in each time zone; `npm run test:e2e` `518 passed`, `146 skipped` (Chromium and WebKit, 4.7 min). Type-check and lint clean.

### 4.9 Changes after owner feedback on the setup screen (2026-10-14)

| # | Change | Why |
|---|---|---|
| F27 | **Side labels next to the role words.** Once both sides have a file and a sheet, the setup sections that name a side show its label as a small tag after the role word: the Key Pairs and Compare Pairs column headings (`Comparison header` `Q3 Trades`), Aggregation (`Comparison` `Q3 Trades`) and Duplicate handling (`Duplicate handling: Comparison` `Q3 Trades`). The Run settings pair tables in the Summary panel show the same tags. The tag is the on-screen label (shortened past 24 characters, full on hover) and follows Swap and every file or sheet change. The role words stay, and so do the accessible names of the controls (`Duplicate handling: Comparison`, `Key Pairs row 1 Comparison header`). In the export's Summary sheet the run settings give the role word with the full label in brackets: `Key Pair 1` = `Comparison (Q3 Trades): Trade ID; Reference (Ledger): TradeRef`, `Aggregation: Comparison (Q3 Trades)`, `Duplicate handling: Reference (Ledger)`. | Owner feedback: after F26 the results named the files, but the setup sections still said only Comparison and Reference, so it was not clear which file each setting applied to. |
| F28 | **Threshold description.** The Threshold description under Settings now reads, worded close to ASD-STE100: "The maximum difference between two numbers that still gives a match. Use 0 for an exact match. Threshold applies only when both values are numbers, including numbers in text format, such as "1,000". It does not apply to dates, text, alphanumeric codes, TRUE/FALSE values, blanks or Excel errors." It used to name only dates. SPEC §4.6 says the same. No behaviour changes: this is what the order of rules in SPEC §8 already does. | Owner feedback: the old description named only dates, so users could think Threshold applied to text or codes. |

| F29 | **Exceptions and Duplicates info boxes.** The Exceptions explanation is reworded, close to ASD-STE100 (short sentences, one idea each, active voice, no "so" or "That is why"), and shown in an info box above the table: the heading `Keys found only in <Reference side label>`; "These keys are in **Reference.xlsx · Main** but not in **Comparison.xlsx · Main**. The Results grid does not show them, because there is no row to compare them with.", with the file names in darker text; then a guide to the columns, "Source Row — The row number of the key in `<label>`." and "Other columns — The values in `<label>` for the compared columns." (aggregated: "The rows in `<label>` that have this key." and "The aggregated values in `<label>` for the compared columns."). The Duplicates description sits in the same kind of box, its words unchanged. An empty Exceptions table now reads `No keys are only in <Reference side label>.` instead of `No keys are only in Reference.` (missed in F26). Replaces F17's wording. | Owner feedback: the Exceptions text was correct but read as amateurish, and three loose grey lines did not look clean. |

Tests: `usability.spec.ts` F17/F29 (the info boxes on Exceptions and Duplicates, the strong file names, the column guide) and F29 (the empty Exceptions table on LB-04); `results-scenarios.test.ts` (the wording, plain and aggregated, and LB-05's NFC names); F28 (the description text) and F27 (no tags until both sides are chosen; tags in all four sections; tags swap with Swap; control names unchanged) and the long-label test in `results.spec.ts` (shortened tag with the full label on hover, in the Run settings and on the setup screen), both in Chromium and WebKit; `export-scenarios.test.ts` EX-04's Summary run settings and a new LB-06 test (the export's run settings after Swap).

Results after F27: `npm test` 1,202 of 1,202 passing in each time zone; `npm run test:e2e` `524 passed`, `146 skipped` (Chromium and WebKit, 4.3 min; after F29). Type-check, lint and build clean.

### 4.10 Changes after owner feedback on folder access (2026-10-14)

| # | Change | Why |
|---|---|---|
| F30 | **Read access first in live folder mode.** Choose folder opens the folder with `showDirectoryPicker({ mode: 'read' })`, so Chrome and Edge ask only to let the site view the folder's files. Write access is asked for (`requestPermission({ mode: 'readwrite' })`) when the user first clicks Save setup or Export to Excel, from that click, as `checkWritePermission` already did. Once granted it is not asked again while the page is open. If the user refuses, the file is saved as a browser download, as with write access denied (UI-16, EX-03). `write()` now only checks write access and never asks, so one click gives at most one prompt; before, a refused prompt could be shown a second time for the same click. Read-only folder mode is unchanged. The Choose folder description now reads "Pick the local folder that holds the Comparison and Reference files. Choosing it gives Pramaan view-only access. Pramaan reads them in this browser and never sends them anywhere.", which is true in both folder modes. Its last sentence used to be "Files never leave this computer."; it now says what the app does, which is what EX-10 tests. SPEC §3 is amended. | Owner feedback: some users were wary of giving the app folder access, and the up-front "edit files" prompt was the alarming part. A Choose files option (picking the files without a folder) was weighed and left for later. |

Tests: `folder.spec.ts` F30, in Chromium, with a new `askWrite` fixture that makes write access a prompt the user grants or refuses and counts requests: the picker is asked for `{ mode: 'read' }`; choosing the folder and Rescan ask for nothing; Save setup asks once and saves into the folder, and a later export asks nothing; Export to Excel asks once and saves into the folder; with the prompt refused, Save setup and Export to Excel each ask once and both download, writing nothing to the folder; and, in both browsers, the Choose folder description. Expected results are unchanged.

Results after F30: `npm test` 1,202 of 1,202 passing in each time zone; `npm run test:e2e` `529 passed`, `149 skipped` (Chromium and WebKit, 4.4 min). Type-check and build clean; ESLint clean on `src` and `tests`. The e2e harness mocks the permission calls, so Chrome's real prompts are checked by hand: manual test checklist B1, B4 and B8. Trade-off: a user who saves or exports now sees two prompts (view files at Choose folder, edit files at the first save) instead of one.

### 4.11 Changes after owner request: row filters (2026-10-16)

| # | Change | Why |
|---|---|---|
| F31 | **Row filters per side.** Each side has its own list of row filters, set independently on a new optional setup step 3, Row filters, between Files and sheets and Key Pairs. A row of a side is compared only if it passes every row filter of that side (AND). A filter uses any column of its sheet: a key column, a compare column or neither. The ten conditions are `Equal to`, `Not equal to`, `Contains` (the owner's LIKE), `Does not contain` (NOT LIKE), `In list` (IN), `Not in list` (NOT IN), `Is null`, `Is not null`, `Is null or empty` and `Is not null or empty`. `Equal to` and the list conditions use the comparison rules of §8 with Threshold 0 and Ignore sign off (so `1,000` equals a number cell holding 1000, and `fx-ldn` equals `FX-LDN`). `Contains` is a plain, case-insensitive "contains" on the cell's displayed text, with no wildcards. `Is null` means an empty cell; `Is null or empty` means anything §8 rule 2 treats as blank. The NOT conditions keep blank cells, as Excel does. Filters are applied after empty rows are skipped and before keys are built (new §4.7 step 3.3), so aggregation, duplicates, statuses, data issues, padding and the results all see the kept rows only. Filtered-out rows get a new row status, `Filtered out`, shown only in the Annotated Comparison sheet (§8.5, §9.4). The setup screen shows each filter's effect as it is edited (`✓ Keeps 412 of 1,204 rows.`, warnings for a value that is not in the column, for a contradiction between two `Equal to` filters, and for filters that keep no row), a total per side, and, in the live key check (§6.4), a warning for keys that match only rows the filters removed from the other side. The Summary (screen and export) gains `Removed by row filters`, an `of which match rows the row filters removed from …` line under each `Only in …` line, a changed note, and one Run settings line per filter. Filters are saved in the setup file as format version 2, which is written only when a side has a filter; versions 1 and 2 are read. Swap exchanges the filter lists, and a changed sheet keeps a filter's column wherever the new sheet has it. SPEC §2, new §4.2a, §4.7, §4.8, §4.9, §6.4, §8.5, §9.1 and §9.4 are amended, and §13 gains scenarios RF-01 to RF-17 with the implementation. | Owner request: users often need to compare only part of a sheet, for example one desk's rows or only live trades, and had to cut the sheets down in Excel before each run. Excel's own filters can't be used, because the app includes rows hidden or filtered in Excel on purpose. The owner asked for filters that work like an Excel pivot table's report filters, with the ten conditions above. The owner confirmed on 2026-10-16 that filter values may be saved in the setup file, so SPEC §4.9's "never data from the input files" now has that one exception. |
| F31a | **Long all-digit IDs compare as text in filters** (owner ruling 2026-10-16, after the F31 review). In `Equal to`, `Not equal to`, `In list` and `Not in list`, and so in the "not in the column" warning and the suggestions, a typed value of more than 15 digits and nothing else, or a text cell holding one, is compared as text: the cell equals the value only when its cleaned displayed text is the cleaned typed text exactly. So `Trade ID` In list `123456789012345678` no longer keeps `123456789012345679`, `1234` no longer equals `000000000000001234`, and `123456789012345678` does not equal a number cell shown as `1.23457E+17`. At 15 digits or fewer the rules of §8 apply unchanged. Composite keys (§6) are not affected. SPEC §4.2a and design §4.3 are amended. | §8 reads both IDs as numbers, and numbers keep only about 15 significant digits, so neighbouring 18-digit IDs were equal and a filter on one kept the others. |
| F31b | **Numbers equal under §8 are suggested once** (owner ruling 2026-10-16, after the F31 review). Number cells that are equal at Threshold 0 (the same value after rounding to 10 decimal places) but shown differently, such as `1.00` and `1.00000000001`, are one suggestion, whatever their display: the text of the first row, with the rows of all of them added together. When a display of more than 15 digits means the first row's text does not equal all of them (F31a), the suggestion is the first of their texts that they all equal, or else their exact value. Choosing it with `Equal to` keeps exactly that many rows, apart from date cells on the same serial, which `Equal to` a number also keeps (§8 rule 3). Numbers are never merged with dates. SPEC §4.2a and design §8.3 are amended. | They used to be listed as separate suggestions, each with a count lower than the rows that `Equal to` either of them keeps. |
| F31c | **Filters on the same column combine pivot-style** (owner ruling 2026-10-16, after testing F31). A side's complete filters are grouped by their column (the resolved row-1 column, header matching rule). Each condition either keeps the rows it names (`Equal to`, `In list`, `Contains`, `Is null`, `Is null or empty`) or excludes them (`Not equal to`, `Not in list`, `Does not contain`, `Is not null`, `Is not null or empty`). A row passes a column when it passes at least one of the column's keep filters (or there are none) and every one of its exclude filters; a row is kept when it passes every filtered column, so columns still combine with AND. So `Counterparty` Equal to `Barclays` and `Counterparty` Equal to `Deutsche Bank` keep the rows of either. This applies wherever rows are filtered: the run, the live key check and its stranded keys, and each side's total; each filter's effect line still counts that filter on its own. The warning `Filter 1 also needs … so no row can pass both. Use In list …` is removed. RF-17's filter 2 line is now `✓ Keeps 1 of 4 rows.`; its total (`⚠ The row filters keep no rows of Comparison.xlsx.`) and key check are unchanged, because Type Equal to `Swap` still keeps no row. The section description now reads "Each side compares only the rows its filters keep. A filter can use any column of its sheet." SPEC §2, §4.2a and §4.7 and the design (§3 decision 2, §4.1, §4.2, §5, §7.1, §7.2, §8.1) are amended; scenario RF-18 is added. | The owner added `Counterparty Equal to Barclays` and `Counterparty Equal to Deutsche Bank` on one side and expected the rows of either, as ticking two items of a pivot table field does; the app kept no row and warned that no row could pass both. |
| F31d | **Several values separated by semicolons** (owner ruling 2026-10-16, after testing F31). In `Equal to`, `Not equal to`, `In list` and `Not in list`, a semicolon separates values; a comma never does, so `1,250.00` and `Smith, John` stay whole. `Equal to` with several values keeps a row equal to any of them, `Not equal to` one equal to none. Each part is cleaned (§8.1) and empty parts are dropped; `Contains` and `Does not contain` take `;` literally. The engine splits in one place (`filterValues`), so equality, the `1 of 2 values is not in …` warning, completeness and validation follow; values are stored as typed (`["Barclays; Citi"]`) and the Run settings show them as stored. On screen, the `Equal to` / `Not equal to` suggestions narrow on the text after the last `;` and choosing one replaces only that part; a typed `;` makes a tag in `In list` / `Not in list`, and a paste splits at line breaks and `;`; a dimmed note under these four value boxes reads `Separate several values with a semicolon (;).` SPEC §4.2a and the design (§4.2, §4.7, §7.1, §8.3) are amended; scenario RF-19 is added. | Users paste or type several values at once; a comma could not be the separator because numbers (`1,250.00`) and names (`Smith, John`) contain commas. |
| F31e | **`In list` and `Not in list` removed** (owner ruling 2026-10-17, after testing F31c and F31d). With several values separated by semicolons (F31d), `Equal to` and `Not equal to` filter exactly as `In list` and `Not in list` did, so the two list conditions are removed and eight conditions remain; `Equal to` and `Not equal to` are now the owner's IN and NOT IN. What the tags did best is kept: pasting text with line breaks (a column copied from Excel) into an `Equal to` or `Not equal to` box puts its non-blank lines in, each cut to its first cell (the text before any tab), cleaned and separated by `; `, in place of the selection and with `; ` between them and any value around it (`pasteValues` in `src/ui/state/setup.ts`); text without a line break is pasted as usual. A version 2 setup file that still holds `In list` or `Not in list` loads it as `Equal to` or `Not equal to`, its non-blank values joined by `; ` into the one value (`src/setup/setup-file.ts`), so setups saved while testing still load; saving writes the new condition. The validation message for a missing value is now always `enter a value for <condition>` (the `at least one value for In list` form is gone), also for a box that holds only semicolons and spaces. Changing the condition keeps the value as typed (ruling M10's joining of tags no longer applies). Scenarios RF-06, RF-07, RF-09, RF-14 and RF-19 now use `Equal to` / `Not equal to` with values separated by semicolons and keep their expected outcomes; RF-13's empty `In list` becomes `Not equal to` with the value ` ; ;` (`enter a value for Not equal to.`). | The owner's question after testing: the two pairs offered the same filtering. The cost is that a long list of values reads as one line of text instead of tags. |

Minor calls under the owner's delegation (design: `docs/superpowers/specs/2026-10-16-row-filters-design.md` §14):

| # | Call |
|---|---|
| M1 | The aggregation numeric check (§4.8) looks at the whole column, before filtering. |
| M2 | Filter values are stored as typed text, never as numbers or dates. |
| M3 | Filters have no meaningful order and can't be reordered. They are numbered in the order they were added. |
| M4 | Filters that keep no row of a side warn but do not block Run. Every key on the other side then shows as `Only in …`. |
| M5 | A setup with no filters is still written as format version 1, so filter-free setups, including every setup in `test-data/`, are unchanged and an older Pramaan can still read them. |
| M6 | A date cell whose displayed text is not date-like (`16-Mar-27`) is suggested as `dd/mm/yyyy`, so that choosing it keeps its rows (ruling R16). Excel's 29/02/1900, which is no date of §8.3, is suggested as its serial `60`. |
| M7 | A number cell whose exact value would be more than 15 digits and nothing else, and whose displayed text does not equal it (for example `1.23457E+17`), is suggested in scientific notation (`1.2345678901234568E+17`), because F31a would compare the digits as text with the displayed text and keep no row. The same exact form is the last choice for a group of equal numbers (F31b) that no displayed text of theirs equals in full. A text cell of more than 15 digits and nothing else is its own suggestion, apart from every number. |
| M8 | (F31c) The section description no longer says "pass every filter": it reads "Each side compares only the rows its filters keep." The combination rule itself is explained in SPEC §4.2a, not on screen. |
| M9 | (F31d) The Run settings (screen and export) show a filter's stored values (`Counterparty Equal to Barclays; Deutsche Bank`), joined with `; ` across list tags, not the split and cleaned parts. A stored `In list` tag that contains `;` (possible only through a setup file, since typing or pasting `;` splits) reads the same way. (Since F31e there are no list tags: a filter has one stored value, shown as typed.) |
| M10 | (F31d, coordinator ruling after review) Changing the condition among `Equal to`, `Not equal to`, `In list` and `Not in list` loses no value: moving from a list condition to `Equal to` or `Not equal to` joins the tags with `; ` (it used to keep only the first), and moving to a list condition gives one tag per value, splitting values that hold semicolons. Moving from a list condition to `Contains` or `Does not contain` still keeps only the first value. The list box also shows a stored value holding `;` (from a setup file) as one tag per part, as the engine counts it. |
| M11 | (F31d, coordinator ruling after review) In `filterValues` a part equal to an earlier part, ignoring case after cleaning, is counted once, so `Lloyds; Lloyds` is one value and its warning reads `Lloyds is not in …`, not `2 of 2 values`. |
| M12 | (F31d) Choosing a suggestion in an `Equal to` / `Not equal to` box with earlier parts keeps those parts as typed and adds `; ` before the chosen value only when needed (`Barclays; Deu` → `Barclays; Deutsche Bank`); it never adds a trailing separator. Mantine's own paste handling in the tag box trims each part and skips a part equal (ignoring case) to an existing tag; the engine cleans parts anyway. |

Tests: scenarios RF-01 to RF-17 (SPEC §13, Row filters) are added with the implementation, each with a sheet named after its ID in `Comparison.xlsx` and `Reference.xlsx`, a version 2 Setup and hand-written expected results. IN-01's expected sheet lists gain the RF sheets, and the scenario reference lists of IN-22, RS-08 and EX-07 gain the RF IDs (ruling R7); no existing expected value changed. Tests added: unit tests for the row filter rules (`src/engine/filters.test.ts`), the setup file formats 1 and 2 (`src/setup/setup-file.test.ts`), the setup state, the messages and the Summary and export lines of F31; scenario tests for RF-01 to RF-17 in the engine, UI and export test files (`phase-2-scenarios.test.ts`, `results-all-scenarios.test.ts`, `setup-scenarios.test.ts`, `results-scenarios.test.ts`, `export-scenarios.test.ts`); and the Playwright spec `tests/e2e/filters.spec.ts` (Row filters is step 3; RF-04 through the screen; RF-17 effect lines, totals, key check and Copy; RF-09 pasted lists and Copy; the null conditions; Swap; RF-04 results, Summary and export), eight tests in each of Chromium and WebKit.

Results after F31: `npm test` 1,376 of 1,376 passing in each time zone (was 1,202); `npm run test:e2e` `587 passed`, `163 skipped` (Chromium and WebKit, 6.8 min; was 529 and 149), of which the 16 `filters.spec.ts` tests all pass. `npm run check:deps`, `npm run typecheck`, `npm run check:test-data` and `npm run gen:test-data` (no changes in `git status`) pass. `npm run lint` reports one error, in the untracked `docs/demo/capture.mjs` (an unused variable, not part of this change); `npx eslint src tests scripts` is clean. README (feature description) and the manual test checklist (A4 to A9 and D7 for row filters) are updated. The manual browser check of the feature in the dev server (Desk Equal to FX-LDN on Comparison only, the stranded-keys line, a run with its Summary and Run settings, and the export's Annotated Comparison sheet) is recorded separately.

After F31a and F31b: unit tests in `src/engine/filters.test.ts` pin the long-digit examples, extend the cell-by-cell agreement tests between `valueEquals` and the fast column index with long-digit cells and values, and check that merged number suggestions keep exactly their count with `Equal to`, including equal numbers shown in scientific notation, as long digits and as long zero-padded digits; `npm test` 1,622 of 1,622 passing in each time zone; the 1,000-value `In list` check still takes about 14 ms (limit 300 ms); the 16 `filters.spec.ts` tests pass.

After F31c and F31d: unit tests in `src/engine/filters.test.ts` for the keep/exclude grouping (two keep filters on one column, keep and exclude filters mixed on one column, `Is null` with `Equal to` as keeps, two columns combined with AND, columns matched by the header matching rule, the side total of `filterCheck`), the semicolon split per condition (commas never split, `Contains` takes `;` literally, completeness), and the agreement of the fast column index with `valueEquals` for values separated by semicolons; `parseListPaste` with semicolons (`src/ui/state/setup.test.ts`); the messages without the conflict line and with the list wording for values separated by semicolons (`src/ui/state/messages.test.ts`); the Run settings text (`src/ui/state/results.test.ts`). Scenarios RF-18 and RF-19 (174 scenario IDs) with hand-written expected results; RF-17's filter 2 line changes, nothing else. Three tests in `tests/e2e/filters.spec.ts` (RF-18 on screen; RF-19 typed, chosen and tagged values; the semicolon note), in both browsers. The manual test checklist gains A10 and A11, and A8 is updated. Results after F31c and F31d: `npm test` 1,652 of 1,652 passing in each time zone (was 1,622); the 1,000-value `In list` check takes about 34 ms (limit 300 ms); `npm run test:e2e` `599 passed`, `165 skipped` (Chromium and WebKit, 5.2 min), of which the 22 `filters.spec.ts` tests all pass. `npm run typecheck`, `npx eslint src tests scripts`, `npm run check:deps`, `npm run check:test-data` and `npm run gen:test-data` (no changes in `git status`) pass.

After F31e: the list cases in `src/engine/filters.test.ts` are rewritten as `Equal to` and `Not equal to` with values separated by semicolons (the agreement tests against `valueEquals` now join up to all the typed values, both 1904 settings), and the conditions test lists the eight names. `src/setup/setup-file.test.ts` loads a version 2 file holding `In list` and `Not in list` (values cleaned, blanks dropped, joined by `; `; saving again writes the new conditions) and rejects an unknown condition. `src/ui/state/setup.test.ts` covers `pasteValues` (a pasted column, CRLF and CR, paste before, after and over the selection, only blank lines, text without a line break, several columns kept to the first cell). The 1,000-value performance case is now one `Equal to` box of 1,000 IDs separated by semicolons: 19 ms for the filter check and live key check (limit 300 ms). In `filters.spec.ts`, RF-09 pastes a column into an `Equal to` box, RF-19 pastes lines after a value, the Condition dropdown lists eight conditions, and the semicolon note shows under `Equal to` and `Not equal to` only. Results: `npm test` 1,653 of 1,653 passing in each time zone; `npm run test:e2e` 598 passed and 165 skipped, with one WebKit failure in DU-09 (the known folder upload stall in `TestFolder.choose()`, unrelated to filters), which passed 3 of 3 on re-run; `filters.spec.ts` 22 of 22 in both browsers after the review fixes; `npm run typecheck` and `npm run check:test-data` pass.

### 4.12 Changes after owner request: About Pramaan (2026-10-21)

| # | Change | Why |
|---|---|---|
| F32 | **About Pramaan plays the demo video.** The header has an **About Pramaan** button at its right, on every screen. It opens a dialog headed `About Pramaan` with one line about the app ("Pramaan compares a Comparison sheet with a Reference sheet, row by row on a key, and exports the differences to Excel. This short demo shows a comparison from start to finish.") and the 50-second demo video, which starts playing muted (it has no sound) with the browser's own controls. Closing the dialog unmounts the video, which stops it. The video (`src/ui/assets/pramaan-demo.mp4`, H.264, 1920×1080, 2.5 MB) and its poster (`pramaan-demo-poster.jpg`) are bundled by Vite as hashed files under `assets/`, so they are the app's own files (EX-10), and they are requested only when the dialog opens. The component is `src/ui/components/AboutPramaan.tsx`. The video's height is capped at what the window leaves after the dialog's margins, title and text (`calc(90dvh - 190px)`), with its width following at 16:9, so the whole dialog, controls included, fits the window without scrolling. The video is made from a demo page rendered frame by frame (`docs/demo/pramaan-demo.html` with `node docs/demo/render.mjs`; that folder is not in the repository yet), then re-encoded for the web with `ffmpeg -i docs/demo/pramaan-demo.mp4 -c:v libx264 -preset slow -crf 27 -pix_fmt yuv420p -profile:v high -level 4.1 -movflags +faststart -an src/ui/assets/pramaan-demo.mp4`; it shows the app as of F31 and needs remaking when the screens change. SPEC is unchanged: the dialog is not part of the comparison workflow. | Owner request: show the demo inside the app, from a button on the home page. |

Tests: `about.spec.ts` (new, both browsers): the button is in the header, the video is not in the page before the dialog opens, the dialog `About Pramaan` holds a muted video with controls whose source and poster are same-origin bundled files, the video file is served with `video/mp4` and is over 1 MB, and Escape closes the dialog and removes the video; on the results screen the button opens the same dialog. Playback itself is not tested there, because Playwright's Chromium has no H.264 decoder; it was checked by hand in the dev server (the video played, 49.8 s long, no media error) and is in the manual test checklist as A12. `network.spec.ts` (EX-10) now opens the dialog first and checks that the video was requested from `/assets/`; its same-origin check now skips `blob:` and `data:` URLs, as its other-origin check already did, because WebKit's media player reads the video through a `blob:` URL, which is memory, not a request.

Results after F32: `npm test` 1,653 of 1,653 passing in each time zone; `npm run test:e2e` `603 passed`, `165 skipped` (Chromium and WebKit, 4.8 min; was 599 and 165), of which the 4 `about.spec.ts` tests and both EX-10 runs pass. `npm run typecheck`, `npx eslint src tests scripts` and `npm run build` are clean. The built app gains `assets/pramaan-demo-<hash>.mp4` (2.5 MB) and `assets/pramaan-demo-poster-<hash>.jpg` (30 kB); the JavaScript bundle is unchanged apart from the dialog.

### 4.13 Changes after owner request: search engines (2026-10-21)

| # | Change | Why |
|---|---|---|
| F33 | **The site describes itself to search engines and link previews.** The page title is now `Pramaan – Data compare for Excel and CSV files` (SPEC §1 asks only that the title use the name). `index.html` gains a meta description, a canonical URL (`https://pramaandatacompare.pages.dev/`), a favicon (`public/favicon.svg`, the header's scale icon on the accent colour), Open Graph and Twitter card tags with a 1200×630 preview image (`public/og-image.png`, the demo video's opening frame), and schema.org `WebApplication` data listing the main features. The `#root` element holds a short text about the app (what it does, the Excel work it replaces, that it runs in the browser), readable before the app loads and by search engines; React replaces it when the app starts. `public/robots.txt` allows everything and names `public/sitemap.xml`, which lists the home page; before, both paths returned the app page (the SPA fallback). Nothing here makes a request at run time: the favicon is the app's own file (EX-10), and the preview image is fetched only by the sites that show a link preview. | Owner request: the site did not appear in Google for "pramaan data compare". Registering the site in Google Search Console (which needs the owner's Google account), submitting the sitemap and links from other sites are steps for the owner; the repository is private, so a link from it does not help. |

Tests: `smoke.spec.ts` checks the new title, and in a new F33 test the description, canonical URL, preview image and structured data, that the app replaces the text for search engines with its own header, and that `robots.txt`, `sitemap.xml`, the favicon and the preview image are served.

Results after F33: `npm test` 1,653 of 1,653 passing in each time zone; `smoke.spec.ts`, `network.spec.ts` (EX-10) and `about.spec.ts` 10 of 10 in Chromium and WebKit; `npm run typecheck`, `npx eslint src tests scripts` and `npm run build` clean. Two full `npm run test:e2e` runs did not finish cleanly because the laptop slept on battery during them (1.4 h and 4.4 h instead of about 5 min); every failure was a timeout, and the failed tests re-run on the idle machine passed (27 of 27). A full run on a machine that stays awake is still to do.

### 4.14 Changes after owner request: licence (2026-12-08)

| # | Change | Why |
|---|---|---|
| F34 | **Pramaan is licensed under MIT.** `LICENSE` holds the MIT licence, `package.json` names it, and the README has a License section. | Owner ruling: the repository becomes public, and Pramaan MCP (a separate repository that uses this engine through a git submodule) is published under MIT, so the engine code it bundles needs the same licence. |

Tests: none needed; no code changed.

### 4.15 Changes after owner request: pipe delimiter for Pramaan MCP (2026-12-08)

| # | Change | Why |
|---|---|---|
| F35 | **The engine's delimited-text reader accepts `\|`.** `Delimiter` gains `\|`; `detectDelimiter` takes an optional list of candidates, by default `CSV_DELIMITERS` (comma, semicolon, tab, as SPEC §3 says), and `DELIMITED_TEXT_DELIMITERS` adds the pipe; `parseCsv` and both lists are exported from the engine. **The app is unchanged:** it never offers the pipe, so CSV files are detected and read exactly as before, and SPEC §3 stands. | Owner request: Pramaan MCP reads pipe-delimited text files (`.psv`, bank and mainframe extracts) with this engine, and must not carry a second CSV parser. |

Tests: `src/engine/csv.test.ts` checks that the pipe is never detected by default, is detected when offered (also beside values holding commas, and inside quoted fields), that the app's delimiters still win when the pipe is one of the candidates, the single-column fallback, and that pipe-delimited text parses as raw text with quoted fields kept whole.

Results after F35: `npm test` 1,658 of 1,658 passing in each time zone; `npm run typecheck` and `npx eslint src/engine` clean.

### 4.16 Changes after owner request: Pramaan MCP in the header (2026-12-10)

| # | Change | Why |
|---|---|---|
| F36 | **A Pramaan MCP button in the header opens a dialog about Pramaan MCP.** The header's right side now holds **Pramaan MCP** and **About Pramaan**, on every screen. The dialog, headed `Pramaan MCP`, opens with a one-line summary and four markers (Deterministic, Runs locally, No network requests, MIT licence), then four tabs. **Overview:** a callout that every match, mismatch and duplicate is decided by the tested engine, never by a language model, so the same inputs always give the same result; a Formats card ("Compare any format with any other") listing Excel, CSV and delimited text, JSON and JSON Lines, and the formats new in 1.1 (XML, YAML, Parquet, fixed-width text, .xlsb, .ods, .numbers); three use cases (reconciliation, differential testing, checks in CI); and six highlights. **Install:** what it needs, then a client switch (Claude Code plugin and `claude mcp add`; Claude Desktop `.mcpb` and JSON; Cursor; VS Code; Windsurf, Gemini CLI and Codex CLI), each command or configuration with a copy button. **Use it:** six example prompts, the three steps of a comparison with the tools each uses, and the CI command with its exit codes. **Where to find it:** a card per live listing with its exact address (npm with provenance, the official MCP Registry search for `pramaan-mcp`, Glama, the GitHub release and the repository; listings still in review are left out), and the licence and privacy note. Commands and wording are taken from the pramaan-mcp README. The dialog is a Mantine `Modal` (full screen on narrow windows): focus moves into it and stays there, Escape and the × (`Close`) close it, focus returns to the button, and the tabs follow the arrow keys. Its links open in a new tab only when clicked, so the dialog itself makes no request (EX-10). The component is `src/ui/components/PramaanMcp.tsx`. SPEC is unchanged: the dialog is not part of the comparison workflow. | Owner request: Pramaan MCP is released, and users of the app should find how to install and use it, see that it compares in code rather than with a model, and see every format it reads. |

Tests: `mcp.spec.ts` (new): the button is in the header; the Overview tab shows the deterministic callout, every format and the use cases; the Install tab shows the commands for each client; the Use it tab the six prompts and the CI command; the Where to find it tab five links whose shown addresses equal their targets, each opening in a new tab; keyboard use (focus inside the dialog, Tab stays inside, the arrow keys move between tabs, Escape closes and focus returns to the button, the Close button closes); and the button on the results screen. `network.spec.ts` (EX-10) now also opens and closes the Pramaan MCP dialog.

Results after F36: `npm run test:e2e` in Chromium on Linux (the cloud container has no WebKit) `382 passed`, `5 skipped`, 1 failed: `EX-07 Results sheet of UI-25`, which fails the same way without this change, because the test looks up `Société.xlsx` by a name in another Unicode normalisation form and Linux file systems, unlike macOS, do not treat the two as the same file. `npm run typecheck` and `npx eslint src/ui tests/e2e` clean. WebKit is still to run on the Mac.

---

## 5. Open questions

| # | Question | Where it matters |
|---|---|---|
| Q1 | **Bundle size** (Phase 4 Q1). The main bundle is unchanged at 540 kB gzipped, and Vite still warns above 500 kB. ExcelJS is now a separate chunk loaded on the first export. Splitting further (for example SheetJS, or the results screen) is possible if the first load matters; for a tool served from `localhost` it is under a second. Accept as is? | Build warning only. |
| Q2 | **`npm audit`** (Phase 4 Q2) still reports 2 moderate issues, both the `uuid` advisory reached through ExcelJS 4.4.0 (the current release). The advisory is about `v3`, `v5` and `v6` when a caller passes its own buffer; ExcelJS calls only `v4()`, so Pramaan is not affected. `npm audit fix --force` would downgrade ExcelJS to 3.4.0, which would lose features the export needs, so it was not run. Accept, or add an npm `overrides` entry forcing a newer `uuid`? | Tooling. |

---

## 6. Handover

- **README.md** covers what SPEC §11 asks: installing (including why SheetJS comes from its CDN tarball), running the app locally with the dev server and with a static server on `localhost` for the built app, running the unit and end-to-end tests, regenerating the test data, the supported browsers, and what changes in read-only folder mode (Safari).
- **docs/manual-test-checklist.md** covers what automation can't, on Chrome on Windows, Chrome on macOS and Safari on macOS, with a quick check in Edge: the real folder chooser and permission prompts; in Chrome, exporting and saving setups to the folder and the download fallback when write access is denied; in Safari, choosing the folder, choosing it again after editing a file, and exports and setups arriving in Downloads; a setup saved on Windows loading on macOS and the other way round; and a check in Excel of the exported workbook.

To try the app: `npm install`, `npm run build`, `npm run preview`, then open http://localhost:4173 in Chrome, Edge or Safari.

---

## 7. Phase 5 acceptance checklist

- [x] **Scenarios EX-01 to EX-11 and IN-23 pass.** EX-01, EX-02, EX-03 and EX-11 in `export.spec.ts`; EX-04, EX-05, EX-06, EX-08 and EX-09 in `tests/export/export-scenarios.test.ts`; EX-07 in both (Node for all 141 runs, and `export-results.spec.ts` against the rendered grid in Chromium); EX-10 in `network.spec.ts` in both browsers; IN-23 in `export.spec.ts` (both browsers) and `network.spec.ts`. Section 2.
- [x] **Node tests open each exported workbook with ExcelJS and check sheet names, columns, values, cell types and fills** (section 2.1).
- [x] **End-to-end tests for exporting to the folder (Chromium) and as a download (WebKit, and Chromium with write access denied)** (section 2.2).
- [x] **The README is complete (Section 11)** (section 6).
- [x] **A manual checklist is written** for what automation can't cover (section 6). [x] *The product owner tested the app by hand on 2026-10-12 (Safari on macOS, and the exported workbook in Excel), and signed off Phase 5. Per-platform checklist results were not recorded in this report.*
- [x] **Every test from every phase passes** (section 2.3).
- [x] **The product owner has reviewed and signed off Phase 5** (2026-10-12).
