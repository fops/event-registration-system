import type { Context } from '../../shared/context.js';
import { AppError } from '../../shared/errors/app-error.js';
import { parse, uuid } from '../../shared/validation/parse.js';
import { assertEditable } from './event.rules.js';
import { type EventRow, eventInput } from './event.schema.js';
import { lockEvent } from './lock-event.js';

export async function updateEvent(
  { db, log }: Context,
  eventId: string,
  input: unknown,
): Promise<EventRow> {
  const id = parse(uuid, eventId);
  const values = parse(eventInput, input);

  const updated = await db.transaction(async (trx) => {
    assertEditable(await lockEvent(trx, id, 'update'));

    const outside = await trx('sessions')
      .where({ event_id: id })
      .andWhere((query) =>
        query.where('starts_at', '<', values.starts_at).orWhere('ends_at', '>', values.ends_at),
      )
      .first('title');
    if (outside) {
      throw new AppError(
        'SESSION_OUTSIDE_EVENT',
        `Session "${outside.title}" would fall outside the new event dates.`,
      );
    }

    const [event] = await trx<EventRow>('events')
      .where({ id })
      .update({ ...values, updated_at: trx.fn.now() })
      .returning('*');
    if (!event) throw new Error('Update returned no row');
    return event;
  });

  log.info({ eventId: id }, 'event updated');
  return updated;
}
