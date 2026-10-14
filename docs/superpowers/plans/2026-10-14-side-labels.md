# Side Labels Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Wherever the app or the export describes one side's data, name that side's file through a short *side label* (decision F26), instead of the role words Comparison/Reference.

**Architecture:** The engine keeps `Side = 'Comparison' | 'Reference'` and the five stored status values. A new pure module, `src/ui/state/labels.ts`, derives the labels from the Setup's file and sheet names and builds every labelled phrase. `results.ts`, `messages.ts` and `src/export/workbook.ts` take a `SideLabels` argument: the screens pass the short labels, the export passes the full ones. Highlights, filters and AG Grid column ids are keyed on status and role, never on display text.

**Tech Stack:** TypeScript (strict), React 19, Mantine, AG Grid Community 36, ExcelJS, Vitest, Playwright.

**Spec:** `docs/superpowers/specs/2026-10-14-side-labels-design.md` (read it first; section numbers below, §n, refer to it unless marked SPEC §n).

## Global Constraints

- Work on branch `owner-feedback-side-labels`. End every commit message with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- The engine's `Side` values, the stored status strings (`Found`, `Only in Comparison`, `Only in Reference`, `Duplicate (excluded)`, `Duplicate (not used)`), the engine's `duplicateNote` text and every engine-level field of `test-data/expected/*.json` stay unchanged.
- Expected results are worked out by hand from the amended SPEC. Never generate or adjust them by running app code. The exact new strings are given in this plan.
- Label separator: ` · ` (space, U+00B7, space). Short-label limit: 24 code points, shortened to the first 12 and the last 11 code points around `…` (U+2026).
- `src/ui/state/` and `src/export/` must not use DOM types (CLAUDE.md). The engine must not import from `src/ui`.
- Role words stay in: setup panel headings and field names, Run settings (screen and export), Excel sheet names, the export file name, and AG Grid column ids.
- Every `npm test` run covers both `TZ=Asia/Kolkata` and `TZ=UTC`. After a task, `npm test`, `npm run typecheck` and `npm run lint` must pass; tasks 7 to 10 also run the e2e specs they touch.

## Review Focus

1. **A label that happens to equal a status or a role word** (a file named `Only in Comparison.xlsx`, or `FALSE.csv`): highlights and filters must not change. Task 4 pins this with a test.
2. **Swap, then Run again without changing anything else**: every label, legend item and header moves with its file. Task 7's LB-06 e2e test pins this.
3. **The same workbook on both sides**, the most likely real-world collision: labels must differ, and the UI-09 warning still shows. Task 9's LB-03 and LB-04 tests pin this.
4. **Decomposed Unicode file names (macOS)**: labels are shown NFC, so the setup screen and results agree. Task 2's unit test and Task 9's LB-05 test pin this.
5. **A header in the Comparison sheet that already equals `<Column>_<Reference label>`**: the export's ` (2)` rule still applies. Task 8 moves the EX-08 clash column to `Notional_Reference.xlsx` so this stays tested.

---

### Task 1: Amend SPEC.md, CLAUDE.md and record F26

**Files:**
- Modify: `SPEC.md` (§2, §6.4, §6.5, §8.5, §9.1–§9.4; the §13 rows RS-03, RS-04, EX-08 and ST-01 wording)
- Modify: `CLAUDE.md` (Terminology; the "Owner rulings" paragraph)
- Modify: `docs/phase-5-report.md` (new §4.8)

- [ ] **Step 1: SPEC §2.** Add the term **side label**, defined by spec §4.1 (rules 1 to 4 and the role-word rule) and §4.2 (on-screen shortening, full label in the export). State the guiding rule: role words name roles; labels name data.
- [ ] **Step 2: SPEC §6.4 and §6.5.** Replace `Comparison`/`Reference` in the quoted per-side lines and the pop-up text with `<side label>`, for example `⚠ 2 keys repeat in <side label> (5 rows). Handling: Exclude.` and `(<Comparison side label>: 3, <Reference side label>: 2)`. `✓ Key is unique in both files (…)` is unchanged.
- [ ] **Step 3: SPEC §8.5.** Add one sentence: the statuses are stored as these literal values; `Only in Comparison` and `Only in Reference` are **shown** as `Only in <side label>` on screen and in the export.
- [ ] **Step 4: SPEC §9.1–§9.4.** Apply spec §5.1 and §5.3 exactly: the legend (spec §4.3); headers `<Column>_<Reference side label>`, `<Column>_<Comparison side label>`, `<Column>_Match`; Duplicate Note `<side label>: first of 3 rows used`; Key Status and All Match `Only in <Comparison side label>`; Exceptions heading `Keys found only in <Reference side label>`; Side columns hold labels; Annotated Comparison inserts `<Column>_<Reference side label>`; sheet names, the file name and Run settings are unchanged. Keep the highlight rule (light amber `#FFEB9C` for a key only on the Comparison side).
- [ ] **Step 5: SPEC §13.** Reword RS-03, RS-04, EX-08 and ST-01 so they say `Only in <Comparison side label>` and `<Column>_<Reference side label>`. Do **not** add LB rows yet: `check:test-data` fails for §13 IDs without scenarios, so Task 9 adds them.
- [ ] **Step 6: CLAUDE.md.** In Terminology, after the sentence listing the five status values, add: "They are stored as these literal strings; the two side statuses are shown as `Only in <side label>` (F26, `src/ui/state/labels.ts`). Comparison/Reference stay the role names in code, setup headings, Run settings and Excel sheet names." In the Owner rulings paragraph, append: "Then F26 (side labels name the files in results, setup messages and the export), recorded in §4.8; design in `docs/superpowers/specs/2026-10-14-side-labels-design.md`."
- [ ] **Step 7: `docs/phase-5-report.md`.** Add `### 4.8 Changes after owner feedback (2026-10-14)`, with F26 as one entry: problem, the label rule, where labels appear, what is unchanged, and a link to the spec. Follow the style of §4.7.
- [ ] **Step 8: Verify and commit.** Run `npm run check:test-data`. Expected: PASS (no §13 IDs were added or removed).

