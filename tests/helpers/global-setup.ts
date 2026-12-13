import { createDatabase } from '../../src/infrastructure/database/connection.js';
import { runMigrations } from '../../src/infrastructure/database/run-migrations.js';
import { TEST_DATABASE_URL } from './database.js';

/** Rebuilds the test schema, which also proves the migrations apply to an empty database. */
export default async function setup(): Promise<void> {
  if (!new URL(TEST_DATABASE_URL).pathname.endsWith('_test')) {
    throw new Error('Refusing to reset a database whose name does not end in "_test"');
  }

  const db = createDatabase({ url: TEST_DATABASE_URL, poolMax: 1 });

  try {
    await db.raw('DROP SCHEMA public CASCADE; CREATE SCHEMA public');
    await runMigrations(db);
  } finally {
    await db.destroy();
  }
}
