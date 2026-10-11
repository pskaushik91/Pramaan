import { defineConfig, globalIgnores } from 'eslint/config';
import reactHooks from 'eslint-plugin-react-hooks';
import tseslint from 'typescript-eslint';

/** Browser and locale globals the engine must not touch, directly or through `globalThis` / `self`. */
const RESTRICTED_GLOBALS = ['window', 'document', 'navigator', 'localStorage', 'sessionStorage', 'showDirectoryPicker', 'Intl', 'self'];
const GLOBALS_RE = `/^(${RESTRICTED_GLOBALS.join('|')})$/`;

export default defineConfig([
  globalIgnores([
    'node_modules/',
    'dist/',
    'dist-e2e/',
    'coverage/',
    'playwright-report/',
    'test-results/',
    '.venv/',
    '.superpowers/',
    'test-data/',
  ]),
  tseslint.configs.recommended,
  reactHooks.configs.flat.recommended,
  {
    // Engine isolation (CLAUDE.md, SPEC §11): pure TypeScript, no DOM, no UI or
    // folder-layer imports, no locale-dependent or timezone-dependent APIs.
    files: ['src/engine/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['**/ui', '**/ui/**', '**/folder', '**/folder/**'],
              message: 'The engine must not import from the UI or folder layers.',
            },
            { group: ['react', 'react-dom', 'react-dom/*', 'react/*', '@mantine/*'], message: 'The engine must not import UI libraries.' },
          ],
        },
      ],
      'no-restricted-globals': [
        'error',
        ...RESTRICTED_GLOBALS.map((name) => ({ name, message: 'Not allowed in the engine (no DOM, no locale APIs).' })),
      ],
      'no-restricted-syntax': [
        'error',
        {
          // Date.parse, globalThis.Date.parse, and Date.parse passed as a value.
          selector: "MemberExpression[property.name='parse'][object.name='Date'], MemberExpression[property.name='parse'][object.property.name='Date']",
          message: 'Date.parse is banned in the engine (SPEC §8.3: text dates are read only by the explicit rules).',
        },
        {
          selector: "NewExpression[callee.name='Date'], NewExpression[callee.property.name='Date']",
          message: 'new Date(...) is banned in the engine; represent dates as year/month/day or day numbers (Date.UTC arithmetic is allowed).',
        },
        {
          selector: "CallExpression[callee.property.name=/^(toLocale|localeCompare$)/]",
          message: 'Locale-dependent formatting and comparison are banned in the engine; use them only for on-screen formatting.',
        },
        {
          selector: `MemberExpression[object.name=/^(globalThis|self)$/][property.name=${GLOBALS_RE}], MemberExpression[object.name=/^(globalThis|self)$/][property.value=${GLOBALS_RE}]`,
          message: 'Not allowed in the engine (no DOM, no locale APIs), including through globalThis or self.',
        },
      ],
    },
  },
]);
