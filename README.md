# Pramaan

**Use it now: https://pramaandatacompare.pages.dev**

Pramaan compares a **Reference** sheet with a **Comparison** sheet (Excel or CSV) row by row, matching rows on a composite key built from one or more columns. For each compare column it shows the Reference value, the Comparison value and a TRUE/FALSE match result. Each side can first keep only the rows that match conditions on any of its columns (row filters, like the report filters of an Excel pivot table): `Equal to`, `Not equal to`, `Contains`, `Does not contain`, `Is null`, `Is not null`, `Is null or empty` and `Is not null or empty`. Several filters on one column keep the rows of any of them, as the ticked items of a pivot field do, and a semicolon separates several values in one `Equal to` or `Not equal to` box (`Barclays; Deutsche Bank`), so they also work as IN and NOT IN; pasting a column copied from Excel puts its values in separated by semicolons. Filters are saved with the setup, and the rows they remove show as `Filtered out` in the export's Annotated Comparison sheet. Either side can be aggregated by key first, duplicate keys are found before the run and handled per side, and the results can be exported to an Excel workbook. A Setup (files, sheets, pairs and settings) can be saved and loaded again for repeat runs: each folder keeps one setup file, and the app offers to load it when the folder is chosen.

It is a static web app that runs entirely in the browser. There is no backend: file contents are read, compared and exported on your computer and never sent over the network.

The page carries a description, link-preview tags, structured data and a short text about the app for search engines, and the site serves `robots.txt` and `sitemap.xml` (all in `index.html` and `public/`). After a change to what the app does, update that text, and the `<lastmod>` date in `public/sitemap.xml`.

The **About Pramaan** button in the header plays a short demo video of a comparison from start to finish. The video is bundled with the app (`src/ui/assets/pramaan-demo.mp4`), so it too is loaded from the app's own files.

