import type { Knex } from 'knex';
import type { Database } from './connection.js';
import * as initialSchema from './migrations/001-initial-schema.js';

// An explicit list keeps migration names identical in TypeScript and compiled runs.
const MIGRATIONS: Record<string, Knex.Migration> = {
  '001-initial-schema': initialSchema,
};

const migrationSource: Knex.MigrationSource<string> = {
  getMigrations: async () => Object.keys(MIGRATIONS),
  getMigrationName: (name) => name,
  getMigration: async (name) => {
    const migration = MIGRATIONS[name];
    if (!migration) throw new Error(`Unknown migration ${name}`);
    return migration;
  },
};

export async function runMigrations(db: Database): Promise<string[]> {
  const [, applied] = await db.migrate.latest({ migrationSource });
  return applied;
}
