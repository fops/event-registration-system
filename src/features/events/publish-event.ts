import type { Context } from '../../shared/context.js';
import { AppError } from '../../shared/errors/app-error.js';
import { parse, uuid } from '../../shared/validation/parse.js';
import { assertTransition } from './event.rules.js';
import { lockEvent } from './lock-event.js';

export async function publishEvent({ db, log }: Context, eventId: string): Promise<void> {
  const id = parse(uuid, eventId);

  await db.transaction(async (trx) => {
    const event = await lockEvent(trx, id, 'update');
    assertTransition(event, 'published');

    const notPublishable = (reason: string) =>
      new AppError('EVENT_NOT_PUBLISHABLE', `"${event.name}" cannot be published: ${reason}.`);

    if (event.ends_at <= new Date()) throw notPublishable('it has already ended');
    // Session windows are enforced whenever a session or the event dates change.
    const session = await trx('sessions').where({ event_id: id }).first('id');
    if (!session) throw notPublishable('it has no sessions');

    await trx('events').where({ id }).update({ status: 'published', updated_at: trx.fn.now() });
  });
  log.info({ eventId: id, status: 'published' }, 'event status changed');
}
