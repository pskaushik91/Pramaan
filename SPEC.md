# Pramaan: Reference vs Comparison Data Compare (Browser Web App)

**Spec version 3 · 10 October 2026**

**How to use this spec.** Sections 1–10 define what the app does. Section 11 sets the technical requirements. Section 12 splits the build into phases, each with its own tests and acceptance criteria. Section 13 lists the test scenarios that the acceptance criteria refer to.

Build one phase at a time and stop for review at the end of each phase. Where this spec is unclear, or two parts of it seem to conflict, stop and ask rather than guess.

## 1. Purpose

**Pramaan** is a standalone web app that compares two tabular datasets: a **Reference** sheet and a **Comparison** sheet. A typical use is an after-change versus before-change check.

In this spec, "the app" means Pramaan. Use the name in the page title, the app header, messages that name the app, the README and the setup file extension (Section 4.9).

- Rows are matched across the two sheets on a **composite key** built from one or more chosen columns.
- For each chosen compare column, the app shows the Reference value, the Comparison value and a TRUE/FALSE match result.
- Either side can optionally be **aggregated** (grouped by the key) before comparing.
- Duplicate keys are detected before the run. The user confirms before the run goes ahead. Duplicates are handled per side (excluded by default) and reported separately, with a review screen.

The user picks a local folder, selects the files and sheets, defines the key and compare columns, and runs the comparison. Results are shown in the app and can be exported to Excel. The setup can be saved and loaded again for repeat runs.

## 2. Terminology

Use only these terms everywhere: in the UI, labels, column names, status values, file names and code-facing text.

| Term | Meaning |
|---|---|
| **Comparison file / Comparison sheet** | The dataset whose keys drive the results. |
| **Reference file / Reference sheet** | The dataset that values are looked up from, by key. |
| **Side** | Either the Comparison side or the Reference side. |
| **Side label** | The short name that stands for a side wherever the app or the export describes that side's data (F26). It is derived from the side's file name; see below. |
| **Key Pair** | A row of the Key Pairs table: one Comparison header paired with one Reference header. Key Pairs build the composite key. |
| **Compare Pair** | A row of the Compare Pairs table: one Comparison header paired with one Reference header whose values are compared. |
| **Composite key** | The normalised Key Pair values for a row, joined with `\|` (Section 6). Used only for matching. |
| **Displayed key** | The key as shown to the user, built from original values (Section 6.2). |
| **Duplicate key** | A composite key that appears on more than one row of the same side. |
| **Group** | On a side set to *Aggregate by key*, the rows that share a composite key, reduced to one value per compare column. |
| **Original value** | A cell's value as it is in the source file. This is what the app shows and exports. |
| **Placeholder** | A text value treated as blank: `N/A`, `NULL` or `nil` (Section 8.2). |
| **Data issue** | A problem in the source data that is recorded and reported but never stops the run (Section 8.6). |
| **Row filter** | A condition on one column of one side's sheet (F31). A row of that side is compared only if the side's row filters keep it (Section 4.2a): filters on the same column combine like the ticked items of a pivot table field, and filters on different columns all apply. Not to be confused with rows hidden or filtered in Excel, which are always included (Section 3); text that refers to those says "in Excel". |
| **Setup** | Everything chosen on the setup screen: files, sheets, row filters, pairs, aggregation and settings. A setup can be saved and loaded (Section 4.9). |
| **Live folder mode** | How the app reaches the folder in browsers that support `showDirectoryPicker` (Chrome, Edge). The app reads the folder's current contents and can save files to it (Section 3). |
| **Read-only folder mode** | How the app reaches the folder in browsers that don't (Safari). The app gets read-only copies of the folder's files and saves files as browser downloads (Section 3). |

The six status values are defined in Section 8.5 and must be used exactly as written: `Found`, `Only in Comparison`, `Only in Reference`, `Duplicate (excluded)`, `Duplicate (not used)` and `Filtered out`. They are stored as these literal values; `Only in Comparison` and `Only in Reference` are shown as `Only in <side label>` (Section 8.5).

**Side labels.** Role words name roles; side labels name data. The words Comparison and Reference stay on the setup screen's panel headings and field names, in the Run settings (Section 9.1) and in the export's sheet names. On the setup screen and in the Run settings, the side's label is shown next to the role word wherever a heading or field names a side: the Key Pairs and Compare Pairs column headings, Aggregation and Duplicate handling (F27); on the setup screen only once both sides have a file and a sheet. Everywhere else that the app or the export describes one side's data, it uses that side's label. Each side's label is the first of these that gives the two sides different labels, comparing names after Unicode NFC normalisation:

1. The file name without its last extension: `Q3 Trades.xlsx` gives `Q3 Trades`. A file name that equals `Comparison` or `Reference` once its extension is removed keeps the extension (`Reference.xlsx`), so that a label never reads as the other role.
2. The full file name, when the two names differ only by extension: `Trades.xlsx` and `Trades.csv`.
3. The file name without its extension, then ` · ` and the sheet name, when both sides use the same file: `Book · Jan` and `Book · Feb`.
4. As rule 3, followed by the role in brackets, when both sides use the same file and sheet: `Book · Main (Comparison)` and `Book · Main (Reference)`.

A file name with no extension is its own stem, and a leading dot is not an extension. Labels are shown NFC. On screen, a label longer than 24 characters is shortened in the middle to its first 12 and last 11 characters around `…`, and the full label is shown on hover. If the two labels would shorten to the same text, both are shown in full. The export always writes labels in full.

**Reversing the direction.** The user can compare file A against file B, or file B against file A, by choosing which is Reference and which is Comparison. A **Swap** button exchanges everything that belongs to a side:

- the file and sheet selections
- the row filters
- the two headers in every Key Pair and Compare Pair
- the aggregation setting
- the duplicate handling setting

Settings shared by both sides (aggregation functions, Threshold and Ignore sign) stay as they are.

## 3. Platform and architecture

**Runs entirely in the browser**

- The app is a static web app with no backend.
- All file reading, processing and comparison happen in the browser.
- File contents are never uploaded or sent over the network.

**Supported browsers and operating systems**

| Browser | Windows | macOS | Folder mode |
|---|---|---|---|
| Chrome | Supported | Supported | Live folder mode |
| Safari | Not available: Apple does not make Safari for Windows | Supported | Read-only folder mode |
| Edge | Supported | Supported | Live folder mode (same engine as Chrome) |

- "Supported" means the current and previous major version of each browser.
- The test targets are Chrome on Windows, Chrome on macOS and Safari on macOS (Section 12). Edge gets a quick check only.

**Local folder access**

The user always picks a local folder. How the app reaches it depends on the browser. Choose the mode by feature detection, never by browser name.

- **Live folder mode**, when `showDirectoryPicker` exists (Chrome, Edge):
  - The app opens the folder with the File System Access API and asks for read access only.
  - Write access is asked for when the user first clicks Export to Excel or Save setup, and is used only to save the export (Section 9.4) and setup files (Section 4.9). If the user refuses, that file is saved as a browser download.

  > **Amended 2026-10-14 (owner ruling F30, `docs/phase-5-report.md` §4.10).** The folder used to be opened with read and write access at once, so the browser asked to let the site edit files before anything was compared. Some users were wary of that, so write access is now asked for only when a file is first saved.
  - Rescan and Run read the folder's current contents.
- **Read-only folder mode**, when `showDirectoryPicker` is missing but a folder can be chosen with `<input type="file" webkitdirectory>` (Safari):
  - The browser gives the app read-only copies of the folder's files. Nothing leaves the computer, although some browsers word the step as an upload.
  - The browser also lists files in subfolders. The app ignores them and uses top-level files only.
  - The app can't write to the folder. The export and setup files are saved as browser downloads.
  - To pick up added or changed files, the user chooses the folder again (Section 4.1).
  - The folder panel shows a short note: "Read-only folder access in this browser. Exports and setups go to your Downloads folder. To pick up changes to files, choose the folder again."
- If neither is available, show: "Pramaan needs a current version of Chrome, Edge or Safari."
- The app must be served from a secure context, such as `localhost` or HTTPS static hosting.

**Input file types**

- Excel: `.xlsx`, `.xlsm`, `.xls`. Each worksheet is selectable.
- CSV: `.csv`. Each file is treated as a single sheet named after the file.
- Ignore Excel temporary lock files, whose names start with `~$`, and hidden files, whose names start with `.`. This includes the `._` files macOS creates on some external drives, which carry spreadsheet extensions but are not spreadsheets.

**Reading files**

