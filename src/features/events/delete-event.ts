import type { ObjectStorage } from '../../infrastructure/storage/storage.js';
import type { Context } from '../../shared/context.js';
import { AppError } from '../../shared/errors/app-error.js';
import { parse, uuid } from '../../shared/validation/parse.js';
import { discardBanner } from './banner/discard-banner.js';
import { lockEvent } from './lock-event.js';

/** Only unused drafts can be deleted; anything with history is cancelled instead. */
export async function deleteEvent(
  context: Context,
  storage: ObjectStorage,
  eventId: string,
): Promise<void> {
  const id = parse(uuid, eventId);

  const bannerKey = await context.db.transaction(async (trx) => {
    const event = await lockEvent(trx, id, 'update');
    const session = await trx('sessions').where({ event_id: id }).first('id');
    if (event.status !== 'draft' || session) {
      throw new AppError('RECORD_IN_USE', 'Only draft events without sessions can be deleted.');
    }
    await trx('events').where({ id }).delete();
    return event.banner_key;
  });

  if (bannerKey) await discardBanner(context, storage, bannerKey);
  context.log.info({ eventId: id }, 'event deleted');
}
