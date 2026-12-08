/** Integration tests: boot the Nest app against the test database (TEST_DATABASE_URL). */
module.exports = {
  testEnvironment: 'node',
  rootDir: '.',
  testRegex: '.*\\.e2e-spec\\.ts$',
  globalSetup: '<rootDir>/global-setup.js',
  setupFiles: ['<rootDir>/env-setup.js'],
  testTimeout: 30000,
  transform: {
    '^.+\\.ts$': [
      '@swc/jest',
      {
        jsc: {
          parser: { syntax: 'typescript', decorators: true },
          transform: { legacyDecorator: true, decoratorMetadata: true },
        },
      },
    ],
  },
};
