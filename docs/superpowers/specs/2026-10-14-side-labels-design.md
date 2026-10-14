# Side labels: name the files, not the roles, in results and messages

Date: 2026-10-14. Status: design approved in conversation by the product owner; this written spec awaits review.
Decision number: **F26** (owner feedback after Phase 5), to be recorded in `docs/phase-5-report.md` §4.8.

## 1. Problem

Users read `Only in Comparison`, `Only in Reference`, `Notional Amt_Reference` and similar text after a run and
cannot tell which file is meant. It is worse after **Swap**: the words stay the same while the files behind them
change places. The words are correct (they name the side, SPEC §2), but they name a role, not the data the user
chose.

## 2. Outcome and success criteria

- Wherever the app or the export describes data from one side, it names that side's **file**, through a short
  **side label** derived from the file name.
- A user who swaps the files and runs again sees every label move with its file.
- The meaning of the results does not change: the Results grid still holds the Comparison side's keys, and keys
  only on the Reference side still go to Exceptions.
- Long file names do not break the layout on screen.
- The engine's behaviour and every engine-level expected result are unchanged.

## 3. Owner decisions (2026-10-14)

1. Labels reach **everywhere**: screen and Excel export, including status text, column header suffixes and Side
   columns.
2. Labels are **automatic**, derived from the file name. There is no user-editable alias, and the setup file format
   does not change. Aliases may be added later if needed.
3. Setup-screen **messages** use labels too. Panel headings and field names keep the role words.
4. The label rule in §4, including the role-word extension rule.
5. The list of places in §5, including keeping role words in Run settings and in Excel sheet names.

Guiding rule: **role words name roles; labels name data.**

## 4. The side label

### 4.1 Choosing the labels

`sideLabels(setup)` returns one label per side. It takes the **first** rule below that gives the two sides
different labels. Names are compared after Unicode NFC normalisation (as file and sheet names are elsewhere, SPEC
§4.9). The comparison is exact (case-sensitive), as file names are.

1. **File stem**: the file name without its last extension. `Q3 Trades.xlsx` → `Q3 Trades`.
2. **Full file name**, when the stems are equal but the names are not: `Trades.xlsx` and `Trades.csv`.
3. **Stem · sheet**, when both sides use the same file: `Book · Jan` and `Book · Feb`. The separator is
   ` · ` (space, U+00B7, space), as in the existing Exceptions description.
4. **Stem · sheet (Role)**, when both sides use the same file and sheet (the UI-09 warning case):
   `Book · Main (Comparison)` and `Book · Main (Reference)`.

**Role-word rule.** In rule 1, a stem that equals `Comparison` or `Reference` (exactly, after NFC) keeps its
extension: `Reference.xlsx` → label `Reference.xlsx`. Otherwise a swapped run would read `Only in Reference` for
keys that are only on the Comparison side. The rule is applied to each side independently, before the rules are
compared. Rules 3 and 4 use the stem, not the full name, so `Comparison.xlsx` on both sides gives
`Comparison · Main` and `Comparison · Jan`.

A file name with no extension uses the whole name as its stem. A name that starts with a dot keeps the dot.

### 4.2 Showing a long label

- **On screen**, a label longer than **24 characters** is shortened in the middle by `shortLabel(label)`: it keeps
  the first 12 and the last 11 characters around a single `…` (24 characters in all). The middle is cut because
  similar files usually differ at the end (dates, versions). Characters are counted as Unicode code points, so a
  surrogate pair is never split. If both labels would shorten to the same text (names that differ only in the
  middle), both are shown in full.
- The full label is always available on hover: a `title` (or Mantine Tooltip) on text, and `headerTooltip` on
  AG Grid column headers.
- **In the Excel export**, labels are always written in full.

### 4.3 The legend

The results screen and the Excel Summary sheet start with one line that says which file played which role:

```
Comparison: Q3 Trades.xlsx · Main   Reference: Ledger.xlsx · Main
```

On screen it sits above the result tabs, shows the full file and sheet names, and wraps rather than truncates. In
the export it is the first row of the Summary sheet, in the existing Section / Item / Value layout:
Section `Files`, Item `Comparison` / `Reference`, Value `<file> · <sheet>` (two rows), followed by the existing
rows.

