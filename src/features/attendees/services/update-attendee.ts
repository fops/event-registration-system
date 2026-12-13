import { AppError } from '../../../shared/errors/app-error.js';
import type { Context } from '../../../shared/types/context.types.js';
import { parse, uuid } from '../../../shared/validation/parse.js';
import { updateAttendeeById } from '../attendee.queries.js';
import { attendeeInput } from '../attendee.schema.js';
import { rejectDuplicateEmail } from './duplicate-email.js';

export async function updateAttendee(
  { db, log }: Context,
  attendeeId: string,
  input: unknown,
): Promise<void> {
  const id = parse(uuid, attendeeId);
  const values = parse(attendeeInput, input);
  const changed = await updateAttendeeById(db, id, values).catch(rejectDuplicateEmail);

  if (!changed) {
    throw new AppError('ATTENDEE_NOT_FOUND', 'Attendee not found.');
  }

  log.info({ attendeeId: id }, 'attendee updated');
}
