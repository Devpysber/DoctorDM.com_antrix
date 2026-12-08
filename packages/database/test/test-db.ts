import { config } from 'dotenv';
import path from 'node:path';

config({ path: path.resolve(__dirname, '../../../.env'), quiet: true });

/** The test database URL. Refuses to fall back to DATABASE_URL so tests never wipe dev data. */
export function testDatabaseUrl(): string {
  const url = process.env.TEST_DATABASE_URL;
  if (!url) throw new Error('TEST_DATABASE_URL is not set');
  if (url === process.env.DATABASE_URL)
    throw new Error('TEST_DATABASE_URL must differ from DATABASE_URL');
  if (process.env.NODE_ENV === 'production')
    throw new Error('Refusing to run database tests with NODE_ENV=production');
  return url;
}