## 5. Where labels appear

Examples use Comparison = `Q3 Trades.xlsx` (label `Q3 Trades`) and Reference = `Ledger.xlsx` (label `Ledger`).

### 5.1 Results screens

| Place | Today | After |
|---|---|---|
| Legend (new) | – | `Comparison: Q3 Trades.xlsx · Main   Reference: Ledger.xlsx · Main` |
| Summary key counts | `Only in Comparison`, `Only in Reference` | `Only in Q3 Trades`, `Only in Ledger` |
| Summary row counts | `Comparison: Source rows` … | `Q3 Trades: Source rows` … |
| Hidden and filtered rows note | `(Comparison: 2, Reference: 0 hidden or filtered)` | `(Q3 Trades: 2, Ledger: 0 hidden or filtered)` |
| Run settings | `Comparison file`, `Aggregation: Comparison`, Key Pair table `Comparison header` / `Reference header` (export: `Comparison: Trade ID; Reference: Trade ID`) | **unchanged** (they repeat the setup, which uses roles) |
| Grid Key Status and All Match cells | `Only in Comparison` | `Only in Q3 Trades` |
| Grid Show filter option | `Only in Comparison` | `Only in Q3 Trades` |
| Grid column headers | `Notional Amt_Reference`, `Notional Amt_Comparison` | `Notional Amt_Ledger`, `Notional Amt_Q3 Trades` |
| Duplicate Note | `Comparison: first of 3 rows used` | `Q3 Trades: first of 3 rows used` |
| Drill-down side headings | `Comparison`, `Reference` | `Q3 Trades`, `Ledger` |
| Drill-down empty side | `No Reference rows: the key is only in Comparison.` | `No Ledger rows: the key is only in Q3 Trades.` |
| Duplicates: Repeats in | `Comparison and Reference` | `Q3 Trades and Ledger` |
| Duplicates: per-side handling | `Comparison: Exclude; Reference: First occurrence` | `Q3 Trades: Exclude; Ledger: First occurrence` |
| Duplicates: row-count column headers | `Comparison rows`, `Reference rows` | `Q3 Trades rows`, `Ledger rows` |
| Exceptions heading | `Keys found only in the Reference sheet` | `Keys found only in Ledger` |
| Exceptions description (F17) | `…in <file · sheet> but not in <file · sheet>…`; `…row number in the Reference sheet…its Reference values…` | first sentence unchanged (full names); second uses the label: `…row number in Ledger…its Ledger values…` |
| Data issues Side column and Side filter | `Comparison`, `Reference` | `Q3 Trades`, `Ledger` |
| Duplicate Review list entries | `T1 — Comparison: 3, Reference: 1` | `T1 — Q3 Trades: 3, Ledger: 1` |
| Duplicate Review badges and row labels | `Repeats in Comparison`, `Comparison row 4` | `Repeats in Q3 Trades`, `Q3 Trades row 4` |

On screen, labels in these places use `shortLabel`; text that holds full file names (legend, Exceptions first
sentence) does not.

The full inventory is confirmed in the implementation plan by grepping every user-visible string that contains a
role word; anything found that describes data follows this table's rule.

### 5.2 Setup screen

| Place | Today | After |
|---|---|---|
| Live key check, per side (§6.4) | `⚠ 2 keys repeat in Comparison (5 rows). Handling: Exclude.` | `⚠ 2 keys repeat in Q3 Trades (5 rows). Handling: Exclude.` |
| | `✓ Key is unique in Reference (1,198 rows)` | `✓ Key is unique in Ledger (1,198 rows)` |
| | `Comparison: 1,204 rows → 900 groups after aggregation` | `Q3 Trades: 1,204 rows → 900 groups after aggregation` |
| Aggregation section group count (F20) | same line as the key check | same line as the key check |
| Duplicate pop-up (§6.5) | `(Comparison: 3, Reference: 2). Do you want to proceed?` | `(Q3 Trades: 3, Ledger: 2). Do you want to proceed?` |
| Example keys under Key Pairs (F19) | `Comparison row 2: …` | `Q3 Trades row 2: …` |
| Panel headings, field names, Swap | `COMPARISON`, `Reference file` … | **unchanged** |

