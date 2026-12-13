import type { Knex } from 'knex';

export async function revokeSessions(db: Knex, userId: string): Promise<void> {
  await db('user_sessions').whereRaw("sess->>'userId' = ?", [userId]).delete();
}
