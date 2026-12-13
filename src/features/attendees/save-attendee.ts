import type { Context } from '../../shared/context.js';
import { AppError } from '../../shared/errors/app-error.js';
import { isUniqueViolation } from '../../shared/errors/postgres.js';
import { parse, uuid } from '../../shared/validation/parse.js';
import { attendeeInput } from './attendee.schema.js';

function rejectDuplicateEmail(error: unknown): never {
  if (!isUniqueViolation(error)) throw error;
  throw new AppError('EMAIL_TAKEN', 'Another attendee already uses this email address.', {
    cause: error,
    fields: { email: 'is already in use' },
  });
}

export async function createAttendee({ db, log }: Context, input: unknown): Promise<string> {
  const values = parse(attendeeInput, input);
  const [row] = await db('attendees').insert(values).returning('id').catch(rejectDuplicateEmail);
  log.info({ attendeeId: row.id }, 'attendee created');
  return row.id;
}

export async function updateAttendee(
  { db, log }: Context,
  attendeeId: string,
  input: unknown,
): Promise<void> {
  const id = parse(uuid, attendeeId);
  const values = parse(attendeeInput, input);
  const updated = await db('attendees')
    .where({ id })
    .update({ ...values, updated_at: db.fn.now() })
    .catch(rejectDuplicateEmail);
  if (!updated) throw new AppError('ATTENDEE_NOT_FOUND', 'Attendee not found.');
  log.info({ attendeeId: id }, 'attendee updated');
}