```bash
git add SPEC.md CLAUDE.md docs/phase-5-report.md
git commit -m "SPEC: side labels name the files in results, messages and export (F26)"
```

---

### Task 2: The labels module

**Files:**
- Create: `src/ui/state/labels.ts`
- Test: `src/ui/state/labels.test.ts`

**Interfaces:**
- Produces:
  - `interface SideNames { comparison: { file: string; sheet: string }; reference: { file: string; sheet: string } }`: the engine's `Setup` satisfies it.
  - `interface SideLabels { comparison: string; reference: string }`
  - `sideLabels(names: SideNames): SideLabels` returns full labels, NFC.
  - `shortLabel(label: string): string`
  - `screenLabels(names: SideNames): SideLabels` returns `shortLabel` of each full label.
  - `labelOf(side: Side, labels: SideLabels): string`
  - `onlyInText(label: string): string` returns `` `Only in ${label}` ``.
  - `rowStatusText(status: RowStatus, labels: SideLabels): string` maps `Only in Comparison` and `Only in Reference` to `onlyInText` of that side's label, and leaves the other statuses as they are.
  - `legendItems(names: SideNames): { role: Side; text: string }[]` returns `[{ role: 'Comparison', text: '<file> · <sheet>' }, { role: 'Reference', … }]`, names NFC.
  - `sideLabelsOf(state: SetupState, short: boolean): SideLabels | null` returns null unless both sides have a file and a sheet.

- [ ] **Step 1: Write the failing tests** in `src/ui/state/labels.test.ts`, one `it` per line below.

```ts
const names = (cf: string, cs: string, rf: string, rs: string) => ({ comparison: { file: cf, sheet: cs }, reference: { file: rf, sheet: rs } });

expect(sideLabels(names('Q3 Trades.xlsx', 'Main', 'Ledger.xlsx', 'Main'))).toEqual({ comparison: 'Q3 Trades', reference: 'Ledger' });           // rule 1
expect(sideLabels(names('Trades.xlsx', 'Main', 'Trades.csv', 'Trades'))).toEqual({ comparison: 'Trades.xlsx', reference: 'Trades.csv' });   // rule 2
expect(sideLabels(names('Book.xlsx', 'Jan', 'Book.xlsx', 'Feb'))).toEqual({ comparison: 'Book · Jan', reference: 'Book · Feb' });             // rule 3
expect(sideLabels(names('Book.xlsx', 'Main', 'Book.xlsx', 'Main'))).toEqual({ comparison: 'Book · Main (Comparison)', reference: 'Book · Main (Reference)' }); // rule 4
expect(sideLabels(names('Reference.xlsx', 'UI-10b', 'Comparison.xlsx', 'UI-10a'))).toEqual({ comparison: 'Reference.xlsx', reference: 'Comparison.xlsx' }); // role-word rule
expect(sideLabels(names('Comparison.xlsx', 'Main', 'Q3.xlsx', 'Main'))).toEqual({ comparison: 'Comparison.xlsx', reference: 'Q3' });          // role-word rule, one side only
expect(sideLabels(names('Comparison.xlsx', 'Main', 'Comparison.csv', 'Comparison'))).toEqual({ comparison: 'Comparison.xlsx', reference: 'Comparison.csv' });
expect(sideLabels(names('Comparison.xlsx', 'Main', 'Comparison.xlsx', 'IN-13'))).toEqual({ comparison: 'Comparison · Main', reference: 'Comparison · IN-13' });
expect(sideLabels(names('trades.xlsx', 'Main', 'Trades.xlsx', 'Main'))).toEqual({ comparison: 'trades', reference: 'Trades' });              // case differs: rule 1
expect(sideLabels(names('README', 'Sheet1', '.hidden.csv', '.hidden'))).toEqual({ comparison: 'README', reference: '.hidden' });             // no extension; leading dot
expect(sideLabels(names('Société.xlsx', 'Opérations', 'Société.xlsx', 'Référence')))
  .toEqual({ comparison: 'Société · Opérations', reference: 'Société · Référence' });                                                       // NFC output
expect(sideLabels(names('Société.xlsx', 'Main', 'Société.xlsx', 'Main')).comparison).toBe('Société · Main (Comparison)');      // NFC compare

expect(shortLabel('abcdefghijklmnopqrstuvw')).toBe('abcdefghijklmnopqrstuvw');      // 23
expect(shortLabel('abcdefghijklmnopqrstuvwx')).toBe('abcdefghijklmnopqrstuvwx');    // 24
expect(shortLabel('abcdefghijklmnopqrstuvwxy')).toBe('abcdefghijkl…opqrstuvwxy');   // 25
expect(shortLabel('Positions_2026_Q3_reconciliation_final_v2')).toBe('Positions_20…on_final_v2');
expect(Array.from(shortLabel('😀'.repeat(30)))).toEqual([...Array(12).fill('😀'), '…', ...Array(11).fill('😀')]);

expect(rowStatusText('Only in Comparison', { comparison: 'A', reference: 'B' })).toBe('Only in A');
expect(rowStatusText('Only in Reference', { comparison: 'A', reference: 'B' })).toBe('Only in B');
expect(rowStatusText('Duplicate (not used)', { comparison: 'A', reference: 'B' })).toBe('Duplicate (not used)');
expect(legendItems(names('Q3 Trades.xlsx', 'Main', 'Ledger.xlsx', 'Main'))).toEqual([
  { role: 'Comparison', text: 'Q3 Trades.xlsx · Main' }, { role: 'Reference', text: 'Ledger.xlsx · Main' },
]);
```

Add a `sideLabelsOf` test: it returns null when `state.reference.sheet` is null, and with `short: true` it returns shortened labels.

