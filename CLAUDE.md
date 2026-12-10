# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

Pramaan is a static, browser-only web app that compares a **Reference** sheet with a **Comparison** sheet (Excel or CSV) row by row on a composite key, shows TRUE/FALSE per compare column, and exports the results to Excel. There is no backend, and file contents never leave the browser.

**`SPEC.md` is the authoritative requirements document.** Read the relevant sections before changing behaviour. This file records only how to work here and the decisions the spec leaves open.

Status: Phase 0 complete and signed off by the product owner (2026-10-11), including the scenarios and expected results; `test-data/` holds the files, Setups and hand-written expected results for all §13 scenarios (149 at Phase 0; 155 since the side label scenarios LB-01 to LB-06 of F26; 172 since the row filter scenarios RF-01 to RF-17 of F31; 174 since RF-18 and RF-19 of F31c and F31d). Phase 1 (engine: reading and preparing data, plus the folder layer interface) is complete and signed off by the owner (2026-10-11; `docs/phase-1-report.md`). Phase 2 (engine: validation, duplicate handling, aggregation, comparison and the results model) is complete and signed off by the owner (2026-10-11; `docs/phase-2-report.md`). Phase 3 (setup screen, both folder modes, live key check, duplicate pop-up, Duplicate Review, placeholder results view) is complete and signed off by the owner (2026-10-11; `docs/phase-3-report.md`). Phase 4 (results screens: Summary panel, results grid with filters and drill-down, Duplicates, Exceptions and Data issues sections, Duplicate Review from the results) is complete and signed off by the owner (2026-10-11; `docs/phase-4-report.md`). Phase 5 (Excel export, README, manual test checklist) is complete and signed off by the owner (2026-10-12; `docs/phase-5-report.md`, `docs/manual-test-checklist.md`). All phases are complete. Keep this file up to date (especially **Commands**) as the app changes.

## How work proceeds (SPEC §12)

- Build one phase at a time (Phases 0–5). A phase is done only when its tests pass, every earlier phase's tests still pass, and every item in its acceptance checklist is met.
- At the end of each phase: write `docs/phase-<n>-report.md` (what was built, tests added and their results, deviations from the spec and why, open questions), commit, then **stop**. The next phase starts only after the product owner reviews the report. Phase 1 cannot start until the owner has approved the Phase 0 scenarios and expected results.
- `test-data/expected/` is the source of truth. It is worked out in Phase 0 by reasoning from the spec, never by running app code. Never change an expected result to make a test pass. If one looks wrong, raise it in the phase report.
- When the spec is unclear or contradicts itself, ask the owner with AskUserQuestion rather than guessing.
- Subagents (the Agent tool): never use the Fable model. The most capable model to use is Opus (`claude-opus-5-5`); pick Sonnet or Haiku for lighter work (owner instruction, 2026-10-16).

## Terminology

Use the SPEC §2 terms exactly, everywhere: UI text, identifiers, column names, file names and messages. That means Comparison/Reference (never left/right, old/new or base/target), Key Pair, Compare Pair, composite key vs displayed key, Group, original value, Placeholder, data issue, Setup, live folder mode and read-only folder mode. The six status values are literal strings: `Found`, `Only in Comparison`, `Only in Reference`, `Duplicate (excluded)`, `Duplicate (not used)` and `Filtered out` (a row status, only in the Annotated Comparison sheet). They are stored as these literal strings; the two side statuses are shown as `Only in <side label>` (F26, `src/ui/state/labels.ts`). Comparison/Reference stay the role names in code, setup headings, Run settings and Excel sheet names; on screen the setup headings and Run settings pair tables show the side label next to them (F27). User-facing messages quoted in the spec are used verbatim.

## Architecture (SPEC §11, binding)

Three layers. Dependencies point one way: the UI uses the engine and the folder layer, and nothing else crosses.

1. **Engine** (`src/engine/`): pure TypeScript. It takes file bytes and the Setup, and returns the prepared data, the results model and the data issues. It contains no DOM code, no File System Access API and no imports from the UI or folder layers, and its tests run in Node. Enforce this with an engine tsconfig that omits the `DOM` lib, plus ESLint `no-restricted-imports` and `no-restricted-globals` on that folder.
2. **Folder access** (`src/folder/`): one small interface (list, read, write, check write permission) with two implementations, chosen by feature detection (`'showDirectoryPicker' in window`) and never by user agent:
   - **Live folder mode** uses `showDirectoryPicker` with read access only, and asks for write access (`requestPermission`) at the first Save setup or Export (F30). `write()` only checks write access and never asks, so a refusal gives no second prompt.
   - **Read-only folder mode** uses `<input type="file" webkitdirectory>`, takes top-level files only, and turns writes into browser downloads.

   Writes also fall back to a download when write access is denied. Apart from the folder panel's labels and note, nothing outside this layer knows which mode is active.
