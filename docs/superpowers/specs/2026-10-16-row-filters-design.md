# Row filters: compare only the rows that pass filters set on each side

Date: 2026-10-16. Status: approved by the product owner on 2026-10-16 (written spec reviewed; filter values in setup files confirmed).
Decision number: **F31** (owner request after Phase 5), to be recorded in `docs/phase-5-report.md` §4.11.

> **Amended 2026-10-16 (F31c, F31d).** After testing, the owner ruled that filters on the same column combine
> pivot-style (F31c: §3 decision 2, §4.1, §4.2, §5, §7.1, §7.2, §8.1) and that a semicolon separates several values in
> `Equal to`, `Not equal to`, `In list` and `Not in list` (F31d: §4.2, §4.7, §7.1, §8.3). The warning about two
> `Equal to` filters on one column is removed.
>
> **Amended 2026-10-17 (F31e).** The owner removed `In list` and `Not in list`: with several values separated by
> semicolons, `Equal to` and `Not equal to` do the same (they are the owner's IN and NOT IN). Eight conditions remain.
> Pasting lines into an `Equal to` or `Not equal to` box puts them in separated by `; ` (`pasteValues`), and a version
> 2 setup file holding a removed condition loads it as `Equal to` or `Not equal to`, its values joined by `; ` (§9).
> Where this document still describes the list conditions or their tags, F31e applies.

## 1. Problem

Pramaan compares every non-empty row of both sheets. Users often need to compare only part of a sheet, for example
the rows of one desk, or only live trades. Today they have to cut the sheets down in Excel before each run. Excel's
own filters don't help: the app includes hidden and filtered rows on purpose (SPEC §3).

The owner wants filters that work like the report filters of an Excel pivot table. A filter may use **any** column of
its sheet, whether it is a key column, a compare column or neither. Removing rows on an unrelated column still
changes the results: aggregated values, duplicate keys, and `Found` / `Only in …` statuses.

## 2. Outcome and success criteria

- Each side has its own list of **row filters**, set independently. A filter can use a column that only one of the
  two files has.
- A row is compared only when its side's row filters keep it (§4.2; amended by F31c).
- The setup screen shows the effect of each filter as it is edited: how many rows it keeps, and warnings for likely
  mistakes, such as a value that is not in the column.
- The results and the Excel export say which filters were applied and how many rows they removed. The Annotated
  Comparison sheet marks each removed row.
- Filters are saved in the setup file and move with their side on Swap.
- With no row filters, everything behaves as it does today. Every existing expected result is unchanged.

## 3. Owner decisions (2026-10-16)

1. **Per-side, independent filters**, shown side by side: Comparison on the left, Reference on the right, as in the
   other per-side sections. Not a paired table: a filter belongs to one sheet.
2. **Several filters per side**, with any mix of conditions. *Amended 2026-10-16 (F31c):* they combine like the
   fields of a pivot table. Filters on different columns combine with AND (`AC Desk` = `FX-LDN` and `AC Type` = `Spot`
   keeps rows that are both). Filters on the same column combine like the ticked items of one field: `AC Counterparty`
   = `Barclays` and `AC Counterparty` = `Deutsche Bank` keep the rows of either (§4.2). (Originally every filter was
   combined with AND.)
3. **The ten conditions** the owner listed: Equal to, Not equal to, LIKE, NOT LIKE, IS NULL, IS NOT NULL,
   IS NULL OR EMPTY, IS NOT NULL OR EMPTY, IN, NOT IN.
4. **IS NULL** means an empty cell. **IS NULL OR EMPTY** means anything the app treats as blank (SPEC §8 rule 2):
   an empty cell, a cell holding only spaces, or a placeholder `N/A`, `NULL` or `nil`.
5. **The NOT conditions keep blank cells**, as Excel's "does not equal" does. Each NOT condition is the exact opposite
   of its positive condition.
6. **LIKE is a plain "contains"**: users type plain text, such as `LDN`, and it matches anywhere in the value. There
   is no wildcard syntax.
7. **Removed rows get a new row status, `Filtered out`**, in the Annotated Comparison sheet.
8. Users are told about likely mistakes, for example an `Equal to` value that does not exist in the column.

## 4. The row filter

### 4.1 Terms

- **Row filter**: a condition on one column of one side's sheet. A row of that side is compared only if the side's
  row filters keep it (§4.2, F31c). The term is distinct from rows "hidden or filtered" in Excel (SPEC §3), which are
  still included. Text that refers to those always says "in Excel".
- A row filter holds a **column** (a row-1 header of its sheet), a **condition**, and the **values** the condition
  needs (none, one, or a list).

### 4.2 Conditions

The condition names on screen are worded for spreadsheet users. The owner's names are kept in brackets in the SPEC
so that the two can be mapped.

| On screen | Owner's name | Values | A cell passes when … |
|---|---|---|---|
| Equal to | Equal to | one | it **equals** the value (§4.3) |
| Not equal to | Not Equal to | one | it does not equal the value |
| Contains | LIKE | one | its **displayed text contains** the value (§4.4) |
| Does not contain | NOT LIKE | one | its displayed text does not contain the value |
| ~~In list~~ | IN | — | removed by F31e: `Equal to` with several values separated by semicolons |
| ~~Not in list~~ | NOT IN | — | removed by F31e: `Not equal to` with several values separated by semicolons |
| Is null | IS NULL | none | it is **empty** (§4.5) |
| Is not null | IS NOT NULL | none | it is not empty |
| Is null or empty | IS NULL OR EMPTY | none | it is **blank** (§4.5) |
| Is not null or empty | IS NOT NULL OR EMPTY | none | it is not blank |

Each condition in the dropdown carries a one-line hint, for example "Is null: the cell is empty" and "Is null or
empty: the cell is empty, holds only spaces, or holds N/A, NULL or nil".

**How a side's filters combine** (amended 2026-10-16, owner ruling F31c). The complete filters are grouped by their
column (the resolved row-1 column, header matching rule). Each condition either **keeps** the rows it names (Equal to,
Contains, Is null, Is null or empty) or **excludes** them (Not equal to, Does not contain, Is not null, Is not null or
empty; In list and Not in list were keep and exclude conditions until F31e). A row passes a column when it passes at least one of the column's keep filters (or the
column has none) and every one of its exclude filters. A row is kept when it passes every filtered column. This
applies wherever rows are filtered: the run, the live key check and its stranded keys, and each side's total (§7.2).
`splitRows` (`src/engine/filters.ts`) does the grouping over the per-filter results of the fast column index, so its
cost stays one pass per filter.

