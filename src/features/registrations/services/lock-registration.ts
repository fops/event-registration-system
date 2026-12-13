import type { Knex } from 'knex';
import { AppError } from '../../../shared/errors/app-error.js';
import { lockSession } from '../../sessions/services/lock-session.js';
import { findRegistrationForUpdate, findRegistrationSessionId } from '../registration.queries.js';

function notFound(): AppError {
  return new AppError('REGISTRATION_NOT_FOUND', 'Registration not found.');
}

/** Keeps the event -> session -> registration lock order, then reads the current row. */
export async function lockRegistration(trx: Knex.Transaction, registrationId: string) {
  const sessionId = await findRegistrationSessionId(trx, registrationId);

  if (!sessionId) {
    throw notFound();
  }

  const locked = await lockSession(trx, sessionId);
  const registration = await findRegistrationForUpdate(trx, { id: registrationId });

  if (!registration) {
    throw notFound();
  }

  return { ...locked, registration };
}
