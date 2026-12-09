/* eslint-disable no-console -- deployment script */
/**
 * Applies the Prisma migration SQL files to a PGlite database, in order, once each.
 * Applied migrations are recorded in `_ddm_migrations`, so a persistent database only gets the
 * ones it has not seen. Each migration runs in its own transaction.
 */
import fs from 'node:fs';
import path from 'node:path';

export async function applyMigrations(db, migrationsDir, { log = console.log } = {}) {
  await db.exec(`CREATE TABLE IF NOT EXISTS _ddm_migrations (
    name text PRIMARY KEY,
    applied_at timestamptz NOT NULL DEFAULT now()
  )`);
  const { rows } = await db.query('SELECT name FROM _ddm_migrations');
  const done = new Set(rows.map((r) => r.name));
  const pending = fs
    .readdirSync(migrationsDir)
    .filter((d) => fs.existsSync(path.join(migrationsDir, d, 'migration.sql')) && !done.has(d))
    .sort();
  for (const name of pending) {
    log(`Applying migration ${name}`);
    const sql = fs.readFileSync(path.join(migrationsDir, name, 'migration.sql'), 'utf8');
    await db.transaction(async (tx) => {
      await tx.exec(sql);
      await tx.query('INSERT INTO _ddm_migrations (name) VALUES ($1)', [name]);
    });
  }
  return pending;
}
