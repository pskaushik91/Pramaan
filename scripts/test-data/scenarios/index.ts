import type { Scenario } from '../model';
import { mainScenarios } from './main';

/** Concatenation of the per-group scenario arrays (each authoring task adds its group here). */
export const scenarios: Scenario[] = [...mainScenarios];