- [ ] **Step 2: Run them to check they fail.** `TZ=UTC npx vitest run src/ui/state/labels.test.ts`. Expected: FAIL (module not found).
- [ ] **Step 3: Implement `labels.ts`.** The stem is the name up to the last `.`, but only when that `.` is not the first character. The role-word check is exact and runs after NFC. Build the candidates for rules 1 to 4 in order and return the first pair whose two labels differ. Count code points with `Array.from`. Put a one-line comment on each exported function that cites spec §4. Import `Side` and `RowStatus` types from `../../engine` and `SetupState` from `./setup`.
- [ ] **Step 4: Run the tests to check they pass.** `TZ=UTC npx vitest run src/ui/state/labels.test.ts`. Expected: PASS.
- [ ] **Step 5: Commit.** `git add src/ui/state/labels.ts src/ui/state/labels.test.ts`, then `git commit -m "Side labels: derive short file-based labels for each side (F26)"`.

---

### Task 3: Structured Duplicate Notes from the engine

**Files:**
- Modify: `src/engine/duplicates.ts` (`RowChoice`), `src/engine/results.ts` (`GridRow`, grid building), `src/engine/index.ts` (export the new type)
- Modify: `src/ui/state/labels.ts` (add `duplicateNoteText`)
- Test: `src/engine/results.test.ts`, `src/ui/state/labels.test.ts`

**Interfaces:**
- Produces:
  - `export interface DuplicateNotePart { side: Side; which: 'first' | 'last'; of: number }` in `src/engine/duplicates.ts`, re-exported from `src/engine/index.ts`.
  - `RowChoice.part: DuplicateNotePart`.
  - `GridRow.duplicateNoteParts: DuplicateNotePart[]`, in the same order as the parts of `duplicateNote` (Comparison first).
  - `duplicateNoteText(parts: readonly DuplicateNotePart[], labels: SideLabels): string`, in `labels.ts`. Each part is `` `${label}: ${which} of ${of} rows used` ``, and parts are joined with `; `.

- [ ] **Step 1: Write the failing tests.**
  - In `src/engine/results.test.ts`, using that file's existing way of building a run, check that a key repeating on both sides under First occurrence (3 rows on Comparison, 2 on Reference) gives `duplicateNoteParts` equal to `[{ side: 'Comparison', which: 'first', of: 3 }, { side: 'Reference', which: 'first', of: 2 }]`, and that `duplicateNote` is still `'Comparison: first of 3 rows used; Reference: first of 2 rows used'`.
  - In `labels.test.ts`: `duplicateNoteText([{ side: 'Comparison', which: 'first', of: 2 }, { side: 'Reference', which: 'last', of: 2 }], { comparison: 'Q3 Trades', reference: 'Ledger' })` equals `'Q3 Trades: first of 2 rows used; Ledger: last of 2 rows used'`, and `duplicateNoteText([], …)` equals `''`.
- [ ] **Step 2: Run them to check they fail.** `TZ=UTC npx vitest run src/engine/results.test.ts src/ui/state/labels.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement.** Set `part` next to `note` in `applyDuplicateHandling`. Carry it through the unit to the grid row, as `note` is carried today.
- [ ] **Step 4: Run the engine scenario tests.** Run `TZ=UTC npx vitest run src/engine tests/engine src/ui/state/labels.test.ts`, then `npm run lint`. Expected: PASS. `tests/engine/harness.ts` `resultsShape` lists grid fields explicitly, so the expected results are unaffected.
- [ ] **Step 5: Commit.** Commit with the message `Engine: emit Duplicate Note parts beside the note text (F26)`.

---

### Task 4: Key highlights on status, not text

This is a behaviour-preserving refactor. No labels yet.

**Files:**
- Modify: `src/ui/state/results.ts` (replace `highlightOf(text)`)
- Modify: `src/ui/components/results/ResultsGrid.tsx` (`highlightRules`)
- Modify: `src/export/workbook.ts` (`OutCell`, `Table.highlight`, `addTable`, the Results and Annotated tables)
- Test: `src/ui/state/results.test.ts`, `tests/ui/results-scenarios.test.ts` (RS-03), `tests/export/export-scenarios.test.ts` (EX-06 must still pass unchanged)

**Interfaces:**
- Produces:
  - `gridRowHighlights(row: GridRow): Record<string, Highlight>`, keyed by grid column id (Task 5 introduces the ids; the ids already equal today's headers). The `Key Status` and `All Match` cells of a row with `keyStatus === 'Only in Comparison'` are `'only-in-comparison'`. `All Match` false, and each `<Column>_Match` false, are `'false'`. Any id that isn't present gets no highlight.
  - `rowStatusHighlight(status: RowStatus): Highlight` returns `'only-in-comparison'` for `Only in Comparison`, otherwise null (for the Annotated Key Status cell).
  - `OutCell` gains `highlight?: 'false' | 'only-in-comparison'`. `Table.highlight` is removed. `matchCell` sets `'false'` for `false`.

- [ ] **Step 1: Write the failing tests.**
  - In `tests/ui/results-scenarios.test.ts`, rewrite RS-03: across `main.grid`, the counts over `Object.values(gridRowHighlights(row))` are 11 `'false'` and 4 `'only-in-comparison'` (today's numbers).
  - In `src/ui/state/results.test.ts`, add the Review Focus #1 test: a hand-built `GridRow` with `keyStatus: 'Found'` and a value cell whose text is `'Only in Comparison'` gets no highlight on that cell.
- [ ] **Step 2: Run them to check they fail.** `TZ=UTC npx vitest run tests/ui/results-scenarios.test.ts src/ui/state/results.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement.**
  - Add `highlights: Record<string, Highlight>` to `GridLine` in `ResultsGrid.tsx`. The cell class rules then read `params.data?.highlights[params.colDef.colId!]`.
  - In `workbook.ts`, set `highlight` on the cells that need it: All Match and Key Status of an `Only in Comparison` grid row; the Annotated Key Status via `rowStatusHighlight`; FALSE match cells via `matchCell`.
  - `addTable` fills from `out.highlight`.
  - Delete `highlightOf`.
