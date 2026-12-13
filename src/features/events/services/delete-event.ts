import type { ObjectStorage } from '../../../infrastructure/storage/storage.types.js';
import { AppError } from '../../../shared/errors/app-error.js';
import type { Context } from '../../../shared/types/context.types.js';
import { parse, uuid } from '../../../shared/validation/parse.js';
import { findAnySessionOfEvent } from '../../sessions/session.queries.js';
import { discardBanner } from '../banner/services/discard-banner.js';
import { EVENT_STATUS, ROW_LOCK } from '../event.constants.js';
import { deleteEventById } from '../event.queries.js';
import { lockEvent } from './lock-event.js';

/** Only unused drafts can be deleted; anything with history is cancelled instead. */
export async function deleteEvent(
  context: Context,
  storage: ObjectStorage,
  eventId: string,
): Promise<void> {
  const id = parse(uuid, eventId);

  const bannerKey = await context.db.transaction(async (trx) => {
    const event = await lockEvent(trx, id, ROW_LOCK.update);
    const session = await findAnySessionOfEvent(trx, id);

    if (event.status !== EVENT_STATUS.draft || session) {
      const message = 'Only draft events without sessions can be deleted.';

      throw new AppError('RECORD_IN_USE', message);
    }

    await deleteEventById(trx, id);

    return event.banner_key;
  });

  if (bannerKey) {
    await discardBanner(context, storage, bannerKey);
  }

  context.log.info({ eventId: id }, 'event deleted');
}
