/**
 * The scenario IDs of the Phase 2 acceptance list (SPEC §12): IN-21, DU-04 to DU-08, AG-01 to AG-15, and every NU,
 * TX, DT, BL and ST scenario.
 */
const range = (prefix: string, from: number, to: number) =>
  Array.from({ length: to - from + 1 }, (_, i) => `${prefix}-${String(from + i).padStart(2, '0')}`);

export const PHASE_2_IDS: readonly string[] = [
  'IN-21',
  ...range('DU', 4, 8),
  ...range('AG', 1, 15),
  ...range('NU', 1, 14),
  ...range('TX', 1, 6),
  ...range('DT', 1, 10),
  ...range('BL', 1, 7),
  ...range('ST', 1, 2),
];