- [ ] **Step 4: Run the tests to check they pass.** Run `npm test`. Expected: PASS, including EX-06 (the fills are unchanged).
- [ ] **Step 5: Commit.** Commit with the message `Key the amber and red highlights on status, not on cell text (F26)`.

---

### Task 5: Label-aware results view models

**Files:**
- Modify: `src/ui/state/results.ts`
- Test: `src/ui/state/results.test.ts`, `tests/ui/results-scenarios.test.ts`

**Interfaces:**
- Consumes: Task 2 (`SideLabels`, `onlyInText`, `labelOf`), Task 3 (`duplicateNoteText`, `GridRow.duplicateNoteParts`).
- Produces (each takes `labels: SideLabels` as its last parameter; the callers decide short or full):
  - `summaryModel(run: RunView, labels: SideLabels): SummaryModel`
    - `SideCounts` gains `label: string`.
    - `keyCounts` labels become `onlyInText(labels.comparison)` and `onlyInText(labels.reference)`.
    - `hiddenRowsNote` reads `` `All rows were included, whether hidden or filtered (${labels.comparison}: n, ${labels.reference}: n hidden or filtered).` ``
    - `settings` is unchanged.
  - `gridColumns(compareColumns: readonly string[], labels: SideLabels): { id: string; header: string }[]`
    - It replaces `gridColumnHeaders`.
    - The ids are `Key`, `Key Status`, `Duplicate Note`, `All Match`, then for each column `` `${c}_Reference` ``, `` `${c}_Comparison` `` and `` `${c}_Match` ``.
    - The headers are the same, except that `` `${c}_${labels.reference}` `` and `` `${c}_${labels.comparison}` `` replace the two side ids.
  - `gridRowTexts(row: GridRow, labels: SideLabels): Record<string, string>`, keyed by id.
    - Key Status is `rowStatusText(row.keyStatus, labels)`.
    - Duplicate Note is `duplicateNoteText(row.duplicateNoteParts, labels)`.
    - All Match is `allMatchText(row, labels)`.
  - `allMatchText(row: GridRow, labels: SideLabels): string`
  - `gridViewOptions(compareColumns, labels)`: the `only-in-comparison` option's label is `onlyInText(labels.comparison)`.
  - `drillDown(results, row, labels)`
    - `DrillDownSide` gains `label: string`.
    - The empty text belongs to the view model: `DrillDownSide.emptyText` is `` `No ${labels.reference} rows: the key is only in ${labels.comparison}.` `` when there are no rows, else null.
  - `duplicateLines(results, labels)`
    - `repeatsOn` joins labels with ` and `.
    - Per-side handling reads `` `${label}: ${handling}` ``.
  - `duplicateRowCountHeaders(labels): [string, string]` returns `` [`${labels.comparison} rows`, `${labels.reference} rows`] ``.
  - `exceptionsDescription(results, labels)`
    - The summary is `` `Keys found only in ${labels.reference}` ``.
    - `details[0]` is unchanged (full `file · sheet` names).
    - `details[1]`, aggregated: `` `Source Row lists the ${r} rows that share the key. The other columns show their combined (aggregated) ${r} values for the compared columns.` ``
    - `details[1]`, otherwise: `` `Source Row is the key's row number in ${r}. The other columns show its ${r} values for the compared columns.` ``
  - `dataIssueLines(results, labels)`: `DataIssueLine` gains `sideLabel: string` (and keeps `side` for filtering).
  - `dataIssueSideOptions(labels): { value: Side; label: string }[]`

- [ ] **Step 1: Update the tests first.** In `tests/ui/results-scenarios.test.ts`, pass `sideLabels(loadSetup(run))` everywhere. For the test data this gives `Comparison.xlsx` / `Reference.xlsx`. Change the expected strings to these exact values:
  - RS-02 headers: `Notional_Reference.xlsx`, `Notional_Comparison.xlsx`, `Notional_Match`, and the same for Trade Date, Counterparty and Rate. `gridColumns(...).map((c) => c.id)` still equals the old header list.
  - RS-02 `T1011|FX-LDN` All Match: `Only in Comparison.xlsx`.
  - RS-04 view option label: `Only in Comparison.xlsx`.
  - RS-05 notes: `Comparison.xlsx: first of 3 rows used`, `Reference.xlsx: first of 2 rows used`, `Comparison.xlsx: first of 2 rows used; Reference.xlsx: first of 2 rows used`.
  - IN-13 note: `All rows were included, whether hidden or filtered (Comparison.xlsx: 2, Reference.xlsx: 1 hidden or filtered).`
  - RS-01 key-count labels: `['Found', 'Only in Comparison.xlsx', 'Only in Reference.xlsx', 'Keys Duplicate (excluded)', 'Rows Duplicate (not used)']`.
  - RS-06 `repeatsOn`: `Comparison.xlsx`, `Reference.xlsx` or `Comparison.xlsx and Reference.xlsx`.
  - Exceptions summary: `Keys found only in Reference.xlsx`.

  Also add an LB-style test using labels `{ comparison: 'Q3 Trades', reference: 'Ledger' }` on run `Main`. Check the RS-02 headers come out as `Notional_Ledger` / `Notional_Q3 Trades` and the drill-down `emptyText` for `T1011|FX-LDN` is `No Ledger rows: the key is only in Q3 Trades.`