**Several values separated by semicolons** (amended 2026-10-16, owner ruling F31d). In Equal to and Not equal to
(and In list and Not in list until F31e), a semicolon separates values; a comma never does (`1,250.00`, `Smith, John`). Equal to with
several values keeps a cell equal to any of them; Not equal to with several values keeps a cell equal to none of them.
Each part is cleaned (SPEC §8.1), empty parts are dropped, and a part equal to an earlier one ignoring case counts once
(ruling M11). `filterValues` does the split, so equality, the
missing-value warning, completeness and validation follow from one place; the stored values stay as typed, and the
Run settings show them so (`storedFilterValues`). Contains and Does not contain take a semicolon literally.

### 4.3 Equals

A cell **equals** a typed value when the two match under the comparison rules of SPEC §8, in their order, with
Threshold 0 and Ignore sign off. The typed value is read as if it were a text cell. This is the same idea of
"equal" the app uses everywhere else:

- `1,000`, `1000` and a number cell holding 1000 are equal. `5%` equals a cell showing 5% (0.05).
- `15/03/2027`, `2027-03-15` and a date cell for that day are equal. A time part is ignored.
- Text is compared ignoring case and leading and trailing spaces: `fx-ldn` equals `FX-LDN`.
- `TRUE` equals a TRUE cell. `#N/A` equals an `#N/A` error cell.
- A blank cell never equals a value, because a value can't be blank (§4.7).
- A typed placeholder (`N/A`, `NULL` or `nil`) is compared as text, so it equals only a cell holding that placeholder text (ignoring case), never an empty cell.
- In a filter, text of more than 15 digits and nothing else, typed or in a text cell, is compared as text, because numbers keep only 15 significant digits. So `123456789012345678` equals only a cell showing exactly `123456789012345678`, not `123456789012345679`, and `1234` does not equal `000000000000001234` (owner ruling 2026-10-16).

