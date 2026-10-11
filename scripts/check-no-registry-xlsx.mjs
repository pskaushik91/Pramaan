// Fails unless package-lock.json holds at least one `xlsx` package and every one was resolved from the SheetJS
// CDN. The npm registry copy is frozen at 0.18.5 and has known vulnerabilities (CLAUDE.md, "Binding technical
// rules"). An `xlsx` package is any entry at `node_modules/xlsx` (at any depth) or whose `name` is `xlsx` (an npm
// alias such as `"sheetjs": "npm:xlsx@0.18.5"`). Run by `npm run check:deps` and by tests/tooling/check-deps.test.ts.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

/**
 * @param {{ packages?: Record<string, { name?: string, resolved?: string }> }} lock a parsed package-lock.json (v2/v3)
 * @returns {{ found: number, problems: string[] }} the number of xlsx entries and what is wrong (empty = ok)
 */
export function checkLock(lock) {
  const packages = lock.packages ?? {};
  const problems = [];
  let found = 0;
  for (const [path, entry] of Object.entries(packages)) {
    const atXlsxPath = path === 'node_modules/xlsx' || path.endsWith('/node_modules/xlsx');
    if (!atXlsxPath && entry.name !== 'xlsx') continue;
    found += 1;
    if (typeof entry.resolved !== 'string' || !entry.resolved.startsWith('https://cdn.sheetjs.com/')) {
      problems.push(`${path} resolved from ${entry.resolved ?? '(no resolved URL)'}`);
    }
  }
  if (found === 0) problems.push('no xlsx package in package-lock.json (it must be installed from https://cdn.sheetjs.com/)');
  return { found, problems };
}

function main() {
  const lockPath = new URL('../package-lock.json', import.meta.url);
  const { found, problems } = checkLock(JSON.parse(readFileSync(lockPath, 'utf8')));
  if (problems.length > 0) {
    console.error('xlsx must come from https://cdn.sheetjs.com/ only:');
    for (const line of problems) console.error(`  ${line}`);
    process.exit(1);
  }
  console.log(`check:deps ok (${found} xlsx entr${found === 1 ? 'y' : 'ies'}, all from cdn.sheetjs.com)`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) main();
