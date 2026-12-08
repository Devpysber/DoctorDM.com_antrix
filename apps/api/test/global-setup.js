/** Reset the test database (migrations + reference + [SAMPLE] data) once before the suite. */
const { execSync } = require('node:child_process');

module.exports = async () => {
  execSync('pnpm --filter @doctordm/database test:reset', { stdio: 'pipe' });
};
