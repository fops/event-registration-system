import type { ObjectStorage } from '../../../infrastructure/storage/storage.js';
import type { Context } from '../../../shared/context.js';
import { parse, uuid } from '../../../shared/validation/parse.js';
import { assertEditable } from '../event.rules.js';
import { lockEvent } from '../lock-event.js';
import { discardBanner } from './discard-banner.js';

export async function removeBanner(
  context: Context,
  storage: ObjectStorage,
  eventId: string,
): Promise<void> {
  const id = parse(uuid, eventId);
  const previousKey = await context.db.transaction(async (trx) => {
    const event = await lockEvent(trx, id, 'update');
    assertEditable(event);
    await trx('events').where({ id }).update({ banner_key: null, updated_at: trx.fn.now() });
    return event.banner_key;
  });
  if (previousKey) await discardBanner(context, storage, previousKey);
}
