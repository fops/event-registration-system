import type { Context } from '../../shared/context.js';
import { AppError } from '../../shared/errors/app-error.js';
import { isForeignKeyViolation, isUniqueViolation } from '../../shared/errors/postgres.js';
import { parse } from '../../shared/validation/parse.js';
import { lockSession } from '../sessions/lock-session.js';
import { assertSeatCanBeTaken } from './registration.rules.js';
import { type RegistrationRow, registerInput } from './registration.schema.js';

const attendeeNotFound = (cause?: unknown) =>
  new AppError('ATTENDEE_NOT_FOUND', 'Attendee not found.', { cause });

const alreadyRegistered = (cause?: unknown) =>
  new AppError('ALREADY_REGISTERED', 'This attendee is already registered for the session.', {
    cause,
  });

export async function registerAttendee(
  { db, log }: Context,
  input: unknown,
): Promise<RegistrationRow> {
  const { session_id, attendee_id } = parse(registerInput, input);

  const registration = await db.transaction(async (trx) => {
    const { event, session } = await lockSession(trx, session_id);
    if (!(await trx('attendees').where({ id: attendee_id }).first('id'))) {
      throw attendeeNotFound();
    }
    const existing = await trx<RegistrationRow>('registrations')
      .where({ session_id, attendee_id })
      .forUpdate()
      .first();
    if (existing?.status === 'confirmed') throw alreadyRegistered();

    await assertSeatCanBeTaken(trx, event, session);

    // One row per attendee and session: registering again revives a cancelled one.
    const write = existing
      ? trx<RegistrationRow>('registrations')
          .where({ id: existing.id })
          .update({
            status: 'confirmed',
            cancelled_at: null,
            registered_at: trx.fn.now(),
            updated_at: trx.fn.now(),
          })
          .returning('*')
      : trx<RegistrationRow>('registrations').insert({ session_id, attendee_id }).returning('*');
    const [row] = await write.catch((error: unknown) => {
      if (isUniqueViolation(error)) throw alreadyRegistered(error);
      // The session is locked, so the foreign key that failed is the attendee's.
      if (isForeignKeyViolation(error)) throw attendeeNotFound(error);
      throw error;
    });
    if (!row) throw new Error('Registration write returned no row');
    return row;
  });

  log.info({ registrationId: registration.id, sessionId: session_id }, 'registration confirmed');
  return registration;
}
