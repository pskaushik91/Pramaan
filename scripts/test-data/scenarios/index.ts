import type { Scenario } from '../model';
import { agScenarios } from './ag';
import { duScenarios } from './du';
import { inScenarios } from './in';
import { kyScenarios } from './ky';
import { mainScenarios } from './main';
import { nuScenarios } from './nu';
import { txScenarios } from './tx';

/** Concatenation of the per-group scenario arrays (each authoring task adds its group here). */
export const scenarios: Scenario[] = [
  ...mainScenarios,
  ...inScenarios,
  ...kyScenarios,
  ...duScenarios,
  ...agScenarios,
  ...nuScenarios,
  ...txScenarios,
];