- **CSV dialect.** Detect the delimiter (comma, semicolon or tab), the encoding (UTF-8 with or without BOM, or Windows-1252) and the line endings (Windows CRLF, LF, or the CR-only endings of Excel's "CSV (Macintosh)" format). After a CSV is selected, show a preview of its first 5 rows so the user can confirm it was read correctly.
- **CSV values are raw text.** Every CSV value is read as the text in the file. Nothing is converted to a number or a date while reading. Sections 6 and 8 decide how values are interpreted (see also Section 11).
- **Formulas.** Use the cached (last calculated) value of each formula cell. If a formula has no cached value, treat the cell as blank and record a data issue (Section 8.6).
- **Empty rows.** Skip rows where every cell is blank, after unmerging (Section 4.7). A cell holding only spaces counts as blank.
- **Hidden and filtered rows.** Rows hidden or filtered in Excel are included. The Summary states that all rows were included, whether hidden or filtered in Excel. Row filters (Section 4.2a) are a separate feature and do not change this.
- **1904 date system.** Detect workbooks that use the 1904 date system and convert their dates correctly.
- **Unreadable files.** Password-protected or corrupt files appear in the folder list marked "Can't read this file" and cannot be selected.
- **Re-read at run.** Files are read again when Run is clicked, and validation then runs again on the re-read data (Section 4.8). A missing file, a deleted sheet or a renamed header stops the run with a message.
  - In live folder mode, edits saved after the folder scan are picked up.
  - In read-only folder mode, the browser may not see edits made after the folder was chosen. If it reports that a file has changed or can't be read, stop the run with: "A file has changed since you chose the folder. Choose the folder again."

**Volume**

- Typical datasets have around 1,000 rows per side, sometimes a little more.
- The UI must stay responsive at this size, including the live key check (Section 6.4).

**Source files**

- Source files are never modified. All processing works on in-memory copies.
- The only files the app writes are the export workbook and setup files. In read-only folder mode it writes nothing to the folder: both are saved as browser downloads.

## 4. User workflow

The setup screen is a single page with the sections below, in order. Section 4.2a (Row filters, an optional section) comes after Section 4.2. It is numbered 4.2a so that the references to Sections 4.3 to 4.9 stay valid.

### 4.1 Choose folder

- The user clicks **Choose folder** and selects a local directory.
- The app scans the folder (top level only) and lists every supported file, with its sheets. Saved setup files are listed separately (Section 4.9).
- A **Rescan** button refreshes the list after files are added or changed.
  - In read-only folder mode the browser can't rescan on its own, so this button is labelled **Choose folder again** and reopens the folder chooser. The current setup is kept wherever its files, sheets and headers still exist.

### 4.2 Select files and sheets

There are four dropdowns:

| Dropdown | Contents |
|---|---|
| Comparison file | All supported files in the folder |
| Comparison sheet | Sheets of the selected Comparison file only |
| Reference file | All supported files in the folder |
| Reference sheet | Sheets of the selected Reference file only |

- After both sheets are selected, the app reads **row 1** of each as the header row.
- Columns are always identified **by header name**, never by column letter.
- **Header row checks.** Row 1 must be a single row of column headers. When it isn't, show a message under that sheet's dropdown and block the run:
  - Row 1 is empty: "Row 1 of <sheet> is empty. Row 1 must hold the column headers."
  - Row 1 contains merged cells: "Row 1 of <sheet> has merged cells (B1:D1). Row 1 must be a single row of column headers."
- If the same file and sheet are selected on both sides, show a warning but allow the run.

**Header matching rule.** Wherever headers are matched or compared (auto-fill, validation, duplicate-header checks, loading a setup, the Duplicate Review screen), trim leading and trailing spaces, treat non-breaking spaces and tabs as ordinary spaces, and ignore case. So `"Notional "` matches `notional`.

### 4.2a Row filters

> **Added 2026-10-16 (owner ruling F31, `docs/phase-5-report.md` §4.11).** Users often need to compare only part of a sheet, for example the rows of one desk. They used to cut the sheets down in Excel before each run. Each side now has its own row filters, set on the setup screen. Design: `docs/superpowers/specs/2026-10-16-row-filters-design.md`.
>
> **Amended 2026-10-16 (owner rulings F31c and F31d).** Filters on the same column combine pivot-style instead of all having to pass (F31c), and a semicolon separates several values in `Equal to`, `Not equal to`, `In list` and `Not in list` (F31d).
>
> **Amended 2026-10-17 (owner ruling F31e).** `In list` and `Not in list` are removed: with several values separated by semicolons, `Equal to` and `Not equal to` do the same. Pasting lines into an `Equal to` or `Not equal to` box gives values separated by semicolons, and a setup file that still holds the removed conditions loads them as `Equal to` and `Not equal to` (Section 4.9).

This section is optional. With no row filters, everything works as it did before F31.

**What a row filter is**

- A **row filter** is a condition on one column of one side's sheet. It holds a **column** (a row-1 header of that sheet), a **condition**, and the **value** the condition needs, if any. In `Equal to` and `Not equal to` that one value box can hold several values separated by semicolons.
- Each side has its own list of row filters, set independently of the other side. A filter can use a column that only one of the two files has.
- A row of a side is compared only if the side's row filters **keep** it. They combine like the fields of an Excel pivot table (owner ruling F31c):
  - The complete filters are grouped by their column (the row-1 header they resolve to, under the header matching rule).
  - Each condition either **keeps** the rows it names (`Equal to`, `Contains`, `Is null`, `Is null or empty`) or **excludes** them (`Not equal to`, `Does not contain`, `Is not null`, `Is not null or empty`).
  - A row passes a column when it passes **at least one** of that column's keep filters (or the column has none) **and every** one of its exclude filters.
  - A row is kept when it passes **every** filtered column (columns combine with AND).
- So `AC Counterparty` Equal to `Barclays` and `AC Counterparty` Equal to `Deutsche Bank` keep the rows of either, as ticking two items of a pivot field does; adding `AC Counterparty` Not equal to `HSBC` still removes the `HSBC` rows; and `AC Desk` Equal to `FX-LDN` with `AC Type` Equal to `Spot` keeps only the rows that are both. Any mix of conditions is allowed.
- A filter can use **any** column of its sheet: a key column, a compare column or any other column. Removing rows on an unrelated column still changes the results: aggregated values, duplicate keys, and `Found` and `Only in …` statuses (Section 4.7).
- Rows hidden or filtered in Excel are not row filters. They are still included (Section 3).

**Conditions**

The names on screen are worded for spreadsheet users. The owner's names are in brackets so that the two can be mapped. Each NOT condition is the exact opposite of its positive condition.

| On screen | Owner's name | Values | A cell passes when … |
|---|---|---|---|
| `Equal to` | Equal to, IN | one, or several separated by semicolons | it **equals** the value, or any of the values (see below) |
| `Not equal to` | Not Equal to, NOT IN | one, or several separated by semicolons | it equals none of the values |
| `Contains` | LIKE | one | its **displayed text contains** the value (see below) |
| `Does not contain` | NOT LIKE | one | its displayed text does not contain the value |
| `Is null` | IS NULL | none | it is **empty** (see below) |
| `Is not null` | IS NOT NULL | none | it is not empty |
| `Is null or empty` | IS NULL OR EMPTY | none | it is **blank** (see below) |
| `Is not null or empty` | IS NOT NULL OR EMPTY | none | it is not blank |

The owner's IN and NOT IN are `Equal to` and `Not equal to` with several values: the separate `In list` and `Not in list` conditions were removed because they did the same (owner ruling F31e).

Each condition in the dropdown carries a one-line hint, for example "Is null: the cell is empty" and "Is null or empty: the cell is empty, holds only spaces, or holds N/A, NULL or nil".

**Several values separated by semicolons** (owner ruling F31d). In `Equal to` and `Not equal to`, a semicolon (`;`) separates values. A comma never does, so `1,250.00` and `Smith, John` stay one value each. `Equal to` with several values keeps a cell that equals any of them (SQL's IN); `Not equal to` with several values keeps a cell that equals none of them (SQL's NOT IN). Each part is cleaned as in Section 8.1, empty parts are dropped, and a part equal to an earlier one ignoring case counts once (ruling M11), so `Lloyds; Lloyds` is one value. Values are stored as typed: an `Equal to` box holding `Barclays; Deutsche Bank` is saved as that one value, and the Run settings show it as typed. In `Contains` and `Does not contain` a semicolon is an ordinary character.

**The NOT conditions keep blank cells**, as Excel's "does not equal" does. A blank cell never equals a value, so it passes `Not equal to`, with one value or several. An empty cell contains nothing, so it passes `Does not contain`.

**Equals.** A cell **equals** a typed value when the two match under the comparison rules of Section 8, in their order, with Threshold 0 and Ignore sign off. The typed value is read as if it were a text cell. This is the same idea of "equal" the app uses everywhere else:

- `1,000`, `1000` and a number cell holding 1000 are equal. `5%` equals a cell showing 5% (0.05).
- `15/03/2027`, `2027-03-15` and a date cell for that day are equal. A time part is ignored.
- Text is compared ignoring case and leading and trailing spaces: `fx-ldn` equals `FX-LDN`.
- `TRUE` equals a TRUE cell. `#N/A` equals an `#N/A` error cell.
- A blank cell never equals a value, because a value can't be blank (see "A complete filter" below).
- A typed placeholder (`N/A`, `NULL` or `nil`) is compared as text, so it equals only a cell holding that placeholder text (ignoring case), never an empty cell.
- In a filter, text of more than 15 digits and nothing else, typed or in a text cell, is compared as text, because numbers keep only 15 significant digits. So `123456789012345678` equals only a cell showing exactly `123456789012345678`, not `123456789012345679`, and `1234` does not equal `000000000000001234` (owner ruling 2026-10-16).

**Contains.** `Contains` looks for the typed text, as is, anywhere in the cell's **displayed text**: the value as the source file shows it. For example `1,250,000.00` for a number cell with a thousands format, `15/03/2027` for a date cell, and `TRUE` for a boolean. Both texts are cleaned as in Section 8.1 (non-breaking spaces and tabs become spaces, zero-width characters are removed, the ends are trimmed), and case is ignored.

- `%`, `*`, `_` and `?` are ordinary characters. `5%` finds `5%`. There is no wildcard syntax.
- A number cell is matched on its displayed text, so `1250` does not find a cell showing `1,250,000.00`. The hint reads "Contains: the value as shown in the file contains this text".

**Empty and blank**

- **Empty**: the cell has no value. This includes a formula without a cached value (Section 3) and an empty CSV field.
- **Blank**: empty, or text that is empty after cleaning (spaces and line breaks only), or a placeholder (`N/A`, `NULL` or `nil`, in any case). This is Section 8, rule 2.
- A lone `-` is the number 0 (Section 8.2), so it is not blank. An Excel error is not blank.

**Which cells a filter sees.** Filters see each row after merged cells are unmerged and filled (Section 5) and empty rows are skipped. A filter on a column with a merged range therefore applies to every row the range covers. The skipped empty rows are never counted as rows that a filter keeps or removes.

**A complete filter.** A filter is complete when it has a column and, for a condition that takes values, a value that is not blank after cleaning (in `Equal to` and `Not equal to`, at least one part after splitting at semicolons, so `; ;` is no value). Values are stored as typed text, never as numbers or dates. A value box that is blank after cleaning is stored as no value. An incomplete filter blocks the run (Section 4.8) and is ignored by the counts below.

**What the user is told** (live; it never blocks the run)

*Each filter's effect line.* It sits under each filter and is recalculated whenever the sheet or the filter changes, within the 300 ms the live key check allows. Counts are rows after empty rows are skipped. Each filter is counted **on its own**, ignoring the side's other filters, so that the user can see what each one does.

| Situation | Line |
|---|---|
| Filter not complete | `Choose a column.` or `Enter a value.` (muted) |
| Normal | `✓ Keeps 412 of 1,204 rows.` |
| Keeps every row | `ⓘ Removes no rows.` (muted) |
| Keeps no row | `⚠ No row passes this filter. It removes all 1,204 rows.` |
| A value matches no cell (`Equal to`, `Not equal to`) | `⚠ FX-LDNN is not in AC Desk.` |
| Some of several values (separated by semicolons) match no cell | `⚠ 2 of 5 values are not in AC Desk: FX-NYC, EQ-TKY.` (the first 5 are named, then `…`) |
| `Contains` value starts or ends with `%`, `*`, `_` or `?`, and keeps no row | adds `Contains finds the text anywhere. %, *, _ and ? are not wildcards.` |

A line is built as: the icon, then the warning about missing values, if any, then the count sentence, then the wildcard hint. Two filters on the same column get no warning: they combine as described under "What a row filter is" (owner ruling F31c; the earlier warning that two `Equal to` filters on one column could not both pass is removed). The count sentence is `Keeps K of N rows.`, `Removes no rows.` or `No row passes this filter. It removes all N rows.` The icon is `⚠` when there is a warning or no row passes, `ⓘ` when the filter removes no rows, and `✓` otherwise. For example: `⚠ FX-LDNN is not in AC Desk. No row passes this filter. It removes all 1,204 rows.` A filter with one value (after splitting at semicolons) uses the one-value form (`EQ-TKY is not in AC Desk.`); otherwise `1 of 2 values is not in …` or `2 of 5 values are not in …`. "Is not in" uses equality, so `fx-ldn` is found in a column holding `FX-LDN`.

*Each side's total.* Next to each side's heading: `All 1,180 rows` with no complete filters, otherwise `Keeps 380 of 1,204 rows` (all the side's complete filters together, combined as described under "What a row filter is"). If the filters together keep no row: `⚠ The row filters keep no rows of Q3 Trades.` This warns, but it does not block the run. Every key on the other side then becomes `Only in …`.

*Keys left without a match.* The live key check (Section 6.4) counts rows after row filters, and warns about keys that match only rows that the row filters removed.

**Layout.** Step 3 of the setup screen, headed **Row filters**, with an `Optional` badge, between Files and sheets and Key Pairs, so that the live key check under Key Pairs already reflects the filters. The later sections move down one step (Key Pairs to Run are steps 4 to 8). The description reads: "Each side compares only the rows its filters keep. A filter can use any column of its sheet." (reworded for F31c).

- Two columns, as in Files and sheets and Aggregation: Comparison on the left and Reference on the right. Each is headed by the role word with the side label (Section 2, F27) and shows its total on the right. On a narrow window the two stack.
- Before a side has a sheet whose row 1 passes the header row checks, its column shows "Choose a sheet first." and no Add filter button.
- With no filters, the side shows "No filters. Every row of `<side label>` is compared." and an **Add filter** button.
- Each filter is a compact block:
  - line 1: a **Column** dropdown (every non-blank row-1 header of the side's sheet, in sheet order, searchable) and a **Condition** dropdown (with hints), then **Copy** and **Remove** icon buttons;
  - line 2: the **Value** control, omitted for the four null conditions;
  - line 3: the effect line.
- **Add filter** adds an empty filter (no column, condition `Equal to`) at the end and focuses its Column.
- **Copy to `<other role>`** adds the same filter at the end of the other side's list, with the column spelt as the other sheet spells it. It is enabled only when the other sheet has a column that matches under the header matching rule (Section 4.2); otherwise its tooltip says "`<other side label>` has no column named AC Desk."
- Filters are numbered 1, 2, … per side, in the order they were added. Order has no effect, so filters can't be reordered.
- Changing the condition keeps the value, as typed, when both conditions take one, and drops it when the new condition takes none.

**The Value control**

| Condition | Control |
|---|---|
| `Equal to`, `Not equal to` | Free text, with suggestions. Several values are separated by semicolons; **commas do not split** (`1,250.00` is one value). The suggestions narrow on the value after the last semicolon, and choosing one replaces only that value, keeping the ones before it. Pasting text with line breaks, such as a column copied from Excel, puts its non-blank lines in the box separated by `; `, in place of the selection and with `; ` between them and any value around it (owner ruling F31e). Each line is cleaned as in Section 8.1, and only its first cell is kept (the text before any tab), so copying several columns gives the values of the first. Other pasted text is pasted as it is. |
| `Contains`, `Does not contain` | Free text |

Under the value box of `Equal to` and `Not equal to` a small dimmed note reads: `Separate several values with a semicolon (;).`

**Suggestions** are the distinct displayed texts of the column, from the sheet as read at selection (after unmerging, empty rows skipped). They are ordered by how many rows hold them, then alphabetically, with each count shown, for example `FX-LDN · 412`. Values that are equal under "Equals" above (`FX-LDN`, `fx-ldn`) are listed once, under the text of their first row. A number whose displayed text would not equal it (for example a rounded display) is offered as its exact value. Numbers equal under these rules (`1.00` and `1.00000000001`) are listed once, whatever their display, under the first row's text (or, when a display of more than 15 digits does not equal all of them, under a text they all equal), with their rows added together; they are never merged with dates (owner ruling 2026-10-16). The count is part of the option's display only: choosing a suggestion stores the value text, never the `· 412` part. Empty cells and cells holding only spaces are not offered; `N/A`, `NULL` and `nil` are offered as written. At most 200 suggestions are listed, and typing narrows them. Values are always stored as typed text, so a setup also works on next month's file.

**Changes to the setup**

- **Swap** exchanges the two lists of row filters, as it exchanges everything else on a side (Section 2).
- **Changing a side's sheet or file** keeps each filter's column wherever the new sheet has it (header matching rule, in the new sheet's spelling), and empties the column otherwise, as for pairs (Section 4.9).
- **Load setup** restores the row filters (Section 4.9). A filter whose column the sheet no longer has is kept with its column empty, and the load message lists it: `Comparison filter 2: column AC Desk`. Run is then blocked by validation (Section 4.8) until the filter is fixed or removed.

### 4.3 Key Pairs table

Each row of the table pairs one Comparison header with one Reference header.

| # | Comparison header | Reference header |
|---|---|---|
| 1 | Trade ID | TradeRef |
| 2 | Book | Book |

- Each header cell is a dropdown of that sheet's row-1 headers.
- **Auto-fill:** when the user picks a Comparison header, the Reference header is filled in automatically with the matching header (header matching rule), if one exists. The user overrides it only where the names differ.
- Blank header cells are not offered in the dropdowns.
- The user can add, remove and reorder rows. Row order sets the order of the parts in the composite key.
- The **live key check** (Section 6.4) appears directly under this table.

### 4.4 Aggregation (per side)

There is one setting per side, for Comparison and for Reference:

- **None** (default): each row is compared as it is.
- **Aggregate by key**: rows are grouped by the composite key before comparing (Section 7).

### 4.5 Compare Pairs table

This table has the same layout and auto-fill behaviour as Key Pairs, plus one more column:

| # | Comparison header | Reference header | Aggregation function |
|---|---|---|---|
| 1 | Notional | Notional Amt | Sum |
| 2 | Leg ID | Leg Ref | Count |

- The **Aggregation function** column is enabled only when at least one side is set to *Aggregate by key*.
  - The options are **Sum, Count, Min, Max, Avg**.
  - When the column becomes enabled, every row defaults to **Sum**.
  - The chosen function applies to whichever side or sides are aggregated.
- Row order sets the order of the compare columns in the results.

### 4.6 Settings

| Setting | Default | Meaning |
|---|---|---|
| **Threshold** | 0 | Numeric tolerance for numeric comparisons (Section 8.2). Must be a number of 0 or more. It applies only when both values are read as numbers, including numeric text such as `"1,000"`; never to dates, text (including alphanumeric codes), booleans, blanks or Excel errors (Section 8, order of rules). |
| **Ignore sign** | Off | When on, numbers are compared on their absolute values, so −500 matches +500 (Section 8.2). |
| **Duplicate handling: Comparison** | Exclude | How duplicate keys on the Comparison side are treated (Section 6.6). Disabled while that side is aggregated. |
| **Duplicate handling: Reference** | Exclude | As above, for the Reference side. |

### 4.7 Run

1. **Re-read** both files (Section 3).
2. **Validate** (Section 4.8). If validation fails, show every problem at once and do not run.
3. **Prepare each side:**
   1. Unmerge and fill merged cells in every column, including key columns (Section 5).
   2. Skip empty rows.
   3. **Apply the row filters** (Section 4.2a). A row that its side's row filters do not keep is set aside as **filtered out**.
   4. Build composite keys (Section 6) from the rows that remain. Fully blank and partly blank keys are kept as keys (Section 6.8).
   5. Detect duplicate keys on each side that is not aggregated (Section 6.3).
4. **Confirm duplicates.** If any duplicate keys were found, show the confirmation pop-up (Section 6.5). Cancel returns to the setup screen without running.
5. **Apply duplicate handling** (Section 6.6).
6. **Aggregate** each side set to *Aggregate by key* (Section 7).
7. **Compare** (Section 8).
8. **Show results** in the app (Section 9). Export to Excel is available from the results screen.

Filtered-out rows take no part in anything after step 3.3: key padding (Section 6.1), duplicate detection and the duplicate pop-up (Sections 6.3 to 6.5), Duplicate Review (Section 6.7), data issues (Section 8.6), aggregation (Section 7), comparison (Section 8), the results grid, Exceptions, Duplicates and the drill-down (Section 9). The consequences:

- **Aggregation.** Totals cover the kept rows only, as with a pivot table's report filter.
- **Duplicates.** A key that repeats only because of a filtered-out row is not a duplicate.
- **Statuses.** A key that exists on the other side only in filtered-out rows becomes `Only in Comparison` or `Only in Reference`. The live key check warns about this (Section 6.4).
- **Data issues.** Data issues are not recorded for filtered-out rows.
- **Padding.** Key padding is computed over the kept rows. Two key values match after padding to a common length exactly when they match after padding to any greater length, so the matching itself does not depend on which rows are kept.
- **Validation.** Validation (Section 4.8) is unchanged except for the Row filters checks. The aggregation numeric check still looks at the whole column, before filtering.

### 4.8 Validation

Each failure message names the table (or sheet), the row and the problem. Headers are matched with the header matching rule (Section 4.2).

**Files and sheets**

- Both files can still be read, and both sheets still exist.
- Row 1 of each sheet passes the header row checks (Section 4.2).

**Row filters**

Each failure names the side, the filter's number on that side and the problem:

- `Row filters, Comparison filter 2: choose a column.`
- `Row filters, Comparison filter 2: the column AC Desk is not in row 1 of <sheet>.`
- `Row filters, Comparison filter 2: the column AC Desk appears more than once in row 1 of <sheet>.`
- `Row filters, Reference filter 1: enter a value for Equal to.`
- `Row filters, Reference filter 2: enter a value for Not equal to.` (also when the box holds only semicolons and spaces)

A filter's column may also be used in a Key Pair or a Compare Pair. That is allowed. Only the filter's own column matters for the duplicate-header check. Filters that keep no row of a side warn (Section 4.2a) but do not block the run.

**Pairing tables**

- Every pair row has both a Comparison header and a Reference header.
- Every selected header exists in row 1 of its sheet.
- No selected header appears more than once in row 1 of its sheet, because the column would be ambiguous.
- There is at least one Key Pair and at least one Compare Pair.
- Within each table, no header is used more than once on the same side.
- No header is used in both the Key Pairs table and the Compare Pairs table on the same side.

**Settings**

- Threshold is a number of 0 or more.

**Aggregation** (checked only when at least one side is set to *Aggregate by key*)

- Every Compare Pair has an aggregation function.
- **Sum, Min, Max and Avg** need numbers:
  - A value counts as numeric if it can be read as a number under Section 8.2, whether the cell holds a number or text such as `"1,250.00"`, `"(500)"` or `"5%"`.
  - The compare column on each aggregated side must contain **at least one numeric value**. A column with none, such as a text or date column, blocks the run with a message naming the column and the function.
  - Any other non-blank value that is neither numeric nor an Excel error (for example `"TBC"` or `"500 CR"`) does not block the run. It is treated as blank for aggregation and recorded as a data issue (Section 8.6).
  - Excel error values are handled as described in Section 7.
- **Count** works on columns of any type. It has no numeric check.

### 4.9 Saved setups

> **Amended 2026-10-12 (owner ruling F22, `docs/phase-5-report.md` §4.6).** Each folder keeps one setup file. Save setup asks no name and does not ask before overwriting: it writes the setup in use, else the folder's only setup, else `Pramaan.pramaan.json`. Saved setups are found by content (any top-level `.json` file whose `format` is `pramaan-setup`), and choosing a folder that holds any opens a pop-up offering to load one. Where the points below say otherwise, F22 applies.

- **Save setup** asks for a name and writes `<name>.pramaan.json` to the chosen folder. If a file with that name exists, ask before overwriting it.
- A setup file holds names and settings only. The one exception is the values of row filters: the user types them or chooses them from suggestions, so they can be values from the files, as a key value can be in a user's notes (F31; the owner confirmed this on 2026-10-16). It never holds the data of the input files otherwise:
  - the file and sheet names for each side
  - the row filters of each side (column, condition and values)
  - the Key Pairs, and the Compare Pairs with their aggregation functions
  - the aggregation and duplicate handling setting for each side
  - Threshold and Ignore sign
  - a format version number: **2** when either side has a row filter, otherwise **1**. Versions 1 and 2 are read; a version 1 file has no row filters. A version 2 file holding the removed conditions `In list` or `Not in list` (saved before owner ruling F31e) loads them as `Equal to` or `Not equal to`, with the stored values cleaned as in Section 8.1 and the non-blank ones joined by `; ` into one value, so none is lost. A version above 2 gets the "can't read" message. Writing version 1 when there are no filters keeps a filter-free setup identical to before F31 and readable by an older Pramaan.
- The folder scan lists setup files under **Saved setups**.
- **Load setup** restores every part of the setup that still matches the folder. Any file, sheet or header that is missing is left empty, and a message lists what could not be restored.
- After loading, the user can still change files or sheets. Pairs and row filters are kept wherever their headers exist in the newly selected sheets.
- In read-only folder mode, or if write access is denied, Save setup saves the file as a browser download. In both modes, Load setup lists the setup files in the chosen folder and also accepts a setup file picked from disk.
- File and sheet names are compared after Unicode NFC normalisation, so a setup saved on Windows loads on macOS and the other way round.

## 5. Merged cells

This applies to Excel inputs. CSV files have no merged cells.

- In the in-memory copy of each sheet, unmerge every merged range before any other processing. This includes ranges in key columns, so composite keys are always built from filled values.
- After unmerging, fill **every cell of the former merged range with the value of the merged cell**. Excel's default leaves only the top-left cell filled; that is not acceptable here.
- **Data issue.** When a merged range covers any cell in a compare column (a column used in a Compare Pair on that side), record one data issue for that range: `Merged cell in compare column`, giving the column, the range's rows and the filled value.
  - This matters most on an aggregated side, where the filled value counts once for every row it was filled into.
  - Merged ranges in key columns, or in columns not used in any Compare Pair, are not recorded.
- Row 1 must not contain merged cells (Section 4.2).

## 6. Composite key and duplicate detection

### 6.1 Normalising each key pair

Process each Key Pair (a Comparison column and its paired Reference column) separately, before the values are joined:

1. **Convert to text.**
   - Number cells are converted to text. Whole numbers have no decimal part, so 123 becomes `123`, never `123.0`. Other numbers use their shortest exact form, so 1.5 becomes `1.5`.
   - Date values become `dd/mm/yyyy` text, ignoring any time part. This applies to date cells and to text in any of the date formats in Section 8.3. So `2027-03-15`, `15-Mar-2027`, `15/3/2027` and a date cell for that day all become `15/03/2027`.
   - Boolean cells become `TRUE` or `FALSE`.
   - Excel error values become their error code as text, such as `#N/A`, and are recorded as a data issue.
   - All other text is kept as it is. Numbers stored as text are not reformatted, so `"123.00"` stays `123.00`. Leading zeros are handled by padding (step 3).
2. **Clean whitespace.**
   - Non-breaking spaces and tabs are treated as ordinary spaces.
   - Zero-width characters are removed.
   - Leading and trailing spaces are trimmed.
3. **Pad to a common length.** Blank values are never padded and stay blank.
   - Find the maximum string length across **both columns of the pair combined**, Comparison and Reference.
   - Left-pad every shorter value with leading zeros up to that length.
   - This applies to every value, numeric or alphanumeric.
   - The result stays as text.

**Example.** The longest value across both columns of a pair is `12345`, so the length is 5.

| Original | Padded |
|---|---|
| `24` | `00024` |
| `003` | `00003` |
| `A7` | `000A7` |
| `0A7` | `000A7` |

Values that differ only in leading zeros become the same key: `A7` and `0A7` both become `000A7`. This is intended.

### 6.2 Construction

- Join the normalised values with `|`, in the row order of the Key Pairs table. For example, `00123|BOOKA`.
- Composite keys are matched **case-insensitively**, both across sides and when detecting duplicates.
- If a key value itself contains `|`, escape it so it cannot collide with another key.

**Displayed key.** The composite key is used only for matching. Everywhere a key is shown (the app, the export and the Duplicate Review screen), show the displayed key instead:

- It joins the **original** values with `|`, without padding or case changes. Date cells show as `dd/mm/yyyy`.
- A key whose parts are all blank shows as `(blank)`.
- A `|` inside a value is shown as it is.
- When rows share a composite key but display differently (for example `24` and `0024`), use the displayed key of the row being shown. For a group or a duplicate key, use its first row in source row order. For a results-grid row, use the Comparison side.

### 6.3 What counts as a duplicate

- A composite key is a **duplicate** on a side when it appears on more than one row of that side.
- This includes rows that are exact copies (every column identical). **Exact copies are not collapsed automatically.** They are treated like any other duplicate.
- Fully blank and partly blank keys are keys like any other (Section 6.8). If one appears on more than one row of a side, it is a duplicate.
- Duplicates are detected only on a side that is not aggregated. An aggregated side is unique by construction.

### 6.4 Live key check

The check appears under the Key Pairs table. It recalculates whenever the files, sheets, row filters, Key Pairs, aggregation settings or duplicate handling change. It never blocks the run.

| Situation | Status line |
|---|---|
| Key unique on both sides | `✓ Key is unique in both files (1,204 and 1,198 rows)` |
| Duplicates on a side | `⚠ 3 keys repeat in <side label> (7 rows). Handling: Exclude.` **[Review]** **[Aggregate this side]** |
| Side set to *Aggregate by key* | `<side label>: 1,204 rows → 312 groups after aggregation` |
| Long numeric IDs in a key column | `⚠ Trade ID holds numbers longer than 15 digits. Excel may already have changed their last digits.` |
| Keys that match only rows removed by row filters (per direction, when greater than 0) | `⚠ 18 keys in Ledger match only rows that the row filters removed from Q3 Trades. They will show as Only in Ledger.` (one key: `⚠ 1 key in Ledger matches only rows that the row filters removed from Q3 Trades. It will show as Only in Ledger.`) |

- Row counts are rows after empty rows are skipped and after row filters (Section 4.2a). The wording is unchanged: the Row filters section directly above shows the totals.
- The stranded-keys line counts the distinct composite keys of the named side's kept rows that are among the composite keys of the other side's filtered-out rows and not among its kept rows. Keys that the named side will exclude as duplicates (they repeat there, the side is not aggregated and its handling is Exclude) are not counted, so the sentence is exact. For this count only, the check builds its own composite keys for every row of both sides, kept and filtered out, with each Key Pair's pad length taken over all of those rows, and compares those. The run's own keys (padded over the kept rows) are not affected.
- Duplicate Review opened from the key check lists kept rows only.
- `<side label>` is the side's label (Section 2), for example `⚠ 3 keys repeat in Q3 Trades (7 rows). Handling: Exclude.`
- The duplicate status line names the duplicate handling currently set for that side.
- **[Review]** opens the Duplicate Review screen (Section 6.7).
- **[Aggregate this side]** sets that side to *Aggregate by key*. The Aggregation function column is enabled, with Sum as the default (Section 4.5).

### 6.5 Duplicate confirmation at Run

When Run is clicked and validation passes, the app checks for duplicate keys on each side that is not aggregated.

- **No duplicates:** the run goes ahead with no pop-up.
- **Duplicates found:** show a pop-up with this message and two buttons, and nothing else:

  > There are 5 duplicate keys (<Comparison side label>: 3, <Reference side label>: 2). Do you want to proceed?
  >
  > **[Proceed]** **[Cancel]**

  - The counts are duplicate keys, not rows. Repeated blank keys are included.
  - The side labels are those of Section 2, for example `(Q3 Trades: 3, Ledger: 2)`.
  - **Proceed** runs the comparison, using each side's duplicate handling setting.
  - **Cancel** returns to the setup screen without running.

### 6.6 Duplicate handling

There is one setting per side. It applies only to a side that is **not** aggregated. To aggregate a side instead, use the aggregation setting (Section 4.4) or **[Aggregate this side]** in the live key check (Section 6.4).

| Option | Behaviour |
|---|---|
| **Exclude** (default) | Every row of a duplicate key is left out of the comparison. The key appears in the Duplicates section of the results, not in the results grid. |
| **First occurrence** | The first row of the key, in source row order, is used. The other rows are not used. |
| **Last occurrence** | The last row of the key, in source row order, is used. The other rows are not used. |

**Statuses** (Section 8.5)

- **Exclude:** every row of the key, on both sides, has the status `Duplicate (excluded)`.
- **First or Last occurrence:**
  - The row used is compared normally, so its key is `Found` or `Only in Comparison`. The **Duplicate Note** column (Section 9.2) shows which row was used, for example `<side label>: first of 3 rows used`.
  - The other rows of the key have the status `Duplicate (not used)`.

**Cross-side effects**

- When a key is excluded on one side, it is excluded from the comparison entirely. This applies even if the other side uses First or Last occurrence, or has the key only once.
- An excluded key never shows up as `Only in Comparison` or `Only in Reference`. It appears only in the Duplicates section, with the side or sides on which it repeats.

### 6.7 Duplicate Review screen

A single screen opened from **[Review]** in the live key check, or from the Duplicates section of the results. It is read-only. Its only job is to explain why a key repeats.

- **Left:** a list of duplicate keys with row counts on each side, by side label (Section 2), for example `T123|BOOKA — Q3 Trades: 3, Ledger: 1`.
- **Right:** for the selected key, **all rows for that key from both files, stacked**, each labelled with its side label and source row number, for example `Q3 Trades row 4`.

**Column layout.** The two sheets have different headers, so the columns are lined up as follows:

1. Key Pair columns, one per pair, in table order.
2. Compare Pair columns, one per pair, in table order.
3. The Comparison sheet's remaining columns, filled only for Comparison rows.
4. The Reference sheet's remaining columns, filled only for Reference rows.

A paired column is headed with the shared header name when both headers match (header matching rule), and with `Comparison header / Reference header` when they differ, for example `Notional / Notional Amt`.

**Same and differing columns**

- **Columns that stay the same** are collapsed into a single line: `Same in every row: Counterparty, Currency, Book`.
  - A paired column is the same when every stacked row, on both sides, has the same value.
  - A remaining column is the same when every row of its own side has the same value.
- **Columns that differ** are shown in full and highlighted.
- "Same" and "differ" use the comparison rules in Section 8, including Threshold and Ignore sign.
- Values are shown as original values.

### 6.8 Blank and damaged keys

| Case | Handling |
|---|---|
| **Every key part blank** | The row keeps a key, displayed as `(blank)`. It matches a fully blank key on the other side. Each such row is recorded as a `Blank key` data issue. If more than one row on a side has a fully blank key, the key is a duplicate and follows that side's duplicate handling (Section 6.6). |
| **Some key parts blank** (e.g. `T123\|`) | Used as a normal key. It matches the same partly blank key on the other side. Each such row is recorded as a `Partly blank key` data issue. If the key repeats on a side, it is a duplicate. |
| **Long numeric IDs** | If a key column holds number cells with more than 15 digits, or numbers in scientific notation, show a warning in the live key check and record a `Long numeric ID` data issue, once per column. Excel may already have changed the last digits, and that can't be recovered. |

## 7. Aggregation

- When a side is set to *Aggregate by key*, its rows are grouped by the composite key from Section 6. The key columns are the group-by columns.
- Each compare column on that side is reduced to one value per group, using the Compare Pair's aggregation function.
- Columns that are neither key columns nor compare columns are not carried into the aggregated data.

**Values used by Sum, Min, Max and Avg**

- These functions run on **signed** numeric values, read as in Section 8.2. Numbers stored as text are included. A lone `-` is 0.
- Blank cells and placeholders are blank.
- Other non-numeric text is treated as blank and recorded as a data issue (Section 4.8).
- **Excel error values.** If any row of a group holds an Excel error in the column, the group's result is that error (the first one, in source row order). The result is then compared under Section 8.4, and the error is recorded as a data issue.
- Ignore sign, when on, is applied only in the comparison, to the aggregated result. It is never applied row by row before aggregating.

**Values used by Count**

- Count counts non-blank values of any type: numbers, numeric text, other text, dates, booleans and error values.
- Blank cells and placeholders are not counted. A lone `-` is counted, because it is 0.

**Functions**

| Function | Result for a group |
|---|---|
| Sum | Sum of non-blank numeric values |
| Count | Number of non-blank values, of any type |
| Min | Smallest non-blank numeric value |
| Max | Largest non-blank numeric value |
| Avg | Mean of non-blank numeric values |

- If every value in a group is blank, the result is blank. The exception is Count, which returns 0.
- Aggregated results are shown and exported as numbers.

**Text and dates**

- Text and date columns can be aggregated with Count only. Validation blocks Sum, Min, Max and Avg on them (Section 4.8).
- They may be part of the key.

**Mixed setups**

- **Only one side aggregated:** the aggregated value is compared with the single row on the other side. That other side's duplicate handling still applies.
- **Both sides aggregated:** aggregated value is compared with aggregated value.

**Drill-down**

- Every aggregated result keeps a link to the source rows that make it up (Section 9.2).

## 8. Comparison rules

For each Comparison key, and each Compare Pair, compare the Comparison value with the Reference value for the same key. "Value" means the prepared value: the aggregated result on an aggregated side, otherwise the row's value after unmerging.

**Order of rules.** For each pair of values, apply the first rule that fits:

1. **Error.** Either value is an Excel error value → compare as errors (Section 8.4). TRUE only if both are the same error.
2. **Blank.** Either value is blank (an empty cell, a cell holding only spaces, or a placeholder) → TRUE if both are blank, otherwise FALSE.
3. **Date.** Either value is date-like (a date cell, or text in a format listed in Section 8.3) → compare as dates (Section 8.3). The other value must also be date-like, or a number, which is read as an Excel date serial. Otherwise the result is FALSE.
4. **Number.** Both values can be read as numbers (Section 8.2) → compare as numbers.
5. **Text.** Anything else → compare as text (Section 8.1). A number against non-numeric text therefore compares as text, and is FALSE.

### 8.1 Text

- Case-insensitive.
- Non-breaking spaces and tabs are treated as ordinary spaces. Zero-width characters are removed.
- Leading and trailing spaces are trimmed.
- Internal spaces are kept exactly as they are; repeated spaces are not collapsed.
- Boolean cells compare as the text `TRUE` or `FALSE`, so a `TRUE` cell matches the text `"true"`.

### 8.2 Numbers

**Reading a value as a number**

- Number cells are numbers.
- Text is read as a number if, after the cleaning below, it is a valid number. Both sides are then compared as numbers.
- Cells formatted as a percentage use their stored value, so a cell showing `5%` is 0.05.

**Cleaning text before conversion**, in this order:

1. Treat non-breaking spaces and tabs as spaces, remove zero-width characters, then remove all spaces.
2. Remove one currency marker that sits outside the digits: at the start or end, or next to a sign or bracket, as in `-$500` or `($500)`. A currency marker is:
   - a currency symbol: `$`, `€`, `£`, `¥` or `₹`
   - a three-letter ISO 4217 currency code, such as `USD`, `INR`, `EUR` or `GBP`, in any case
   - `Rs` or `Rs.`, in any case

   Three-letter text that is not an ISO 4217 code, such as `TBC`, is not removed.
3. Check for a decimal comma, then remove thousands-separator commas.
   - **Possible decimal comma.** The value is made up only of digits, commas, a dot, a sign, brackets and `%`, and either:
     - it has both `.` and `,` with the last `,` after the last `.` (as in `1.234,56`), or
     - its last `,` is followed by only one or two digits (as in `1,5` or `12,50`).

     Such a value is not read as a number. It is treated as non-numeric text and recorded as a `Possible decimal comma` data issue. Decimal commas are not supported (Section 10).
   - Otherwise remove all commas. Indian grouping such as `1,00,000` is covered.
4. Read accounting brackets as negative: `(500)` becomes −500.
5. Read a trailing minus as negative: `500-` becomes −500.
6. Read a trailing `%` as a percentage: `5%` becomes 0.05.
7. Read scientific notation: `1.5E+06` becomes 1,500,000.

**Special values**

- **Lone dash.** A value that is just `-`, after trimming, is the number 0. Excel writes zeros in accounting format this way when saving to CSV.
- **Placeholders.** `N/A`, `NULL` and `nil`, in any case, are blank. A bare `NA` is not a placeholder: it is ordinary text, such as a region code.
- **CR/DR markers are not supported.** Values such as `500 CR` or `500 DR` are non-numeric text.
- **Excel error values** are errors, not numbers (Section 8.4).

**Rounding and the match rule**

- Round both values to 10 decimal places, and round their difference to 10 decimal places. This stops floating-point drift from causing false mismatches, including at exactly the threshold. (For example, 1.1 − 1.0 is 0.10000000000000009 in floating point; rounded, it is 0.1.)
- **Ignore sign off (default):**

  ```
  ROUND( ABS( ReferenceValue - ComparisonValue ), 10 ) <= Threshold
  ```

- **Ignore sign on:**

  ```
  ROUND( ABS( ABS(ReferenceValue) - ABS(ComparisonValue) ), 10 ) <= Threshold
  ```

- A threshold of 0 means the values must be equal after rounding.
- On an aggregated side, Ignore sign uses the absolute value of the **aggregated result**, never of individual rows.

### 8.3 Dates

- A value is **date-like** when it is a date cell, or text in one of these formats:
  - `d/m/yyyy`, with a one- or two-digit day and month. Ambiguous text such as `03/04/2027` is always read day first (3 April 2027).
  - ISO `yyyy-mm-dd`
  - `d-mmm-yyyy` with an English month abbreviation, in any case, e.g. `15-Mar-2027`
  - Any of these followed by a time, such as `15/03/2027 14:30` or `2027-03-15T14:30:00`. The time is ignored.
- Text naming a date that doesn't exist, such as `31/02/2027`, is not date-like.
- When one side is date-like and the other holds a number (a date that lost its formatting, e.g. `46461`), the number is read as an Excel date serial. It uses the 1904 system if it comes from a 1904 workbook.
- Excel date cells are read from their serial numbers (Section 11).
- **Only the date part is compared.** Any time part is ignored, so `15/03/2027 14:30` matches `15/03/2027`.
- Dates must then match **exactly**. **Threshold and Ignore sign do not apply to dates.**

### 8.4 Mixed, blank and error values

**Excel error values** are `#N/A`, `#DIV/0!`, `#REF!`, `#VALUE!`, `#NAME?`, `#NUM!`, `#NULL!`, `#SPILL!`, `#CALC!` and `#GETTING_DATA`. A value is an error whether it is stored as an error cell or as text that exactly matches one of these codes, as in CSV files saved from Excel. Every error value in a key or compare column is recorded as a data issue.

| Comparison value | Reference value | Result |
|---|---|---|
| Excel error | The same error (e.g. `#N/A` and `#N/A`) | TRUE |
| Excel error | Anything else, including a different error (either way round) | FALSE |
| Blank | Blank | TRUE |
| Placeholder (`N/A`, `NULL`, `nil`) | Blank (either way round) | TRUE, because placeholders are blank |
| Blank | Any non-blank value, including 0 (either way round) | FALSE |
| Lone `-` | 0 (either way round) | TRUE, because a lone `-` is 0 |
| Number or numeric text | Non-numeric text (either way round) | FALSE |
| Date-like value | Text that is neither date-like nor a number (either way round) | FALSE |

### 8.5 Key status

| Status | Applies to | Meaning |
|---|---|---|
| `Found` | Key | The key exists on both sides and was compared. |
| `Only in Comparison` | Key | The key exists on the Comparison side only. Reference values and per-column Match are blank, no comparison is done, and the key is not counted as a mismatch. |
| `Only in Reference` | Key | The key exists on the Reference side only. These keys are listed in the Exceptions section, not in the results grid. |
| `Duplicate (excluded)` | Key, and every row of it on both sides | The key was excluded under Section 6.6. It is listed in the Duplicates section, not in the results grid. |
| `Duplicate (not used)` | Row | The row belongs to a duplicate key, but First or Last occurrence chose a different row. |
| `Filtered out` | Row | The row failed a row filter of its side (Section 4.2a), so it was left out before keys were built. It appears only in the Annotated Comparison sheet (Section 9.4), for Comparison rows, and never in the results grid, where every row is a key. |

The statuses are stored as these literal values. On screen and in the export, `Only in Comparison` is shown as `Only in <Comparison side label>` and `Only in Reference` as `Only in <Reference side label>` (Section 2), for example `Only in Q3 Trades`. The other four are shown as written.

### 8.6 Data issues

These conditions never stop the run. Data issues are recorded only for key columns and compare columns. Each one is recorded with the side, the source row number (or rows), the column, the original value and the issue type.

| Issue type | When it is recorded |
|---|---|
| Non-numeric value in aggregated column | Sum, Min, Max or Avg column on an aggregated side (Sections 4.8 and 7) |
| Excel error value | Sections 6.1 and 8.4 |
| Formula without cached value | Section 3 |
| Blank key | Section 6.8 |
| Partly blank key | Section 6.8 |
| Long numeric ID | Section 6.8. Recorded once per column. |
| Merged cell in compare column | Section 5. Recorded once per merged range. |
| Possible decimal comma | Section 8.2 |

## 9. Results

When a side has row filters (Section 4.2a), the results grid, Duplicates, Exceptions and Data issues sections and the drill-down contain the kept rows only. The Summary panel and the export say which filters were applied and how many rows they removed.

### 9.1 Summary panel

Shown at the top of the results screen. Above it, a **legend** names the file and sheet behind each role, in full, for example `Comparison: Q3 Trades.xlsx · Main   Reference: Ledger.xlsx · Main`. It wraps rather than being shortened.

The panel contains:

**Row counts, per side**, each headed by the side label:

- source rows, after skipping empty rows and before row filters
- removed by row filters (only when the run had a row filter; line `Removed by row filters`)
- rows or groups compared
- duplicate keys and duplicate rows

**Key counts**

- `Found`
- `Only in <Comparison side label>`
- `Only in <Reference side label>`
- keys `Duplicate (excluded)`, and rows `Duplicate (not used)`

When the run had a row filter, under each `Only in <side label>` line that is greater than 0 there is a line `of which match rows the row filters removed from <other side label>`, with the count of Section 6.4 applied to the run.

**Results**

- Mismatch count (FALSE results) for each compare column.
- Number of keys where All Match is FALSE.
- Data issue count, by issue type.
- A note that hidden and filtered rows were included, with each side's count by side label. The count line is `Hidden or filtered in Excel` when the run had a row filter. In that case the note reads `Rows hidden or filtered in Excel were included (Q3 Trades: 2, Ledger: 0 hidden or filtered). The row filters were then applied.` or, when neither sheet has any, `Neither sheet has rows hidden or filtered in Excel. The row filters were then applied.`

**Run settings**

So the result can be traced back, the panel also lists the following. They repeat the setup, so they name the sides by role (Comparison, Reference); the Key Pairs and Compare Pairs column headings show each side's label next to the role word (Section 2, F27):

- files and sheets
- Key Pairs
- Compare Pairs with their functions
- one line per row filter, by side, naming the side by role with its label after it (F27), for example `Row filter 1: Comparison (Q3 Trades)` = `AC Desk Equal to FX-LDN`, `Row filter 2: Comparison (Q3 Trades)` = `Status Not equal to Cancelled; Void` and `Row filter 1: Reference (Ledger)` = `Counterparty Is not null or empty`. Values are shown as stored, so values separated by semicolons read as typed (`Counterparty Equal to Barclays; Deutsche Bank`, F31d)
- aggregation per side
- duplicate handling per side
- Threshold
- Ignore sign
- the date and time of the run

Without row filters, the Summary is exactly as it was before F31.

### 9.2 Results grid

There is one row per Comparison key whose status is `Found` or `Only in Comparison`.

**Columns, left to right**

1. **Key**: the displayed key (Section 6.2).
2. **Key Status**: `Found` or `Only in <Comparison side label>`.
3. **Duplicate Note**: blank unless First or Last occurrence chose the row used on a side, for example `Q3 Trades: first of 3 rows used` (`<side label>: first of 3 rows used`). If both sides chose a row, both notes are shown, separated by `; `.
4. **All Match**
   - `TRUE`: every compare column matches.
   - `FALSE`: at least one compare column does not match.
   - `Only in <Comparison side label>`: the key exists on the Comparison side only.
5. For each Compare Pair, in table order, three columns:
   - `<Column>_<Reference side label>`: the Reference value. Blank when the status is `Only in Comparison`.
   - `<Column>_<Comparison side label>`: the Comparison value.
   - `<Column>_Match`: TRUE or FALSE. Blank when the status is `Only in Comparison`.

`<Column>` is the **Comparison header** of the Compare Pair. For example, with labels `Q3 Trades` and `Ledger`: `Notional_Ledger`, `Notional_Q3 Trades`, `Notional_Match`. On screen a shortened label (Section 2) is shown with the full header on hover.

**Values shown**

- Original values, displayed as they appear in the source file where the file provides the displayed text (for example `1,250.00` or `15/03/2027`).
- On an aggregated side, the aggregated result.

**Formatting**

- FALSE cells, including in All Match, are highlighted light red (`#FFC7CE`).
- Cells showing that a key is only on the Comparison side (`Only in <Comparison side label>`, in Key Status and All Match) are highlighted light amber (`#FFEB9C`). Highlights follow the status, never the text of the cell.

**Filters**

- All Match = FALSE
- `Only in <Comparison side label>`
- Mismatches in a specific compare column
- Free-text search on the Key

**Drill-down**

- When either side is aggregated, clicking a row opens a panel showing the **source rows that make up each value**, per side, with source row numbers.
- A non-aggregated side shows its single source row.
- Each side is headed by its side label.

### 9.3 Duplicates, Exceptions and Data issues sections

**Duplicates section**

- Lists every duplicate key with:
  - the side or sides on which it repeats, by side label (for example `Q3 Trades and Ledger`)
  - the row count on each side, in columns headed `<side label> rows`
  - the handling applied: `Excluded`, `First row used` or `Last row used`
- Each key links to the Duplicate Review screen (Section 6.7).
- An info box above the table says what it lists (F29).

**Exceptions section**

- Lists keys with the status `Only in Reference`, with the Reference source row (or, on an aggregated side, the group's source rows) and the Reference compare values.
- It is headed `Keys found only in <Reference side label>`.
- An info box above the table holds the heading, the sentence "These keys are in `<Reference file · sheet>` but not in `<Comparison file · sheet>`. The Results grid does not show them, because there is no row to compare them with." and a guide to the columns: Source Row, "The row number of the key in `<Reference side label>`." (on an aggregated side, "The rows in `<label>` that have this key."), and Other columns, "The values in `<label>` for the compared columns." (aggregated: "The aggregated values in `<label>` for the compared columns."). The text is worded close to ASD-STE100 (F29).
- With no such keys, the table reads `No keys are only in <Reference side label>.`

**Data issues section**

- Lists every data issue (Section 8.6), filterable by issue type and side. The Side column and the side filter show side labels.

### 9.4 Excel export

The **Export to Excel** button writes an `.xlsx` workbook to the chosen folder, named:

```
<ComparisonFileName>_vs_<ReferenceFileName>_YYYYMMDD_HHMM.xlsx
```

- If a file with that name already exists, add `_2`, `_3` and so on before `.xlsx`.
- In read-only folder mode, or if write access to the folder is denied, the workbook is saved as a browser download instead, with the same name.

**Workbook sheets**

| Sheet | Contents |
|---|---|
| **Summary** | The legend first (Section `Files`, one row per role, with the full `<file> · <sheet>`), then the contents of the Summary panel, including the run settings and, when the run had a row filter, the row filter lines of Section 9.1 in the same Section / Item / Value layout. In the run settings each side is named by its role with its full side label after it, for example `Key Pair 1` = `Comparison (Q3 Trades): Trade ID; Reference (Ledger): TradeRef` and `Aggregation: Comparison (Q3 Trades)` (F27). |
| **Results** | The results grid, with the same columns and highlighting. |
| **Annotated Comparison** | Produced only when the Comparison side is **not** aggregated. A copy of the Comparison sheet (after unmerging) with extra columns, described below. |
| **Duplicates** | Every row of every duplicate key, from both sides. Columns: Side (the side label), Source Row, Key, Key Status, Handling Applied and Differing Columns, then the row's columns laid out as in Section 6.7. |
| **Exceptions** | Keys with the status `Only in Reference`: Key, Source Row (or rows), then the Reference compare values. |
| **Data Issues** | Every data issue, with Side (the side label), Source Row, Column, Original Value and Issue Type. |

Sheet names do not change with the side labels. Every side label in the workbook is written in full.

**Annotated Comparison columns**

- **Key**, **Key Status** and **Duplicate Note** are added at the front.
- Every source row is included, in source row order. Rows skipped as empty keep blank added columns.
- Key Status is set per row: `Found`, `Only in <Comparison side label>`, `Duplicate (excluded)`, `Duplicate (not used)` or `Filtered out`.
- A **filtered-out row** (Section 4.2a) has its displayed key (Section 6.2) in **Key**, built from its own original values, and `Filtered out` in **Key Status**. Its Duplicate Note, `<Column>_<Reference side label>` and `<Column>_Match` cells are blank, its own cells are written as for any row (after unmerging), and it has no highlight.
- After each compared column, `<Column>_<Reference side label>` and `<Column>_Match` are inserted. If a header with that name already exists in the sheet, add ` (2)` to the inserted header.
- FALSE cells are highlighted light red.

**Cell values and formatting**

- Values are written as original values with their original types:
  - numbers as numbers, keeping the source number format where the file provides it
  - dates as real dates, formatted `dd/mm/yyyy`
  - text as text, and booleans as booleans
  - Excel error values as the text of the error code
- Aggregated results are written as numbers.
- Match and All Match values are written as booleans, except `Only in <Comparison side label>`, which is text.
- On every sheet, the header row is bold, frozen and has a filter.
- Highlight colours are the same as in the app: light red `#FFC7CE` for FALSE and light amber `#FFEB9C` for `Only in <Comparison side label>`.

## 10. Out of scope

- Sending file contents to any server: no backend, upload, cloud storage or server-side processing. The app's own static files may be served from any web host or `localhost`.
- Modifying source files.
- Automatic collapsing of exact duplicate rows.
- Automatic pairing of rows within a duplicate group.
- Sum, Min, Max or Avg on text or date columns.
- Numbers with a decimal comma (they are flagged as a data issue, Section 8.2).
- CR/DR markers on numbers.
- Two-digit years and month-first text dates.
- Subfolder scanning.
- Safari on Windows, which Apple no longer makes. Windows users use Chrome or Edge.
- Saving files into the chosen folder in Safari. Read-only folder mode uses downloads instead.
- Browsers other than Chrome, Edge and Safari. They may work in one of the folder modes but are not tested.

## 11. Technical requirements

Everything in this section is binding unless marked as a suggestion.

**Reading files**

- Use SheetJS to read `.xlsx`, `.xlsm`, `.xls` and `.csv`.
  - Install the current release from cdn.sheetjs.com (0.20.x or later) by its tarball URL.
  - **Never install the `xlsx` package from the npm registry.** It is frozen at 0.18.5 and has known security vulnerabilities.
- Read CSV files as raw text. Turn off all type conversion in the reader (for SheetJS, raw values and string output), so no value becomes a number or a date before Sections 6 and 8 apply.
- Decode CSV files by trying strict UTF-8 first (removing a BOM if present), then falling back to Windows-1252.
- Read merged ranges, hidden rows, number formats, displayed cell text and the 1904 flag from each workbook.

**Dates**

- Work from Excel serial numbers and the workbook's 1904 flag.
- Never convert dates through local-time JavaScript `Date` objects. They shift dates by a day in timezones outside UTC, including IST. Represent a date as a calendar date (year, month, day) or a day number.
- Never parse text with `Date.parse` or `new Date(string)`. Safari and Chrome read the same text differently. Text dates are read only by the rules in Section 8.3.
- Run every engine test under both `TZ=Asia/Kolkata` and `TZ=UTC`.

**Browser compatibility**

- One build runs in every supported browser. Choose features by detection, never by browser name.
- Keep locale-dependent APIs (such as `toLocaleString` or `Intl` number formatting) out of the engine; their output differs between browsers and operating systems. Use them only for on-screen formatting.
- Saving a file as a download must work in Safari as well as in Chrome and Edge.

**Writing the export**

- Use ExcelJS to write the export workbook. The free SheetJS edition cannot write cell fills, which the export needs.

**Architecture**

- **Comparison engine.** A pure TypeScript module that takes file bytes and the setup, and returns the prepared data, the results model and the data issues. It contains no DOM code and no File System Access API code, and its tests run in Node.
- **Folder access layer.** One small interface for listing, reading and writing files in the chosen folder and checking write permission, with two implementations: live folder mode (`showDirectoryPicker`) and read-only folder mode (`webkitdirectory` input, with writes saved as downloads). Apart from the folder panel's labels and note, nothing outside this layer knows which mode is in use.
- **UI.** Calls the engine and holds no comparison logic.
- If any step blocks the page for more than about 100 ms at 1,000 rows per side, run the engine in a Web Worker.

**Network**

- At run time the app makes no network requests other than loading its own files. Bundle all libraries and fonts; no analytics.

**Suggested tooling (non-binding)**

- TypeScript and Vite; Vitest for unit and scenario tests; Playwright for end-to-end tests, run in Chromium (live folder mode) and WebKit (read-only folder mode). Playwright's WebKit is close to Safari but not identical, so it doesn't replace the manual Safari check in Phase 5.
- The native folder picker can't be driven by automated tests. For live folder mode, one approach: a Playwright init script replaces `showDirectoryPicker` with a function that returns an Origin Private File System folder preloaded with the test files. The real File System Access code paths still run. Denied write access can be simulated by wrapping that folder handle.
- For read-only folder mode, Playwright can set the files of the `webkitdirectory` input directly.

**README**

- How to install, run the app locally (dev server, and a static server on `localhost` for the built app), run the unit and end-to-end tests, and regenerate the test data.
- Which browsers are supported, and what changes in read-only folder mode (Safari).

## 12. Build phases

**Rules for every phase**

- Build one phase at a time. A phase is complete only when:
  - every test for that phase passes
  - every test from earlier phases still passes
  - every item in its acceptance checklist is met
- At the end of each phase, write `docs/phase-<n>-report.md` with:
  - what was built
  - the tests added, and their results
  - any deviation from this spec, and why
  - open questions

  Then stop. The next phase starts only after the product owner has reviewed the report.
- The expected results written in Phase 0 are the source of truth. Never change an expected result to make a test pass. If one looks wrong, raise it in the phase report.
- When this spec is unclear or seems to conflict with itself, ask rather than guess.

### Phase 0: Project setup, test data and expected results

**Scope.** Project skeleton and tooling, the test-data generator, the scenario files and the expected results. No app code.

**Deliverables**

- A script that generates the `test-data/` folder, plus the generated files, committed. The folder holds every file the scenarios in Section 13 need, including:
  - a main Comparison workbook and Reference workbook (`.xlsx`) covering most scenarios
  - the same data as `.xls` and as `.csv`
  - semicolon-delimited, Windows-1252 and UTF-8-with-BOM CSV files
  - a workbook using the 1904 date system
  - a password-protected workbook (SheetJS and ExcelJS can't write one; use a tool such as Python's `msoffcrypto-tool`)
  - a corrupt file, a `~$` lock file, a `.DS_Store` file, a `._` file and a subfolder containing a spreadsheet
  - CSV files with CRLF, LF and CR-only line endings
  - a sheet with an empty row 1, and a sheet with merged cells in row 1
- `test-data/SCENARIOS.md`: one entry per scenario ID in Section 13, giving the files, sheets, setup and expected outcome in words.
- `test-data/expected/`: machine-readable expected results for each scenario: key statuses, displayed keys, values and Match per compare column, Duplicate Notes, duplicate handling, data issues and summary counts. Work these out by reasoning from this spec, not by running app code.

**Tests**

- The generator runs cleanly and produces the same content every time it runs.
- A check confirms that every scenario ID in Section 13 has files, a setup and expected results.

**Acceptance**

- [ ] Every scenario in Section 13 is covered by files, a setup and expected results.
- [ ] The test data can be regenerated from the script.
- [ ] **The product owner has reviewed and approved the scenarios and expected results.** Phase 1 does not start before this.

### Phase 1: Reading and preparing data (engine)

**Scope.** Section 3 (reading files), the header row checks and header matching rule (Section 4.2), Section 5, Sections 6.1–6.3 and 6.8, and the data issues they record. The folder access layer interface, without UI.

**Tests**

- Unit tests for every reading and normalisation rule: each CSV dialect and encoding, merged-cell filling, each key normalisation step, padding, `|` escaping and the displayed key.
- Scenario tests that run the test-data files through the engine and compare prepared rows, composite keys, displayed keys, duplicate keys and data issues with the expected results.

**Acceptance**

- [ ] Scenarios IN-01 to IN-20, IN-22 to IN-25, KY-01 to KY-13 and DU-01 to DU-03 pass at engine level.
- [ ] Every test passes under `TZ=Asia/Kolkata` and under `TZ=UTC`.
- [ ] The engine runs in Node with no browser APIs.
- [ ] Preparing 1,000 rows per side takes under 1 second in Node.

### Phase 2: Validation, duplicate handling, aggregation and comparison (engine)

**Scope.** The run steps in Section 4.7 (engine side), validation (Section 4.8), duplicate counts (Section 6.5), duplicate handling (Section 6.6), aggregation (Section 7), comparison (Section 8), and the results model behind Section 9: summary counts, grid rows, Duplicate Notes, duplicates, exceptions and data issues.

**Tests**

- Unit tests for each comparison rule, each step of the order of rules in Section 8, each aggregation function and each duplicate handling option.
- A validation test for every failure in Section 4.8, checking that the message names the table or sheet, the row and the problem.
- Scenario tests that compare the full results model with the expected results.

**Acceptance**

- [ ] Scenarios IN-21, DU-04 to DU-08, AG-01 to AG-15, and every NU, TX, DT, BL and ST scenario pass.
- [ ] Every validation failure in Section 4.8 has a test.
- [ ] A full run at 1,000 rows per side takes under 2 seconds in Node.
- [ ] Every Phase 1 test still passes.

### Phase 3: Setup screen

**Scope.** The browser check and both folder modes (Section 3), Sections 4.1–4.9 in the UI, the live key check (Section 6.4), the duplicate pop-up (Section 6.5) and the Duplicate Review screen (Section 6.7). Run calls the engine; a simple placeholder results view is enough until Phase 4.

**Tests**

- End-to-end tests covering the setup flow against the test-data folder, in Chromium (live folder mode) and WebKit (read-only folder mode).
- Unit tests for UI state logic: auto-fill, Swap, and saving and loading setups.

**Acceptance**

- [ ] Scenarios UI-01 to UI-25, DU-09 to DU-12, IN-08 to IN-10, IN-19 to IN-21 and IN-25 pass in the UI, in both Chromium and WebKit unless a scenario names one folder mode.
- [ ] Every earlier test still passes.

### Phase 4: Results screens

**Scope.** Sections 9.1–9.3, including drill-down and the link from the Duplicates section to the Duplicate Review screen.

**Tests**

- End-to-end tests, in Chromium and WebKit, that check the rendered summary, grid, filters, drill-down and sections against the expected results.

**Acceptance**

- [ ] Scenarios RS-01 to RS-08, AG-16 and IN-13 pass.
- [ ] Every earlier test still passes.

### Phase 5: Excel export and handover

**Scope.** Section 9.4, the README and a manual test checklist.

**Tests**

- Node tests that open each exported workbook with ExcelJS and check sheet names, columns, values, cell types and fills.
- End-to-end tests for exporting to the folder (Chromium) and as a download (WebKit, and Chromium with write access denied).
- A full regression run of every test from every phase.

**Acceptance**

- [ ] Scenarios EX-01 to EX-11 and IN-23 pass.
- [ ] The README is complete (Section 11).
- [ ] A manual checklist is written for what automation can't cover. The product owner runs it on **Chrome on Windows, Chrome on macOS and Safari on macOS**, with a quick check in Edge:
  - the real folder chooser and permission prompts
  - in Chrome: exporting and saving setups to the folder, and the download fallback when write access is denied
  - in Safari: choosing the folder, choosing it again after editing a file, and exports and setups arriving in Downloads
  - a setup saved on Windows loading on macOS, and the other way round
- [ ] Every test from every phase passes.

## 13. Test scenarios

Each scenario has an ID that the acceptance criteria in Section 12 refer to. Phase 0 turns each scenario into files, a setup and expected results. Unless a scenario says otherwise, Threshold is 0, Ignore sign is off, no side is aggregated and duplicate handling is Exclude.

### Inputs and reading (IN)

| ID | Scenario | Expected |
|---|---|---|
| IN-01 | `.xlsx` workbook with several sheets | Every sheet is listed and readable. |
| IN-02 | `.xls` copy of the main data | Same statuses and Match results as the `.xlsx` copy. |
| IN-03 | `.csv` copy of the main data | One sheet, named after the file. Same statuses and Match results as the `.xlsx` copy. |
| IN-04 | Semicolon-delimited CSV | Delimiter detected; columns split correctly. |
| IN-05 | Windows-1252 CSV with accented text (e.g. `Société`) | Text decoded correctly. |
| IN-06 | UTF-8 CSV with a BOM | The BOM is not part of the first header. |
| IN-07 | CSV containing `00123` and `03/04/2027` | Read as raw text: `00123` keeps its zeros; `03/04/2027` is 3 April 2027. |
| IN-08 | Password-protected workbook | Listed as "Can't read this file"; cannot be selected. |
| IN-09 | Corrupt workbook | As IN-08. |
| IN-10 | `~$` lock file in the folder | Not listed. |
| IN-11 | Formula cells with cached values | Cached values used. |
| IN-12 | Formula cell without a cached value, in a compare column | Treated as blank; `Formula without cached value` data issue. |
| IN-13 | Hidden rows and filtered rows | Included in the comparison; the Summary note is shown. |
| IN-14 | Empty rows, including one between data rows | Skipped; not counted in row counts. |
| IN-15 | Workbook using the 1904 date system | Dates equal the same dates in a 1900-system workbook. |
| IN-16 | Vertical merged range in a compare column | Every cell filled; one `Merged cell in compare column` data issue. |
| IN-17 | Merged range in a key column | Filled before keys are built; keys correct; no data issue. |
| IN-18 | Merged range in a column used in no pair | Filled; no data issue. |
| IN-19 | Sheet with an empty row 1 | Header row message; run blocked. |
| IN-20 | Sheet with merged cells in row 1 | Header row message; run blocked. |
| IN-21 | Header that appears twice in row 1, selected in a pair | Validation failure naming the sheet and header. |
| IN-22 | Engine tests run under `TZ=Asia/Kolkata` and `TZ=UTC` | Identical results; no date shifted. |
| IN-23 | Source files hashed before and after a full run (and, from Phase 5, an export) | Hashes unchanged. |
| IN-24 | CSV files with CRLF, LF and CR-only line endings | All read with the same rows. |
| IN-25 | A `.DS_Store` file, a `._Comparison.xlsx` file and a subfolder with a spreadsheet in the folder | None of them listed. |

### Keys (KY)

| ID | Scenario | Expected |
|---|---|---|
| KY-01 | Numeric key where the longest value is on one side only (`24` against `00024`) | Padded to the same key; `Found`. |
| KY-02 | Alphanumeric key: `A7` and `0A7` on the Comparison side, `000A7` on the Reference side | All pad to `000A7`; the key is a duplicate on the Comparison side. |
| KY-03 | Composite key from three columns | Parts joined in Key Pairs order. |
| KY-04 | Date column in the key: a date cell against `15/03/2027`, `15/3/2027`, `2027-03-15` and `15-Mar-2027` text | All give the same key. |
| KY-05 | Case and trailing-space differences in key values | Same key. |
| KY-06 | Whole-number keys stored as numbers against the same keys stored as text | Same key. |
| KY-07 | `\|` inside key values: `A\|B` + `C` against `A` + `B\|C` | Different keys; displayed keys show the `\|` as typed. |
| KY-08 | One fully blank key on each side | Matched; displayed as `(blank)`; `Found`; a `Blank key` data issue for each row. |
| KY-09 | Three fully blank keys on one side | A duplicate key, handled under that side's duplicate handling. |
| KY-10 | Partly blank key (`T123\|`) on both sides | Matched; a `Partly blank key` data issue for each row. |
| KY-11 | A 16-digit numeric ID and a number in scientific notation in key columns | Live key check warning; one `Long numeric ID` data issue per column. |
| KY-12 | Non-breaking spaces and zero-width characters in key values | Same key as the clean value. |
| KY-13 | Displayed key | Shows original values (`24`, not `00024`) everywhere. |

### Duplicates (DU)

| ID | Scenario | Expected |
|---|---|---|
| DU-01 | Exact duplicate rows | Reported as a duplicate key; not collapsed. |
| DU-02 | Same key, different values, on the Comparison side | Duplicate key. |
| DU-03 | Same key, different values, on the Reference side | Duplicate key. |
| DU-04 | Exclude | Key not in the results grid; listed in Duplicates; every row `Duplicate (excluded)`; not counted as `Only in Comparison` or `Only in Reference`. |
| DU-05 | Key repeats on the Reference side (Exclude) and appears once on the Comparison side | Excluded entirely; the Comparison row is `Duplicate (excluded)`. |
| DU-06 | First occurrence | First row compared; Duplicate Note `<Side>: first of N rows used`; other rows `Duplicate (not used)`. |
| DU-07 | Last occurrence | Last row compared; Duplicate Note and statuses as in DU-06. |
| DU-08 | Key repeats on both sides: Comparison First occurrence, Reference Exclude | Excluded entirely. |
| DU-09 | **[Aggregate this side]** in the live key check | Side switches to *Aggregate by key*; functions default to Sum; the duplicate line becomes a group count. |
| DU-10 | Run with duplicates present | Pop-up with duplicate key counts per side. Cancel returns without running; Proceed runs. |
| DU-11 | Run with no duplicates | No pop-up. |
| DU-12 | Duplicate Review screen | Rows stacked and columns laid out as in Section 6.7; same columns collapsed; differing columns highlighted; original values shown. |

### Aggregation (AG)

| ID | Scenario | Expected |
|---|---|---|
| AG-01 | Sum | Signed sum of numeric values. |
| AG-02 | Count on a numeric column and on a text column (e.g. a Leg ID column) | Non-blank values counted, of any type; the text column is not blocked. |
| AG-03 | Min | Smallest numeric value. |
| AG-04 | Max | Largest numeric value. |
| AG-05 | Avg | Mean of numeric values. |
| AG-06 | Only the Comparison side aggregated | Aggregated value compared with the single Reference row; Reference duplicate handling still applies. |
| AG-07 | Both sides aggregated | Aggregated value compared with aggregated value. |
| AG-08 | Group with +300 and −500 (Sum), against a Reference value of 200 | Sum is −200. Ignore sign off: FALSE. Ignore sign on: TRUE (aggregation first, absolute value after). |
| AG-09 | Group where every value is blank | Sum, Min, Max and Avg blank; Count 0. |
| AG-10 | Numbers stored as text in a Sum column | Summed as numbers. |
| AG-11 | A stray `TBC` in a Sum column | Treated as blank; `Non-numeric value in aggregated column` data issue. |
| AG-12 | All-text column set to Sum | Run blocked with a message naming the column and function. |
| AG-13 | `#N/A` in one row of a Sum group | Group result is `#N/A`, compared under Section 8.4; `Excel error value` data issue. |
| AG-14 | Floating-point sum (0.1 + 0.2) against 0.3, Threshold 0 | TRUE. |
| AG-15 | Vertical merged range in a Sum column | Filled value counted once per row; `Merged cell in compare column` data issue. |
| AG-16 | Drill-down from an aggregated row | Source rows per side, with source row numbers. |

### Numbers (NU)

| ID | Scenario | Expected |
|---|---|---|
| NU-01 | Numbers stored as text against number cells | TRUE. |
| NU-02 | `1,250.00` and Indian grouping `1,00,000` | Read as 1250 and 100000. |
| NU-03 | `$1,000`, `USD 1,000`, `INR 500`, `Rs. 500`, `₹500` and `($500)` | All read as numbers (`($500)` as −500). |
| NU-04 | `TBC` | Non-numeric text. |
| NU-05 | `(500)` and `500-` | Both −500. |
| NU-06 | `5%` text against 0.05; a percent-formatted cell showing 5% against 0.05 | TRUE, TRUE. |
| NU-07 | `1.5E+06` against 1500000 | TRUE. |
| NU-08 | Non-breaking space inside `1 000` | Read as 1000. |
| NU-09 | Threshold 0.1: 1.05 against 1.0, 1.1 against 1.0, 1.2 against 1.0 | TRUE (inside), TRUE (exactly at), FALSE (outside). |
| NU-10 | Threshold 0: 100 against 100, and 100 against 100.01 | TRUE, FALSE. |
| NU-11 | −500 against +500 | Ignore sign off: FALSE. Ignore sign on: TRUE. |
| NU-12 | `500 CR` against 500 | FALSE. |
| NU-13 | `1,5` and `1.234,56` | Non-numeric text; `Possible decimal comma` data issue for each. |
| NU-14 | Lone `-` against 0, and lone `-` against blank | TRUE, FALSE. |

### Text (TX)

| ID | Scenario | Expected |
|---|---|---|
| TX-01 | Case difference | TRUE. |
| TX-02 | Leading and trailing space difference | TRUE. |
| TX-03 | Internal space difference (`New  York` against `New York`) | FALSE. |
| TX-04 | Non-breaking space against a space; a zero-width character | TRUE. |
| TX-05 | Boolean TRUE cell against the text `true` | TRUE. |
| TX-06 | `NA` against blank | FALSE (`NA` is text, not a placeholder). |

### Dates (DT)

| ID | Scenario | Expected |
|---|---|---|
| DT-01 | `15/03/2027` text against a date cell | TRUE. |
| DT-02 | `03/04/2027` text against a date cell for 3 April 2027 | TRUE. |
| DT-03 | `3/4/2027` text against a date cell for 3 April 2027 | TRUE. |
| DT-04 | ISO `2027-03-15` and `15-Mar-2027` text against a date cell | TRUE. |
| DT-05 | A date with a time against the same date without one | TRUE. |
| DT-06 | Dates one day apart, with Threshold 5 | FALSE. |
| DT-07 | A date cell for 15/03/2027 against the number 46461 | TRUE. |
| DT-08 | A date from a 1904 workbook against the same date from a 1900 workbook | TRUE. |
| DT-09 | A date against non-date text (`TBC`) | FALSE. |
| DT-10 | `31/02/2027` text against `31/02/2027` text | TRUE, compared as text (not a valid date). |

### Blank, mixed and error values (BL)

| ID | Scenario | Expected |
|---|---|---|
| BL-01 | Blank against blank | TRUE. |
| BL-02 | Blank against 0 | FALSE. |
| BL-03 | A number against non-numeric text | FALSE. |
| BL-04 | `N/A`, `NULL` and `nil` against blank | TRUE. |
| BL-05 | `#N/A` against `#N/A` | TRUE; an `Excel error value` data issue for each. |
| BL-06 | `#N/A` against `#REF!`, and `#N/A` against 5 | FALSE, FALSE. |
| BL-07 | The text `#N/A` from a CSV against an `#N/A` error cell | TRUE. |

### Key status (ST)

| ID | Scenario | Expected |
|---|---|---|
| ST-01 | Keys only on the Comparison side | `Only in Comparison`; Reference values and Match blank; All Match shows `Only in <Comparison side label>`; not counted as mismatches. |
| ST-02 | Keys only on the Reference side | `Only in Reference`; listed in Exceptions only. |

### Setup screen (UI)

| ID | Scenario | Expected |
|---|---|---|
| UI-01 | Browser with neither `showDirectoryPicker` nor folder input | Unsupported-browser message naming Pramaan. |
| UI-02 | Choose folder; add a file; Rescan | Files and sheets listed; the new file appears after Rescan. |
| UI-03 | Sheet dropdowns | Show only the selected file's sheets. |
| UI-04 | CSV selected | First 5 rows previewed. |
| UI-05 | Matching headers (`Notional ` and `notional`) | Reference header auto-filled. |
| UI-06 | Headers with different names | Paired by hand. |
| UI-07 | Add, remove and reorder pairs | Key part order follows the Key Pairs order. |
| UI-08 | Every validation failure in Section 4.8 | All shown together, each naming the table or sheet, the row and the problem. |
| UI-09 | Same file and sheet on both sides | Warning shown; run allowed. |
| UI-10 | Swap | Files, sheets, pair headers, aggregation and duplicate handling all exchanged; shared settings unchanged. |
| UI-11 | Live key check | Shows each status line in Section 6.4 and refreshes on every change listed there. |
| UI-12 | Aggregation function column | Enabled only when a side is aggregated; defaults to Sum. |
| UI-13 | Duplicate handling on an aggregated side | Disabled. |
| UI-14 | Save setup, then Load setup | Every choice restored. |
| UI-15 | Load setup after a header has been renamed | Everything else restored; message lists the missing header. |
| UI-16 | Save setup with write access denied | Offered as a download. |
| UI-17 | File edited after the folder scan, then Run | New values used. |
| UI-18 | Header renamed or sheet deleted after setup, then Run | Validation message; no run. |
| UI-19 | Live key check at 1,000 or more rows per side | Updates within 300 ms of a change. |
| UI-20 | Folder mode detection | Live folder mode in Chromium; read-only folder mode in WebKit; chosen by feature detection. |
| UI-21 | Read-only folder mode: choose a folder that has a subfolder | Top-level files listed; subfolder files ignored; read-only note shown. |
| UI-22 | Read-only folder mode: **Choose folder again** after adding a file | New file listed; setup kept wherever its files, sheets and headers still exist. |
| UI-23 | Read-only folder mode: reading a file fails at Run (simulated) | "A file has changed since you chose the folder. Choose the folder again."; no run. |
| UI-24 | Read-only folder mode: Save setup, then choose the folder again with the saved file in it, then Load setup | Setup saved as a download; listed and fully restored after the folder is chosen again. |
| UI-25 | Setup file whose file names use a different Unicode normalisation (e.g. `Société` written decomposed, as macOS can) | Files matched and restored. |

### Results screens (RS)

| ID | Scenario | Expected |
|---|---|---|
| RS-01 | Summary panel | Every count, the hidden-rows note and every run setting in Section 9.1. |
| RS-02 | Results grid | Columns and order as in Section 9.2; original values shown. |
| RS-03 | Highlighting | FALSE light red; `Only in <Comparison side label>` light amber. |
| RS-04 | Filters | All Match = FALSE; `Only in <Comparison side label>`; mismatches in one compare column; Key search. |
| RS-05 | Duplicate Note | Shows the row used for First and Last occurrence keys. |
| RS-06 | Duplicates, Exceptions and Data issues sections | Contents as in Section 9.3; Data issues filterable by type and side. |
| RS-07 | Duplicate Review opened from the Duplicates section | Opens on the selected key. |
| RS-08 | Grid against expected results | Every value matches the expected results for every scenario that produces a grid. |

### Side labels (LB)

| ID | Scenario | Expected |
|---|---|---|
| LB-01 | Files with different names | Each side labelled with its file name without the extension (`Large Comparison`, `Large Reference`). |
| LB-02 | Files named after the roles (`Comparison.xlsx` against `Comparison.csv`) | Labels keep the extension (`Comparison.xlsx`, `Comparison.csv`). |
| LB-03 | One workbook, two sheets | Labels are `name · sheet` (`Comparison · Main`, `Comparison · IN-13`). |
| LB-04 | Same file and sheet on both sides | The role is added in brackets (`Comparison · Main (Comparison)`, `Comparison · Main (Reference)`). |
| LB-05 | File and sheet names written decomposed (as macOS can) | Labels are shown NFC (`Société · Opérations`, `Société · Référence`). |
| LB-06 | Swap | Labels, the legend and the headers follow the files: `Only in Reference.xlsx` names the file now on the Comparison side. |

### Export (EX)

| ID | Scenario | Expected |
|---|---|---|
| EX-01 | Export to the folder | File named `<ComparisonFileName>_vs_<ReferenceFileName>_YYYYMMDD_HHMM.xlsx`, written to the folder. |
| EX-02 | Second export within the same minute | Saved with `_2` added to the name. |
| EX-03 | Write access denied | Workbook offered as a download. |
| EX-04 | Sheets | All six sheets present; Annotated Comparison only when the Comparison side is not aggregated. |
| EX-05 | Values and types | Original values with original types; Match columns as booleans; aggregated results as numbers. |
| EX-06 | Formatting | Fills as in Section 9.4 on Results and Annotated Comparison; header rows bold, frozen and filtered. |
| EX-07 | Results sheet against the screen | Identical to the on-screen grid for every scenario. |
| EX-08 | Annotated Comparison | Key, Key Status and Duplicate Note at the front; `<Column>_<Reference side label>` and `<Column>_Match` after each compared column; a clash with an existing header gets ` (2)`. |
| EX-09 | Duplicates sheet | Every row of every duplicate key, laid out as in Section 6.7. |
| EX-10 | Network | No network requests other than the app's own files during a full run and export. |
| EX-11 | Export in read-only folder mode (WebKit) | Workbook saved as a download, with the same name and contents as in live folder mode. |

### Row filters (RF)

> **Added 2026-10-16 (owner ruling F31).** Every RF scenario uses Key Pair `Trade ID` and Compare Pair `Notional`, and has its own sheet in `Comparison.xlsx` and `Reference.xlsx` (RF-14 uses the RF-09 sheets, RF-16 the RF-04 Setup).

| ID | Scenario | Expected |
|---|---|---|
| RF-01 | `Equal to` on a column that is neither key nor compare, both sides, neither aggregated: only kept rows compared | Desk Equal to `FX-LDN` on both sides: `T0101` and `T0103` `Found`, TRUE; rows 3 and 5 filtered out on each side; `T0102`'s mismatch is never compared. |
| RF-02 | Comparison aggregated, filter on an unrelated column changes the Sum (the pivot case) | Type Equal to `Spot`: group `T0201` (rows 2 and 4) sums to 125, TRUE; `T0202` `Only in Reference`, 1 Reference key stranded. |
| RF-03 | Two filters on one side (`AC Desk` Equal to, `AC Type` Equal to): AND | Only rows passing both filters are kept: 2 keys `Found`, TRUE; rows 3 and 4 filtered out. |
| RF-04 | Filter on one side only: keys whose other-side rows are filtered out become `Only in Reference`; stranded count | `T0401`, `T0403` `Found`; `T0402`, `T0404` exceptions; 1 Reference key stranded; the key check counts 2 and 4 rows and shows the stranded-keys line. |
| RF-05 | A key that repeats only because of a filtered-out row is not a duplicate; no pop-up | Status Not equal to `Cancelled`: no duplicate keys, no pop-up; 2 keys `Found`, TRUE. |
| RF-06 | Equality under §8: `1,000` vs a number cell, text date vs date cell, case, `5%` | Equal to `1,000; 15/03/2027; fx-ldn; 5%` keeps `T0601` to `T0604`; 4 keys `Found`, TRUE; no exceptions. |
| RF-07 | `Not equal to`, with one value or several, keeps blank cells | Empty, spaces-only and `N/A` cells are kept: `T0701`, `T0703` `Found`; `T0704`, `T0705` `Only in Comparison`; no stranded keys. |
| RF-08 | `Contains` / `Does not contain`: case-insensitive; literal `%`; a number cell matched on its displayed text | Contains `ldn` keeps `FX-LDN` and `fx-ldn-2`; Contains `1,250,000` keeps cells shown `1,250,000.00`; Does not contain `LDN` keeps the other rows, the empty cell included; Contains `5%` keeps `5% Desk`. |
| RF-09 | `Equal to` and `Not equal to` with several values, one of them in no row | `T0901`, `T0904` `Found`; `T0902` an exception (stranded); each side's effect line names the value in no row (`EQ-TKY`, `CR-HKG`). |
| RF-10 | `Is null` vs `Is null or empty`, and their NOT forms: empty, spaces only, `N/A`, `nil`, lone `-`, `#N/A` | Kept: `T1001` / `T1002`–`T1007` / `T1001`–`T1004` / `T1005`–`T1007`; the other keys are stranded exceptions; no data issue for the `#N/A`. |
| RF-11 | Merged cell in a filter column: every covered row is filtered as the filled value | Rows 2 to 4 (merged `FX-LDN`) kept, row 5 filtered out; 3 keys `Found`, TRUE; no data issue. |
| RF-12 | Filters keep no row of one side: run goes ahead; every other-side key is `Only in …` | Grid empty; both Reference keys are exceptions, both stranded; Comparison compares 0 rows. |
| RF-13 | Validation: no column, column not in row 1, column twice in row 1, value missing, only semicolons (blocked) | Blocked with the five Row filters messages of Section 4.8, each naming the side and the filter number. |
| RF-14 | Setup file: v1 loads with no filters; v2 save and load round-trip; Swap exchanges the lists; a missing column on load | Saving a loaded v2 Setup gives the same file; Swap moves each side's filters with its file; Swap twice gives the Setup back. |
| RF-15 | Data issues are not recorded for filtered-out rows (an `#N/A` in a compare column of a removed row) | `T1501` `Found`, TRUE; no data issues. |
| RF-16 | Export: Annotated Comparison `Filtered out` rows (Key, blank added columns); Summary lines and run settings | Annotated Comparison row for `T0402`: Key Status `Filtered out`, blank Duplicate Note and added columns, no fill; the Summary sheet has the row filter lines. |
| RF-17 | Setup screen: effect lines and warnings of Section 4.2a, the stranded-keys line, Copy enabled and disabled, suggestions | Every effect line of Section 4.2a, the side total `⚠ The row filters keep no rows of Comparison.xlsx.` and the stranded-keys line for 4 keys. |
| RF-18 | Several filters on one column (pivot-style): keep filters combine with OR, exclude filters and other columns with AND | Counterparty Equal to `Barclays`, Equal to `Deutsche Bank` and Not equal to `HSBC`, with Desk Equal to `FX-LDN`: `T1801` and `T1802` kept and `Found`, TRUE; no warning on any filter; total `Keeps 2 of 6 rows`; `T1803` and `T1806` exceptions, both stranded. |
| RF-19 | Several values separated by semicolons in `Equal to` and `Not equal to`; commas do not split | Equal to `Barclays; Deutsche Bank; Lloyds` keeps 3 rows and warns `1 of 3 values is not in Counterparty: Lloyds.`; Equal to `Smith, John` is one value; Not equal to `HSBC; Citi` and Not equal to `1,250.00; 500` remove their rows; `T1901`, `T1902` `Found`; `T1903` an exception (stranded). |
