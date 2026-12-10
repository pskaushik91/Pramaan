# Pramaan manual test checklist

This checklist covers what the automated tests cannot (SPEC §12, Phase 5): the browsers' real folder choosers and permission prompts, saving into a real folder, the download fallback, Safari itself (the automated tests use Playwright's WebKit, which is close to Safari but not the same), and setup files moved between Windows and macOS.

Run it on **Chrome on Windows**, **Chrome on macOS** and **Safari on macOS**, plus a **quick check in Edge** (sections A and B only). Use the current version of each browser. Tick each box per platform, and note anything unexpected under "Findings" at the end.

## Before you start

1. Build and serve the app on your computer (see README, "Run the app locally"):

   ```bash
   npm install
   ```

   ```bash
   npm run build
   ```

   ```bash
   npm run preview
   ```

   Then open http://localhost:4173. (`npm run dev` and http://localhost:5173 also work.) To test on another computer, copy the `dist/` folder there and serve it with any static server on `localhost`.
2. Make a **working copy** of the repository's `test-data/` folder somewhere outside the repository, for example `Desktop/pramaan-test`. Every step below uses that copy, never the original. Note down the file sizes and modified times of `Comparison.xlsx` and `Reference.xlsx`, to check at the end that they were never changed.
3. Keep Excel (or Numbers on macOS) at hand to open the exported workbooks.

Column key: **CW** Chrome on Windows · **CM** Chrome on macOS · **SM** Safari on macOS · **E** Edge (quick check).

## A. Every browser

| # | Step | Expected | CW | CM | SM | E |
|---|---|---|---|---|---|---|
| A1 | Open the app. | The page title and header say **Pramaan**. The setup screen shows the Choose folder step. | [ ] | [ ] | [ ] | [ ] |
| A2 | Open the browser's developer tools on the Network tab, then do sections B or C up to and including an export. | Every request is to `localhost` (the app's own files). Nothing goes to a CDN, font service or analytics host. | [ ] | [ ] | [ ] | [ ] |
| A3 | Choose the working copy. The pop-up **Load a saved setup?** lists its three setups; choose **Main.pramaan.json**, click **Load setup**, and click **Run**. | The results screen shows the Summary panel (18 Found, 2 Only in Comparison.xlsx, 2 Only in Reference.xlsx, All Match FALSE 5), the results grid with light red FALSE cells and light amber `Only in Comparison.xlsx` cells, and the Duplicates, Exceptions and Data issues tabs. | [ ] | [ ] | [ ] | [ ] |
| A3a | On the results screen, read the line under **Results**, then open the **Exceptions** and **Data issues** tabs. | The line reads `Comparison: Comparison.xlsx · Main` and `Reference: Reference.xlsx · Main`. The grid's headers read `Notional_Reference.xlsx`, `Notional_Comparison.xlsx` and `Notional_Match`; T1011 shows `Only in Comparison.xlsx`. Exceptions shows an info box headed `Keys found only in Reference.xlsx`, with the file names in darker text and a guide to the Source Row and Other columns; the Duplicates tab shows its note in the same kind of box; the Data issues Side filter offers the two file labels. | [ ] | [ ] | [ ] | [ ] |
| A3b | Click **Back to setup**, click **Swap** (the arrows button in step 2), and look at steps 3 to 6 before clicking **Run**. | Before Swap, the Key Pairs and Compare Pairs column headings, Aggregation and Duplicate handling show a file tag after each role word (`Comparison header` `Comparison.xlsx`, `Reference header` `Reference.xlsx`); after Swap the tags read `Reference.xlsx` next to Comparison and `Comparison.xlsx` next to Reference. After Run, the line now reads `Comparison: Reference.xlsx · Main` and `Reference: Comparison.xlsx · Main`, and every label moved with its file: the Summary counts `Only in Reference.xlsx` (the file now on the Comparison side) and the headers read `Notional Amt_Comparison.xlsx`, `Notional Amt_Reference.xlsx`. Click **Swap** again before going on. | [ ] | [ ] | [ ] | [ ] |
| A3c | Copy `Comparison.xlsx` in the working copy to `Positions_2026_Q3_reconciliation_final_v2.xlsx`, rescan (or choose the folder again), choose it as the Comparison file with sheet `Main`, and click **Run**. Delete the copy afterwards. | The headers show the label shortened in the middle, `Notional_Positions_20…on_final_v2`, and hovering the header shows it in full; the line under **Results** shows the full file name. The Run settings Key Pairs table shows the same shortened tag next to `Comparison header`, in full on hover. | [ ] | [ ] | [ ] | [ ] |

