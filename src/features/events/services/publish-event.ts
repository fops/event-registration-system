import { AppError } from '../../../shared/errors/app-error.js';
import type { Context } from '../../../shared/types/context.types.js';
import { parse, uuid } from '../../../shared/validation/parse.js';
import { findAnySessionOfEvent } from '../../sessions/session.queries.js';
import { EVENT_STATUS, ROW_LOCK } from '../event.constants.js';
import { updateEventById } from '../event.queries.js';
import type { EventRow } from '../event.types.js';
import { assertTransition } from './event.rules.js';
import { lockEvent } from './lock-event.js';

function notPublishable(event: EventRow, reason: string): AppError {
  const message = `"${event.name}" cannot be published: ${reason}.`;

  return new AppError('EVENT_NOT_PUBLISHABLE', message);
}

export async function publishEvent({ db, log }: Context, eventId: string): Promise<void> {
  const id = parse(uuid, eventId);

  await db.transaction(async (trx) => {
    const event = await lockEvent(trx, id, ROW_LOCK.update);
    assertTransition(event, EVENT_STATUS.published);

    if (event.ends_at <= new Date()) {
      throw notPublishable(event, 'it has already ended');
    }

    // Session windows are enforced whenever a session or the event dates change.
    const session = await findAnySessionOfEvent(trx, id);

    if (!session) {
      throw notPublishable(event, 'it has no sessions');
    }

    await updateEventById(trx, id, { status: EVENT_STATUS.published });
  });

  log.info({ eventId: id, status: EVENT_STATUS.published }, 'event status changed');
}
