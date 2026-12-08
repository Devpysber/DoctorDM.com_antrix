import { defineConfig } from 'vitest/config';

/** Unit tests that need no database (import normalisation rules, IndexNow client). */
export default defineConfig({
  test: { include: ['import/**/*.spec.ts', 'src/**/*.spec.ts'] },
});