Implementation: `valuesMatch` (`src/engine/compare.ts`) with `{ threshold: 0, ignoreSign: false }`, where the typed
value is `{ type: 'text', text }` with the sheet's own 1904 flag. Nothing new decides equality, apart from the
placeholder and long-digit rules above, both in `valueEquals` (`src/engine/filters.ts`), which the fast column index
used by `applyFilters` and `filterCheck` agrees with cell by cell.

### 4.4 Contains

`Contains` looks for the typed text, as is, anywhere in the cell's **displayed text**: the value as the source file
shows it (`displayText`, `src/engine/values.ts`). For example `1,250,000.00` for a number cell with a thousands
format, `15/03/2027` for a date cell, and `TRUE` for a boolean. Both are cleaned as in SPEC §8.1 (non-breaking
spaces and tabs become spaces, zero-width characters are removed, the ends are trimmed), and case is ignored.

- `%`, `*`, `_` and `?` are ordinary characters. `5%` finds `5%`.
- A number cell is matched on its displayed text, so `1250` does not find a cell showing `1,250,000.00`. The hint
  says "Contains: the value as shown in the file contains this text".
- An empty cell's displayed text is empty, so it contains nothing. It passes `Does not contain`.

### 4.5 Empty and blank

- **Empty**: the cell has no value (`type: 'blank'`). This includes a formula without a cached value (SPEC §3) and an
  empty CSV field.
- **Blank**: empty, or text that is empty after cleaning (spaces and line breaks only), or a placeholder `N/A`,
  `NULL` or `nil` in any case (`isBlankValue`, `src/engine/numeric.ts`). This is SPEC §8 rule 2.

A lone `-` is the number 0 (SPEC §8.2), so it is not blank. An Excel error is not blank.

### 4.6 Which cells a filter sees

Filters see each row **after** merged cells are unmerged and filled (SPEC §5) and empty rows are skipped. A filter on
a column with a merged range therefore applies to every row the range covers. The skipped empty rows are never
counted as rows a filter keeps or removes.

### 4.7 A complete filter

A filter is complete when it has a column and, for a condition that takes values, at least one value that is not
blank after cleaning (for Equal to and Not equal to, after splitting at semicolons, F31d). Values are stored as
typed. A value box that is blank after cleaning is stored as no value.

## 5. Where filtering happens

SPEC §4.7 step 3, "Prepare each side", gains a step:

1. Unmerge and fill merged cells (Section 5).
2. Skip empty rows.
3. **Apply the row filters (new).** A row that its side's filters do not keep (§4.2) is set aside as **filtered out**.
4. Build composite keys (Section 6) from the rows that remain.
5. Detect duplicate keys.

Filtered-out rows take no part in anything after step 3: key padding (§6.1), duplicate detection and the duplicate
pop-up (§6.3–6.5), Duplicate Review (§6.7), data issues (§8.6), aggregation (§7), comparison (§8), the results grid,
Exceptions, Duplicates and the drill-down (§9). The consequences, each stated in the SPEC:

- **Aggregation** totals cover kept rows only, as with a pivot report filter.
- **Duplicates**: a key that repeats only because of a filtered-out row is not a duplicate.
- **Statuses**: a key that exists on the other side only in filtered-out rows becomes `Only in Comparison` or
  `Only in Reference`. The live key check warns about this (§7.3).
- **Data issues** are not recorded for filtered-out rows.
- **Padding** is computed over kept rows. Two key values match after padding to a common length exactly when they
  match after padding to any greater length, so the matching itself does not depend on which rows are kept.
- **Validation** (§4.8) is unchanged except for the new checks in §6. The aggregation numeric check still looks at
  the whole column, before filtering (minor call M1).

## 6. Validation (SPEC §4.8, blocks Run)

A new group, **Row filters**. Each failure names the side, the filter's number on that side and the problem, in the
style of the existing messages:

- `Row filters, Comparison filter 2: choose a column.`
- `Row filters, Comparison filter 2: the column AC Desk is not in row 1 of <sheet>.`
- `Row filters, Comparison filter 2: the column AC Desk appears more than once in row 1 of <sheet>.`
- `Row filters, Reference filter 1: enter a value for Equal to.` (the `… at least one value for In list.` form went with F31e)

Headers are matched with the header matching rule (SPEC §4.2). A filter's column may also be used in a Key Pair or
a Compare Pair. That is allowed.

## 7. Telling the user (live, never blocks)