**Row filters (F31).** The steps below use setups from the working copy: choose the folder, click **Not now** on the load pop-up where it appears, then click **Load setup from disk** and pick the named file from `setups/`, or build the filter by hand where the step says so.

| # | Step | Expected | CW | CM | SM | E |
|---|---|---|---|---|---|---|
| A4 | Choose Comparison file `Comparison.xlsx` and Reference file `Reference.xlsx`, both with sheet `RF-04`; Key Pair `Trade ID` = `Trade ID`; Compare Pair `Notional` = `Notional`. Look at the setup screen. | **Row filters** is step 3, between Files and sheets and Key Pairs, and the later sections are numbered 4 to 8. Each side shows no filter; the side totals read `All 3 rows` (Comparison) and `All 4 rows` (Reference). | [ ] | [ ] | [ ] | [ ] |
| A5 | **RF-04, a filter on one side only.** In the Comparison side of Row filters, click add filter, choose column `Desk`, condition `Equal to`, and pick `FX-LDN` from the suggestions. Do not add a filter on Reference. | The filter's line reads `✓ Keeps 2 of 3 rows.` and the side total reads `Keeps 2 of 3 rows`. The live key check shows `✓ Key is unique in both files (2 and 4 rows)` and `⚠ 1 key in Reference.xlsx matches only rows that the row filters removed from Comparison.xlsx. It will show as Only in Reference.xlsx.` | [ ] | [ ] | [ ] | [ ] |
| A6 | Click **Run**. | The Summary panel shows `Removed by row filters` 1 under the Comparison side, `Only in Reference.xlsx` 2 with the line `of which match rows the row filters removed from Comparison.xlsx` 1 under it, a note that the row filters were applied, and one **Run settings** line `Desk Equal to FX-LDN` for the Comparison side only. T0401 and T0403 are Found; T0402 and T0404 are Only in Reference.xlsx. The filtered-out row (T0402 on Comparison) is not in the grid. | [ ] | [ ] | [ ] | [ ] |
| A7 | **RF-09, several values with a missing one (F31e).** Load `setups/RF-09.pramaan.json` and read Row filters. Open a Condition dropdown and read the list, then close it. Then on Comparison remove filter 1 and add a new filter: column `Desk`, condition `Equal to`. Click into its value box and paste two lines copied from a text editor (`FX-LDN`, then `EQ-TKY` on the next line, with a trailing line break). Then type `; 1,250.00` at the end. Last, delete the `; 1,250.00` you typed and click **Copy to Reference** on that filter. | The dropdown lists eight conditions, with no `In list` or `Not in list`. Before the edit: Comparison filter 1 is `Equal to` `FX-LDN; EQ-TKY` and shows `Keeps 2 of 4 rows` and `⚠ 1 of 2 values is not in Desk: EQ-TKY. Keeps 2 of 4 rows.`; Reference filter 1 is `Not equal to` `IR-NYC; CR-HKG` and shows `Keeps 3 of 4 rows` and `⚠ 1 of 2 values is not in Desk: CR-HKG. Keeps 3 of 4 rows.` After the paste the box reads `FX-LDN; EQ-TKY`, with the same effect line and total as before. With `; 1,250.00` typed the line reads `⚠ 2 of 3 values are not in Desk: EQ-TKY, 1,250.00. Keeps 2 of 4 rows.` (the comma does not split). **Copy to Reference** is enabled (Desk is a column of both sheets) and adds filter 2 on Reference, `Equal to` `FX-LDN; EQ-TKY`; its line reads `⚠ 1 of 2 values is not in Desk: EQ-TKY. Keeps 2 of 4 rows.` and the Reference total reads `Keeps 2 of 4 rows`. | [ ] | [ ] | [ ] | [ ] |
| A8 | **RF-17, every warning line.** Load `setups/RF-17.pramaan.json`. Read each Comparison filter's line, the side total, the key check and the Run button. | Filter 1 `✓ Keeps 2 of 4 rows.`; filter 2 `✓ Keeps 1 of 4 rows.`, with no warning (filters on one column combine, F31c); filter 3 `ⓘ Removes no rows.`; filter 4 shows the wildcard hint (`Contains finds the text anywhere. %, *, _ and ? are not wildcards.`); filter 5 `⚠ Swap is not in Type.` and `No row passes this filter. It removes all 4 rows.`; filter 6 `Choose a column.`; filter 7 `Enter a value.`. The total reads `⚠ The row filters keep no rows of Comparison.xlsx.` The key check warns that all 4 Reference keys match only filtered-out Comparison rows. **Run** is blocked, and the message names filters 6 and 7. Hover **Copy to Reference** on each filter: on filters 1 to 4 it is disabled, with the tooltip `Reference.xlsx has no column named Desk.`; on filter 5, `Reference.xlsx has no column named Type.` (the Reference sheet has only Trade ID and Notional); on filters 6 and 7, `Choose a column first.` | [ ] | [ ] | [ ] | [ ] |
| A9 | **Swap and save/load.** Load `setups/RF-04.pramaan.json`, click **Swap**, then **Save setup** (in a folder you can overwrite, such as the working copy; in Safari move the download into the folder), choose the folder again and load the saved setup. | After Swap the `Desk Equal to FX-LDN` filter is on the **Reference** side, because it follows its file (`Comparison.xlsx`), and its effect line still reads `✓ Keeps 2 of 3 rows.` After loading the saved setup the filter is on the same side with the same condition and value. A setup saved with a filter is a format version 2 file; the other setups in the working copy are unchanged. | [ ] | [ ] | [ ] | [ ] |
| A10 | **RF-18, filters on one column (F31c).** Load `setups/RF-18.pramaan.json` and read Row filters. Then remove Comparison filter 2 (Counterparty Equal to `Deutsche Bank`), and after that filter 1 (Counterparty Equal to `Barclays`). | Before the edit, Comparison filters 1 to 4 read `✓ Keeps 2 of 6 rows.`, `✓ Keeps 1 of 6 rows.`, `✓ Keeps 5 of 6 rows.` and `✓ Keeps 5 of 6 rows.`, with no warning on any filter; the total reads `Keeps 2 of 6 rows` (the Barclays and Deutsche Bank rows on FX-LDN). The key check shows `✓ Key is unique in both files (2 and 4 rows)` and that 2 keys in Reference.xlsx match only rows the row filters removed. After removing filter 2 the total reads `Keeps 1 of 6 rows`; after removing filter 1 too (only Not equal to `HSBC` is left on Counterparty) it reads `Keeps 4 of 6 rows`. | [ ] | [ ] | [ ] | [ ] |
| A11 | **RF-19, values separated by semicolons (F31d, F31e).** Load `setups/RF-19.pramaan.json` and read Row filters. In Comparison filter 1's box type `; hs` at the end (so it reads `Barclays; Deutsche Bank; Lloyds; hs`) and pick `HSBC` from the suggestions. Then click at the end of Comparison filter 2's box and paste two lines copied from a text editor (`Jones, Amy`, then `Lloyds` on the next line). Then run, and look at the Run settings. | Under every `Equal to` and `Not equal to` box, a dimmed note reads `Separate several values with a semicolon (;).`; there is none under a `Contains` box or a null condition. Before the edits, Comparison filter 1 reads `⚠ 1 of 3 values is not in Counterparty: Lloyds. Keeps 3 of 5 rows.`, filter 2 (`Smith, John`, one value) `✓ Keeps 4 of 5 rows.`; total `Keeps 2 of 5 rows`. Reference filter 1 is `Not equal to` `HSBC; Citi`; both Reference filters read `✓ Keeps 4 of 6 rows.`; total `Keeps 3 of 6 rows`. Typing `; hs` lists only `HSBC · 1`; choosing it gives `Barclays; Deutsche Bank; Lloyds; HSBC` (the earlier values kept), and the line becomes `⚠ 1 of 4 values is not in Counterparty: Lloyds. Keeps 4 of 5 rows.` The paste makes filter 2 read `Smith, John; Jones, Amy; Lloyds`, with the line `⚠ 1 of 3 values is not in Trader: Lloyds. Removes no rows.` The Run settings show the values as typed, for example `Counterparty Equal to Barclays; Deutsche Bank; Lloyds; HSBC`. | [ ] | [ ] | [ ] | [ ] |

