import { ESLint } from 'eslint';
import { describe, expect, it } from 'vitest';

const eslint = new ESLint({ overrideConfigFile: 'eslint.config.js' });

async function messagesFor(code: string): Promise<string[]> {
  const [result] = await eslint.lintText(code, { filePath: 'src/engine/__probe__.ts' });
  return result.messages.map((m) => `${m.ruleId}: ${m.message}`);
}

function ruleIds(messages: string[]): string[] {
  return messages.map((m) => m.split(':')[0]);
}

describe('engine lint restrictions', () => {
  const banned: [string, string, string][] = [
    ['Date.parse', "Date.parse('x');", 'no-restricted-syntax'],
    ['new Date(string)', "new Date('2027-03-15');", 'no-restricted-syntax'],
    ['toLocaleString', '(1).toLocaleString();', 'no-restricted-syntax'],
    ['Intl', 'new Intl.NumberFormat();', 'no-restricted-globals'],
    ['window', 'window.alert;', 'no-restricted-globals'],
    ['import from the UI layer', "import x from '../ui/App';\nexport { x };", 'no-restricted-imports'],
    // Holes found in the final Phase 0 review: barrels, Date in any form, globalThis/self access, localeCompare.
    ['import from the UI barrel', "import x from '../ui';\nexport { x };", 'no-restricted-imports'],
    ['import from the folder barrel', "import x from '../folder';\nexport { x };", 'no-restricted-imports'],
    ['import from the folder layer', "import x from '../folder/live';\nexport { x };", 'no-restricted-imports'],
    ['new Date(y, m, d)', 'new Date(2027, 2, 15);', 'no-restricted-syntax'],
    ['new Date()', 'new Date();', 'no-restricted-syntax'],
    ['new globalThis.Date(...)', 'new globalThis.Date(0);', 'no-restricted-syntax'],
    ['globalThis.Date.parse', "globalThis.Date.parse('x');", 'no-restricted-syntax'],
    ['Date.parse passed as a value', "['x'].map(Date.parse);", 'no-restricted-syntax'],
    ['localeCompare', "'a'.localeCompare('b');", 'no-restricted-syntax'],
    ['toLocaleUpperCase', "'a'.toLocaleUpperCase();", 'no-restricted-syntax'],
    ['globalThis.Intl', 'globalThis.Intl;', 'no-restricted-syntax'],
    ["globalThis['Intl']", "globalThis['Intl'];", 'no-restricted-syntax'],
    ['globalThis.window', 'globalThis.window;', 'no-restricted-syntax'],
    ['self.document', 'self.document;', 'no-restricted-syntax'],
  ];

  it.each(banned)('reports %s', async (_label, code, rule) => {
    const messages = await messagesFor(code);
    expect(ruleIds(messages)).toContain(rule);
  });

  it('accepts plain code', async () => {
    expect(await messagesFor('export const d = 1 + 1;')).toEqual([]);
  });

  it('accepts Date.UTC arithmetic and imports from inside the engine', async () => {
    expect(await messagesFor('export const ms = Date.UTC(2027, 2, 15);')).toEqual([]);
    expect(await messagesFor("import { a } from './keys';\nimport { b } from '../engine/values';\nexport { a, b };")).toEqual([]);
  });
});