The **Pramaan MCP** button next to it opens a dialog on [Pramaan MCP](https://github.com/pskaushik91/pramaan-mcp): what it does, how to install it in each MCP client, example prompts, privacy, its MIT licence and where it is listed. The dialog makes no request; its links open only when clicked.

`SPEC.md` is the full requirements document.

## Supported browsers

| Browser | Windows | macOS | Folder mode |
|---|---|---|---|
| Chrome | Supported | Supported | Live folder mode |
| Edge | Supported | Supported | Live folder mode |
| Safari | Not available (Apple does not make Safari for Windows) | Supported | Read-only folder mode |

"Supported" means the current and previous major version. The app picks the folder mode by checking what the browser can do, never by its name. Other browsers may work in one of the two modes but are not tested. In a browser with neither, the app says: "Pramaan needs a current version of Chrome, Edge or Safari."

### Live folder mode (Chrome, Edge)

The app opens the folder you choose with read access only, so the browser asks only to let it view the folder's files. **Rescan** and **Run** read the folder's current contents, so edits you save to a file are picked up. **Export to Excel** and **Save setup** write into the folder: the first time you click either, the browser asks whether the site may edit files in the folder. If you refuse, the file is saved as a browser download instead.

**Save setup**, next to **Run**, keeps one setup file in the folder, `Pramaan.pramaan.json`, and replaces it each time. When you choose a folder that holds a saved setup, the app asks whether to load it (or, if there are several, which one). Setup files are recognised by their content, so a renamed copy is still found.

### Read-only folder mode (Safari)

Safari gives the app read-only copies of the folder's files. Some browsers word this step as an upload, but nothing leaves your computer. What changes:

- Only files at the top level of the folder are used; subfolders are ignored.
- The app can't see edits made after you chose the folder. To pick them up, click **Choose folder again**. If a file changes under the app, the run stops with "A file has changed since you chose the folder. Choose the folder again."
- The export workbook and setup files are saved to your **Downloads** folder, not to the chosen folder. Their names are the same as in live folder mode, but because the app can't see earlier downloads, a second export in the same minute is not given a `_2` suffix by the app (the browser may add its own). To use a saved setup next time, move it from Downloads into the folder, replacing any older setup file, and click **Choose folder again**; it is found even if the browser numbered it.

The folder panel shows a short note saying so.

## What the app reads and writes

- **Inputs:** `.xlsx`, `.xlsm` and `.xls` (each worksheet can be chosen) and `.csv` (one sheet named after the file; comma, semicolon or tab; UTF-8 with or without BOM, or Windows-1252). Excel lock files (`~$…`) and hidden files (`.…`) are ignored. Password-protected or damaged files are listed as "Can't read this file".
- **Source files are never modified.** The only files the app writes are:
  - the export workbook, `<ComparisonFileName>_vs_<ReferenceFileName>_YYYYMMDD_HHMM.xlsx` (local date and time of the export; `_2`, `_3` and so on are added when that name is already in the folder), with the sheets Summary, Results, Annotated Comparison (only when the Comparison side is not aggregated), Duplicates, Exceptions and Data Issues;
  - setup files: `Pramaan.pramaan.json`, or the folder's existing setup file, which Save setup overwrites.

## Use Pramaan from an AI agent

[Pramaan MCP](https://github.com/pskaushik91/pramaan-mcp) is a local Model Context Protocol server that runs this app's
comparison engine for AI agents: Claude Code, Claude Desktop, Cursor, VS Code and other MCP clients. The agent compares a
Reference with a Comparison table (Excel, CSV or JSON) on a key and gets a verdict, the mismatches and an Excel or JSON
export, with the same rules as the app. It runs on your computer and makes no network requests. Start with
`npx -y pramaan-mcp@1`; the repository's README has the set-up for each client.

The engine stays in this repository: a change to a comparison rule is made here first, and Pramaan MCP moves to the new
engine commit.

## Install

You need [Node.js](https://nodejs.org/) 22.13+ or 24+ (with npm). Then, in this folder:

```bash
npm install
```

SheetJS, which reads every input format, is installed from the SheetJS CDN tarball listed in `package.json` (`https://cdn.sheetjs.com/xlsx-0.20.3/xlsx-0.20.3.tgz`). **Never install `xlsx` from the npm registry**: that package is frozen at 0.18.5 and has known vulnerabilities. `npm run check:deps` fails if any `xlsx` package in `package-lock.json` comes from anywhere else.

## Run the app locally

The app must be served from a secure context, such as `localhost` or an HTTPS static host. Opening `index.html` from the file system does not work.

**Development server** (with hot reload):

```bash
npm run dev
```

Then open http://localhost:5173.

**The built app on a static server:**

```bash
npm run build
```

```bash
npm run preview
```

Then open http://localhost:4173. `npm run build` type-checks and writes the static app to `dist/`; any static web server on `localhost` or HTTPS can serve that folder. At run time the app loads only its own files: every library and font is bundled, and there are no analytics.

## Deploying

The app is hosted on Cloudflare Pages at https://pramaandatacompare.pages.dev. Cloudflare builds it from this repository: every push to `main` deploys the live site, and every pull request gets its own preview URL. Only the built `dist/` folder is served; the tests, test data and docs are not.

The Pages project (`pramaandatacompare`) uses these build settings:

| Setting | Value |
|---|---|
| Production branch | `main` |
| Framework preset | None |
| Build command | `npm run build` |
| Build output directory | `dist` |

Cloudflare reads the Node.js version from `.node-version`, so leave the `NODE_VERSION` environment variable unset in the project. Keep Cloudflare Web Analytics turned off: it injects a script from another site, and the app must load only its own files.

## Tests

**Unit and scenario tests** (Vitest, in Node). Every test runs twice, under `TZ=Asia/Kolkata` and under `TZ=UTC`:

```bash
npm test
```

They cover the comparison engine against the hand-written expected results in `test-data/expected/`, the setup and results view logic, the export workbook (opened with ExcelJS and checked cell by cell), the test data's coverage and the dependency check. They need the Python environment described under "Test data" for the test-data determinism tests.

To run one file or one test:

```bash
TZ=UTC npx vitest run tests/export/export-scenarios.test.ts -t "EX-08"
```

**End-to-end tests** (Playwright, in Chromium and WebKit). Install the browsers once:

```bash
npx playwright install chromium webkit
```

```bash
npm run test:e2e
```

Playwright starts the dev server on port 5173, and builds the app and serves it on port 4173 for the network test. Chromium runs live folder mode against a folder in the browser's Origin Private File System filled from `test-data/`; WebKit runs read-only folder mode by giving a copy of the folder to the folder input. Playwright's WebKit is close to Safari but not identical, so it does not replace the manual Safari check in `docs/manual-test-checklist.md`.

**Other checks:**

```bash
npm run typecheck
```

```bash
npm run lint
```

```bash
npm run check:deps
```

## Test data

`test-data/` holds the files, Setups and expected results for every test scenario in SPEC §13; `test-data/README.md` explains it. The files are generated by a script and committed. The expected results in `test-data/expected/` are written by hand from the spec and are never generated.

The password-protected test workbook needs Python's `msoffcrypto-tool`. Set it up once:

```bash
python3 -m venv .venv && .venv/bin/pip install -r scripts/test-data/requirements.txt
```

Regenerate the test data (everything except `expected/` and `test-data/README.md`), then check it:

```bash
npm run gen:test-data
```

```bash
npm run check:test-data
```

After regenerating, `git status` should show no changes.

## Project layout

| Folder | What it holds |
|---|---|
| `src/engine/` | The comparison engine: pure TypeScript with no DOM code. It reads file bytes, prepares and validates the data, handles duplicates, aggregates and compares, and returns the results model. |
| `src/folder/` | Folder access: one small interface with the live folder mode and read-only folder mode implementations. |
| `src/export/` | The Excel export workbook (ExcelJS) and its file name. |
| `src/setup/` | The setup file format. |
| `src/ui/` | The React user interface. |
| `tests/` | Engine, export, UI-logic and end-to-end tests. |
| `test-data/` | Test files, Setups and expected results. |
| `docs/` | Phase reports and the manual test checklist. |

## License

MIT. See [LICENSE](LICENSE).