**About Pramaan (F32).**

| # | Step | Expected | CW | CM | SM | E |
|---|---|---|---|---|---|---|
| A12 | Click **About Pramaan** at the right of the header, on the setup screen and again on the results screen. Watch the video, use its controls (pause, seek, full screen), then close the dialog with the × or Escape. | A dialog headed **About Pramaan** opens with a short description and the demo video, which starts playing on its own, without sound. The controls work, and full screen is sharp. Closing the dialog stops the video. In the Network tab, the video and its poster come from `localhost` (`pramaan-demo-….mp4`, `pramaan-demo-poster-….jpg`), and only once the dialog is opened. | [ ] | [ ] | [ ] | [ ] |
| A13 | Click **Pramaan MCP** in the header, on the setup screen and again on the results screen. Go through the install tabs, press a copy button and paste the text somewhere, then use Tab, Escape and the × with the keyboard. | A dialog headed **Pramaan MCP** opens with what it does, install commands for Claude Code, Claude Desktop, Cursor, VS Code and other clients, example prompts, privacy, licence and where to find it. A copy button copies its command exactly. Tab stays inside the dialog; Escape and the × close it and focus goes back to the button. The links open in a new tab. In the Network tab, opening the dialog makes no request. | [ ] | [ ] | [ ] | [ ] |

