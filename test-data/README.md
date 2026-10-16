# test-data

Test files, Setups and expected results for the Pramaan test scenarios in SPEC §13 (174 scenario IDs: 149 at Phase 0, plus LB-01 to LB-06 for side labels, F26, RF-01 to RF-17 for row filters, F31, and RF-18 and RF-19 for filters on one column and values separated by semicolons, F31c and F31d). This is Phase 0 output: **no application logic lives here or in the scripts that produce it.** The files are generated, committed, and reviewed by the product owner before Phase 1 starts.

## What is in this folder

| Path | What it is |
|---|---|
| `Comparison.xlsx`, `Reference.xlsx` | One small sheet per scenario (the sheet is named after the scenario ID, for example `KY-01`), plus a realistic `Main` sheet of about 20 rows. |
| Other files | The `Main` data as `.xls` and `.csv` copies (C3), and the files the reading scenarios (IN-xx) need: CSV dialects, a password-protected workbook, a corrupt workbook, clutter files (`.DS_Store`, `~$` lock file, `._` file, a subfolder). |
| `setups/<run>.pramaan.json` | One Setup per run (see "Setup format"). |
| `Main.pramaan.json` and the UI-15 and UI-25 Setups | Sit at this folder's top level so the app lists them under Saved setups (C16). |
| `SCENARIOS.md` | One `### <ID> — <title>` entry per §13 scenario: files used, Setup, expected outcome in words, rulings. |
| `expected/<ID>.json` | The expected results, one file per scenario ID. **The source of truth.** |

## How to regenerate and check

- `npm run gen:test-data` regenerates every file here except `expected/` and `README.md`. The output is byte-identical on every run and under any `TZ` (the encrypted workbook is re-encrypted only when its decrypted content changes).
- The generator needs Python's `msoffcrypto-tool` for `Protected.xlsx`. Set it up once with `python3 -m venv .venv && .venv/bin/pip install -r scripts/test-data/requirements.txt` (pinned version).
- `npm run check:test-data` checks coverage and consistency (below) and exits 1 if anything is wrong. The same check runs in `npm test` (`tests/test-data/coverage.test.ts`).
- After regenerating, run `git status`: the deliberate clutter files must show as tracked, not ignored.
- The repository's `.gitattributes` marks `test-data/**` as `-text`, so git never converts line endings in this folder (for example with `core.autocrlf` on Windows). The CSV files depend on their exact bytes: CRLF, LF and CR-only line endings (IN-24), a BOM (IN-06) and Windows-1252 (IN-05).

The generator and the scenario definitions live in `scripts/test-data/`. `scripts/test-data/model.ts` defines the scenario model, `setup-schema.ts` the Setup format and `expected-schema.ts` the expected-file format.

**`expected/` is never written, computed or rewritten by a script.** Every file in it is a JSON literal reasoned by hand from SPEC.md. Never change an expected result to make a test pass; if one looks wrong, raise it in the phase report.

## What the check verifies

1. Every §13 ID has exactly one Scenario, a `### <ID>` heading in `SCENARIOS.md`, an `expected/<ID>.json` that parses against `expected-schema.ts` and at least one run; there are no extra IDs.
2. Every run's Setup file exists and parses against `setup-schema.ts` (and equals the Scenario's run); every run named in an expected file (runs, assertions, `sameResultsAs`) exists.
3. Every file named by a Setup exists (names compared after Unicode NFC normalisation), and the sheet it names exists (CSV sheet = file name without extension, C2). Files that are unreadable by design (declared `raw` or password-protected by any Scenario, or one of the special files) are exempt from the sheet check. A run marked `allowMissing: true` in its Scenario (`ScenarioRun.allowMissing`) names a missing file or sheet on purpose, for a validation scenario such as a deleted sheet (UI-08, UI-18); the check still reads and compares its Setup file but skips the file and sheet existence check for that run.
4. For `scope: "full"` expectations, every row number is a non-empty row of that side's sheet, and every header used in `values` or in a data issue's `column` exists in that side's row 1 (header matching rule, SPEC §4.2).
5. For `scope: "full"` expectations, the structure matches the Setup: `groups` are present on a side exactly when it is aggregated; every duplicate has one `handling` entry per repeating side and none for other sides; `mismatchesByColumn` has one key per Compare Pair; every grid row and exception lists the Compare Pairs' Comparison headers in table order.
6. Every run of an `engine` Scenario is named by a run expectation in its expected file.
7. Every `workbookSheets` assertion lists exactly the sheet names of the generated file, in workbook order, and every `headers` assertion lists exactly the row-1 header texts of the generated sheet (see "Expected-file format").
8. Lists that must name every scenario of a kind are complete, so they cannot go stale: IN-01 has a `workbookSheets` assertion for `Comparison.xlsx`; IN-22's `references` are every `engine` scenario except IN-22; RS-08's `references` are every scenario, other than RS-08 and EX-07, with a run whose expectation is `full` or whose `sameResultsAs` chain, followed to its end, ends at a `full` expectation; EX-07's `references` are every scenario, other than RS-08 and EX-07, with a run whose expectation is `full`, `sameResultsAs` (any target) or `summary`.
9. No orphan files: every file in this folder is one the generator or the author produces (the generator never deletes, so a renamed or removed scenario, run or file must be deleted by hand).
10. In every `full` expectation, the summary agrees with the expectation's own entries (grid, prepared rows, exceptions, duplicates, data issues): it only counts them (C12) and applies no SPEC rule.