- [ ] **Step 2: Run them to check they fail.** `TZ=UTC npx vitest run tests/ui/results-scenarios.test.ts src/ui/state/results.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement the signatures above** in `results.ts`. Delete `gridColumnHeaders`. Keep `gridRowPasses` keyed on `keyStatus`. Leave the callers in components and the export failing to type-check until Tasks 7 and 8, or give them a temporary `sideLabels(results.setup)` argument so `npm run typecheck` passes at this commit. Prefer the temporary argument.
- [ ] **Step 4: Run the tests to check they pass.** Run `npm test` and `npm run typecheck`. Expected: PASS. Export tests still pass, because full labels equal the temporary argument.
- [ ] **Step 5: Commit.** Commit with the message `Results view models take side labels (F26)`.

---

### Task 6: Setup-screen messages and their expected results

**Files:**
- Modify: `src/ui/state/messages.ts`, `src/ui/hooks.ts`, `src/ui/components/KeyCheckPanel.tsx`, `src/ui/components/ExampleKey.tsx`, `src/ui/components/SettingsPanels.tsx` (or wherever `aggregationLine` is rendered), and the caller of `duplicatePopupText` (`grep -rn "duplicatePopupText" src`)
- Modify (hand-written expected): `test-data/expected/DU-09.json`, `DU-10.json`, `DU-12.json`, `UI-10.json`, `UI-11.json`, `UI-19.json`
- Test: `src/ui/state/messages.test.ts`, `tests/ui/setup-scenarios.test.ts`, `tests/e2e/keycheck.spec.ts`

**Interfaces:**
- Consumes: Task 2 (`SideLabels`, `sideLabelsOf`).
- Produces:
  - `keyCheckLines(check: KeyCheck, labels: SideLabels): KeyCheckLine[]` (`line.side` stays the role)
  - `duplicatePopupText(counts: DuplicateCounts, labels: SideLabels): string`
  - `aggregationLine(check: KeyCheck | null, side: Side, labels: SideLabels): string | null`
  - `useSideLabels(): SideLabels | null` in `src/ui/hooks.ts`, which is `sideLabelsOf(setupState, true)`, memoised.
  - `ExampleKey` renders `` `${label} row ${row}` ``, mapping `example.side` to its label.

- [ ] **Step 1: Rewrite the expected strings by hand.** These come from the amended SPEC §6.4/§6.5 and each run's Setup files. Replace them in the six JSON files, matching by assertion index:

  | File / assertion | Run (files) | New text |
  |---|---|---|
  | DU-09 [0] | DU-09 (Comparison.xlsx / Reference.xlsx) | `⚠ 2 keys repeat in Comparison.xlsx (5 rows). Handling: Exclude.` |
  | DU-09 [1] | DU-09-aggregated | `Comparison.xlsx: 7 rows → 4 groups after aggregation` |
  | DU-10 [0] | DU-10 | `There are 5 duplicate keys (Comparison.xlsx: 3, Reference.xlsx: 2). Do you want to proceed?` |
  | DU-12 [0] | DU-12 | `⚠ 2 keys repeat in Comparison.xlsx (4 rows). Handling: Exclude.` |
  | UI-10 [0] | UI-10 (Comparison.xlsx aggregated) | `Comparison.xlsx: 4 rows → 3 groups after aggregation` |
  | UI-10 [1] | UI-10-swapped (Reference side = Comparison.xlsx, aggregated) | `Comparison.xlsx: 4 rows → 3 groups after aggregation` |
  | UI-11 [1] | DU-09 | `⚠ 2 keys repeat in Comparison.xlsx (5 rows). Handling: Exclude.` |
  | UI-11 [2] | DU-10 | `⚠ 3 keys repeat in Comparison.xlsx (6 rows). Handling: First occurrence.` and `⚠ 2 keys repeat in Reference.xlsx (4 rows). Handling: Exclude.` |
  | UI-11 [3] | DU-09-aggregated | `Comparison.xlsx: 7 rows → 4 groups after aggregation` |
  | UI-11 [7] | UI-11-book-key | `⚠ 5 keys repeat in Comparison.xlsx (20 rows). Handling: Exclude.` and `⚠ 5 keys repeat in Reference.xlsx (20 rows). Handling: Exclude.` |
  | UI-11 [8] | UI-11-aggregated | `⚠ 5 keys repeat in Comparison.xlsx (20 rows). Handling: First occurrence.` and `Reference.xlsx: 20 rows → 5 groups after aggregation` |
  | UI-19 [1] | UI-19-book-key (Large Comparison.xlsx / Large Reference.xlsx) | `⚠ 5 keys repeat in Large Comparison (1,204 rows). Handling: Exclude.` and `⚠ 5 keys repeat in Large Reference (1,198 rows). Handling: Exclude.` |
  | UI-19 [2] | UI-19-aggregated | `Large Comparison: 1,204 rows → 1,204 groups after aggregation` |

  UI-10 [1] now equals UI-10 [0], because the label follows the aggregated file through the Swap. That is the point of F26. Say so in UI-10's assertion description. In the `description` texts of these six files, update each quoted line to the new text (the long UI-19 description quotes two lines).
- [ ] **Step 2: Update the unit tests.**
  - `src/ui/state/messages.test.ts`: pass `{ comparison: 'Q3 Trades', reference: 'Ledger' }`, and assert `⚠ 2 keys repeat in Q3 Trades (5 rows). Handling: Exclude.`, `Ledger: 4 rows → 3 groups after aggregation` and `There are 5 duplicate keys (Q3 Trades: 3, Ledger: 2). Do you want to proceed?`
  - `tests/ui/setup-scenarios.test.ts`: pass `sideLabels(setup)` of each assertion's run.
- [ ] **Step 3: Run them to check they fail.** `TZ=UTC npx vitest run src/ui/state/messages.test.ts tests/ui/setup-scenarios.test.ts`. Expected: FAIL.
- [ ] **Step 4: Implement the signatures** in `messages.ts`, the hook, and every caller. `npm run typecheck` lists each caller. The screen passes **short** labels (`useSideLabels()`), while `setup-scenarios.test.ts` asserts with full `sideLabels(setup)`. The two are equal for every run named in Step 1, because all of those labels are 24 characters or fewer. The e2e key-check specs read the DOM, so they see the short form.
- [ ] **Step 5: Run the unit and e2e tests.** Run `npm test`, then `npx playwright test tests/e2e/keycheck.spec.ts tests/e2e/pairs.spec.ts tests/e2e/usability.spec.ts`. Update any literal side text in those specs to the strings above. Expected: PASS.
- [ ] **Step 6: Commit.** Commit with the message `Setup-screen messages name the files by side label (F26)`.

---

### Task 7: Results screens, legend and tooltips

**Files:**
- Create: `src/ui/components/results/SideLegend.tsx`
- Modify: `src/ui/components/ResultsView.tsx` (legend above the tabs; compute `screenLabels(results.setup)` once and pass it down), `src/ui/components/results/SummaryPanel.tsx`, `ResultsGrid.tsx`, `DrillDownPanel.tsx`, `Sections.tsx`, `DataGrid.tsx` (register `TooltipModule`), `src/ui/components/DuplicateReview.tsx`
- Modify (e2e support): `tests/e2e/support/expect-results.ts`, plus any literal side text in `tests/e2e/results.spec.ts` and `tests/e2e/results-grid.spec.ts`
- Test: `tests/e2e/results.spec.ts` (new tests LB-06 and long-label)

**Interfaces:**
- Consumes: Task 2 (`screenLabels`, `sideLabels`, `legendItems`, `shortLabel`), Task 5 (all view models).
- Produces: `SideLegend({ setup }: { setup: Setup })`. It renders `data-testid="side-legend"` with one `data-testid="side-legend-item"` per side, reading `Comparison: <file> · <sheet>` and `Reference: <file> · <sheet>`. The text wraps and is never truncated.

- [ ] **Step 1: Write the failing e2e tests** in `tests/e2e/results.spec.ts`.
  - **LB-06:**
    1. Load the Setup of run `UI-10` and click Swap, then Run.
    2. The legend items read `Comparison: Reference.xlsx · UI-10b` and `Reference: Comparison.xlsx · UI-10a`.
    3. `summaryValue(page, 'Key counts', 'Only in Reference.xlsx')` is visible.
    4. The grid headers include `Notional_Comparison.xlsx` and `Notional_Reference.xlsx`.
  - **Long labels:**
    1. Add the file with `folder.put('Positions_2026_Q3_reconciliation_final_v2.xlsx', 'Comparison.xlsx')`, then `folder.refresh()`.
    2. Choose it as the Comparison file (sheet `Main`), with `Reference.xlsx` sheet `Main`, Key Pairs Trade ID and Book, and Compare Pair Notional / Notional Amt. Then Run.
    3. A grid header reads `Notional_Positions_20…on_final_v2`, and its tooltip (hover) shows `Notional_Positions_2026_Q3_reconciliation_final_v2`.
    4. The legend shows the full file name.
- [ ] **Step 2: Run them to check they fail.** `npx playwright test tests/e2e/results.spec.ts -g "LB-06|long" --project=chromium`. Expected: FAIL.
- [ ] **Step 3: Implement.**
  - **Short labels:** components use `screenLabels(results.setup)`.
  - **Grid tooltips:** `ResultsGrid` keeps a second, full-label set of texts and headers (`sideLabels(results.setup)`).
    - `headerTooltip` is the full header only when it differs from the short one.
    - `tooltipValueGetter` returns the full cell text only when it differs.
  - **`Sections.tsx`:**
    - The Duplicates row-count headers come from `duplicateRowCountHeaders`, with ids kept as `Comparison rows` / `Reference rows`.
    - The Data issues Side column shows `sideLabel`.
    - The Side filter uses `dataIssueSideOptions`.
  - **`DuplicateReview.tsx`:**
    - Labels come from `results.setup` when opened from the results, else from `useSideLabels()`.
    - It shows `Repeats in <label>` and `<label> row <n>`.
    - The key list entries read `<key> — <Comparison label>: n, <Reference label>: n`.
  - **`DrillDownPanel`:** it uses `side.label` and `side.emptyText`.
  - **`SummaryPanel`:** it uses `SideCounts.label` as each row-count group heading.
- [ ] **Step 4: Update the e2e helper.**
  - `expectedGridTexts(run, labels: SideLabels)` builds headers and texts with the labels it is given. It returns `{ headers: gridColumns(...).map(c => c.header), rows }`, with the Key Status and All Match side text from `onlyInText(labels.comparison)`.
  - The Duplicate Note text comes from the expected engine `duplicateNote`. Parse it with exactly `/^(Comparison|Reference): (first|last) of (\d+) rows used$/` per `; `-separated part, and re-label each part. Throw on any part that doesn't match.
  - **On-screen comparisons (RS-08, `results-grid.spec.ts`) pass `screenLabels(setup)`.** Not every test-data label fits in 24 characters. The rule-4 labels of runs UI-09 and UI-18 (`Comparison.xlsx`·Main on both sides) are `Comparison · Main (Comparison)` (30 characters) and `Comparison · Main (Reference)` (29). On screen they show as `Comparison ·…Comparison)` and `Comparison ·…(Reference)`.
- [ ] **Step 5: Run the specs.** `npx playwright test tests/e2e/results.spec.ts tests/e2e/results-grid.spec.ts`. Expected: PASS in Chromium and WebKit.
- [ ] **Step 6: Commit.** Commit with the message `Results screens show side labels, a file legend and full-label tooltips (F26)`.

---

### Task 8: Excel export with full labels

**Files:**
- Modify: `src/export/workbook.ts`
- Modify: `scripts/test-data/scenarios/ex.ts`: in the EX-08 Comparison sheet, rename the header `Notional_Reference` to `Notional_Reference.xlsx` and update its comment.
- Regenerate: `npm run gen:test-data`. Only `Comparison.xlsx`, `Comparison.xls` and `SCENARIOS.md` may change. Check with `git status`.
- Modify (hand-written expected): `test-data/expected/EX-08.json` (descriptions only, see Step 1)
- Test: `tests/export/export-scenarios.test.ts`, `tests/export/read-export.ts` if it hard-codes headers, `tests/e2e/support/export.ts`, `tests/e2e/export.spec.ts`, `tests/e2e/export-results.spec.ts`

**Interfaces:**
- Consumes: Task 2 (`sideLabels`, `legendItems`, `rowStatusText`, `duplicateNoteText`), Task 4 (`OutCell.highlight`), Task 5 (`summaryModel`, `gridColumns`, `gridRowTexts`).
- Produces: none new. `buildExportWorkbook(run)` computes `labels = sideLabels(run.results.setup)` once.

- [ ] **Step 1: Rewrite the expected EX-08 descriptions by hand.**
  - The Annotated header row of run EX-08 becomes: `Key, Key Status, Duplicate Note, Trade ID, Book, Notional, Notional_Reference.xlsx (2), Notional_Match, Notional_Reference.xlsx, Counterparty, Counterparty_Reference.xlsx, Counterparty_Match, Currency`.
  - In the DU-06 description: `Notional_Reference.xlsx`, `Counterparty_Reference.xlsx`; Duplicate Notes `Comparison.xlsx: first of 3 rows used`, `Reference.xlsx: first of 2 rows used`, `Comparison.xlsx: first of 2 rows used; Reference.xlsx: first of 2 rows used`; Key Status `Only in Comparison.xlsx` (DU-04, row 4).
  - In the IN-16 / IN-14 description: `Notional_Reference.xlsx`, `Counterparty_Reference.xlsx`.
- [ ] **Step 2: Update the export tests to the amended SPEC §9.4.**
  - The Summary sheet's first two rows are `['Files', 'Comparison', 'Comparison.xlsx · Main']` and `['Files', 'Reference', 'Reference.xlsx · Main']` for run Main.
  - The row-count items read `Comparison.xlsx: Source rows`, and so on.
  - The key-count items are `Only in Comparison.xlsx` and `Only in Reference.xlsx`.
  - The Results headers equal `gridColumns(..., sideLabels(setup)).map(c => c.header)`.
  - The Results cell for `T1011|FX-LDN` All Match is the text `Only in Comparison.xlsx` with fill `FFFFEB9C`.
  - Annotated Key Status is `Only in Comparison.xlsx` where the stored status is `Only in Comparison`.
  - The Duplicates and Data Issues Side cells are `Comparison.xlsx` / `Reference.xlsx`.
  - The EX-08 header row is as in Step 1.
  - Run settings rows are unchanged, and so are the sheet names.
- [ ] **Step 3: Run them to check they fail.** `TZ=UTC npx vitest run tests/export`. Expected: FAIL.
- [ ] **Step 4: Implement.**
  - **Summary:** in `summaryTable`, first add the legend rows from `legendItems(setup)` (Section `Files`, Item = role, Value = text). Row counts use `${label}: …`, and key counts use `summaryModel(..., labels)` labels.
  - **Results:** `resultsTable` uses `gridColumns`/`gridRowTexts` semantics with full labels. Key Status is `rowStatusText`, the Duplicate Note is `duplicateNoteText`, and the `Only in` All Match is `onlyInText(labels.comparison)`.
  - **Annotated Comparison:** `annotatedTable` inserts `uniqueHeader(`${column}_${labels.reference}`, existing)` and `_Match`. Key Status is `rowStatusText(row.status, labels)`, and the Duplicate Note is `duplicateNoteText(gridRow.duplicateNoteParts, labels)`.
  - **Duplicates:** the Side column is `labelOf(reviewRow.side, labels)`, and Key Status is `rowStatusText`.
  - **Data Issues:** the Side column is `labelOf(issue.side, labels)`.
  - Remove the temporary arguments added in Task 5.
- [ ] **Step 5: Make EX-07 label-aware** (`tests/e2e/export-results.spec.ts`). Screen and export differ wherever a label is longer than 24 characters, so for runs UI-09 and UI-18 (in EX-07's references) the exported headers no longer equal the DOM headers. Compare column by column, by position:
  - The exported headers equal `gridColumns(compareColumns, sideLabels(setup))` headers.
  - The DOM headers equal the same with `screenLabels(setup)`. Each exported header also equals its DOM column's `headerTooltip` when the column has one (spec §8).
  - Each cell is checked the same way. The exported cell text equals `gridRowTexts(row, sideLabels(setup))`, and the screen cell equals `gridRowTexts(row, screenLabels(setup))`, for the same grid row from `window.__PRAMAAN_E2E__`.
  - The `expectedGridTexts` comparison at line 68 passes `sideLabels(setup)`.
- [ ] **Step 6: Regenerate and run everything.** Run `npm run gen:test-data`, then `git status` (only the files named above should have changed), `npm run check:test-data`, `npm test` and `npx playwright test tests/e2e/export.spec.ts tests/e2e/export-results.spec.ts`. Expected: PASS in Chromium (EX-07 is Chromium-only) and, for `export.spec.ts`, WebKit.
- [ ] **Step 7: Commit.** Commit with the message `Export names the files by side label; EX-08 clash moves to Notional_Reference.xlsx (F26)`.

---

### Task 9: Label scenarios LB-01 to LB-06

**Files:**
- Modify: `SPEC.md` §13: add a `### Side labels (LB)` table after Results screens (RS), with the six rows below.
- Create: `scripts/test-data/scenarios/lb.ts`; register `lbScenarios` in `scripts/test-data/scenarios/index.ts`
- Modify: `scripts/test-data/expected-schema.ts`: add the assertion `z.strictObject({ type: z.literal('sideLabels'), run: z.string(), comparison: z.string(), reference: z.string() })`
- Modify: `scripts/test-data/check.ts`: a `sideLabels` assertion's `run` must name a run of its Scenario (mirror the existing `liveKeyCheck` run check)
- Create (hand-written): `test-data/expected/LB-01.json` … `LB-06.json`, each with `kind: 'results-screen'`, `runs: []` and one `sideLabels` assertion
- Modify: `tests/test-data/coverage.test.ts` (the §13 ID count goes from 149 to 155; the first and last IDs stay `IN-01` and `EX-11`), `CLAUDE.md` and `test-data/README.md` ("149" → "155")
- Test: `tests/ui/results-scenarios.test.ts`, `tests/test-data/schemas.test.ts` (add a case accepting a `sideLabels` assertion)

