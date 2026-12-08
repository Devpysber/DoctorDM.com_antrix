/** CLI used by other packages' integration tests: `pnpm --filter @doctordm/database test:reset`. */
import { resetTestDatabase } from './global-setup';

resetTestDatabase().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
