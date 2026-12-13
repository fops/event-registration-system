import type { Knex } from 'knex';
import { TABLES } from '../../shared/constants/database.constants.js';
import type { SessionRow, TimeWindow } from './session.types.js';

const sessions = (db: Knex) => db<SessionRow>(TABLES.sessions);

export async function findSessionEventId(db: Knex, id: string): Promise<string | undefined> {
  const session = await sessions(db).where({ id }).first('event_id');

  return session?.event_id;
}

export async function findSessionForUpdate(
  trx: Knex.Transaction,
  id: string,
): Promise<SessionRow | undefined> {
  const session = await sessions(trx).where({ id }).forUpdate().first();

  return session;
}

export async function listSessionsOfEvent(db: Knex, eventId: string): Promise<SessionRow[]> {
  const rows = await sessions(db).where({ event_id: eventId }).orderBy(['starts_at', 'title']);

  return rows;
}

export async function findAnySessionOfEvent(
  db: Knex,
  eventId: string,
  options: { excluding?: string } = {},
): Promise<{ id: string } | undefined> {
  const query = sessions(db).where({ event_id: eventId });

  if (options.excluding) {
    query.whereNot({ id: options.excluding });
  }

  const session = await query.first('id');

  return session;
}

export async function findSessionOutsideWindow(
  db: Knex,
  eventId: string,
  window: TimeWindow,
): Promise<{ title: string } | undefined> {
  const session = await sessions(db)
    .where({ event_id: eventId })
    .andWhere((query) => {
      query.where('starts_at', '<', window.starts_at).orWhere('ends_at', '>', window.ends_at);
    })
    .first('title');

  return session;
}

export async function countSessionsByEvent(
  db: Knex,
  eventIds: string[],
): Promise<Map<string, number>> {
  if (eventIds.length === 0) {
    return new Map();
  }

  const rows: { event_id: string; total: string }[] = await db(TABLES.sessions)
    .whereIn('event_id', eventIds)
    .groupBy('event_id')
    .select('event_id')
    .count({ total: '*' });

  return new Map(rows.map((row) => [row.event_id, Number(row.total)]));
}

export async function findSessionCapacities(
  db: Knex,
  ids: string[],
): Promise<{ id: string; capacity: number }[]> {
  const rows = await sessions(db).whereIn('id', ids).select('id', 'capacity');

  return rows;
}

export async function insertSession(db: Knex, values: Partial<SessionRow>): Promise<SessionRow> {
  const [session] = await sessions(db).insert(values).returning('*');

  if (!session) {
    throw new Error('Insert returned no row');
  }

  return session;
}

export async function updateSessionById(
  db: Knex,
  id: string,
  values: Partial<SessionRow>,
): Promise<SessionRow> {
  const [session] = await sessions(db)
    .where({ id })
    .update({ ...values, updated_at: db.fn.now() })
    .returning('*');

  if (!session) {
    throw new Error('Update returned no row');
  }

  return session;
}

export async function deleteSessionById(db: Knex, id: string): Promise<void> {
  await sessions(db).where({ id }).delete();
}
