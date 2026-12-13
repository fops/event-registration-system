import type { Knex } from 'knex';
import { TABLES } from '../../shared/constants/database.constants.js';
import type { AttendeeInput } from './attendee.types.js';

export async function attendeeExists(db: Knex, id: string): Promise<boolean> {
  const attendee = await db(TABLES.attendees).where({ id }).first('id');

  return Boolean(attendee);
}

export async function insertAttendee(db: Knex, values: AttendeeInput): Promise<string> {
  const [row] = await db(TABLES.attendees).insert(values).returning('id');

  return row.id;
}

/** Returns the number of rows changed, so the caller can tell a missing attendee apart. */
export async function updateAttendeeById(
  db: Knex,
  id: string,
  values: AttendeeInput,
): Promise<number> {
  const changed = await db(TABLES.attendees)
    .where({ id })
    .update({ ...values, updated_at: db.fn.now() });

  return changed;
}

export async function deleteAttendeeById(db: Knex, id: string): Promise<number> {
  const deleted = await db(TABLES.attendees).where({ id }).delete();

  return deleted;
}
