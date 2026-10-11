import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts', 'tests/engine/**/*.test.ts', 'tests/test-data/**/*.test.ts', 'tests/lint/**/*.test.ts', 'tests/tooling/**/*.test.ts', 'tests/ui/**/*.test.ts', 'tests/export/**/*.test.ts'],
  },
});