The table below gives each scenario's §13 text, its run's Setup and its hand-derived expected labels:

| ID | §13 Scenario / Expected | Run setup (comparison → reference; keys; compares) | Expected labels |
|---|---|---|---|
| LB-01 | Different file names / Each side labelled with its file name without extension | `Large Comparison.xlsx`·Trades → `Large Reference.xlsx`·Trades; as run UI-19 | `Large Comparison` / `Large Reference` |
| LB-02 | Files named after the roles / Labels keep the extension | `Comparison.xlsx`·Main → `Comparison.csv`·Comparison; Trade ID, Book; Notional ↔ Notional | `Comparison.xlsx` / `Comparison.csv` |
| LB-03 | One workbook, two sheets / Labels `name · sheet` | `Comparison.xlsx`·Main → `Comparison.xlsx`·IN-13; Trade ID; Notional, Counterparty | `Comparison · Main` / `Comparison · IN-13` |
| LB-04 | Same file and sheet on both sides / Role added in brackets | `Comparison.xlsx`·Main on both; as run UI-09 | `Comparison · Main (Comparison)` / `Comparison · Main (Reference)` |
| LB-05 | Non-ASCII, decomposed file name / Label shown NFC | as run `UI-25 Société` (decomposed names), written to `setups/` | `Société · Opérations` / `Société · Référence` (NFC) |
| LB-06 | Swap / Labels, legend and headers follow the files | `Reference.xlsx`·UI-10b → `Comparison.xlsx`·UI-10a; as run UI-10-swapped | `Reference.xlsx` / `Comparison.xlsx` |