### 7.1 Each filter's effect line

Under each filter, recalculated whenever the sheet or the filter changes, and within the 300 ms the live key check
allows (UI-19). Counts are rows after empty rows are skipped. Each filter is counted **on its own**, ignoring the
side's other filters, so that a user can see what each one does.

| Situation | Line |
|---|---|
| Filter not complete | `Choose a column.` / `Enter a value.` (muted) |
| Normal | `✓ Keeps 412 of 1,204 rows.` |
| Keeps every row | `ⓘ Removes no rows.` (muted) |
| Keeps no row | `⚠ No row passes this filter. It removes all 1,204 rows.` |
| A value matches no cell (Equal to, Not equal to) | `⚠ FX-LDNN is not in AC Desk.` |
| Some of several values (separated by semicolons) match no cell | `⚠ 2 of 5 values are not in AC Desk: FX-NYC, EQ-TKY.` (the first 5 are named, then `…`) |
| Contains value starts or ends with `%`, `*`, `_` or `?`, and keeps no row | adds `Contains finds the text anywhere. %, *, _ and ? are not wildcards.` |

A line is built as: the icon, then the warning about missing values, if any, then the count sentence, then the
wildcard hint. (Amended 2026-10-16, F31c: the warning that two `Equal to` filters on one column could not both pass is
removed, because such filters now keep the rows of either.) The count sentence is `Keeps K of N rows.`, `Removes no rows.` or `No row passes this filter.
It removes all N rows.` The icon is `⚠` when there is a warning or no row passes, `ⓘ` when the filter removes no
rows, and `✓` otherwise. For example: `⚠ FX-LDNN is not in AC Desk. No row passes this filter. It removes all 1,204
rows.` A filter with one value (after splitting at semicolons, F31d) uses the one-value form (`EQ-TKY is not in AC
Desk.`); otherwise `1 of 2 values is not in …` / `2 of 5 values are not in …`. "Is not in" uses equality (§4.3), so `fx-ldn` is found in a column holding
`FX-LDN`.

### 7.2 Each side's total

Next to each side's heading: `All 1,180 rows` with no complete filters, otherwise `Keeps 380 of 1,204 rows` (all the
side's complete filters together, combined as in §4.2, F31c). If the filters together keep no row:
`⚠ The row filters keep no rows of Q3 Trades.` This warns, but it does not block the run (minor call M4). Every key
on the other side then becomes `Only in …`.

### 7.3 Live key check (SPEC §6.4)

- Row counts in the existing lines are rows **after** row filters. The wording is unchanged: the filter section
  directly above shows the totals.
- New line, per direction, when greater than 0:
  `⚠ 18 keys in Ledger match only rows that the row filters removed from Q3 Trades. They will show as Only in Ledger.`
  (one key: `⚠ 1 key in Ledger matches only rows that … It will show as Only in Ledger.`)
  It counts the distinct composite keys of the named side's kept rows that are among the composite keys of the
  other side's filtered-out rows and not among its kept rows. Keys that the named side will exclude as duplicates
  (they repeat there, the side is not aggregated and its handling is Exclude) are not counted, so the sentence is
  exact. For this count only, the check builds its own composite keys for every row of both sides, kept and
  filtered out, with each Key Pair's pad length taken over all of those rows, and compares those. The run's own keys
  (padded over kept rows, §5) are not affected.
- Duplicate Review opened from the key check lists kept rows only.

### 7.4 After the run

When the run had any row filter:

- **Summary, Row counts**, per side: a line `Removed by row filters` after `Source rows`. `Source rows` keeps its
  meaning (rows after skipping empty rows, before filters). The line `Hidden or filtered rows` becomes
  `Hidden or filtered in Excel`.
- **Summary, Key counts**: under each `Only in <label>` line, when greater than 0:
  `of which match rows the row filters removed from <other label>` with the count from §7.3, applied to the run.
- **Note**: `Rows hidden or filtered in Excel were included (Q3 Trades: 2, Ledger: 0 hidden or filtered). The row
  filters were then applied.` (or `Neither sheet has rows hidden or filtered in Excel. The row filters were then
  applied.`).
