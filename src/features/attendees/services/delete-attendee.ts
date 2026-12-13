import { AppError } from '../../../shared/errors/app-error.js';
import { isForeignKeyViolation } from '../../../shared/errors/postgres.js';
import type { Context } from '../../../shared/types/context.types.js';
import { parse, uuid } from '../../../shared/validation/parse.js';
import { deleteAttendeeById } from '../attendee.queries.js';

function rejectHistory(error: unknown): never {
  if (!isForeignKeyViolation(error)) {
    throw error;
  }

  const message = 'An attendee with registration history cannot be deleted.';

  throw new AppError('RECORD_IN_USE', message, { cause: error });
}

/** The foreign key, not a prior check, protects registration history from concurrent inserts. */
export async function deleteAttendee({ db, log }: Context, attendeeId: string): Promise<void> {
  const id = parse(uuid, attendeeId);
  const deleted = await deleteAttendeeById(db, id).catch(rejectHistory);

  if (!deleted) {
    throw new AppError('ATTENDEE_NOT_FOUND', 'Attendee not found.');
  }

  log.info({ attendeeId: id }, 'attendee deleted');
}
