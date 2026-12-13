import type { Knex } from 'knex';

export async function countConfirmedBySession(
  db: Knex,
  sessionIds: string[],
): Promise<Map<string, number>> {
  if (sessionIds.length === 0) return new Map();
  const rows: { session_id: string; total: string }[] = await db('registrations')
    .whereIn('session_id', sessionIds)
    .where({ status: 'confirmed' })
    .groupBy('session_id')
    .select('session_id')
    .count({ total: '*' });
  return new Map(rows.map((row) => [row.session_id, Number(row.total)]));
}

/** Only meaningful for a decision while the caller holds the session lock. */
export async function countConfirmed(trx: Knex, sessionId: string): Promise<number> {
  const counts = await countConfirmedBySession(trx, [sessionId]);
  return counts.get(sessionId) ?? 0;
}
