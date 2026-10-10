// Fails if any `xlsx` package in package-lock.json was resolved from somewhere
// other than the SheetJS CDN. The npm registry copy is frozen at 0.18.5 and has
// known vulnerabilities (CLAUDE.md, "Binding technical rules").
import { readFileSync } from 'node:fs';

const lockPath = new URL('../package-lock.json', import.meta.url);
const lock = JSON.parse(readFileSync(lockPath, 'utf8'));
const packages = lock.packages ?? {};

const offenders = [];
let found = 0;
for (const [path, entry] of Object.entries(packages)) {
  if (path !== 'node_modules/xlsx' && !path.endsWith('/node_modules/xlsx')) continue;
  found += 1;
  if (typeof entry.resolved !== 'string' || !entry.resolved.startsWith('https://cdn.sheetjs.com/')) {
    offenders.push(`${path} resolved from ${entry.resolved ?? '(no resolved URL)'}`);
  }
}

if (offenders.length > 0) {
  console.error('xlsx must come from https://cdn.sheetjs.com/ only:');
  for (const line of offenders) console.error(`  ${line}`);
  process.exit(1);
}
console.log(`check:deps ok (${found} xlsx entr${found === 1 ? 'y' : 'ies'}, all from cdn.sheetjs.com)`);
