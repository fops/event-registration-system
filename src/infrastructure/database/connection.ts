import knex, { type Knex } from 'knex';

export type Database = Knex;

export function createDatabase(options: { url: string; poolMax: number }): Database {
  return knex({
    client: 'pg',
    connection: { connectionString: options.url, connectionTimeoutMillis: 10_000 },
    // min 0 lets a serverless database (Neon) suspend when the app is idle.
    pool: { min: 0, max: options.poolMax, idleTimeoutMillis: 10_000 },
    acquireConnectionTimeout: 15_000,
  });
}
