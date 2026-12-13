import type { Knex } from 'knex';
import { TABLES } from '../../shared/constants/database.constants.js';
import { ROW_LOCK } from './event.constants.js';
import type { EventRow, RowLock } from './event.types.js';

const events = (db: Knex) => db<EventRow>(TABLES.events);

export async function findEventById(db: Knex, id: string): Promise<EventRow | undefined> {
  const event = await events(db).where({ id }).first();

  return event;
}

export async function findEventRowForLock(
  trx: Knex.Transaction,
  id: string,
  lock: RowLock,
): Promise<EventRow | undefined> {
  const query = events(trx).where({ id }).first();
  const locked = lock === ROW_LOCK.share ? query.forShare() : query.forUpdate();
  const event = await locked;

  return event;
}

export async function insertEvent(db: Knex, values: Partial<EventRow>): Promise<EventRow> {
  const [event] = await events(db).insert(values).returning('*');

  if (!event) {
    throw new Error('Insert returned no row');
  }

  return event;
}

export async function updateEventById(
  db: Knex,
  id: string,
  values: Partial<EventRow>,
): Promise<EventRow> {
  const [event] = await events(db)
    .where({ id })
    .update({ ...values, updated_at: db.fn.now() })
    .returning('*');

  if (!event) {
    throw new Error('Update returned no row');
  }

  return event;
}

export async function deleteEventById(db: Knex, id: string): Promise<void> {
  await events(db).where({ id }).delete();
}
