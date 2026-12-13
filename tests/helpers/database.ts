import { pino } from 'pino';
import { createDatabase, type Database } from '../../src/infrastructure/database/connection.js';
import type { Context } from '../../src/shared/types/context.types.js';
import { DATABASE_SERVER } from './local-env.js';

export const TEST_DATABASE_URL = process.env.TEST_DATABASE_URL ?? `${DATABASE_SERVER}/events_test`;

export const silentLog = pino({ level: 'silent' });

/** Enough connections for concurrent requests to really hold separate transactions. */
export function testContext(): Context {
  return { db: createDatabase({ url: TEST_DATABASE_URL, poolMax: 20 }), log: silentLog };
}

export async function truncateAll(db: Database): Promise<void> {
  await db.raw(
    'TRUNCATE registrations, sessions, events, attendees, users, user_sessions, ai_usage',
  );
}
