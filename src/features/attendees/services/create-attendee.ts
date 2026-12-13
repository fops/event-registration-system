import type { Context } from '../../../shared/types/context.types.js';
import { parse } from '../../../shared/validation/parse.js';
import { insertAttendee } from '../attendee.queries.js';
import { attendeeInput } from '../attendee.schema.js';
import { rejectDuplicateEmail } from './duplicate-email.js';

export async function createAttendee({ db, log }: Context, input: unknown): Promise<string> {
  const values = parse(attendeeInput, input);
  const id = await insertAttendee(db, values).catch(rejectDuplicateEmail);

  log.info({ attendeeId: id }, 'attendee created');

  return id;
}
