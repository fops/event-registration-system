import type { Knex } from 'knex';
import { AppError } from '../../shared/errors/app-error.js';
import { lockSession } from '../sessions/lock-session.js';
import type { RegistrationRow } from './registration.schema.js';

const notFound = () => new AppError('REGISTRATION_NOT_FOUND', 'Registration not found.');

/** Keeps the event -> session -> registration lock order, then reads the current row. */
export async function lockRegistration(trx: Knex.Transaction, registrationId: string) {
  const reference = await trx<RegistrationRow>('registrations')
    .where({ id: registrationId })
    .first('session_id');
  if (!reference) throw notFound();

  const locked = await lockSession(trx, reference.session_id);
  const registration = await trx<RegistrationRow>('registrations')
    .where({ id: registrationId })
    .forUpdate()
    .first();
  if (!registration) throw notFound();
  return { ...locked, registration };
}