`✓ Key is unique in both files (…)` is unchanged. Labels on the setup screen are computed from the current
selection, so they update as soon as a file or sheet changes, and move with the files on Swap. Before both sides
have a file, the messages that need a label are not shown (as today: the key check needs both sheets).

### 5.3 Excel export

- **Summary**: the legend rows first (§4.3), then the same labels as the Summary panel. Run settings keep the role
  words.
- **Results**: the same Key Status, All Match, Duplicate Note and column headers as the screen, with labels in
  full.
- **Annotated Comparison**: Key Status and Duplicate Note as on screen; inserted headers are
  `<Column>_<Reference label>` and `<Column>_Match`. The ` (2)` rule (SPEC §9.4) applies to the inserted
  `<Column>_<Reference label>` header.
- **Duplicates**, **Data Issues**: the Side column holds labels. Key Status values use the label
  (`Only in Q3 Trades`).
- **Exceptions**: unchanged columns; no side words today.
- **Sheet names stay** (`Summary`, `Results`, `Annotated Comparison`, `Duplicates`, `Exceptions`, `Data Issues`):
  they describe the workbook's structure, and Excel limits sheet names to 31 characters.
- **File name** is unchanged (`<ComparisonFileName>_vs_<ReferenceFileName>_YYYYMMDD_HHMM.xlsx` already names the
  files).
- `Only in <label>` is written as text, as `Only in Comparison` is today (SPEC §9.4). The amber highlight applies
  to it.

### 5.4 Not changed

- The engine's `Side` values, the five status values as stored in the results model, and the comparison itself.
- `Duplicate (excluded)`, `Duplicate (not used)`, `Found`, `TRUE`, `FALSE`: no side in them.
- The setup file format and setup file contents.
- Engine error messages that name a sheet by role (`Comparison sheet` in header-row failures, SPEC §4.2): these are
  shown only on the setup screen, next to the role headings, and stop the run, so they never reach the results.

## 6. Design

### 6.1 Layers

- **`src/ui/state/labels.ts`** (new, pure, no DOM types): `sideLabels(setup)`, `shortLabel(label)`,
  `onlyInText(label)` and any other phrase builders that more than one caller needs. Its input is the Setup's
  file and sheet names for each side.
- **`src/ui/state/results.ts`**, **`src/ui/state/messages.ts`**: take the labels and use them for every string in
  §5.1 and §5.2. The view models carry the **status** alongside any display text, so that nothing decides
  behaviour from text.
- **`src/export/workbook.ts`**: takes its Summary lines, headers and status text from `results.ts`, as today, and
  uses full labels.
- **UI components**: render the short label with the full label on hover; the legend component is new.
- **Engine**: unchanged except that each Duplicate Note is also emitted in structured form,
  `{ side: Side; which: 'first' | 'last'; of: number }[]`, beside the existing `note` text. The engine keeps
  producing today's text so that engine expected results are unchanged; the UI and export format the note from
  the structured form.

### 6.2 Behaviour that must not depend on display text

- The amber highlight today keys on the text `Only in Comparison` (`src/ui/state/results.ts:174`,
  `src/export/workbook.ts:62`). Both must key on the status `Only in Comparison` (or on the cell's role as an
  All Match / Key Status cell of such a row) instead.
- The Show filter already keys on `keyStatus` (`results.ts:237`); keep it that way.
- The Data issues Side filter keys on the `Side` value; only its option labels change.
- AG Grid column ids stay role-based (`<Column>_Reference`, `<Column>_Comparison`, `<Column>_Match`), so filters,
  sorting and the e2e helpers address columns by stable ids. Only `headerName` / `headerTooltip` change.

### 6.3 Edge cases

- Same file on both sides (rules 3 and 4).
- Stems differ only in case (`trades.xlsx` vs `Trades.xlsx`): rule 1 applies; labels differ.
- A label that contains `_` or ` (2)`: allowed; the export's clash rule works on the whole header text.
- A compare column header that already ends in `_<label>` in the Annotated Comparison sheet: handled by the
  existing ` (2)` rule.
- Very long labels in the export: written in full (Excel headers allow 32,767 characters).
- Labels are computed from the Setup, never from file contents, so they are known before Run.