Each Scenario has `uses` listing its files and an `outcome` sentence that restates the Expected cell. LB-01, LB-04, LB-05 and LB-06 reuse the existing Setups' content under new run names `LB-01` … `LB-06`.

- [ ] **Step 1: Write the expected files by hand** with the labels in the table, add the SPEC §13 rows (the LB table sits between RS and EX, so EX-11 stays last), and change 149 to 155 in the three places listed under Files.
- [ ] **Step 2: Write the failing test** in `tests/ui/results-scenarios.test.ts`.
  - For every expected file with a `sideLabels` assertion, `sideLabels(loadSetup(assertion.run))` equals `{ comparison, reference }`.
  - For LB-06, also check `summaryModel({ results: results('LB-06'), ranAt: 0 }, sideLabels(loadSetup('LB-06'))).keyCounts[1]!.label` is `'Only in Reference.xlsx'`.
- [ ] **Step 3: Run it to check it fails.** `TZ=UTC npx vitest run tests/ui/results-scenarios.test.ts -t LB`. Expected: FAIL (no Setups yet).
- [ ] **Step 4: Add `lb.ts`, the schema assertion and the check.** Then run `npm run gen:test-data`. `git status` should show only the new Setups and `SCENARIOS.md`.
- [ ] **Step 5: Run the checks and tests.** Run `npm run check:test-data` and `npm test`. Expected: PASS. The LB expected files keep `runs: []`, so they don't belong in RS-08's or EX-07's `references`. Before writing `lb.ts`, read how `check.ts` handles a Scenario run that has no `RunExpectation` (RS-08's own Scenario, and `results-screen` Scenarios such as RS-04), and copy that pattern. If `check:test-data` still objects, fix the LB files to match that pattern rather than weakening the check.
- [ ] **Step 6: Point the LB-06 e2e test at LB-06.** Point Task 7's LB-06 e2e test at the LB-06 Setup instead of Swap on UI-10, and keep one Swap check. Run `npx playwright test tests/e2e/results.spec.ts -g LB-06`. Expected: PASS.
- [ ] **Step 7: Commit.** Commit with the message `Scenarios LB-01 to LB-06: side labels (F26)`.