- **Run settings**, after Compare Pairs: one line per filter, by side, naming the side by role with its label after it
  (F27), for example `Row filter 1: Comparison (Q3 Trades)` = `AC Desk Equal to FX-LDN`;
  `Row filter 2: Comparison (Q3 Trades)` = `Status Not equal to Cancelled; Void`;
  `Row filter 1: Reference (Ledger)` = `Counterparty Is not null or empty`.

Without row filters, the Summary is exactly as today.

## 8. Setup screen

### 8.1 Placement

A new section **3 · Row filters**, with an `Optional` badge, between **Files and sheets** and **Key Pairs**, so the
live key check under Key Pairs already reflects the filters. Key Pairs to Run become steps 4 to 8.

Description: "Each side compares only the rows its filters keep. A filter can use any column of its sheet." (Amended
2026-10-16 for F31c; it read "… the rows that pass every filter set for it. …")

### 8.2 Layout

- Two columns, as in Files and sheets and Aggregation: **Comparison** on the left and **Reference** on the right.
  Each is headed by the role word with the side tag (`RoleWithTag`, F27), and shows its total (§7.2) on the right.
  On a narrow window the two stack.
- Before a side has a sheet whose row 1 passes the header checks, its column shows "Choose a sheet first." and no
  Add filter button.