## B. Chrome and Edge (live folder mode)

| # | Step | Expected | CW | CM | E |
|---|---|---|---|---|---|
| B1 | Click **Choose folder** and pick the working copy. | The system folder chooser opens. Chrome then asks only to let the site **view** files in the folder, not to edit them; allow it. The folder panel shows the folder name and the **Rescan** button, and no read-only note. | [ ] | [ ] | [ ] |
| B2 | Look at the file list. | `Protected.xlsx` and `Corrupt.xlsx` are marked "Can't read this file" and can't be selected. `~$Comparison.xlsx`, `.DS_Store`, `._…` files and the `Archive` subfolder's file are not listed. | [ ] | [ ] | [ ] |
| B3 | With **Main.pramaan.json** loaded, open `Comparison.csv` in a text editor, change one Notional value, save, then click **Rescan** and **Run** with a setup that uses `Comparison.csv` (choose it as the Comparison file). Undo the edit afterwards. | The run uses the edited value (live folder mode reads the folder's current contents). | [ ] | [ ] | [ ] |
| B4 | Run **Main.pramaan.json**, then click **Export to Excel**. | Chrome now asks whether the site may edit files in the folder (F30); allow it. It asks once only: later exports and Save setup in this visit don't ask again. The notice says `Exported Comparison_vs_Reference_<YYYYMMDD>_<HHMM>.xlsx to the folder.`, with today's date and the current local time. The file appears in the working copy. No download is offered. | [ ] | [ ] | [ ] |
| B5 | Click **Export to Excel** again within the same minute. | A second file with `_2` before `.xlsx` appears; the first file is unchanged. | [ ] | [ ] | — |
| B6 | Open the exported workbook in Excel (section D). | As listed in section D. | [ ] | [ ] | — |
| B7 | Click **Back to setup**, change the Threshold, then click **Save setup**. Change the Threshold again and click **Save setup** again. Then click **Choose folder** and pick the working copy again. | No name is asked. The notice says `Saved Main.pramaan.json to the folder <working copy>.` (the setup in use is overwritten without asking), and no new setup file appears in the working copy. Choosing the folder again shows the pop-up; Main.pramaan.json holds the last Threshold. Afterwards load Main.pramaan.json, set the Threshold back to 0 and click **Save setup**, so the later steps run the Main setup as it was. | [ ] | [ ] | [ ] |
| B8 | **Write access denied.** Reload the page and choose the folder again, run **Main.pramaan.json** and click **Export to Excel**; when Chrome asks whether the site may edit files, refuse. Then click **Save setup** and refuse again. (Or set **File editing** to **Block** in the site's **Site settings**, from the icon at the left of the address bar.) | Chrome asks once per click, never twice for one click. The workbook is saved as a browser download with the same name as in B4 (the notice says "as a download"); the setup downloads as `Pramaan.pramaan.json`, and its notice says it went to the Downloads folder and to move it into the folder, then click Rescan. Nothing new appears in the working copy, and no error stops the app. If you changed Site settings, set File editing back to **Ask** afterwards. | [ ] | [ ] | — |

## C. Safari on macOS (read-only folder mode)

| # | Step | Expected | SM |
|---|---|---|---|
| C1 | Click **Choose folder** and pick the working copy. | Safari's folder chooser opens; it may word the step as an upload ("Upload"). Nothing leaves the computer. The folder panel shows the note "Read-only folder access in this browser. Exports and setups go to your Downloads folder. To pick up changes to files, choose the folder again." and the button **Choose folder again**. | [ ] |
| C2 | Look at the file list. | As B2: unreadable files are marked, clutter files are hidden, and the `Archive` subfolder's file is not listed. | [ ] |
| C3 | Run **Main.pramaan.json** and click **Export to Excel**. | The notice says `Exported Comparison_vs_Reference_<YYYYMMDD>_<HHMM>.xlsx as a download.` The workbook arrives in **Downloads** with that name. Nothing is written into the working copy. | [ ] |
| C4 | Open the downloaded workbook in Excel or Numbers (section D). | As listed in section D. | [ ] |
| C5 | Click **Back to setup**, then **Save setup**. Click it again. Move the second download into the working copy and click **Choose folder again**. | No name is asked. `Pramaan.pramaan.json` arrives in **Downloads**, then a copy Safari numbers (for example `Pramaan.pramaan-2.json`); the notice says it went to the Downloads folder and to move it into the folder. After choosing the folder again, the pop-up lists the moved file among the saved setups, and loading it restores the setup. | [ ] |
| C5a | Choose a sheet with merged cells: Comparison file `Comparison.xlsx`, sheet `IN-16`. | A note under the sheet picker says `This sheet has 1 merged range (C2:C4). Before comparing, it is unmerged and every cell in it is filled with the merged value.` The folder panel shows each file's sheet count as plain text (for example `93 sheets`). | [ ] |
| C6 | **Editing after choosing the folder.** Choose the folder, select `Comparison.csv` as the Comparison file, then edit and save `Comparison.csv` in a text editor. Click **Run** without choosing the folder again. | Either the run uses the file as it was when the folder was chosen, or it stops with "A file has changed since you chose the folder. Choose the folder again." It never shows a mix. | [ ] |
| C7 | Click **Choose folder again**, pick the same folder, and run again. | The run uses the edited file. Undo the edit afterwards. | [ ] |

## D. The export workbook (open in Excel)

Check these on at least one export per platform (B6, C4).

| # | Expected | CW | CM | SM |
|---|---|---|---|---|
| D1 | The workbook opens without a repair prompt and has six sheets, in order: **Summary, Results, Annotated Comparison, Duplicates, Exceptions, Data Issues**. | [ ] | [ ] | [ ] |
| D2 | On every sheet the header row is bold, stays visible when you scroll down (frozen), and has filter buttons. | [ ] | [ ] | [ ] |
| D3 | **Results** matches the on-screen grid: same columns and rows. FALSE cells (including All Match) are light red; `Only in Comparison.xlsx` cells are light amber. The headers name the files: `Notional_Reference.xlsx`, `Notional_Comparison.xlsx`. Notional shows `1,250,000.00`, Rate shows `4.25%`, Trade Date shows `01/03/2027` and is a real date (Excel's date filter offers years and months). Match and All Match cells are TRUE/FALSE booleans. | [ ] | [ ] | [ ] |
| D4 | **Annotated Comparison** is a copy of the Comparison sheet with Key, Key Status and Duplicate Note at the front, and `<Column>_Reference.xlsx` and `<Column>_Match` after each compared column (named after the Reference file's label). FALSE Match cells are light red. | [ ] | [ ] | [ ] |
| D5 | **Summary** starts with two **Files** rows (`Comparison` → `Comparison.xlsx · Main`, `Reference` → `Reference.xlsx · Main`), then lists the counts (`Comparison.xlsx: Source rows`, `Only in Comparison.xlsx`, …) and the run settings (files, sheets, Key Pairs, Compare Pairs, aggregation, duplicate handling, Threshold, Ignore sign, date and time of the run). The run settings name each side by role and file: `Key Pair 1` reads `Comparison (Comparison.xlsx): Trade ID; Reference (Reference.xlsx): Trade ID`, and the items read `Aggregation: Comparison (Comparison.xlsx)` and `Duplicate handling: Reference (Reference.xlsx)`. | [ ] | [ ] | [ ] |
| D6 | Run **AG-01** (click **Load setup from disk** and pick `setups/AG-01.pramaan.json` from the working copy; the Comparison side is aggregated) and export. The workbook has five sheets: no Annotated Comparison. | [ ] | [ ] | [ ] |
| D7 | Run **RF-04** (`setups/RF-04.pramaan.json`) and export. In **Annotated Comparison**, find the source row of `T0402` (sheet row 3). | Its Key is the displayed key `T0402` and its Key Status reads `Filtered out`. Its Duplicate Note, `Notional_Reference.xlsx` and `Notional_Match` cells are empty, its own `Notional` cell keeps its value (2), and the row has no fill. The other rows read `Found`. **Summary** has the rows `Comparison.xlsx: Removed by row filters` = 1, `Only in Reference.xlsx, of which match rows the row filters removed from Comparison.xlsx` = 1, a run setting `Row filter 1: Comparison (Comparison.xlsx)` = `Desk Equal to FX-LDN`, and the note that the row filters were applied. The **Results** sheet has no `Filtered out` rows. | [ ] | [ ] | [ ] |

## E. Setup files between Windows and macOS

| # | Step | Expected | Done |
|---|---|---|---|
| E1 | On **Windows** (Chrome), build a setup and click **Save setup** in a folder with no saved setup, so `Pramaan.pramaan.json` is written. Copy the folder, with the setup file, to the Mac. In **Chrome on macOS** and in **Safari**, choose the copied folder and load `Pramaan.pramaan.json` from the pop-up. | The setup loads completely: files, sheets, Key Pairs, Compare Pairs, aggregation, duplicate handling, Threshold and Ignore sign, and Run gives the same results as on Windows. | [ ] |
| E2 | On **macOS** (Chrome, or Safari and then move the download into the folder), save a setup; copy it with the folder to Windows and load it in **Chrome on Windows**. | As E1. | [ ] |
| E3 | On macOS, load **UI-25 Société.pramaan.json** from the working copy (it names `Société.xlsx`, whose name macOS may store decomposed), and the same after copying the folder to Windows. | The file `Société.xlsx` and its sheets are restored on both systems. | [ ] |

## F. At the end

| # | Expected | CW | CM | SM |
|---|---|---|---|---|
| F1 | `Comparison.xlsx` and `Reference.xlsx` in the working copy have the same sizes and modified times as at the start: the app never modified a source file. | [ ] | [ ] | [ ] |

## Findings

| Platform | Step | What happened |
|---|---|---|
| | | |
