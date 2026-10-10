import { defineConfig, globalIgnores } from 'eslint/config';
import reactHooks from 'eslint-plugin-react-hooks';
import tseslint from 'typescript-eslint';

export default defineConfig([
  globalIgnores([
    'node_modules/',
    'dist/',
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
            { group: ['**/ui/**', '**/folder/**'], message: 'The engine must not import from the UI or folder layers.' },
            { group: ['react', 'react-dom', 'react-dom/*', 'react/*', '@mantine/*'], message: 'The engine must not import UI libraries.' },
          ],
        },
      ],
      'no-restricted-globals': [
        'error',
        ...['window', 'document', 'navigator', 'localStorage', 'sessionStorage', 'showDirectoryPicker', 'Intl'].map(
          (name) => ({ name, message: 'Not allowed in the engine (no DOM, no locale APIs).' }),
        ),
      ],
      'no-restricted-syntax': [
        'error',
        {
          selector: "CallExpression[callee.object.name='Date'][callee.property.name='parse']",
          message: 'Date.parse is banned in the engine (SPEC §8.3: text dates are read only by the explicit rules).',
        },
        {
          selector: "NewExpression[callee.name='Date'][arguments.length=1]",
          message: 'new Date(value) is banned in the engine; represent dates as year/month/day or day numbers.',
        },
        {
          selector: "CallExpression[callee.property.name=/^toLocale(Date|Time)?String$/]",
          message: 'Locale formatting is banned in the engine; use it only for on-screen formatting.',
        },
      ],
    },
  },
]);
