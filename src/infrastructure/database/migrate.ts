import { createDatabase } from './connection.js';
import { runMigrations } from './run-migrations.js';

const url = process.env.DATABASE_URL;

if (!url) {
  throw new Error('DATABASE_URL is required');
}

const db = createDatabase({ url, poolMax: 1 });

try {
  const applied = await runMigrations(db);
  console.log(applied.length ? `Applied: ${applied.join(', ')}` : 'Database is up to date');
} finally {
  await db.destroy();
}
