import knex, { type Knex } from 'knex';
import type { ClientConfig } from 'pg';
import { DATABASE_TIMEOUTS } from '../../shared/constants/database.constants.js';

export type Database = Knex;

export function createDatabase(options: {
  url: string;
  poolMax: number;
  lockTimeoutMs?: number;
}): Database {
  // Nothing may wait forever: a stuck lock or query fails one request, not the whole pool.
  const connection: ClientConfig = {
    connectionString: options.url,
    connectionTimeoutMillis: DATABASE_TIMEOUTS.connectMs,
    statement_timeout: DATABASE_TIMEOUTS.statementMs,
    lock_timeout: options.lockTimeoutMs ?? DATABASE_TIMEOUTS.lockMs,
    idle_in_transaction_session_timeout: DATABASE_TIMEOUTS.idleInTransactionMs,
  };

  return knex({
    client: 'pg',
    // By default Knex copies the bound values (names, emails, hashes) into error messages.
    compileSqlOnError: false,
    connection: connection as Knex.StaticConnectionConfig,
    // min 0 lets a serverless database (Neon) suspend when the app is idle.
    pool: {
      min: 0,
      max: options.poolMax,
      idleTimeoutMillis: DATABASE_TIMEOUTS.idleConnectionMs,
    },
    acquireConnectionTimeout: DATABASE_TIMEOUTS.acquireMs,
  });
}
