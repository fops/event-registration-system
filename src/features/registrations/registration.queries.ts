import type { Knex } from 'knex';
import { TABLES } from '../../shared/constants/database.constants.js';
import { REGISTRATION_STATUS } from './registration.constants.js';
import type { RegisterInput, RegistrationRow } from './registration.types.js';

const registrations = (db: Knex) => db<RegistrationRow>(TABLES.registrations);

function single(rows: RegistrationRow[]): RegistrationRow {
  const [row] = rows;

  if (!row) {
    throw new Error('Registration write returned no row');
  }

  return row;
}

export async function findRegistrationSessionId(db: Knex, id: string): Promise<string | undefined> {
  const registration = await registrations(db).where({ id }).first('session_id');

  return registration?.session_id;
}

export async function findRegistrationForUpdate(
  trx: Knex.Transaction,
  criteria: Partial<Pick<RegistrationRow, 'id' | 'session_id' | 'attendee_id'>>,
): Promise<RegistrationRow | undefined> {
  const registration = await registrations(trx).where(criteria).forUpdate().first();

  return registration;
}

export async function hasRegistrations(db: Knex, sessionId: string): Promise<boolean> {
  const registration = await registrations(db).where({ session_id: sessionId }).first('id');

  return Boolean(registration);
}

export async function countConfirmedBySession(
  db: Knex,
  sessionIds: string[],
): Promise<Map<string, number>> {
  if (sessionIds.length === 0) {
    return new Map();
  }

  const rows: { session_id: string; total: string }[] = await db(TABLES.registrations)
    .whereIn('session_id', sessionIds)
    .where({ status: REGISTRATION_STATUS.confirmed })
    .groupBy('session_id')
    .select('session_id')
    .count({ total: '*' });

  return new Map(rows.map((row) => [row.session_id, Number(row.total)]));
}

export async function insertRegistration(
  db: Knex,
  values: RegisterInput,
): Promise<RegistrationRow> {
  const rows = await registrations(db).insert(values).returning('*');

  return single(rows);
}

export async function confirmRegistration(
  db: Knex,
  id: string,
  options: { restartRegisteredAt?: boolean } = {},
): Promise<RegistrationRow> {
  const restarted = options.restartRegisteredAt ? { registered_at: db.fn.now() } : {};

  const rows = await registrations(db)
    .where({ id })
    .update({
      status: REGISTRATION_STATUS.confirmed,
      cancelled_at: null,
      updated_at: db.fn.now(),
      ...restarted,
    })
    .returning('*');

  return single(rows);
}

export async function markRegistrationCancelled(db: Knex, id: string): Promise<void> {
  await registrations(db).where({ id }).update({
    status: REGISTRATION_STATUS.cancelled,
    cancelled_at: db.fn.now(),
    updated_at: db.fn.now(),
  });
}
