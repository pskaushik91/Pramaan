# Phase 3 report: setup screen

| | |
|---|---|
| Date | 2026-10-11 |
| Branch | `phase-3` (from `main` at `274dddd`) |
| Status | **Complete. Signed off by the product owner on 2026-10-11.** Every Phase 3 acceptance item is met (section 7), and the decisions in section 4 stand as written. |

This report is for the product owner. It covers what Phase 3 built, how it was tested, where it departs from the spec, and the spec-open points Phase 3 decided under the owner's delegation (section 4). **No expected result in `test-data/expected/` was changed.** One expected file's behaviour text does not reach its own Setup (UI-07, section 5); the Setup file was treated as authoritative.

## Contents

1. [What was built](#1-what-was-built)
2. [Tests added and their results](#2-tests-added-and-their-results)
3. [Deviations from the spec, and why](#3-deviations-from-the-spec-and-why)
4. [Decisions on points the spec leaves open](#4-decisions-on-points-the-spec-leaves-open)
5. [Open questions](#5-open-questions)
6. [Notes for later phases](#6-notes-for-later-phases)
7. [Phase 3 acceptance checklist](#7-phase-3-acceptance-checklist)

---

## 1. What was built

Phase 3 covers the browser check and both folder modes (SPEC §3), the setup screen (§4.1–4.9), the live key check (§6.4), the duplicate pop-up (§6.5) and the Duplicate Review screen (§6.7). Run calls the engine and shows a simple results view (counts and grid); Phase 4 builds the full results screens.

### 1.1 The setup screen

One page, with sections in the spec's order. It uses Mantine with a restrained indigo theme and Inter, bundled through `@fontsource/inter`.

| Section | What it does | SPEC |
|---|---|---|
| 1 Choose folder | **Choose folder** and **Rescan** (or **Choose folder again** in read-only folder mode). Shows the folder's top-level spreadsheets with their sheets; an unreadable file is marked "Can't read this file". The read-only note appears word for word. **Saved setups** lists the folder's setup files, each with a Load button. This section also holds **Load setup from disk** and **Save setup**, which asks for a name and asks before overwriting. | §3, §4.1, §4.9 |
| 2 Select files and sheets | Comparison and Reference file and sheet dropdowns. A sheet dropdown shows only the selected file's sheets. Unreadable files are shown but disabled. The header row message appears under the sheet's dropdown. A CSV preview shows the first 5 rows as raw text. **Swap** is here, and so is the same-file-and-sheet warning, which does not block. | §2, §3, §4.2 |
| 3 Key Pairs | Header dropdowns with auto-fill. Rows can be added and removed, and reordered by drag and drop (dnd-kit) or with the keyboard-accessible move buttons. The **live key check** sits directly underneath, with **[Review]** and **[Aggregate this side]** on each duplicate line. | §4.3, §6.4 |
| 4 Aggregation | One None / Aggregate by key control per side. | §4.4 |
| 5 Compare Pairs | The same table as Key Pairs, plus the Aggregation function column. That column is enabled only while a side is aggregated, and defaults every row to Sum when it becomes enabled. | §4.5 |
| 6 Settings | Threshold (a text field, so `abc` can be typed and rejected), Ignore sign, and duplicate handling per side. Duplicate handling is disabled on an aggregated side but keeps its value. | §4.6 |
| 7 Run | Re-reads both files and validates, then shows every failure at once. It shows the duplicate pop-up when needed, then the results. | §4.7, §4.8, §6.5 |

**Duplicate Review** is a read-only modal. On the left are the duplicate keys with their row counts; on the right, the selected key's rows from both files, stacked and labelled `Comparison row 2` and so on. Below them is the `Same in every row: …` line, and the differing columns are shown in full and highlighted.

**The duplicate pop-up** holds the spec's text and **[Proceed]** and **[Cancel]**, and nothing else.

### 1.2 Code

| Where | What |
|---|---|
| `src/folder/live.ts` | Live folder mode: `showDirectoryPicker` with read/write access. It lists top-level files only and reads and finds names after NFC normalisation. Writes check permission first and fall back to a download when access is denied or the write is refused (`NotAllowedError`). |
| `src/folder/readonly.ts` | Read-only folder mode: a hidden `<input type="file" webkitdirectory>` owned by the folder layer. It uses top-level files only (by `webkitRelativePath`). A file that can no longer be read becomes `FolderReadError('changed')`, and every write is a download. |
| `src/folder/detect.ts`, `index.ts`, `download.ts` | Feature detection (`showDirectoryPicker`, then `webkitdirectory`, else unsupported), the folder chooser, the panel labels and note, and Safari-safe downloads. Nothing outside the folder layer knows the mode, apart from the folder panel's labels and note. |
| `src/engine/keycheck.ts` | **New engine module.** The live key check reuses preparation, so rows, keys, duplicates and long numeric IDs are counted exactly as Run counts them. It uses only Key Pair rows that are complete and found in row 1. |
| `src/engine/review.ts` | **New engine module.** The Duplicate Review model: the §6.7 column layout, the stacked rows, and "same" or "differ" through `valuesMatch` with Threshold and Ignore sign. |
| `src/engine/prepare.ts` | `loadSide` now reports a side with no file or sheet chosen (`sheet-missing`, "Reference sheet: choose a Reference file and sheet."). |
| `src/setup/setup-file.ts` | The setup file schema (Zod), moved from `scripts/test-data/setup-schema.ts` (which now re-exports it) so the app and the test data share one definition. It also parses, checks the format version, and serialises. |
| `src/ui/state/setup.ts` | **Pure setup transitions**, unit-tested: choosing files and sheets, keeping pairs, Rescan reconcile, auto-fill, add, remove and move, the function column, Swap, Threshold parsing, the setup file, and Load restore. |
| `src/ui/state/messages.ts` | The live key check lines and the pop-up text (pure). |
| `src/ui/store.ts` | A Zustand store that wires the folder layer and the engine together. It holds no comparison logic. |
| `src/ui/components/*`, `App.tsx`, `theme.ts` | The screens described above. |

The engine runs on the main thread (section 4, D21).

---

## 2. Tests added and their results

### 2.1 Unit and scenario tests (Vitest, Node)

| File | Tests | What they cover |
|---|---|---|
| `src/ui/state/setup.test.ts` | 36 | **Auto-fill** (header matching rule, the Reference sheet's spelling, no match, hand pairing kept, stale auto-fill dropped). **Swap** (every per-side element exchanged, shared settings kept, Swap twice is the identity). **Saving** (names and settings only, requirements, unfilled headers, negative Threshold, names). **Loading** (full restore, missing header, file and sheet listed, NFC/NFD, R19, header-row-failure sheets, UI-08). Also files and sheets, keeping pairs, Rescan reconcile, reordering, the function column, duplicate handling and Threshold parsing. |
| `src/ui/state/messages.test.ts` | 8 | Count formatting (R21), every live key check line kind, singular wording, long numeric ID lines, the pop-up text. |
| `tests/ui/setup-scenarios.test.ts` | 31 | Against the real test-data in Node: **every `liveKeyCheck` assertion** in `expected/` (UI-10, UI-11, UI-19, DU-09 to DU-12, KY-11), every `duplicatePopup` assertion (DU-10, DU-11), and Swap, the function column and save/load giving exactly the Setups that UI-07, UI-10, UI-12, DU-09, UI-14, UI-15, UI-24, UI-25 and UI-08 name. Also DU-12's Duplicate Review layout, Same line and values. |
| `src/engine/keycheck.test.ts` | 8 | Counts, duplicates, groups, the composite key, long numeric IDs, only usable pairs, header row failures, ambiguous headers. |
| `src/engine/review.test.ts` | 11 | §6.7 layout and labels, stacking (including the other side's single row), remaining columns, §8 rules, the Threshold (pairwise), Ignore sign, **a Key Pair column that differs is shown as a column** (asked for in Phase 0 §6), incomplete Compare Pairs, blank headers. |
| `src/engine/validate.test.ts` | +1 (22) | No file or sheet chosen. |
| `src/folder/toplevel.test.ts` | 2 | Read-only folder mode's top-level rule. |

### 2.2 End-to-end tests (Playwright)

Chromium runs **live folder mode**. An init script replaces `showDirectoryPicker` with a function that returns an OPFS folder filled with copies of the test data; UI-16 wraps that handle so write access is denied. WebKit runs **read-only folder mode**: Playwright's file chooser gives the `webkitdirectory` input a temporary copy of the folder. Every test works on its own copy, so files can be added, replaced and removed. Results are checked against `test-data/expected/` with the engine tests' projections (`tests/e2e/support/expect-results.ts`). Those projections cover full results for `full` runs, display text for `sameResultsAs`, and counts for `summary` runs.

| Spec | Scenarios |
|---|---|
| `folder.spec.ts` | UI-01, UI-02, UI-20 (including Chromium with `showDirectoryPicker` deleted), UI-21, IN-08, IN-09, IN-10, IN-25; no requests to other origins |
| `pairs.spec.ts` | UI-03, UI-04, UI-05, UI-06, UI-07 (drag and drop *and* move buttons), UI-09, UI-10, UI-12, UI-13 |
| `keycheck.spec.ts` | UI-11 (every listed line, and the eight refresh steps), UI-19 (timed), DU-09, DU-10, DU-11, DU-12 |
| `validation.spec.ts` | UI-08 (all four runs, the file replacement, Threshold `abc` and empty), IN-19, IN-20, IN-21, UI-17, UI-18, UI-23 |
| `setups.spec.ts` | UI-14 (including overwrite Cancel and Overwrite), UI-15, UI-16, UI-22, UI-24, UI-25 |

**UI-19 timing.** This is measured in the page, from the pointer or key event to the moment the live key check shows the new lines. At 1,204 and 1,198 rows, each change took **15–60 ms** in Chromium and WebKit, against a limit of 300 ms.

### 2.3 Results

| Command | Result |
|---|---|
| `npm test` (TZ=Asia/Kolkata) | `Test Files  38 passed (38)` / `Tests  951 passed (951)` |
| `npm test` (TZ=UTC) | `Test Files  38 passed (38)` / `Tests  951 passed (951)` |
| `npm run test:e2e` | `81 passed`, `7 skipped` (Chromium and WebKit). The skips are the single-mode scenarios: UI-21, UI-22, UI-23 and UI-24 skip in Chromium; UI-16, UI-08's file replacement, and UI-20's Chromium-without-picker case skip in WebKit. |
| `npm run typecheck` | exit 0 (four tsconfigs: app, engine without the DOM lib, node, and the new e2e) |
| `npm run lint` | exit 0 |
| `npm run build` | `✓ built`. Vite warns that the bundle is over 500 kB (SheetJS); see section 5. |
| `npm run check:deps` | `check:deps ok (1 xlsx entry, all from cdn.sheetjs.com)` |
| `npm run check:test-data` | no problems (also inside `npm test`) |

Every Phase 0, 1 and 2 test still passes; the 852 earlier tests are among the 951.

---

## 3. Deviations from the spec, and why

No requirement was changed.

| Point | Why |
|---|---|
| The results view is a simple placeholder: key counts, mismatches per column, and the grid with highlights. | SPEC §12 Phase 3: "a simple placeholder results view is enough until Phase 4". |
| The engine runs on the main thread, not in a Web Worker. | SPEC §11 asks for a worker only if a step blocks for more than about 100 ms. At 1,204 and 1,198 rows in Chromium: reading a sheet takes 19 ms, the live key check 3–5 ms, `startRun` 20–25 ms and `finishRun` 6 ms. |
| A test-only hook: when an init script sets `window.__PRAMAAN_E2E__`, the app puts the last run there. | It lets the e2e tests compare a UI run with the expected results until Phase 4's screens can be read directly. Without the init script it does nothing. |

---

## 4. Decisions on points the spec leaves open

These were decided under the owner's delegation. None changes an expected result. **Owner sign-off, 2026-10-11:** every decision stands as written.

### 4.1 Wording

| # | Decision | If the owner decides otherwise |
|---|---|---|
| D1 | **Singular wording (Phase 0 Q1):** "⚠ 1 key repeats in Comparison (2 rows)…", "There is 1 duplicate key (Comparison: 1, Reference: 0)…", "1 row → 1 group". | Plural everywhere: `messages.ts`. |
| D2 | **Live key check when the key is not unique on both sides:** each side gets its own line. That line is the duplicate line, the group line, or `✓ Key is unique in Reference (4 rows)`. The combined `✓ Key is unique in both files (…)` line appears only when neither side is aggregated and neither has duplicates. | Show no line for a unique side. |
| D3 | **Long numeric ID line:** one per key column header, even when both sides have it under the same name. | One per side. |
| D4 | **Same-file-and-sheet warning:** "The same file and sheet are selected on both sides. The run is allowed, but every key compares with itself." | Reword in `FilesPanel.tsx`. |
| D5 | **Load messages:** a successful load says `Loaded <file>.`. When something is missing, the message lists one item per file, sheet or header, for example `Compare Pairs row 1: Reference header Notional Amount`. A missing file or sheet is listed once; that side's headers are emptied without separate items. | List each header too. |
| D6 | **No file or sheet chosen at Run** gives a `sheet-missing` failure: "Reference sheet: choose a Reference file and sheet." This is in the engine's `loadSide`. | — |

### 4.2 Files, sheets and pairs

| # | Decision | If the owner decides otherwise |
|---|---|---|
| D7 | **Choosing a file** keeps the current sheet if the new file has a sheet of that name (NFC); otherwise it chooses the only sheet of a single-sheet file (every CSV); otherwise it leaves the sheet to choose. | Always leave the sheet empty. |
| D8 | **Keeping pairs (§4.9)** happens when a sheet's headers become known: after the user selects a sheet, after Rescan or Choose folder again, and at Load. A kept header takes the new sheet's spelling. While a side has no sheet, or its row 1 fails the header row checks, its headers are left as they are. That is why UI-19 step 5's Key Pairs survive the moment between changing the file and choosing the sheet. | — |
| D9 | **Auto-fill:** picking a Comparison header fills the Reference header when a match exists, replacing what was there. With no match, a Reference header that was the previous Comparison header's match is emptied, and a header paired by hand is kept. | — |
| D10 | **Aggregation function column:** when it becomes enabled, every row becomes Sum; when it becomes disabled, every row is cleared, because the column "shows no function". A new Compare Pair gets Sum while the column is enabled. Load restores functions as saved (R19). | Keep functions while disabled. |
| D11 | **A disabled duplicate handling value is kept and saved as is (Phase 0 Q9, R10).** | — |
| D12 | **Unreadable files** appear in the file dropdowns, disabled, labelled `<name> (Can't read this file)`. | Leave them out of the dropdowns. |
| D13 | **Header dropdowns** offer each non-blank row-1 header once (so a header that appears twice is offered once; validation reports it at Run). They are searchable and clearable. | — |
| D14 | **CSV preview (Phase 0 Q8):** the first 5 rows of the file, counting the header record, so a header and 4 records. | Header plus 5 records. |
| D15 | **The folder list** is sorted by name, ignoring case. | Folder order. |

### 4.3 Setups

| # | Decision | If the owner decides otherwise |
|---|---|---|
| D16 | **Save setup** needs both files and sheets chosen, and a numeric Threshold, because a setup file holds the Threshold as a number. A name may not be empty, start with a dot, or contain `\ / : * ? " < > \|`. A typed `.pramaan.json` ending is not doubled. Files are written as 2-space-indented JSON. | Save a partial setup. |
| D17 | **Overwrite confirmation** is asked only when the file would go into the folder. A download can't overwrite, so it isn't asked in read-only folder mode or when write access is denied. Cancel closes the dialog without saving. | Ask in every mode. |
| D18 | **After saving into the folder,** the file appears under Saved setups at once, without a rescan. | — |
| D19 | **Rescan / Choose folder again** reconciles silently, with no message. A file that is gone, or has become unreadable, empties that side's file, sheet and headers. A sheet that is gone empties that side's sheet and headers. | Show a message like Load's. |

### 4.4 Duplicate Review, pop-up and engine

| # | Decision | If the owner decides otherwise |
|---|---|---|
| D20 | **"Same" means every two rows match** under §8 (pairwise). A Threshold can make matching non-transitive (1.0, 1.1 and 1.2 with Threshold 0.1), and pairwise is the literal reading of "every row has the same value". An invalid Threshold field counts as 0 on this screen; Run reports it. | Compare each row with the first row. |
| D21 | **No Web Worker** (section 3, with timings). | Move `startRun` and `finishRun` behind Comlink. The engine returns plain objects, so it can move unchanged. |
| D22 | **Duplicate Review from the live key check** lists every duplicate key of both sides, and opens on the first key that repeats on the side whose **[Review]** was clicked. It uses the complete Compare Pairs; an incomplete one's columns count as remaining columns. A remaining column with a blank header is labelled `Column F`. With nothing the same, the Same line is left out. | — |
| D23 | **Closing the pop-up** with Escape or by clicking outside it counts as Cancel. It has no title and no close button. | — |
| D24 | **A missing file at Run in live folder mode** is passed to the engine as unreadable. The message is "The Comparison file X can't be read." | A separate "not in the folder" message. |
| D25 | **Run failures** stay on screen until the next Run. | Clear them on any change. |
| D26 | **Read-only folder mode:** a file is top-level when its `webkitRelativePath` is `<folder>/<name>`; a file with no relative path is taken as top-level. | — |
| D27 | **Live folder mode write permission:** a handle without `queryPermission` is treated as writable; `denied` falls back to a download without prompting; `prompt` asks with `requestPermission`. | — |

---

## 5. Open questions

| # | Question | Where it matters |
|---|---|---|
| Q1 | **UI-07's steps don't reach its own Setup.** The behaviour text removes Notional, adds Currency, moves Rate to row 1, "giving Rate, Counterparty, Trade Date, Currency". From `Main.pramaan.json`'s order (Notional, Trade Date, Counterparty, Rate), those steps give Rate, **Trade Date, Counterparty**, Currency. `setups/UI-07.pramaan.json` and the summary use Rate, Counterparty, Trade Date, Currency. The tests make one extra move (Counterparty up) and check against the Setup file. The expected file was not changed. **Owner ruling (2026-10-11): the Setup file is authoritative;** the tests keep the extra move and the expected file is left as it is. | `expected/UI-07.json` text only; no result changes. |
| Q2 | **Bundle size.** The production bundle is about 1 MB (325 kB gzipped), mostly SheetJS. Vite warns above 500 kB. Code-splitting the reader is possible but not needed for a local tool. Accept, or split in Phase 5? | Build warning only. |
| Q3 | **`npm audit`** still reports the 2 moderate `uuid` issues through ExcelJS that Phase 0 noted. Phase 3 added no audit findings. To review before Phase 5's export. | Tooling. |

Phase 0's Q1 (singular wording) and Q8 (preview rows) are now decided as D1 and D14. Q9 (DU-09 save) is D11, and its test passes.

---

## 6. Notes for later phases

**Phase 4 (results screens)**

- The results are in `useAppStore((s) => s.results)`: `{ setup, results, ranAt }`. `ranAt` is when Run was clicked, for the Summary's run date and time. Replace `ResultsView.tsx` with the full screens.
- To open Duplicate Review from the Duplicates section, call `duplicateReview` with the sheets read at Run. The live key check version uses the sheets read at selection, and the run's sheets may be newer. Pass the run's Setup, and open on the selected key.
- `HIGHLIGHT` in `theme.ts` holds the two fixed colours.
- `expectResults` (`tests/e2e/support/expect-results.ts`) already compares a UI run with any expected run. RS-08 can reuse it once the grid is read from the screen.

**Phase 5 (export)**

- Writes go through `Folder.write(name, bytes, mime)`, which falls back to a download on its own. The Save setup flow (exists check, overwrite confirmation) is the model for EX-01 and EX-02's `_2` naming. Use `Folder.exists`.
- The e2e harness's denied-write wrapper (`denyWrite: true`) and the download helpers can be reused for EX-03 and EX-11.

---

## 7. Phase 3 acceptance checklist

- [x] **Scenarios UI-01 to UI-25, DU-09 to DU-12, IN-08 to IN-10, IN-19 to IN-21 and IN-25 pass in the UI, in both Chromium and WebKit unless a scenario names one folder mode.** Section 2.2 maps each scenario to its spec file; all 81 runnable tests pass. Single-mode scenarios run in their named mode only: UI-16 and UI-08's file replacement in live folder mode (Chromium); UI-21, UI-22, UI-23 and UI-24 in read-only folder mode (WebKit).
- [x] **Every earlier test still passes.** 951 of 951 under both time zones, including all 852 earlier tests; typecheck, lint, build, `check:deps` and `check:test-data` pass.
- [x] End-to-end tests covering the setup flow against the test-data folder, in Chromium (live folder mode) and WebKit (read-only folder mode) (section 2.2).
- [x] Unit tests for UI state logic: auto-fill, Swap, and saving and loading setups (section 2.1).
- [x] **The product owner has reviewed and signed off Phase 3** (2026-10-11).
