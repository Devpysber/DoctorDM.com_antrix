import { defineConfig } from 'vitest/config';

/** Unit tests that need no database (import normalisation rules). */
export default defineConfig({
  test: { include: ['import/**/*.spec.ts'] },
});
