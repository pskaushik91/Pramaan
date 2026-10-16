import type { Scenario } from '../model';
import { agScenarios } from './ag';
import { blScenarios } from './bl';
import { dtScenarios } from './dt';
import { duScenarios } from './du';
import { exScenarios } from './ex';
import { inScenarios } from './in';
import { kyScenarios } from './ky';
import { lbScenarios } from './lb';
import { mainScenarios } from './main';
import { nuScenarios } from './nu';
import { rfScenarios } from './rf';
import { rsScenarios } from './rs';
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
  ...rsScenarios,
  ...lbScenarios,
  ...exScenarios,
  ...rfScenarios,
];
