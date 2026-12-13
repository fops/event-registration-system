import type { Database } from '../../infrastructure/database/connection.js';

/**
 * Counts one request against today's application-wide budget. The single upsert is atomic, and
 * the count survives restarts of the free-tier instance.
 */
export async function consumeDailyBudget(db: Database, limit: number): Promise<boolean> {
  const result = await db.raw<{ rowCount: number }>(
    `INSERT INTO ai_usage (day, request_count)
     SELECT (now() AT TIME ZONE 'utc')::date, 1 WHERE ? > 0
     ON CONFLICT (day) DO UPDATE SET request_count = ai_usage.request_count + 1
     WHERE ai_usage.request_count < ?
     RETURNING request_count`,
    [limit, limit],
  );
  return result.rowCount === 1;
}
