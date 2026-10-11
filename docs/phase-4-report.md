# Phase 4 report: results screens

| | |
|---|---|
| Date | 2026-10-11 |
| Branch | `phase-4` (from `main` at `8e0162d`) |
| Status | **Complete. Signed off by the product owner on 2026-10-11.** Every Phase 4 acceptance item is met (section 7), and the decisions in section 4 stand as written. |

This report is for the product owner. It covers what Phase 4 built, how it was tested, where it departs from the spec, and the spec-open points Phase 4 decided under the owner's delegation (section 4). **No expected result in `test-data/expected/` was changed**, and no expected result looked wrong.

## Contents

1. [What was built](#1-what-was-built)
2. [Tests added and their results](#2-tests-added-and-their-results)
3. [Deviations from the spec, and why](#3-deviations-from-the-spec-and-why)
4. [Decisions on points the spec leaves open](#4-decisions-on-points-the-spec-leaves-open)
5. [Open questions](#5-open-questions)
6. [Notes for Phase 5](#6-notes-for-phase-5)
7. [Phase 4 acceptance checklist](#7-phase-4-acceptance-checklist)

---

## 1. What was built

Phase 4 replaces Phase 3's placeholder results view with the full results screens of SPEC §9.1–9.3. That includes the drill-down and the link from the Duplicates section to the Duplicate Review screen.

### 1.1 The results screen

The **Summary panel** is at the top. Below it, the results grid and the three sections are tabs, and each tab's label shows its row count.

| Part | What it shows | SPEC |
|---|---|---|
| Summary panel | **Key counts:** `Found`, `Only in Comparison`, `Only in Reference`, keys `Duplicate (excluded)`, rows `Duplicate (not used)`. **Row counts per side:** source rows, rows compared (**groups compared** on an aggregated side), duplicate keys, duplicate rows, hidden or filtered rows. **Results:** mismatches per compare column (each column listed by its Comparison header), keys where All Match is FALSE, and data issue counts by type. **The note** that hidden and filtered rows were included. **Run settings:** files and sheets, the Key Pairs and Compare Pairs tables (with the aggregation function when a side is aggregated), aggregation and duplicate handling per side, Threshold, Ignore sign, and the date and time of the run. | §9.1 |
| Results grid | Key, Key Status, Duplicate Note, All Match, then `<Column>_Reference`, `<Column>_Comparison` and `<Column>_Match` per Compare Pair, all as original values. FALSE cells, All Match included, are light red `#FFC7CE`; `Only in Comparison` cells are light amber `#FFEB9C`. **Filters:** a **Show** dropdown (All rows, All Match = FALSE, Only in Comparison, Mismatches in `<Column>` for each compare column) and a **Search Key** box; they combine, and **Clear filters** resets both. A count reads "Showing 5 of 20 rows". | §9.2 |
| Drill-down | When either side is aggregated, clicking a row (or pressing Enter on it) opens a side panel. For each side it lists the source rows behind the values: source row number, displayed key and original compare values. An aggregated side ends with an **Aggregated** line showing the function and result (`Sum 600000`); a side that is not aggregated shows its single source row. | §9.2, §7 |
| Duplicates | Every duplicate key, with the sides it repeats on, its row count on each side and the handling applied (`Excluded`, `First row used`, `Last row used`). Each key is a link that opens the **Duplicate Review** screen on that key, using the run's Setup and the sheets the run read. | §9.3, §6.7 |
| Exceptions | The `Only in Reference` keys, with their Reference source row (or a group's rows) and the Reference compare values. Each value is labelled with the Compare Pair's Comparison header (convention C14). | §9.3 |
| Data issues | Every data issue: Side, Source Row, Column, Original Value and Issue Type. It can be filtered by **Issue type** and by **Side**, and both filters combine. | §9.3 |

The four tables use **AG Grid Community 36.2.0**, as CLAUDE.md's stack decisions say. The highlights are cell-class rules, and the filters use AG Grid's external filter.

### 1.2 Code

| Where | What |
|---|---|
| `src/ui/state/results.ts` | **New. The pure view logic**, unit-tested in Node: the Summary panel lines, the grid's display text, highlights and filter predicates, the drill-down model, and the rows of the Duplicates, Exceptions and Data issues sections. It applies no comparison rule; the engine has already made every comparison. |
| `src/ui/components/ResultsView.tsx` | Rewritten: the results screen (Summary panel, then the tabs). |
| `src/ui/components/results/` | **New.** `DataGrid.tsx` is one AG Grid wrapper for all four tables (theme, modules, layout). The others are `SummaryPanel.tsx`, `ResultsGrid.tsx`, `DrillDownPanel.tsx` and `Sections.tsx` (Duplicates, Exceptions, Data issues). |
| `src/ui/results.css` | **New.** The two highlight classes, and `white-space: pre` so original values keep their spaces. |
| `src/ui/components/DuplicateReview.tsx` | Opens either from the live key check (the setup on screen, as before) or from the results (the run's Setup and sheets, starting on the clicked key). |
| `src/ui/store.ts` | A finished run keeps the sheets it read. `review` records where Duplicate Review was opened from. `openRunReview(compositeKey)` is new. The run's time is when Run was clicked. |
| `src/engine/run.ts` | `startRun` also returns the sheets it read (a field added to the result type, so existing callers are unaffected). |

---

## 2. Tests added and their results

### 2.1 Unit and scenario tests (Vitest, Node)

| File | Tests | What they cover |
|---|---|---|
| `tests/ui/results-scenarios.test.ts` | 16 | Against real runs of the test data: every Summary panel line of `Main` (RS-01), groups and functions (AG-01), data issue counts (EX-08), hidden rows and the note (IN-13), duplicate counts (DU-06); grid columns and text (RS-02), highlights (RS-03: 11 red, 4 amber), every filter (RS-04), Duplicate Notes (RS-05); drill-down availability and contents (AG-16, AG-06); the Duplicates lines, including mixed handling (RS-06), Exceptions and Data issues with their filters. |
| `src/ui/state/results.test.ts` | 4 | Run time format, filter options, the active-filter check, value and Match text. |

### 2.2 End-to-end tests (Playwright)

As in Phase 3, Chromium runs live folder mode and WebKit runs read-only folder mode. A new helper, `readTable` in `tests/e2e/support/app.ts`, reads an AG Grid table from the DOM: headers by `aria-colindex`, and rows by `row-index`, with the pinned and scrolling parts of each row merged. With it, every check is made against what the screen renders, not the app's internal model.

| Spec | Scenarios |
|---|---|
| `results.spec.ts` | **RS-01** (with the browser clock fixed at 01/04/2027 09:30): every count and run setting, checked against the expected summary and the Setup file, for runs `Main`, DU-06, DU-04, AG-01, EX-08 and IN-13. **IN-13** (hidden rows counted and included, the note). **RS-02** (columns, order, original values, the whole grid against `expected/IN-02.json`, and AG-01's aggregated values). **RS-03** (every cell's computed background: exactly the 11 FALSE cells red and the 4 `Only in Comparison` cells amber). **RS-04** (each filter, the search, and clearing them). **RS-05** (DU-06, DU-07, DU-08). **RS-06** (Duplicates of DU-06, DU-08, DU-04 and RS-06; Exceptions of DU-04, Main and RS-06; Data issues of RS-06 and BL-06 with every filter). **RS-07** (open on T9203, close, open on T9201; the screen is read-only and the results are unchanged afterwards). **AG-16** (T0703 drill-down, and AG-06's single Reference row). Also: no drill-down when no side is aggregated, and no requests to other origins from the results screens. |
| `results-grid.spec.ts` | **RS-08**: one test per scenario that `expected/RS-08.json` references (122 scenarios). Each loads every run of the scenario whose expected grid is known (a `full` run, or a `sameResultsAs` chain that ends at one) as a setup file picked from disk. It clicks Proceed at the duplicate pop-up when one appears, reads the rendered grid and compares every cell as display text (C18). A first test checks that every referenced scenario has such a run. |

Two Phase 3 tests read the placeholder grid's HTML table, and now read the AG Grid table through `readResultsGrid`: UI-07's column headers in `pairs.spec.ts`, and UI-17's edited value in `validation.spec.ts`. What they check is unchanged.

**A test-harness fix in read-only folder mode.** With RS-08 adding about 120 WebKit tests, about 1 in 100 of Playwright's WebKit folder uploads (`FileChooser.setFiles` with a directory) stalled for 38–58 seconds. Investigation showed the stall happens inside `setFiles` (the click and the file-chooser event take milliseconds). Serialising uploads across workers did not stop it, and two workers made it rarer but did not remove it. `TestFolder.choose()` now handles it: if a test's first folder choice takes more than 10 seconds, the helper reloads the page and chooses the folder again, logging a warning. Nothing has happened in the app at that point. In repeated runs the fallback fired 3 times in 492 tests, and every test passed. It applies only to WebKit's first choice in a test; Choose folder again and live folder mode are unchanged.

### 2.3 Results

| Command | Result |
|---|---|
| `npm test` (TZ=Asia/Kolkata) | `Test Files  40 passed (40)` / `Tests  971 passed (971)` |
| `npm test` (TZ=UTC) | `Test Files  40 passed (40)` / `Tests  971 passed (971)` |
| `npm run test:e2e` | `349 passed`, `7 skipped` (Chromium and WebKit). The skips are Phase 3's single-mode scenarios, as before. |
| `npx playwright test tests/e2e/results-grid.spec.ts --project=webkit --repeat-each=4` | `492 passed` (stability check of RS-08 in read-only folder mode) |
| `npm run typecheck` | exit 0 (four tsconfigs) |
| `npm run lint` | exit 0 |
| `npm run build` | `✓ built`; the bundle is 1.78 MB (539 kB gzipped), and Vite still warns above 500 kB (section 5, Q1). |
| `npm run check:deps` | `check:deps ok (1 xlsx entry, all from cdn.sheetjs.com)` |
| `npm run check:test-data` | no problems |

Every Phase 0–3 test still passes: the 951 earlier unit and scenario tests are among the 971, and Phase 3's 81 runnable e2e tests are among the 349.

---

## 3. Deviations from the spec, and why

No requirement was changed.

| Point | Why |
|---|---|
| The results screen has no **Export to Excel** button yet. | SPEC §12 puts §9.4 in Phase 5. |
| The results grid, the Duplicates, Exceptions and Data issues sections are tabs below the Summary panel, not one long page. | The spec calls them sections but sets no layout. Tabs keep the grid near the top, and each tab shows its row count. |

---

## 4. Decisions on points the spec leaves open

These were decided under the owner's delegation. None changes an expected result. **Owner sign-off, 2026-10-11:** every decision stands as written.

### 4.1 Summary panel

| # | Decision | If the owner decides otherwise |
|---|---|---|
| E1 | **The hidden-rows note is always shown.** With hidden or filtered rows it reads "All rows were included, whether hidden or filtered (Comparison: 2, Reference: 1 hidden or filtered)." With none, it reads "All rows were included, whether hidden or filtered. Neither sheet has hidden or filtered rows." Each side's row counts also list "Hidden or filtered rows". | Show the note only when rows are hidden: `summaryModel` in `state/results.ts`. |
| E2 | **On an aggregated side**, "Rows compared" is labelled "Groups compared". | One label. |
| E3 | **Key count labels:** `Found`, `Only in Comparison`, `Only in Reference`, `Keys Duplicate (excluded)`, `Rows Duplicate (not used)`, so the status names are exact and it's clear which counts keys and which counts rows. | Reword. |
| E4 | **The run's date and time** is when Run was clicked (before any duplicate pop-up), shown as `dd/mm/yyyy hh:mm` in the browser's local time, matching the app's date style. | Another format, or the moment the results appear. |
| E5 | **Run settings:** the Key Pairs and Compare Pairs are small tables (#, Comparison header, Reference header). The **Aggregation function** column appears only when a side is aggregated, as on the setup screen (§4.5). Threshold is shown as a plain number; Ignore sign as On or Off. | — |
| E6 | **Data issues by type** lists only the types that occur, in §8.6 order; with none, "No data issues". | List all eight with zeros. |

### 4.2 Results grid and drill-down

| # | Decision | If the owner decides otherwise |
|---|---|---|
| E7 | **Columns** can be resized but not sorted or moved, so the grid keeps the spec's column order and C4's row order. **Key** is pinned on the left, so it stays visible while scrolling through the compare columns. | Allow sorting. |
| E8 | **Filters:** one **Show** dropdown picks one of the four views (the spec's three filters plus All rows), and **Search Key** works alongside it. The search finds the text anywhere in the displayed key, ignoring case (RS-04 holds either way). | Separate toggles that can be combined freely. |
| E9 | **A filter that leaves no rows** shows "No rows match the filter." | — |
| E10 | **The drill-down opens only when a side is aggregated** (§9.2 "When either side is aggregated…"); with no side aggregated, clicking a row does nothing. It is a side panel. Each source row shows its source row number, displayed key and original compare values, headed with that side's headers. An aggregated side ends with the function and the aggregated result. On an `Only in Comparison` row, the Reference side says "No Reference rows: the key is only in Comparison." | Drill-down on every run. |
| E11 | **Tables grow to fit up to 100 rows.** A longer table scrolls inside a 600 px frame, where AG Grid renders only the rows in view (for the ~1,000-row datasets). | Another threshold. |
| E12 | **Highlights** are applied to the cell showing FALSE or `Only in Comparison` only. Other cells of an `Only in Comparison` row are not tinted (RS-03 leaves this open). | Tint the whole row. |

### 4.3 Sections

| # | Decision | If the owner decides otherwise |
|---|---|---|
| E13 | **Duplicates columns:** Key, Repeats in (`Comparison`, `Reference`, or `Comparison and Reference`), Comparison rows, Reference rows, Handling Applied. A row count of 0 is shown as `0`. When the handling is the same on every side the key repeats on, it is named once (`Excluded`). Otherwise each side is named: `Comparison: First row used; Reference: Last row used`. | — |
| E14 | **Exceptions columns:** Key, Source Row (several rows of a group joined with `, `), then one column per Compare Pair headed with its Comparison header (C14). | — |
| E15 | **Data issues:** the Issue type filter offers all eight types, each with its count in the run (`Excel error value (2)`), so a type with no issues can still be picked (RS-06's BL-06 check). A blank original value (a blank key part) is shown as an empty cell, the original value as it is. Several source rows are joined with `, `. | Offer only the types that occur; show blanks as `(blank)`. |
| E16 | **Duplicate Review from the Duplicates section** uses the run's Setup and the sheets the run read (not the setup screen's current state, which may have changed since the run). It opens with the clicked key selected; Escape or the close button returns to the results, unchanged. | — |

### 4.4 Implementation

| # | Decision | If the owner decides otherwise |
|---|---|---|
| E17 | **AG Grid 36.2.0** (released 2026-09-16) is added as `ag-grid-community` and `ag-grid-react`. Only the modules the tables use are registered (client-side row model, external filter, cell and row styles, column auto-size, locale), plus AG Grid's validation module in development, which reports any missing module. This keeps the bundle 118 kB (gzipped) smaller than registering every community module. The theme is Quartz with the app's own font (`fontFamily: inherit`), so AG Grid never asks for its Google Font, and the e2e tests confirm no request leaves the app's origin. | — |
| E18 | **`startRun` returns the sheets it read**, so the Duplicate Review screen can be opened from the results on the data the run used. | — |
| E19 | **The e2e hook** (`window.__PRAMAAN_E2E__.lastRun`) still holds `{ setup, results, ranAt }` without the sheets. Phase 4's checks read the screen; the hook remains for `expectResults` on the full results model. | — |

---

## 5. Open questions

| # | Question | Where it matters |
|---|---|---|
| Q1 | **Bundle size** (Phase 3 Q2, still open). AG Grid adds about 214 kB gzipped; the bundle is 539 kB gzipped. Code-splitting the results screen (and SheetJS) is possible. Accept for a local tool, or split in Phase 5? | Build warning only. |
| Q2 | **`npm audit`** still reports only the 2 moderate `uuid` issues through ExcelJS (Phase 0 and Phase 3 Q3). AG Grid added none. To review with Phase 5's export. | Tooling. |

---

## 6. Notes for Phase 5

- The results screen header is the place for **Export to Excel** (`ResultsView.tsx`).
- `state/results.ts` already produces display text, the Summary panel lines (including the run settings and the hidden-rows note IN-13 needs on the Summary sheet), the Duplicates and Exceptions lines and the data issues. The export should write the original values with their types (§9.4), not this display text; EX-07 compares the Results sheet with the screen, and `readResultsGrid` reads the screen's grid.
- The run's `ranAt` is when Run was clicked; the export file name's `YYYYMMDD_HHMM` is the export's own time (§9.4).

---

## 7. Phase 4 acceptance checklist

- [x] **Scenarios RS-01 to RS-08, AG-16 and IN-13 pass**, in Chromium (live folder mode) and WebKit (read-only folder mode): `results.spec.ts` (RS-01 to RS-07, AG-16, IN-13) and `results-grid.spec.ts` (RS-08, every run with a known grid in all 122 referenced scenarios). Section 2.2.
- [x] **End-to-end tests, in Chromium and WebKit, check the rendered summary, grid, filters, drill-down and sections against the expected results** (section 2.2).
- [x] **Every earlier test still passes:** 971 of 971 unit and scenario tests under both time zones, all of Phase 3's e2e tests, and typecheck, lint, build, `check:deps` and `check:test-data` (section 2.3).
- [x] **The product owner has reviewed and signed off Phase 4** (2026-10-11).
