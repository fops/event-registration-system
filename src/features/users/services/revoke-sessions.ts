import type { Knex } from 'knex';
import { deleteSessionsOfUser } from '../../auth/auth.queries.js';
import { setSessionsValidAfter } from '../user.queries.js';

/**
 * Deleting the rows is not enough: a request already in flight can write its session back. The
 * cut-off makes any session that started before now invalid wherever it comes from.
 */
export async function revokeSessions(db: Knex, userId: string): Promise<void> {
  await setSessionsValidAfter(db, userId, new Date());
  await deleteSessionsOfUser(db, userId);
}
