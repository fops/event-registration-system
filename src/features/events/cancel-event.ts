import type { Context } from '../../shared/context.js';
import { parse, uuid } from '../../shared/validation/parse.js';
import { assertTransition } from './event.rules.js';
import { lockEvent } from './lock-event.js';

/**
 * Cancelling an event blocks new registrations and reactivations. Existing registrations are
 * deliberately left as they are: they record who had signed up.
 */
export async function cancelEvent({ db, log }: Context, eventId: string): Promise<void> {
  const id = parse(uuid, eventId);

  await db.transaction(async (trx) => {
    assertTransition(await lockEvent(trx, id, 'update'), 'cancelled');
    await trx('events').where({ id }).update({ status: 'cancelled', updated_at: trx.fn.now() });
  });
  log.info({ eventId: id, status: 'cancelled' }, 'event status changed');
}
