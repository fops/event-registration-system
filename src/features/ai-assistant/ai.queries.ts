import type { Knex } from 'knex';
import { TABLES } from '../../shared/constants/database.constants.js';

/** One atomic upsert: counts a request only while today's total is below the limit. */
export async function incrementDailyUsage(db: Knex, limit: number): Promise<boolean> {
  const result = await db.raw<{ rowCount: number }>(
    `INSERT INTO ${TABLES.aiUsage} (day, request_count)
     SELECT (now() AT TIME ZONE 'utc')::date, 1 WHERE ? > 0
     ON CONFLICT (day) DO UPDATE SET request_count = ${TABLES.aiUsage}.request_count + 1
     WHERE ${TABLES.aiUsage}.request_count < ?
     RETURNING request_count`,
    [limit, limit],
  );

  return result.rowCount === 1;
}
