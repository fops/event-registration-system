import type { ObjectStorage } from '../../../../infrastructure/storage/storage.types.js';
import type { Context } from '../../../../shared/types/context.types.js';
import { parse, uuid } from '../../../../shared/validation/parse.js';
import { ROW_LOCK } from '../../event.constants.js';
import { updateEventById } from '../../event.queries.js';
import { assertEditable } from '../../services/event.rules.js';
import { lockEvent } from '../../services/lock-event.js';
import { discardBanner } from './discard-banner.js';

export async function removeBanner(
  context: Context,
  storage: ObjectStorage,
  eventId: string,
): Promise<void> {
  const id = parse(uuid, eventId);

  const previousKey = await context.db.transaction(async (trx) => {
    const event = await lockEvent(trx, id, ROW_LOCK.update);
    assertEditable(event);

    await updateEventById(trx, id, { banner_key: null });

    return event.banner_key;
  });

  if (previousKey) {
    await discardBanner(context, storage, previousKey);
  }
}