## Setup format

`<name>.pramaan.json`, format version 1, or 2 when a side has row filters (defined by `setupFileSchema` in `src/setup/setup-file.ts`, which `scripts/test-data/setup-schema.ts` re-exports; the app reads and writes the same schema):

```json
{
  "format": "pramaan-setup",
  "formatVersion": 1,
  "comparison": { "file": "Comparison.xlsx", "sheet": "KY-01", "aggregation": "None", "duplicateHandling": "Exclude" },
  "reference":  { "file": "Reference.xlsx",  "sheet": "KY-01", "aggregation": "None", "duplicateHandling": "Exclude" },
  "keyPairs":     [{ "comparison": "Trade ID", "reference": "Trade ID" }],
  "comparePairs": [{ "comparison": "Notional", "reference": "Notional", "function": null }],
  "threshold": 0,
  "ignoreSign": false
}
```

- `aggregation`: `None` or `Aggregate by key`. `duplicateHandling`: `Exclude`, `First occurrence` or `Last occurrence`.
- `function` (Compare Pairs only): `Sum`, `Count`, `Min`, `Max`, `Avg`, or `null`.
- Format version 2 (F31, the RF scenarios) adds `filters` to each side: a list of `{ "column", "condition", "values" }`, where `condition` is one of the ten SPEC §4.2a conditions and `values` holds typed text. A filter's `column` may be `null` (an unfilled filter); `check:test-data` checks that every other filter column is in row 1 of its sheet, except for a run marked `allowMissing`.
- Pair headers may be `null` (an unfilled row). `threshold` may be negative in a validation scenario. Unknown keys are rejected.

## Expected-file format

`expected/<ID>.json` is validated by `expectedFileSchema` in `scripts/test-data/expected-schema.ts`; read that file for the exact shape. In outline:

