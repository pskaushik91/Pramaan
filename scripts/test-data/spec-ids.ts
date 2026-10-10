/** Every scenario ID in the first column of the SPEC §13 tables, in order. */
export function specScenarioIds(specText: string): string[] {
  const start = specText.search(/^## 13\. Test scenarios/m);
  if (start < 0) throw new Error('SPEC section 13 not found');
  const section = specText.slice(start);
  const ids: string[] = [];
  for (const line of section.split(/\r?\n/)) {
    const m = /^\|\s*([A-Z]{2}-\d{2})\s*\|/.exec(line);
    if (m) ids.push(m[1]);
  }
  return ids;
}
