import type { Knex } from 'knex';
import { AppError } from '../../../shared/errors/app-error.js';
import { isForeignKeyViolation, isUniqueViolation } from '../../../shared/errors/postgres.js';
import type { Context } from '../../../shared/types/context.types.js';
import { parse } from '../../../shared/validation/parse.js';
import { attendeeExists } from '../../attendees/attendee.queries.js';
import { lockSession } from '../../sessions/services/lock-session.js';
import { REGISTRATION_STATUS } from '../registration.constants.js';
import {
  confirmRegistration,
  findRegistrationForUpdate,
  insertRegistration,
} from '../registration.queries.js';
import { registerInput } from '../registration.schema.js';
import type { RegisterInput, RegistrationRow } from '../registration.types.js';
import { assertSeatCanBeTaken } from './seats.js';

function attendeeNotFound(cause?: unknown): AppError {
  return new AppError('ATTENDEE_NOT_FOUND', 'Attendee not found.', { cause });
}

function alreadyRegistered(cause?: unknown): AppError {
  const message = 'This attendee is already registered for the session.';

  return new AppError('ALREADY_REGISTERED', message, { cause });
}

async function createRegistration(
  trx: Knex.Transaction,
  values: RegisterInput,
): Promise<RegistrationRow> {
  try {
    const registration = await insertRegistration(trx, values);

    return registration;
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw alreadyRegistered(error);
    }

    // The session is locked, so the foreign key that failed is the attendee's.
    if (isForeignKeyViolation(error)) {
      throw attendeeNotFound(error);
    }

    throw error;
  }
}

export async function registerAttendee(
  { db, log }: Context,
  input: unknown,
): Promise<RegistrationRow> {
  const values = parse(registerInput, input);

  const registration = await db.transaction(async (trx) => {
    const { event, session } = await lockSession(trx, values.session_id);

    if (!(await attendeeExists(trx, values.attendee_id))) {
      throw attendeeNotFound();
    }

    const existing = await findRegistrationForUpdate(trx, values);

    if (existing?.status === REGISTRATION_STATUS.confirmed) {
      throw alreadyRegistered();
    }

    await assertSeatCanBeTaken(trx, event, session);

    // One row per attendee and session: registering again revives a cancelled one.
    if (existing) {
      const revived = await confirmRegistration(trx, existing.id, { restartRegisteredAt: true });

      return revived;
    }

    const created = await createRegistration(trx, values);

    return created;
  });

  log.info(
    { registrationId: registration.id, sessionId: values.session_id },
    'registration confirmed',
  );

  return registration;
}
