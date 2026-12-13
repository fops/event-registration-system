import { randomUUID } from 'node:crypto';
import type { ObjectStorage } from '../../../../infrastructure/storage/storage.types.js';
import { AppError } from '../../../../shared/errors/app-error.js';
import type { Context } from '../../../../shared/types/context.types.js';
import { parse, uuid } from '../../../../shared/validation/parse.js';
import { ROW_LOCK } from '../../event.constants.js';
import { findEventById, updateEventById } from '../../event.queries.js';
import { assertEditable } from '../../services/event.rules.js';
import { lockEvent } from '../../services/lock-event.js';
import { BANNER_KEY_PREFIX, MAX_BANNER_BYTES } from '../banner.constants.js';
import type { ImageType } from '../banner.types.js';
import { discardBanner } from './discard-banner.js';
import { detectImageType } from './image-type.js';

function validateImage(file: Buffer): ImageType {
  if (file.length > MAX_BANNER_BYTES) {
    throw new AppError('PAYLOAD_TOO_LARGE', 'The banner must be 5 MB or smaller.');
  }

  const type = detectImageType(file);

  if (!type) {
    throw new AppError('VALIDATION_ERROR', 'The banner must be a JPEG, PNG or WebP image.');
  }

  return type;
}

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
    const event = await findEventById(context.db, eventId);

    if (event?.banner_key !== key) {
      await discardBanner(context, storage, key);
    }
  } catch (error) {
    context.log.warn({ err: error, key }, 'could not verify banner reference; object kept');
  }
}

/**
 * The event lock serialises concurrent replacements, so each old key is returned to exactly one
 * of them and nobody deletes an object that another request has just made current.
 */
async function swapBannerKey(
  context: Context,
  eventId: string,
  key: string,
): Promise<string | null> {
  const previousKey = await context.db.transaction(async (trx) => {
    const event = await lockEvent(trx, eventId, ROW_LOCK.update);
    assertEditable(event);

    await updateEventById(trx, eventId, { banner_key: key });

    return event.banner_key;
  });

  return previousKey;
}

export async function uploadBanner(
  context: Context,
  storage: ObjectStorage,
  eventId: string,
  file: Buffer,
): Promise<string> {
  const id = parse(uuid, eventId);
  const type = validateImage(file);

  if (!(await findEventById(context.db, id))) {
    throw new AppError('EVENT_NOT_FOUND', 'Event not found.');
  }

  const key = `${BANNER_KEY_PREFIX}/${id}/${randomUUID()}.${type.extension}`;
  await storage.put(key, file, type.contentType);

  let previousKey: string | null;

  try {
    previousKey = await swapBannerKey(context, id, key);
  } catch (error) {
    await discardIfUnreferenced(context, storage, id, key);

    throw error;
  }

  if (previousKey) {
    await discardBanner(context, storage, previousKey);
  }

  context.log.info({ eventId: id }, 'banner replaced');

  return key;
}
