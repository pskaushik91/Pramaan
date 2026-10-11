/**
 * The export workbook's file name (SPEC §9.4): `<ComparisonFileName>_vs_<ReferenceFileName>_YYYYMMDD_HHMM.xlsx`, with
 * `_2`, `_3` and so on added before `.xlsx` when a file with that name already exists in the folder.
 */

/** A local date and time, as the clock showed it when Export to Excel was clicked. */
export interface LocalTime {
  year: number;
  /** 1-12 */
  month: number;
  day: number;
  hours: number;
  minutes: number;
}

const pad2 = (n: number) => String(n).padStart(2, '0');

/** A file name without its extension (convention C15): `Comparison.xlsx` → `Comparison`. */
export function withoutExtension(fileName: string): string {
  return fileName.replace(/\.[^.]+$/, '');
}

/** `Comparison_vs_Reference_20270401_0930`: the name before any `_2` suffix and the `.xlsx` extension. */
export function exportBaseName(comparisonFile: string, referenceFile: string, at: LocalTime): string {
  const stamp = `${String(at.year).padStart(4, '0')}${pad2(at.month)}${pad2(at.day)}_${pad2(at.hours)}${pad2(at.minutes)}`;
  return `${withoutExtension(comparisonFile)}_vs_${withoutExtension(referenceFile)}_${stamp}`;
}

/** The n-th name for a base name: `<base>.xlsx` for the first, then `<base>_2.xlsx`, `<base>_3.xlsx`, … */
export function numberedExportName(base: string, n: number): string {
  return n <= 1 ? `${base}.xlsx` : `${base}_${n}.xlsx`;
}

/** The first numbered name for which `exists` is false. */
export async function freeExportName(base: string, exists: (name: string) => Promise<boolean>): Promise<string> {
  for (let n = 1; ; n++) {
    const name = numberedExportName(base, n);
    if (!(await exists(name))) return name;
  }
}
