import { defineConfig } from 'vitest/config';

/**
 * Database integration tests. They run against TEST_DATABASE_URL (never DATABASE_URL),
 * apply all migrations, reset the data and load the labelled sample seed first.
 */
export default defineConfig({
  test: {
    include: ['test/**/*.int-spec.ts'],
    globalSetup: ['test/global-setup.ts'],
    fileParallelism: false,
    testTimeout: 20_000,
    hookTimeout: 120_000,
  },
});
