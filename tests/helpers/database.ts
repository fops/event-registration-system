import { pino } from 'pino';
import { createDatabase, type Database } from '../../src/infrastructure/database/connection.js';
import type { Context } from '../../src/shared/types/context.types.js';

export const TEST_DATABASE_URL =
  process.env.TEST_DATABASE_URL ?? 'postgres://app:app@localhost:54320/events_test';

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
