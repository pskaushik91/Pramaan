/**
 * The setup screen's status texts: the live key check lines (SPEC §6.4), the duplicate confirmation pop-up
 * (SPEC §6.5), and the notes added at the owner's request (F19, F20, F22, F24). Pure functions. A line about one side
 * names it by its side label (decision F26); `side` on a line stays the role, for the buttons that act on it.
 */
import { cleanText, filterValues, rangeReference, type DuplicateCounts, type FilterCheck, type KeyCheck, type KeyCheckSide, type RowFilter, type Sheet, type Side } from '../../engine';
import { labelOf, type SideLabels } from './labels';

/** A count with a thousands separator, the same in every browser (`1,204`; phase 0 ruling R21). */
export function formatCount(count: number): string {
  return String(count).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

const plural = (count: number, one: string, many: string) => (count === 1 ? one : many);

export type KeyCheckLine =
  | { kind: 'unique'; text: string }
  | { kind: 'side-unique'; side: 'Comparison' | 'Reference'; text: string }
  | { kind: 'duplicates'; side: 'Comparison' | 'Reference'; text: string }
  | { kind: 'groups'; side: 'Comparison' | 'Reference'; text: string }
  | { kind: 'stranded'; side: 'Comparison' | 'Reference'; text: string }
  | { kind: 'long-numeric-id'; text: string };

function sideLine(side: Side, check: KeyCheckSide, labels: SideLabels): KeyCheckLine {
  const label = labelOf(side, labels);
  if (check.groups !== null) {
    return {
      kind: 'groups',
      side,
      text: `${label}: ${formatCount(check.rows)} ${plural(check.rows, 'row', 'rows')} → ${formatCount(check.groups)} ${plural(check.groups, 'group', 'groups')} after aggregation`,
    };
  }
  if (check.duplicateKeys > 0) {
    const keys = check.duplicateKeys === 1 ? '1 key repeats' : `${formatCount(check.duplicateKeys)} keys repeat`;
    return {
      kind: 'duplicates',
      side,
      text: `⚠ ${keys} in ${label} (${formatCount(check.duplicateRows)} rows). Handling: ${check.duplicateHandling}.`,
    };
  }
  return { kind: 'side-unique', side, text: `✓ Key is unique in ${label} (${formatCount(check.rows)} ${plural(check.rows, 'row', 'rows')})` };
}

/** The stranded keys lines (design §7.3): keys of a side that match only rows the row filters removed from the other. */
function strandedLines(comparison: KeyCheckSide, reference: KeyCheckSide, labels: SideLabels): KeyCheckLine[] {
  const line = (side: Side, count: number): KeyCheckLine[] => {
    if (count === 0) return [];
    const own = labelOf(side, labels);
    const other = labelOf(side === 'Comparison' ? 'Reference' : 'Comparison', labels);
    const text =
      count === 1
        ? `⚠ 1 key in ${own} matches only rows that the row filters removed from ${other}. It will show as Only in ${own}.`
        : `⚠ ${formatCount(count)} keys in ${own} match only rows that the row filters removed from ${other}. They will show as Only in ${own}.`;
    return [{ kind: 'stranded', side, text }];
  };
  return [...line('Comparison', comparison.strandedKeys), ...line('Reference', reference.strandedKeys)];
}

/**
 * The live key check's status lines (SPEC §6.4). When neither side is aggregated and the key is unique on both, one
 * line says so. Otherwise each side has its own line: its duplicates (with the side's handling), its groups after
 * aggregation, or that its key is unique. A warning follows for each side with keys that match only rows the row
 * filters removed from the other side (F31, design §7.3), Comparison first, and one for each key column holding long
 * numeric IDs.
 */
export function keyCheckLines(check: KeyCheck, labels: SideLabels): KeyCheckLine[] {
  const { comparison, reference } = check;
  const lines: KeyCheckLine[] = [];
  const plain = (side: KeyCheckSide) => side.groups === null && side.duplicateKeys === 0;
  if (plain(comparison) && plain(reference)) {
    lines.push({ kind: 'unique', text: `✓ Key is unique in both files (${formatCount(comparison.rows)} and ${formatCount(reference.rows)} rows)` });
  } else {
    lines.push(sideLine('Comparison', comparison, labels), sideLine('Reference', reference, labels));
  }
  lines.push(...strandedLines(comparison, reference, labels));
  const columns = [...new Set([...comparison.longNumericIdColumns, ...reference.longNumericIdColumns])];
  for (const column of columns) {
    lines.push({
      kind: 'long-numeric-id',
      text: `⚠ ${column} holds numbers longer than 15 digits. Excel may already have changed their last digits.`,
    });
  }
  return lines;
}

/** The duplicate confirmation pop-up's message (SPEC §6.5); the counts are keys, not rows. */
export function duplicatePopupText(counts: DuplicateCounts, labels: SideLabels): string {
  const opening = counts.total === 1 ? 'There is 1 duplicate key' : `There are ${formatCount(counts.total)} duplicate keys`;
  return `${opening} (${labels.comparison}: ${formatCount(counts.comparison)}, ${labels.reference}: ${formatCount(counts.reference)}). Do you want to proceed?`;
}

/** An example of the key a side builds: the displayed key of its first row (decision F19). */
export interface ExampleKey {
  side: 'Comparison' | 'Reference';
  /** Source row number. */
  row: number;
  /** The displayed key: the row's key values joined with `|`, in Key Pairs order (SPEC §6.2). */
  key: string;
}

/**
 * The example keys under the Key Pairs table: for each side, the displayed key of its first row (after empty rows
 * are skipped), so the user sees what the composite key looks like as Key Pairs are added, removed or reordered.
 */
export function exampleKeys(check: KeyCheck): ExampleKey[] {
  const sides = [
    ['Comparison', check.prepared.comparison],
    ['Reference', check.prepared.reference],
  ] as const;
  return sides.flatMap(([side, prepared]) => {
    const first = prepared.rows[0];
    return first ? [{ side, row: first.row, key: first.displayedKey }] : [];
  });
}

/**
 * The group count shown in the Aggregation section beside a side set to Aggregate by key (decision F20): the same
 * line the live key check shows for that side. Null when the side is not aggregated, or the check or the side labels
 * aren't available.
 */
export function aggregationLine(check: KeyCheck | null, side: Side, labels: SideLabels | null): string | null {
  if (!check || !labels) return null;
  const line = keyCheckLines(check, labels).find((candidate) => candidate.kind === 'groups' && candidate.side === side);
  return line?.text ?? null;
}

/** At most this many merged ranges are named in the merged-cells note; the rest are counted. */
const MERGED_RANGES_NAMED = 5;

/**
 * The note under a selected sheet that has merged cells (decision F24): how many merged ranges it has, which, and
 * that SPEC §5 unmerges each one and fills every cell with the merged value before comparing. Ranges in row 1 are
 * left out: they block the run with their own message (SPEC §4.2). Null when there is nothing to say.
 */
export function mergedCellsNote(sheet: Pick<Sheet, 'merges'>): string | null {
  const ranges = sheet.merges.filter((range) => range.s.r > 0).sort((a, b) => a.s.r - b.s.r || a.s.c - b.s.c);
  if (ranges.length === 0) return null;
  const named = ranges.slice(0, MERGED_RANGES_NAMED).map(rangeReference).join(', ');
  const more = ranges.length > MERGED_RANGES_NAMED ? ` and ${formatCount(ranges.length - MERGED_RANGES_NAMED)} more` : '';
  if (ranges.length === 1) {
    return `This sheet has 1 merged range (${named}). Before comparing, it is unmerged and every cell in it is filled with the merged value.`;
  }
  return `This sheet has ${formatCount(ranges.length)} merged ranges (${named}${more}). Before comparing, each range is unmerged and every cell in it is filled with the merged value.`;
}

/**
 * What Save setup says it did (decision F22): the file went into the folder, or, when Pramaan can't save into the
 * folder (read-only folder mode, or write access denied), to the Downloads folder, with what to do so the setup is
 * offered next time. `refreshLabel` is the folder panel's Rescan or Choose folder again button.
 */
export function savedSetupNotice(fileName: string, where: 'folder' | 'download', folderName: string, refreshLabel: string): string {
  if (where === 'folder') return `Saved ${fileName} to the folder ${folderName}.`;
  return `Saved ${fileName} to your Downloads folder, because Pramaan can't save into the folder ${folderName} here. To have it offered next time, move it into ${folderName} (replacing any older setup file there) and click ${refreshLabel}.`;
}

// ---------------------------------------------------------------------------------------------------------------
// Row filters (F31, design §7.1, §7.2)

/** At most this many missing values are named in a filter's line; the rest are shown as `…`. */
const MISSING_VALUES_NAMED = 5;

/** The warning for values that equal no cell of the column: the one-value form, or `k of n values …`. */
function missingValuesWarning(missing: readonly string[], given: number, column: string): string {
  const named = missing.map(cleanText);
  if (given === 1) return `${named[0]} is not in ${column}.`;
  const shown = named.slice(0, MISSING_VALUES_NAMED).join(', ') + (named.length > MISSING_VALUES_NAMED ? ', …' : '.');
  const count = `${formatCount(named.length)} of ${formatCount(given)} values ${named.length === 1 ? 'is' : 'are'}`;
  return `${count} not in ${column}: ${shown}`;
}

/**
 * The line under each filter (design §7.1), one per filter, in order. A filter that is not complete says what it
 * needs. Otherwise the line is the icon, then the warnings (the conflict, then the missing values), then the count
 * sentence, then the wildcard hint. `filters` are the same filters `check` was made for; each is counted on its own.
 */
export function filterEffectLines(check: FilterCheck, filters: readonly RowFilter[]): string[] {
  return check.filters.map((effect, index) => {
    if (effect.incomplete === 'column') return 'Choose a column.';
    if (effect.incomplete === 'value') return 'Enter a value.';
    const filter = filters[index]!;
    const column = filter.column ?? '';
    const warnings: string[] = [];
    if (effect.conflictsWith) {
      const { filter: other, value } = effect.conflictsWith;
      warnings.push(`Filter ${other} also needs ${column} to equal ${cleanText(value)}, so no row can pass both. Use In list to keep rows with either value.`);
    }
    if (effect.missingValues.length > 0) {
      warnings.push(missingValuesWarning(effect.missingValues, filterValues(filter).length, column));
    }
    const noRowPasses = effect.kept === 0 && check.rows > 0;
    const removesNone = effect.kept === check.rows;
    const count = noRowPasses
      ? `No row passes this filter. It removes all ${formatCount(check.rows)} ${plural(check.rows, 'row', 'rows')}.`
      : removesNone
        ? 'Removes no rows.'
        : `Keeps ${formatCount(effect.kept)} of ${formatCount(check.rows)} ${plural(check.rows, 'row', 'rows')}.`;
    const icon = warnings.length > 0 || noRowPasses ? '⚠' : removesNone ? 'ⓘ' : '✓';
    const hint = effect.wildcardHint ? ['Contains finds the text anywhere. %, *, _ and ? are not wildcards.'] : [];
    return [icon, ...warnings, count, ...hint].join(' ');
  });
}

/**
 * A side's total next to its heading (design §7.2): `All N rows` with no complete filter, `Keeps K of N rows` with the
 * side's complete filters together, or a warning when they keep no row (it does not block the run). `label` is the
 * side's label.
 */
export function filterTotalLine(check: FilterCheck, label: string): string {
  const rows = `${formatCount(check.rows)} ${plural(check.rows, 'row', 'rows')}`;
  if (!check.filters.some((effect) => effect.incomplete === null)) return `All ${rows}`;
  if (check.kept === 0 && check.rows > 0) return `⚠ The row filters keep no rows of ${label}.`;
  return `Keeps ${formatCount(check.kept)} of ${rows}`;
}
