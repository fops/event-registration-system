import type { Context } from '../../../shared/types/context.types.js';
import { parse, uuid } from '../../../shared/validation/parse.js';
import { EVENT_STATUS, ROW_LOCK } from '../event.constants.js';
import { updateEventById } from '../event.queries.js';
import { assertTransition } from './event.rules.js';
import { lockEvent } from './lock-event.js';

/**
 * Cancelling an event blocks new registrations and reactivations. Existing registrations are
 * deliberately left as they are: they record who had signed up.
 */
export async function cancelEvent({ db, log }: Context, eventId: string): Promise<void> {
  const id = parse(uuid, eventId);

  await db.transaction(async (trx) => {
    const event = await lockEvent(trx, id, ROW_LOCK.update);
    assertTransition(event, EVENT_STATUS.cancelled);

    await updateEventById(trx, id, { status: EVENT_STATUS.cancelled });
  });

  log.info({ eventId: id, status: EVENT_STATUS.cancelled }, 'event status changed');
}