- With no filters, the side shows "No filters. Every row of <label> is compared." and **Add filter**.
- Each filter is a compact block:
  - line 1: **Column** Select (every non-blank row-1 header of the side's sheet, in sheet order, searchable) and
    **Condition** Select (§4.2, with hints), then the **Copy** and **Remove** icon buttons;
  - line 2: the **Value** control (§8.3), omitted for the four null conditions;
  - line 3: the effect line (§7.1).
- **Add filter** adds an empty filter (no column, condition `Equal to`) at the end and focuses its Column.
- **Copy to <other role>** adds the same filter at the end of the other side's list, with the column spelt as the
  other sheet spells it. It is enabled only when the other sheet has a column that matches under the header
  matching rule; otherwise its tooltip says "<other label> has no column named AC Desk."
- Filters are numbered 1, 2, … per side, in the order they were added. Order has no effect, so there is no
  reordering (minor call M3).
- Changing the condition keeps the value, as typed, when both conditions take one, and drops it when the new
  condition takes none. (Ruling M10 joined list tags with `; ` on the way to Equal to; F31e removed the list
  conditions, so it no longer applies.)

### 8.3 The Value control

| Condition | Control |
|---|---|
| Equal to, Not equal to | Mantine `Autocomplete`: free text, with suggestions. Several values are separated by semicolons (F31d); the suggestions narrow on the text after the last `;`, and choosing one replaces only that part, keeping the earlier parts. Pasted text with line breaks, such as a column copied from Excel, goes in as its non-blank lines, the first cell of each (the text before any tab) cleaned as in SPEC §8.1, separated by `; ` (`pasteValues`, F31e). |
| ~~In list, Not in list~~ (removed by F31e) | Mantine `TagsInput` with the same suggestions. Enter or a typed `;` adds a tag (F31d). **Commas do not split** (`1,250.00` is one value). Pasting text with line breaks or semicolons, such as a column copied from Excel, adds one tag per line or part (`parseListPaste`). |
| Contains, Does not contain | `TextInput` |

Under the value box of Equal to and Not equal to (four conditions before F31e), a small dimmed note: `Separate several values with a semicolon (;).`
(F31d), above the effect line.

**Suggestions** are the distinct displayed texts of the column, from the sheet as read at selection (after
unmerging, empty rows skipped). They are ordered by how many rows hold them, then alphabetically, with each count shown,
for example `FX-LDN · 412`. Values that are equal under §4.3 (`FX-LDN`, `fx-ldn`) are listed once, under the text
of their first row: they are grouped by their `interpret()` form (`src/engine/compare.ts`) in one pass, never by
comparing values in pairs. A number whose displayed text would not equal it (for example a rounded display) is offered
as its exact value (ruling R16): its shortest exact form, as in keys (`1234.5678` for a cell shown as `1,234.57`); a date
cell whose displayed text is not date-like (`16-Mar-27`) is offered as `dd/mm/yyyy`
(Excel's 29/02/1900, which is no date of §8.3, as its serial `60`). A number whose exact form would be more than 15
digits and nothing else (which §4.3 compares as text) is offered in scientific notation, such as
`1.2345678901234568E+17`. Numbers equal under these rules (`1.00` and `1.00000000001`) are listed once, whatever their
display, with their rows added together (owner ruling 2026-10-16): under the first row's text when all of them equal
it, else under the first of their texts that they all equal, else under their exact value (a display of more than 15
digits equals only itself, so the first row's text may not do). They are never merged with dates. A text
cell of more than 15 digits and nothing else is offered as written and listed apart from every other value. Groups
offered under the same text are listed once, with their counts added up. The count is shown through the option's rendering only: choosing a suggestion stores the
value text, never the `· 412` part. Empty cells and cells holding only spaces are not offered; `N/A`, `NULL` and `nil` are offered as written. At most 200 suggestions are listed, and typing narrows them. Values
are always stored as typed text, so a setup also works on next month's file.

### 8.4 State transitions (pure functions, `src/ui/state/setup.ts`)

- **Swap** exchanges the two filter lists, as it exchanges everything else on a side (SPEC §2).
- **Changing a side's sheet or file** keeps each filter's column wherever the new sheet has it (header matching rule,
  in the sheet's spelling), and empties it otherwise, exactly as for pairs (`keepPairsWhereHeadersExist`).
  `clearSide` empties the columns, and `reconcileWithFolder` follows the same rule.
- **Load setup** restores filters. A filter whose column the sheet no longer has is kept with its column empty, and
  the load message lists it: `Comparison filter 2: column AC Desk`. Run is then blocked by validation until it is
  fixed or removed.

## 9. Setup file (SPEC §4.9)

Format version **2** adds `filters` to each side's object:

```json
"comparison": {
  "file": "Q3 Trades.xlsx",
  "sheet": "Main",
  "aggregation": "None",
  "duplicateHandling": "Exclude",
  "filters": [
    { "column": "AC Desk", "condition": "Equal to", "values": ["FX-LDN"] },
    { "column": "Status", "condition": "Not equal to", "values": ["Cancelled; Void"] },
    { "column": "Counterparty", "condition": "Is not null or empty", "values": [] }
  ]
}
```

- `column` is a header or null. `condition` is one of the ten on-screen names. `values` is an array of strings.
- **Reading**: versions 1 and 2 are accepted. A version 1 file has no filters. A version above 2 gets the existing
  "can't read" message.
- **Writing**: version 1 (without `filters`) when neither side has a filter, otherwise version 2. Filter-free setups
  therefore stay identical to today's, including every setup in `test-data/`, and an older Pramaan can still read
  them (minor call M5).
- A setup file still holds names and settings only. Filter values are typed by the user or chosen from
  suggestions, so they can be values from the files, as a key value can be in a user's notes. SPEC §4.9 is amended to
  say so. The owner confirmed this on 2026-10-16.

## 10. Results and export

- **Results screens**: §7.4. The grid, Exceptions, Duplicates, Data issues and the drill-down contain kept rows only,
  with no other change.
- **Excel Summary sheet**: the same lines as the Summary panel (§7.4), in the existing Section / Item / Value layout.
- **Annotated Comparison sheet**: every source row stays, in source row order. A filtered-out row has:
  - **Key**: its displayed key (SPEC §6.2), from its own original values
  - **Key Status**: `Filtered out`
  - **Duplicate Note**, `<Column>_<Reference label>` and `<Column>_Match`: blank
  - its own cells, after unmerging, as for any row
  - no highlight.
- **New row status** in SPEC §8.5: `Filtered out`. It applies to a row: "The row failed a row filter of its side, so
  it was left out before keys were built." It is stored and shown as written. It never appears in the results grid,
  where every row is a key.

## 11. Design

### 11.1 Engine (`src/engine/`)

- **`types.ts`**: `RowFilter { column: string | null; condition: FilterCondition; values: string[] }`,
  `FilterCondition` (the ten names), and `filters: RowFilter[]` on `SideSetup`. New `ValidationTable` value
  `'Row filters'`, and new problems `filter-missing-column`, `filter-missing-value`. Header-not-found and ambiguous
  reuse the existing problems.
- **`filters.ts`** (new):
  - `cellPasses(cell, filter, date1904): boolean`: the rules of §4.
  - `applyFilters(rows, headers, filters, date1904)`: kept rows, filtered-out rows, and for each complete filter
    its own pass count and the values that matched no cell.
  - `filterCheck(sheet, filters)`: §7.1 and §7.2 for one side, from the sheet as read (unmerged, empty rows
    skipped), with no keys needed.
  - `columnSuggestions(sheet, header)`: §8.3.
- **`prepare.ts`**: `draftSide` applies the filters after skipping empty rows. `PreparedSide` gains
  `filteredOutRows: { row: number; cells: Value[]; displayedKey: string }[]` and keeps `sourceRows` as rows after
  skipping empty rows, before filters (so `sourceRows = rows.length + filteredOutRows.length`), for the Summary's
  `Source rows`. It also gains `strandedKeys: number`, the §7.3 count for keys of this side. Preparing a side whose
  filters keep no row must work (`padLength`, `rowsByKey` and the key check over an empty row list); no existing
  scenario has a side with no data rows, so a unit test covers it before RF-12.
- **`validate.ts`**: §6.
- **`keycheck.ts`**: `CheckSide` gains `filters`, `checkSetup` passes them through, and `KeyCheckSide` gains
  `strandedKeys`. `KeyCheckSide.rows`, which feeds every key check line and the Aggregation group line, becomes the
  kept rows (`prepared.<side>.rows.length`), no longer `sourceRows`. With no filters the two are equal.
- **`results.ts`**: `SideSummary` gains `filteredOutRows` and `strandedKeys`. `ResultsSide` carries
  `filteredOutRows` for the export.
- No `Date`, `Intl` or locale use. Every rule reuses `valuesMatch`, `displayText`, `cleanText`, `isBlankValue` and
  `findHeaderColumns`.

### 11.2 Setup file and UI state

- **`src/setup/setup-file.ts`**: the v1/v2 schemas and the write rule of §9.
- **`src/ui/state/setup.ts`**: `SideState.filters: FilterRow[]` (with a screen-only `id`), plus `addFilter`,
  `removeFilter`, `setFilterColumn`, `setFilterCondition`, `setFilterValues` and `copyFilterToOtherSide`, together
  with Swap, keep/clear/reconcile, `toSetup` and load (§8.4).
- **`src/ui/state/messages.ts`**: the effect lines, side totals and key check line (§7), as pure functions with side
  labels.
- **`src/ui/state/results.ts`**: the Summary lines of §7.4, shared by the screen and the export.
- **`src/ui/store.ts`**: the filter actions. **`src/ui/hooks.ts`**: filters join the cached key check inputs, and
  a `useFilterCheck(side)` hook.

### 11.3 Components

- **`src/ui/components/FiltersPanel.tsx`** (new): the section of §8, with a `FilterBlock` per filter.
- **`src/ui/App.tsx`**: places it as step 3. The step numbers of the later sections change.

### 11.4 Export

- **`src/export/workbook.ts`**: the Annotated Comparison rows of §10 and the Summary lines from `results.ts`.

## 12. Spec and documentation changes

- **SPEC.md**:
  - §2: the term **row filter**; Swap exchanges row filters.
  - new §4.2a **Row filters** (§4 and §8 of this spec).
  - §4.7: the new step.
  - §4.8: the Row filters checks.
  - §4.9: the setup file contents and version.
  - §6.4: counts after row filters and the stranded-keys line.
  - §8.5: `Filtered out`.
  - §9.1, §9.4: §7.4 and §10.
  - §13: the RF scenarios.
  - Amendment notes in the style of F22 and F30.
- **CLAUDE.md**: the row status list (six literal values), the terminology, the F31 entry under owner rulings, and
  Commands where new test files need a mention.
- **`docs/phase-5-report.md` §4.11**: decision F31 and minor calls M1–M5 (this spec's calls).
- **README** feature list and **`docs/manual-test-checklist.md`**.

## 13. Testing

### 13.1 Unit tests

- **`src/engine/filters.test.ts`**: every condition on every value type (blank, spaces only, placeholder, text,
  number, numeric text, percentage, date cell, text date, boolean, error, uncached formula, lone `-`); NOT conditions
  keeping blank cells; Contains with `%` and `*` literal, case, displayed number text; AND of several filters; the
  effect counts and missing values; suggestions (order, counts, de-duplication, limit). After F31c and F31d: the
  keep/exclude grouping per column, and the semicolon split per condition (the contradiction check is removed).
- **`src/ui/state/setup.test.ts`**: add, remove, copy (enabled or not), condition changes keeping values, Swap,
  sheet change, load with a missing column, save writing v1 without filters and v2 with them.
- **`src/ui/state/messages.test.ts`** and **`results.test.ts`**: the wording of §7.

### 13.2 Scenarios (SPEC §13, new group "Row filters (RF)")

Each RF scenario gets a sheet named after its ID in `Comparison.xlsx` and `Reference.xlsx`, so no file is added
to `test-data/` (adding files would change the folder-listing scenarios). IN-01's expected list of the two
workbooks' sheets gains the RF sheets. That is the only change to an existing expected result. Each also gets a v2 Setup in
`test-data/setups/` and hand-written expected results in `test-data/expected/` (Phase 0 method: reasoned from the
spec, never by running app code).

| ID | Checks |
|---|---|
| RF-01 | `Equal to` on a column that is neither key nor compare, both sides, neither aggregated: only kept rows compared |
| RF-02 | Comparison aggregated, filter on an unrelated column changes the Sum (the pivot case) |
| RF-03 | Two filters on one side (`AC Desk` Equal to, `AC Type` Equal to): AND |
| RF-04 | Filter on one side only: keys whose other-side rows are filtered out become `Only in Reference`; stranded count |
| RF-05 | A key that repeats only because of a filtered-out row is not a duplicate; no pop-up |
| RF-06 | Equality under §8: `1,000` vs a number cell, text date vs date cell, case, `5%` |
| RF-07 | `Not equal to`, with one value or several, keeps blank cells (list form before F31e) |
| RF-08 | `Contains` / `Does not contain`: case-insensitive; literal `%`; a number cell matched on its displayed text |
| RF-09 | `Equal to` and `Not equal to` with several values, one of them in no row (In list and Not in list before F31e) |
| RF-10 | `Is null` vs `Is null or empty`, and their NOT forms: empty, spaces only, `N/A`, `nil`, lone `-`, `#N/A` |
| RF-11 | Merged cell in a filter column: every covered row is filtered as the filled value |
| RF-12 | Filters keep no row of one side: run goes ahead; every other-side key is `Only in …` |
| RF-13 | Validation: no column, column not in row 1, column twice in row 1, value missing, empty list (blocked) |
| RF-14 | Setup file: v1 loads with no filters; v2 save and load round-trip; Swap exchanges the lists; a missing column on load |
| RF-15 | Data issues are not recorded for filtered-out rows (an `#N/A` in a compare column of a removed row) |
| RF-16 | Export: Annotated Comparison `Filtered out` rows (Key, blank added columns); Summary lines and run settings |
| RF-17 | Setup screen: effect lines and warnings of §7.1 and §7.2, the stranded-keys line, Copy enabled and disabled, suggestions |
| RF-18 | Several filters on one column (pivot-style): keep filters combine with OR, exclude filters and other columns with AND (added for F31c) |
| RF-19 | Several values separated by semicolons in `Equal to` and `Not equal to`; commas do not split (added for F31d) |

### 13.3 End to end

New `tests/e2e/filters.spec.ts`, in Chromium (live folder mode) and WebKit (read-only folder mode):
- add filters on both sides
- check the effect lines, warnings and key check
- run, and check the Summary and Run settings
- export, and check the Annotated Comparison `Filtered out` rows and the Summary sheet.

Existing specs that address sections by step number are updated for the renumbering.

### 13.4 Full run

`npm run check:deps`, `npm run typecheck`, `npm run lint`, `npm test`, `npm run gen:test-data` (then `git status`
clean), `npm run check:test-data`, `npm run test:e2e`.

## 14. Minor calls (delegated)

- **M1**: the aggregation numeric check (§4.8) looks at the whole column, before filtering.
- **M2**: filter values are stored as typed text, never as numbers or dates.
- **M3**: filters have no meaningful order and can't be reordered.
- **M4**: filters that keep no row of a side warn but don't block Run.
- **M5**: a setup with no filters is still written as format version 1.

## 15. Out of scope

- OR between filters, other than through several values in one `Equal to` and several keep filters on one column (F31c).
- Wildcards, regular expressions, starts with and ends with.
- Numeric or date ranges (greater than, between).
- Filters that apply to both sides at once. Copy covers the common case.
- Changing how rows hidden or filtered in Excel are treated.
