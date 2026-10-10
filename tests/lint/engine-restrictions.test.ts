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
  ];

  it.each(banned)('reports %s', async (_label, code, rule) => {
    const messages = await messagesFor(code);
    expect(ruleIds(messages)).toContain(rule);
  });

  it('accepts plain code', async () => {
    expect(await messagesFor('export const d = 1 + 1;')).toEqual([]);
  });
});
