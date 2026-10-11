import type { Scenario } from '../model';
import { agScenarios } from './ag';
import { blScenarios } from './bl';
import { dtScenarios } from './dt';
import { duScenarios } from './du';
import { inScenarios } from './in';
import { kyScenarios } from './ky';
import { mainScenarios } from './main';
import { nuScenarios } from './nu';
import { stScenarios } from './st';
import { txScenarios } from './tx';
import { uiScenarios } from './ui';

/** Concatenation of the per-group scenario arrays (each authoring task adds its group here). */
export const scenarios: Scenario[] = [
  ...mainScenarios,
  ...inScenarios,
  ...kyScenarios,
  ...duScenarios,
  ...agScenarios,
  ...nuScenarios,
  ...txScenarios,
  ...dtScenarios,
  ...blScenarios,
  ...stScenarios,
  ...uiScenarios,
];