3. **UI** (`src/ui/`): calls the engine and holds no comparison logic. Keep setup state transitions as pure functions outside components, because Phase 3 needs unit tests for them. These include auto-fill, Swap, saving and loading a setup, and keeping pairs when a sheet changes.

The **export** (`src/export/`) builds the §9.4 workbook with ExcelJS from a finished run. It holds no comparison logic (values and matches come from the results model; Summary lines, grid headers and the highlight rule from `src/ui/state/results.ts`), uses no DOM, and is loaded lazily by the store on the first export.

If any engine step blocks the page for more than about 100 ms at 1,000 rows per side, run the engine in a Web Worker (via Comlink). The live key check (§6.4) must update within 300 ms of a change (UI-19).

Several spec rules are used in many places. Implement each one once in the engine and reuse it:

- the header matching rule (§4.2)
- text cleaning (§8.1)
- reading a value as a number (§8.2)
- date-like detection (§8.3)
- Excel error detection (§8.4)
- the order of comparison rules (§8)

Validation, aggregation, the live key check, Duplicate Review's "same/differ" logic and the results all depend on these.

Keep two forms of every value side by side:

- the **original value**, with the source's displayed text and number format. This is what the app shows and exports.
- the normalised form, used only for matching and comparing.

## Binding technical rules that are easy to get wrong

- **SheetJS** reads every input format. Install it from the cdn.sheetjs.com tarball (0.20.x or later; check the site for the current URL), for example `npm i https://cdn.sheetjs.com/xlsx-<ver>/xlsx-<ver>.tgz`. **Never install `xlsx` from the npm registry.** It is frozen at 0.18.5 and has known vulnerabilities. Make sure no other dependency pulls it in either.
- **ExcelJS** writes the export workbook, because the free SheetJS edition can't write cell fills.
- **CSV.** Decode with strict UTF-8 (`TextDecoder('utf-8', { fatal: true })`, BOM stripped) and fall back to Windows-1252. Then parse with all type conversion off. Every CSV value stays raw text until §6 and §8 interpret it.
- **Dates.** Work from Excel serial numbers and the workbook's 1904 flag. Represent a date as year/month/day or as a day number. Never hold calendar dates in JS `Date`, and never use `Date.parse` or `new Date(string)`. Text dates are read only by the §8.3 rules: day first, no two-digit years. Ban these patterns in the engine with ESLint `no-restricted-syntax`.
- **Locale.** Keep `toLocaleString` and `Intl` out of the engine. Use them only for on-screen formatting.
- **Timezones.** Every engine test runs under both `TZ=Asia/Kolkata` and `TZ=UTC`.
- **Network.** At run time the app makes no requests other than for its own files. Bundle every library and font (use `@fontsource/*`, never Google Fonts or a CDN), and add no analytics (EX-10).
- **Writes.** Source files are never modified. The only files the app writes are the export workbook and `<name>.pramaan.json` setup files. Compare file and sheet names after Unicode NFC normalisation.

## Owner rulings on points the spec leaves open

