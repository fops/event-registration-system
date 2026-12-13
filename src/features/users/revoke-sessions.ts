import type { Knex } from 'knex';

/**
 * Deleting the rows is not enough: a request already in flight can write its session back. The
 * cut-off makes any session that started before now invalid wherever it comes from.
 */
export async function revokeSessions(db: Knex, userId: string): Promise<void> {
  await db('users').where({ id: userId }).update({ sessions_valid_after: new Date() });
  await db('user_sessions').whereRaw("sess->>'userId' = ?", [userId]).delete();
}
