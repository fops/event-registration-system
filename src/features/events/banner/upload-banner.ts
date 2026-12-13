import { randomUUID } from 'node:crypto';
import type { ObjectStorage } from '../../../infrastructure/storage/storage.js';
import type { Context } from '../../../shared/context.js';
import { AppError } from '../../../shared/errors/app-error.js';
import { parse, uuid } from '../../../shared/validation/parse.js';
import { assertEditable } from '../event.rules.js';
import { lockEvent } from '../lock-event.js';
import { discardBanner } from './discard-banner.js';
import { detectImageType, MAX_BANNER_BYTES } from './image-type.js';

/**
 * A failed commit may still have happened (the acknowledgement can be lost), so the new object is
 * removed only once the database confirms it does not point to it. Otherwise it stays.
 */
async function discardIfUnreferenced(
  context: Context,
  storage: ObjectStorage,
  eventId: string,
  key: string,
): Promise<void> {
  try {
    const event = await context.db('events').where({ id: eventId }).first('banner_key');
    if (event?.banner_key !== key) await discardBanner(context, storage, key);
  } catch (error) {
    context.log.warn({ err: error, key }, 'could not verify banner reference; object kept');
  }
}

export async function uploadBanner(
  context: Context,
  storage: ObjectStorage,
  eventId: string,
  file: Buffer,
): Promise<string> {
  const id = parse(uuid, eventId);
  if (file.length > MAX_BANNER_BYTES) {
    throw new AppError('PAYLOAD_TOO_LARGE', 'The banner must be 5 MB or smaller.');
  }
  const type = detectImageType(file);
  if (!type) {
    throw new AppError('VALIDATION_ERROR', 'The banner must be a JPEG, PNG or WebP image.');
  }
  const event = await context.db('events').where({ id }).first('id');
  if (!event) throw new AppError('EVENT_NOT_FOUND', 'Event not found.');

  const key = `banners/${id}/${randomUUID()}.${type.extension}`;
  await storage.put(key, file, type.contentType);

  let previousKey: string | null;
  try {
    // The lock serialises concurrent replacements, so each old key is read by exactly one of
    // them and nobody deletes an object that another request has just made current.
    previousKey = await context.db.transaction(async (trx) => {
      const locked = await lockEvent(trx, id, 'update');
      assertEditable(locked);
      await trx('events').where({ id }).update({ banner_key: key, updated_at: trx.fn.now() });
      return locked.banner_key;
    });
  } catch (error) {
    await discardIfUnreferenced(context, storage, id, key);
    throw error;
  }

  if (previousKey) await discardBanner(context, storage, previousKey);
  context.log.info({ eventId: id }, 'banner replaced');
  return key;
}
