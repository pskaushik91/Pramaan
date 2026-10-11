/** The scenario IDs of the Phase 1 acceptance list (SPEC §12): IN-01 to IN-20, IN-22 to IN-25, KY-01 to KY-13, DU-01 to DU-03. */
const range = (prefix: string, from: number, to: number, skip: number[] = []) =>
  Array.from({ length: to - from + 1 }, (_, i) => from + i)
    .filter((n) => !skip.includes(n))
    .map((n) => `${prefix}-${String(n).padStart(2, '0')}`);

export const PHASE_1_IDS: readonly string[] = [...range('IN', 1, 25, [21]), ...range('KY', 1, 13), ...range('DU', 1, 3)];
