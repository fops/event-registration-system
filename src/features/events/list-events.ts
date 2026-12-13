import type { Database } from '../../infrastructure/database/connection.js';

/** One grouped query for a whole page of events, to avoid N+1. */
export async function countSessionsByEvent(
  db: Database,
  eventIds: string[],
): Promise<Map<string, number>> {
  if (eventIds.length === 0) return new Map();
  const rows: { event_id: string; total: string }[] = await db('sessions')
    .whereIn('event_id', eventIds)
    .groupBy('event_id')
    .select('event_id')
    .count({ total: '*' });
  return new Map(rows.map((row) => [row.event_id, Number(row.total)]));
}