Phase 0 conventions C1–C19 are in `test-data/README.md`, and rulings R1–R29 in `docs/phase-0-report.md`. Phase 1's decisions P1–P19 are in `docs/phase-1-report.md` §4. Phase 2's decisions (N1–N8, M1–M2, V1–V8, G1–G9) are in `docs/phase-2-report.md` §4; the owner signed them off as written. Phase 3's decisions D1–D27 are in `docs/phase-3-report.md` §4; the owner signed them off as written, and ruled that UI-07's Setup file, not its step text, is authoritative. Phase 4's decisions E1–E19 are in `docs/phase-4-report.md` §4; the owner signed them off as written. Phase 5's decisions F1–F15 are in `docs/phase-5-report.md` §4. After testing (2026-10-12) the owner asked for F16 (the drill-down opens on every run, replacing E10), F17 (the Exceptions section's description) and F18 (Results and Annotated Comparison header bands and borders per compared column; data-cell fills stay as EX-06 says), recorded in §4.4; then F19 (example key under Key Pairs), F20 (group count also shown in the Aggregation section; the live key check keeps it, per §6.4) and F21 (results open at the top; a chosen tab is shown from the top), recorded in §4.5. Then F22 (one setup per folder: Save setup asks no name and overwrites the setup in use, else the only one, else `Pramaan.pramaan.json`; setups are found by content, any top-level `.json` with `format: pramaan-setup`; a pop-up offers to load them when the folder is chosen; replaces parts of §4.9), F23 (folder panel shows a sheet count, not sheet pills) and F24 (note under a chosen sheet that has merged cells outside row 1), recorded in §4.6. Then F25 (Save setup sits next to Run; its notice shows there), recorded in §4.7. Then F26 (side labels name the files in results, setup messages and the export), recorded in §4.8; design in `docs/superpowers/specs/2026-10-14-side-labels-design.md`. Then F27 (the side label shown as a tag next to the role word in the setup sections and the Run settings pair tables, `src/ui/components/SideTag.tsx`; in the export's Summary run settings as `Comparison (<label>)`), F28 (the Threshold description names every kind of value it does not apply to) and F29 (the Exceptions and Duplicates info boxes, `src/ui/components/results/SectionNote.tsx`; Exceptions text close to ASD-STE100), recorded in §4.9. Then F30 (live folder mode opens the folder with read access only and asks for write access at the first save; SPEC §3 amended), recorded in §4.10. Then F31 (row filters per side, applied before keys are built; setup file format version 2 when filters exist; new row status `Filtered out`), recorded in §4.11 with the later rulings F31a to F31e (F31c: filters on one column combine pivot-style, keep filters with OR and exclude filters with AND; F31d: a semicolon separates several values in Equal to and Not equal to; F31e: In list and Not in list removed, since Equal to and Not equal to with several values do the same; pasted lines go in separated by `; `, and setup files holding them load as Equal to and Not equal to); design in `docs/superpowers/specs/2026-10-16-row-filters-design.md`. Then F32 (an About Pramaan button in the header plays the demo video in a dialog; the video and its poster are bundled in `src/ui/assets/`, loaded only when the dialog opens), recorded in §4.12. Then F33 (page title `Pramaan – Data compare for Excel and CSV files`, meta description, link-preview tags, structured data and a text for search engines in `index.html`, which React replaces; `public/` holds `robots.txt`, `sitemap.xml`, the favicon and the preview image), recorded in §4.13. Then F34 (MIT licence, `LICENSE`), recorded in §4.14. Then F35 (the engine's delimited-text reader accepts `|` when a caller offers it, for Pramaan MCP; the app still detects only comma, semicolon and tab), recorded in §4.15. Then F36 (a Pramaan MCP button in the header opens a dialog on installing and using Pramaan MCP, `src/ui/components/PramaanMcp.tsx`; its text comes from the pramaan-mcp README), recorded in §4.16. The e2e `TestFolder.choose()`/`refresh()` close the load pop-up with Not now unless passed `'keep'`, because `test-data/` holds three setups. The owner ruled on the following on 2026-10-11:

- Trimming in text cleaning (§6.1, §8.1) and in the header matching rule removes line breaks (CR, LF, U+2028, U+2029) at both ends, as well as spaces. Line breaks inside a value are kept.
- `N/A`, `NULL` and `nil` in a key column are ordinary text, not blank key parts.
- A text date followed by any time-shaped text, even an impossible time such as `15/03/2027 25:00`, is date-like. The time is never checked.
- The owner delegates small spec-open decisions to the developer. Decide them, then list each call in the phase report.

## Stack decisions

The product owner left library choice to us. Prefer popular, well-supported libraries over hand-rolled code, and keep the implementation conventional. These were chosen in October 2026. Before using them, check the current API docs: through context7 when it's available, otherwise the library's own docs. These libraries change their APIs between major versions.

- React 19, TypeScript (strict) and Vite, with npm as the package manager.
- **Mantine** for form controls, Select dropdowns, modals (the duplicate pop-up and Duplicate Review) and layout.
- **AG Grid Community** (36.x, Theming API, only the needed modules registered in `src/ui/components/results/DataGrid.tsx`) for the results grid and the Duplicates, Exceptions and Data issues tables:
  - its filtering covers All Match = FALSE, `Only in Comparison`, mismatches in one compare column and key search
  - cell-class rules give the `#FFC7CE` and `#FFEB9C` highlights
  - built-in virtualisation keeps large tables fast
- **dnd-kit** for drag-to-reorder of Key Pairs and Compare Pairs rows, alongside keyboard-accessible move buttons.
- **Zustand** for setup and app state. The transition logic stays in pure functions, as described under Architecture.
- **Zod** to validate setup files and check their format version.
- **Vitest** for engine unit and scenario tests.
- **Playwright** for e2e tests:
  - **Chromium** runs live folder mode. An init script replaces `showDirectoryPicker` with a function that returns a preloaded Origin Private File System folder. Denied write access is simulated by wrapping that folder handle, and so is write access the browser asks for at the first save (`askWrite`).
  - **WebKit** runs read-only folder mode, using `setInputFiles` on the `webkitdirectory` input.

The UI should be modern, slick, clean and intuitive. Use a restrained Mantine theme, generous spacing, one accent colour and a clear visual hierarchy on the long single-page setup screen. The spec's highlight colours are the only fixed colours.

## Commands

These match `package.json`; keep the two in sync. Scripts use `cross-env` for the `TZ` variables so they also run on Windows.

- `npm run dev` starts the Vite dev server. `localhost` is a secure context, which the File System Access API requires.
- `npm run build` type-checks, then builds. `npm run preview` serves the built app from a static server on localhost (http://localhost:4173). `vite.config.ts` pre-bundles `exceljs` so the dev server doesn't reload the page on the first export. Cloudflare Pages runs `npm run build` on every push to `main` and serves `dist/` at https://pramaandatacompare.pages.dev (README "Deploying"); its Node version comes from `.node-version`, which must stay within `engines` in `package.json`.
- `npm test` runs Vitest twice, under `TZ=Asia/Kolkata` and under `TZ=UTC`. It covers `src/**/*.test.ts` (unit tests, including the pure setup-state transitions and results view logic in `src/ui/state/`, the row filter rules in `src/engine/filters.test.ts` and the setup file formats 1 and 2 in `src/setup/setup-file.test.ts` (F31), and the export file name in `src/export/`), `tests/export/**/*.test.ts` (the export workbook of real runs opened with ExcelJS: EX-04 to EX-09, and EX-07 for every run with a grid; `tests/export/read-export.ts` reads cells back and is shared with the e2e tests), `tests/ui/**/*.test.ts` (scenario tests against test-data: every `liveKeyCheck` and `duplicatePopup` assertion, Swap and save/load giving the named Setups, DU-12's Duplicate Review, and the results view logic in `results-scenarios.test.ts`), `tests/engine/**/*.test.ts` (scenario tests against `test-data/expected/`: Phase 1 preparation, and Phase 2 full runs in `phase-2-scenarios.test.ts` and `results-all-scenarios.test.ts`, which include the row filter scenarios RF-01 to RF-19 (`src/engine/filters.ts`); the performance test and the Node-only check. `tests/engine/harness.ts` runs a Setup through the engine and `tests/engine/expect-run.ts` compares one expected run), `tests/test-data/**/*.test.ts`, `tests/lint/**/*.test.ts` (the engine lint-restriction self-test) and `tests/tooling/**/*.test.ts` (check:deps).
- `npm run test:e2e` runs Playwright in Chromium and WebKit (starts the dev server on port 5173 and the built app on port 4173; first run needs `npx playwright install chromium webkit`). Chromium runs live folder mode: an init script replaces `showDirectoryPicker` with an OPFS folder filled from test-data (`test.use({ denyWrite: true })` wraps it to deny write access; `test.use({ askWrite: 'grant' | 'refuse' })` makes write access a prompt that the user grants or refuses, counting requests, F30). WebKit runs read-only folder mode: a temporary copy of the folder is given to the `webkitdirectory` input through the file chooser. `test.use({ folderMode: 'read-only' | 'unsupported' })` overrides the mode. Helpers are in `tests/e2e/support/` (`folder.ts` for the test folder, `app.ts` for driving the screen and reading AG Grid tables from the DOM with `readTable`/`readResultsGrid`, `expect-results.ts` for comparing a UI run or a rendered grid with `test-data/expected/`). Phase 4's specs are `results.spec.ts` (RS-01 to RS-07, AG-16, IN-13) and `results-grid.spec.ts` (RS-08: one test per referenced scenario, reading every rendered grid). Phase 5's are `export.spec.ts` (EX-01 to EX-03, EX-11, IN-23; the browser clock is fixed at 09:30 on 1 April 2027 in Asia/Kolkata), `export-results.spec.ts` (EX-07, Chromium: each exported Results sheet against the rendered grid; `readWholeResultsGrid` scrolls a long grid) and `network.spec.ts` (EX-10, against the built app; it also opens the About Pramaan video, F32, and the Pramaan MCP dialog, F36). F36's `mcp.spec.ts` checks the Pramaan MCP dialog: its content, links and keyboard use. F32's `about.spec.ts` checks the About Pramaan dialog and the video file it points at, not playback, because Playwright's Chromium has no H.264 decoder. F31's `filters.spec.ts` (Row filters) covers the Row filters section: its place as step 3, RF-04 (adding a filter on one side, suggestions), RF-17 (effect lines, totals, key check, Copy), RF-09 (a column pasted into an Equal to box, F31e), the null conditions, Swap, a run with its Summary and export (RF-16), RF-18 (filters on one column, F31c) and RF-19 (values separated by semicolons, and the note under the value box, F31d). Export helpers are in `tests/e2e/support/export.ts`. Playwright also builds the app into `dist-e2e/` and serves it with `vite preview` on port 4173 for `network.spec.ts`. In WebKit, Playwright's folder upload occasionally stalls; `TestFolder.choose()` reloads and chooses again when a test's first choice takes over 10 s, and logs a warning. The app exposes its last run on `window.__PRAMAAN_E2E__` only when an init script creates that object.
- `npm run typecheck` type-checks the four tsconfigs (`tsconfig.app.json`, `tsconfig.engine.json` without the DOM lib, `tsconfig.node.json` for scripts and Node tests, `tsconfig.e2e.json` with the DOM lib for `tests/e2e`). Code imported by Node tests (`src/ui/state/`, `src/folder/classify.ts`, `src/setup/`, `src/export/`) must not use DOM types. `npm run lint` runs ESLint, including the engine restrictions.
- `npm run check:deps` fails unless `package-lock.json` has at least one `xlsx` package and every one (found by path, or by `name` for an npm alias) comes from `cdn.sheetjs.com`. `npm test` runs the same check (`tests/tooling/check-deps.test.ts`).
- `npm run gen:test-data` regenerates `test-data/` except `expected/` and `README.md` (`tsx scripts/test-data/generate.ts`). Afterwards `git status` must show no changes.
- `npm run check:test-data` checks coverage and consistency of `test-data/` (every §13 ID has files, Setups and expected results; see `test-data/README.md`). The same check runs inside `npm test`.
- Python tooling lives in `.venv` (`python3 -m venv .venv && .venv/bin/pip install -r scripts/test-data/requirements.txt`, which pins `msoffcrypto-tool==6.0.0`), used to encrypt and decrypt the password-protected test workbook. `npm run gen:test-data` and `npm test` (determinism tests) need it.

To run a single test:

- `TZ=UTC npx vitest run src/engine/keys.test.ts -t "pads"`
- `TZ=UTC npx vitest run tests/engine/phase-1-scenarios.test.ts -t "KY-07"`
- `TZ=UTC npx vitest run tests/engine/phase-2-scenarios.test.ts -t "AG-13"`
- `npx playwright test tests/e2e/keycheck.spec.ts -g UI-19 --project=webkit`
- `npx playwright test tests/e2e/results-grid.spec.ts -g "grid of AG-07" --project=chromium`
- `TZ=UTC npx vitest run tests/export/export-scenarios.test.ts -t "EX-08"`
- `npx playwright test tests/e2e/export.spec.ts -g EX-02 --project=chromium`
- `TZ=UTC npx vitest run tests/ui/setup-scenarios.test.ts -t UI-10`

## Test data (Phase 0)

- A script generates `test-data/`, and the generated files are committed. So are `test-data/SCENARIOS.md`, with one entry per §13 scenario ID, and the machine-readable `test-data/expected/`. A check confirms that every scenario ID has files, a setup and expected results.
- ExcelJS can't write `.xls`, so generate the `.xls` copy with SheetJS.
- The password-protected workbook needs Python's `msoffcrypto-tool` in `.venv` (see **Commands**).
- The generator gives the same output every time it runs: each workbook's created and modified metadata is pinned. Encryption uses a random salt, so (owner decision, 2026-10-10) `Protected.xlsx` is re-encrypted only when its decrypted content changes, and the determinism check compares decrypted content.
- Never re-save `Comparison.xlsx` from Excel: Excel would cache IN-12's uncached formula results. Regenerate instead.
- `test-data/` deliberately holds a `.DS_Store` file, a `~$` lock file, a `._` file, a corrupt file and a subfolder (IN-08 to IN-10, IN-25). `.gitignore` is written to keep them. Check `git status` after regenerating to confirm they're tracked.