- `id`, `kind` (`engine`, `ui`, `results-screen` or `export`), `runs`, optional `references` (IDs of engine scenarios whose results are reused) and optional `assertions`.
- Each run is one of four scopes: `full` (prepared rows, data issues, duplicates, the results grid, exceptions and the summary), `summary` (summary counts only), `blocked` (the validation failures that stop the run) or `sameResultsAs` (another run's results, compared as defined by convention C18: the same results and display text, while value types may differ).
- Values are typed (`blank`, `text`, `number` with its `display`, `date`, `boolean`, `error`) and always the original value as stored (C9).
- `engine` scenarios need at least one run. `ui`, `results-screen` and `export` scenarios need at least one assertion or reference: they reuse engine results and add structured assertions (messages, folder listings, workbook sheets, validation failures, live key check lines, behaviours) checked by the e2e tests of the phase that builds them. Any scenario may also carry assertions.
- A validation failure (in a `blocked` run or a `validation` assertion) gives its `problem`, and where they apply the `table` (or sheet), the pair `row` and the `header`. Harnesses check those fields as well as the message. `mustMention` lists strings that must appear in the message, compared case-insensitively: the minimum content, not the wording. For a failure on a pair row they include the table and the row (for example `Compare Pairs` and `row 2`), since SPEC §4.8 says each message names the table or sheet, the row and the problem. `message` is given only where SPEC quotes the text verbatim.
- With row filters (F31), a `full` expectation gives `filteredOutRows` (the rows the side's row filters removed) on both prepared sides, and `filteredOutRows` and `strandedKeys` in both summary sides, exactly when the run's Setup has a row filter on either side; `sourceRows` then counts the kept rows plus the filtered-out rows. A `blocked` failure of the `Row filters` table gives the `side`, and its `row` is the filter's number on that side.
- A `filterLines` assertion gives one side's Row filters section for a run's Setup (SPEC §4.2a): the total next to the side's heading and every filter's effect line, in filter order (a complete list).
- A `liveKeyCheck` assertion lists status lines that must appear in the live key check; it is not a complete list, so other lines may also be shown.
- A `folderListing` assertion's lists are minimums, not a complete listing: `listed` files are shown and selectable; `unreadable` files are shown, marked "Can't read this file" and not selectable; `notListed` files are absent. A file in none of the lists is not asserted.
- A `workbookSheets` assertion (`file`, `sheets`) gives the file's sheet names, complete and in workbook order.
- A `headers` assertion (`file`, `sheet`, `headers`) gives the exact row-1 header texts of a sheet, left to right, compared code unit for code unit: no trimming, no case folding, no header matching rule. A CSV is decoded as the app decodes it (strict UTF-8 or Windows-1252, with exactly one BOM stripped), so IN-06's assertion that the first header of `UTF-8 BOM.csv` is `Trade ID` fails if a BOM is left in it.

## Conventions

These are rulings on points SPEC.md leaves open. Every one is listed in the phase report for owner confirmation.

- **C1 Source row numbers** are physical sheet row numbers: header = row 1, first data row = 2. CSV: record number with the header record = 1. Skipped empty rows keep their numbers (later rows are not renumbered).
- **C2 CSV sheet name** = the file name without extension (`Comparison.csv` → sheet `Comparison`).
- **C3 `.xls` and `.csv` copies** contain only the `Main` sheet data.
- **C4 Grid row order** = Comparison source order of each key's first row (group: first row of the group).
- **C5 Displayed key of a duplicate key** = displayed key of its first Comparison row if it has Comparison rows, else its first Reference row.
- **C6 Duplicates `handling`** is recorded per repeating side: `Excluded` if the key is excluded (any repeating side set to Exclude — cross-side rule §6.6), otherwise that side's `First row used` / `Last row used`.
- **C7 Duplicate Note** text: `Comparison: first of N rows used`, `Comparison: last of N rows used`, `Reference: …` likewise; when both sides chose a row, Comparison note first, joined with `; `.
- **C8 Data issues** are recorded at preparation for every row of key and compare columns, including rows later excluded or not used:
  - `Excel error value`: one per cell (key or compare column, error cell or text exactly matching an error code). On an aggregated side the group result error adds no extra issue.
  - `Formula without cached value`: one per cell.
  - `Blank key` / `Partly blank key`: one per row; `column` = the blank Key Pair header(s) of that side joined with `, `; `value` = blank.
  - `Long numeric ID`: one per key column; `rows` = every row holding such a number; `value` = the first one.
  - `Merged cell in compare column`: one per range; `rows` = the range's rows; `value` = the filled value.
  - `Possible decimal comma`: one per compare-column cell (key values are never read as numbers, so key columns never get it).
  - `Non-numeric value in aggregated column`: one per cell, only Sum/Min/Max/Avg columns on an aggregated side. Test data avoids values that would raise two issues at once.
- **C9 Value representation** = the original value as stored (storage type, not interpretation): a text cell is `text` even if it reads `#N/A`, `5%` or `   `; merged-filled cells carry the merged value. Number `display` = what Excel shows for the cell's number format (General → shortest form, `#,##0.00` → `1,250.00`, `0%` → `5%`). Date cells use format `dd/mm/yyyy` (`dd/mm/yyyy hh:mm` with a time) and their display is that text.
- **C10 Aggregated results** are `number` values whose `display` is the shortest decimal form after rounding to 10 dp (`0.30000000000000004` → `0.3`); Count is an integer; an all-blank group is `blank` (Count `0`); an error group is the `error` value. The aggregated `number` itself is stored rounded to 10 dp (`0.3`), and tests compare aggregated numbers after rounding both sides to 10 dp. Count counts error values like any other non-blank value (the first-error rule in §7 applies only to Sum/Min/Max/Avg).
- **C11 Composite key parts** in expected files are the per-Key-Pair normalised values after padding, original case kept; tests compare them case-insensitively.
- **C12 Summary `comparedRows`**: Comparison = Found + Only in Comparison keys; Reference = Found + Only in Reference keys. `duplicateKeys`/`duplicateRows` per side count keys that repeat on that side and all their rows.
- **C13 Date vs number (§8 rule 3):** "a number" includes text readable as a number under §8.2.
- **C14 Exceptions** label each Reference compare value with the Compare Pair's Comparison header.
- **C15 Export file name** uses file names without extension: `Comparison_vs_Reference_YYYYMMDD_HHMM.xlsx`.
- **C16 Setup locations:** every run's setup is `test-data/setups/<run>.pramaan.json` (a subfolder, so the app never lists them). Only `Main.pramaan.json`, the UI-15 and UI-25 setups sit at the `test-data/` root, where the app lists them under Saved setups.
- **C17** Avoid data whose expected result depends on an unruled point (singular/plural messages, multi-line CSV fields, astral Unicode in padded keys, non-integer date serials). If a scenario cannot avoid one, rule on it in the scenario's `notes` and report it.
- **C18 `sameResultsAs`** means the two runs give the same: prepared row numbers, keyParts, displayed keys and statuses; skipped empty rows; the display text of every value (text → its `text`, number/date → its `display`, boolean → `TRUE`/`FALSE`, error → its code, blank → blank); data issues (with values compared by display text); duplicates; grid `key`, `keyStatus`, `duplicateNote`, `allMatch`, `match` and `sourceRows`; exceptions; and summary counts. Value *types* may differ (a CSV holds only text). A CSV's final line ending ends the last record; it does not create an empty record.
- **C19 Array order** in expected files: prepared rows in source row order; grid per C4; `exceptions` in Reference source order of each key's first row; `duplicates` ordered by the row that gives the displayed key (C5) — keys with Comparison rows first in Comparison source order, then Reference-only repeats in Reference source order; `dataIssues` sorted by side (Comparison first), then first row, then column position in the sheet. Tests compare `dataIssues` and `duplicates` order-insensitively; the order is for readability only.
