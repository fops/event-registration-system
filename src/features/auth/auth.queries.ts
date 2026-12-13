import type { Knex } from 'knex';
import { TABLES } from '../../shared/constants/database.constants.js';

export async function findSessionData(db: Knex, sid: string): Promise<unknown> {
  const row = await db(TABLES.userSessions)
    .where({ sid })
    .andWhere('expires_at', '>', db.fn.now())
    .first('sess');

  return row?.sess;
}

export async function saveSession(
  db: Knex,
  sid: string,
  data: unknown,
  expiresAt: Date,
): Promise<void> {
  await db(TABLES.userSessions)
    .insert({ sid, sess: JSON.stringify(data), expires_at: expiresAt })
    .onConflict('sid')
    .merge();
}

export async function extendSession(db: Knex, sid: string, expiresAt: Date): Promise<void> {
  await db(TABLES.userSessions).where({ sid }).update({ expires_at: expiresAt });
}

export async function deleteSession(db: Knex, sid: string): Promise<void> {
  await db(TABLES.userSessions).where({ sid }).delete();
}

export async function deleteSessionsOfUser(db: Knex, userId: string): Promise<void> {
  await db(TABLES.userSessions).whereRaw("sess->>'userId' = ?", [userId]).delete();
}

export async function deleteExpiredSessions(db: Knex): Promise<void> {
  await db(TABLES.userSessions).where('expires_at', '<', db.fn.now()).delete();
}