## 7. Spec and documentation changes

- **SPEC.md**:
  - §2: new term **side label**, with the rule in §4.1 and the role-word rule.
  - §6.4, §6.5: messages use the side label.
  - §8.5: statuses are stored as the five literal values; the two side statuses are **shown** as
    `Only in <side label>`.
  - §9.1–§9.4: as in §5 of this spec, including the legend.
  - §13: new scenarios LB-01 to LB-06 (§8 below); scenarios whose expected text changes are re-stated.
- **CLAUDE.md**, Terminology: status values are stored as the literal strings and shown with side labels;
  Comparison/Reference stay the role names in code, setup headings and Run settings.
- **`docs/phase-5-report.md` §4.8**: decision F26, with this spec as its detail.
- **README** and **`docs/manual-test-checklist.md`**: updated where they quote side text.

## 8. Testing

- **Unit tests** (`src/ui/state/labels.test.ts`): each rule in §4.1; the role-word rule on either or both sides;
  a name without an extension; NFC (`Société` composed vs decomposed); `shortLabel` at 23, 24 and 25 characters
  and with a surrogate pair at the cut.
- **Unit tests** for `results.ts` / `messages.ts` / the export: highlight and filters key on status (a label that
  is the literal text `Only in Comparison` must not change behaviour).
- **Expected results**: the expected files that assert **displayed or exported** text containing a side word are
  re-derived by hand from the amended SPEC, by reasoning, never by running app code (as in Phase 0). With the
  test files named `Comparison.xlsx` and `Reference.xlsx`, the role-word rule turns most labels into
  `Comparison.xlsx` / `Reference.xlsx`, so these tests prove the labels are used. Engine-level values
  (`side: "Comparison"` in data issues, `repeatsOn`, stored statuses, engine `duplicateNote` text) are unchanged.
  A survey of `test-data/expected/` (2026-10-14) found hand-written side text in only six files (DU-09, DU-10,
  DU-12, UI-10, UI-11, UI-19, all setup-screen messages), plus prose descriptions (notably EX-08's). Every other
  match was a file name or a stored model value. The grid and export texts the tests check are derived in test code
  (`tests/e2e/support/expect-results.ts`, the export tests), which is updated instead.
- **Test workbook change**: EX-08's Comparison sheet column `Notional_Reference` is renamed to
  `Notional_Reference.xlsx`, so the inserted `<Column>_<Reference label>` header still clashes and the ` (2)` rule
  stays tested. This is the only change to generated test-data content.
- **New scenarios**, using files already in `test-data/` (adding files would change the folder-listing scenarios
  such as IN-09 and UI-14):

  | ID | Setup | Checks |
  |---|---|---|
  | LB-01 | `Large Comparison.xlsx` vs `Large Reference.xlsx` | Rule 1; labels `Large Comparison`, `Large Reference` in grid headers, statuses, export |
  | LB-02 | `Comparison.xlsx` vs `Comparison.csv` | Role-word rule on both sides; labels `Comparison.xlsx`, `Comparison.csv` |
  | LB-03 | One workbook, two sheets | Rule 3 (`stem · sheet`) |
  | LB-04 | Same file and sheet (as UI-09) | Rule 4 (`(Comparison)` / `(Reference)`) |
  | LB-05 | `Société.xlsx` on one side | Non-ASCII label, NFC |
  | LB-06 | `Reference.xlsx` vs `Comparison.xlsx` (swapped) | Role-word rule; legend; labels follow the files after Swap |

- **Long labels**: unit tests for `shortLabel`, plus one e2e test that adds a long-named copy of a test file to its
  own temporary test folder and checks the shortened header, the tooltip, and the full label in the export.
- **e2e**: `npm run test:e2e` in Chromium and WebKit. EX-07 compares exported headers with the grid's full labels
  (from `headerTooltip`, or from the column definitions exposed on `window.__PRAMAAN_E2E__`).
- **Full run**: `npm test`, `npm run test:e2e`, `npm run typecheck`, `npm run lint`, `npm run check:test-data`.

## 9. Out of scope

- User-editable aliases.
- Renaming the roles themselves, or the setup screen headings.
- Changing which keys appear in the Results grid or Exceptions.
- Renaming Excel sheets.