---

### Task 10: Remaining prose, full verification

**Files:**
- Modify: `scripts/test-data/scenarios/*.ts` `outcome`/`notes` text, and `description` texts in `test-data/expected/*.json`, wherever they quote **displayed or exported** side text
- Modify: `README.md`, `docs/manual-test-checklist.md`

- [ ] **Step 1: Find the quotes.** Run `grep -rnE "Only in (Comparison|Reference)|_(Reference|Comparison)\b|(Comparison|Reference): (first|last)|repeat in (Comparison|Reference)|only in the Reference sheet" scripts/test-data/scenarios test-data/expected README.md docs/manual-test-checklist.md`. Update only quotes of on-screen or exported text, using the run's labels. Leave statuses stored in the model (`"status"`, `"keyStatus"`, `"allMatch"`, `"side"`, `"repeatsOn"`, the engine `"duplicateNote"`) and role references in prose ("the Comparison side") unchanged.
- [ ] **Step 2: Manual checklist.** In `docs/manual-test-checklist.md`, add the steps below and update any quoted side text:
  1. Run Main and check the legend and an `Only in Comparison.xlsx` cell.
  2. Swap, run again, and check the labels moved with their files.
  3. Choose a file with a long name and check the middle shortening and the tooltip.
  4. Export, and check the Summary sheet's `Files` rows and the Results headers.
- [ ] **Step 3: Regenerate and verify everything.** Run `npm run gen:test-data`, then `git status` (only `SCENARIOS.md` should change), followed by `npm run check:test-data`, `npm run typecheck`, `npm run lint`, `npm test` and `npm run test:e2e`. Expected: all PASS in both browsers.
- [ ] **Step 4: Commit.** Commit with the message `Docs and scenario prose quote side labels (F26)`.
