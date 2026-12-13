import { AppError } from '../../../shared/errors/app-error.js';
import type { Context } from '../../../shared/types/context.types.js';
import { parse, uuid } from '../../../shared/validation/parse.js';
import { findSessionOutsideWindow } from '../../sessions/session.queries.js';
import { ROW_LOCK } from '../event.constants.js';
import { updateEventById } from '../event.queries.js';
import { eventInput } from '../event.schema.js';
import type { EventRow } from '../event.types.js';
import { assertEditable } from './event.rules.js';
import { lockEvent } from './lock-event.js';

export async function updateEvent(
  { db, log }: Context,
  eventId: string,
  input: unknown,
): Promise<EventRow> {
  const id = parse(uuid, eventId);
  const values = parse(eventInput, input);

  const updated = await db.transaction(async (trx) => {
    const current = await lockEvent(trx, id, ROW_LOCK.update);
    assertEditable(current);

    const outside = await findSessionOutsideWindow(trx, id, values);

    if (outside) {
      const message = `Session "${outside.title}" would fall outside the new event dates.`;

      throw new AppError('SESSION_OUTSIDE_EVENT', message);
    }

    const event = await updateEventById(trx, id, values);

    return event;
  });

  log.info({ eventId: id }, 'event updated');

  return updated;
}
