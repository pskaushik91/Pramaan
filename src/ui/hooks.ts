/** Values the setup screen derives from the store: the selected sheets, their headers and the live key check. */
import { useMemo } from 'react';
import { keyCheck, type CheckSide, type KeyCheck, type KeyPair } from '../engine';
import { sideLabelsOf, type SideLabels, type SideNames } from './state/labels';
import { headerOptions, type SideKey } from './state/setup';
import { selectedSheet, useAppStore, type SheetEntry } from './store';

/**
 * The side labels of the files and sheets chosen on the setup screen, shortened as the screen shows them (decision
 * F26); null until both sides have a file and a sheet.
 */
/** The files and sheets chosen on the setup screen; null until both sides have a file and a sheet. */
export function useSetupNames(): SideNames | null {
  const c = useAppStore((state) => state.setup.comparison);
  const r = useAppStore((state) => state.setup.reference);
  return useMemo(
    () =>
      c.file && c.sheet && r.file && r.sheet ? { comparison: { file: c.file, sheet: c.sheet }, reference: { file: r.file, sheet: r.sheet } } : null,
    [c.file, c.sheet, r.file, r.sheet],
  );
}

export function useSideLabels(): SideLabels | null {
  const c = useAppStore((state) => state.setup.comparison);
  const r = useAppStore((state) => state.setup.reference);
  return useMemo(() => sideLabelsOf({ comparison: c, reference: r }, true), [c, r]);
}

export function useSelectedSheet(side: SideKey): SheetEntry | null {
  return useAppStore((state) => selectedSheet(state, side));
}

/** The headers a side's dropdowns offer: row 1 of the selected sheet (SPEC §4.3). */
export function useHeaderOptions(side: SideKey): string[] {
  const entry = useSelectedSheet(side);
  return useMemo(() => headerOptions(entry?.status === 'ready' && entry.headerMessage === null ? entry.headers : null), [entry]);
}

/** Both sides as the engine's checks need them, when both sheets are read and pass the header row checks. */
export function useCheckSides(): { comparison: CheckSide; reference: CheckSide } | null {
  const comparison = useSelectedSheet('comparison');
  const reference = useSelectedSheet('reference');
  const c = useAppStore((state) => state.setup.comparison);
  const r = useAppStore((state) => state.setup.reference);
  return useMemo(() => {
    if (comparison?.status !== 'ready' || reference?.status !== 'ready') return null;
    if (comparison.headerMessage !== null || reference.headerMessage !== null) return null;
    return {
      // Row filters reach the setup state in a later task (F31); until then the check runs without them.
      comparison: { sheet: comparison.sheet, aggregation: c.aggregation, duplicateHandling: c.duplicateHandling, filters: [] },
      reference: { sheet: reference.sheet, aggregation: r.aggregation, duplicateHandling: r.duplicateHandling, filters: [] },
    };
  }, [comparison, reference, c.aggregation, c.duplicateHandling, r.aggregation, r.duplicateHandling]);
}

/**
 * The live key check (SPEC §6.4). It recalculates whenever the files, sheets, Key Pairs, aggregation settings or
 * duplicate handling change, synchronously, so the line is current on the next paint.
 */
export function useKeyCheck(): KeyCheck | null {
  const sides = useCheckSides();
  const keyPairs = useAppStore((state) => state.setup.keyPairs);
  return useMemo(() => (sides ? cachedKeyCheck(sides, keyPairs) : null), [sides, keyPairs]);
}

/**
 * The last key check, shared by every component that shows part of it (the key check, the example key and the
 * Aggregation section), so a change is checked once, not once per component.
 */
let lastCheck: { inputs: unknown[]; check: KeyCheck | null } | null = null;

function cachedKeyCheck(sides: { comparison: CheckSide; reference: CheckSide }, keyPairs: readonly KeyPair[]): KeyCheck | null {
  const { comparison: c, reference: r } = sides;
  const inputs = [c.sheet, c.aggregation, c.duplicateHandling, r.sheet, r.aggregation, r.duplicateHandling, keyPairs];
  if (lastCheck && lastCheck.inputs.every((input, i) => input === inputs[i])) return lastCheck.check;
  const check = keyCheck(sides, keyPairs);
  lastCheck = { inputs, check };
  return check;
}
