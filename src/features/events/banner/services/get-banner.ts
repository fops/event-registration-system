import type {
  ObjectStorage,
  StoredObject,
} from '../../../../infrastructure/storage/storage.types.js';
import { AppError } from '../../../../shared/errors/app-error.js';
import type { Context } from '../../../../shared/types/context.types.js';
import { parse, uuid } from '../../../../shared/validation/parse.js';
import { findEventById } from '../../event.queries.js';

export async function getBanner(
  { db }: Context,
  storage: ObjectStorage,
  eventId: string,
): Promise<StoredObject> {
  const id = parse(uuid, eventId);
  const event = await findEventById(db, id);
  const object = event?.banner_key ? await storage.get(event.banner_key) : null;

  if (!object) {
    throw new AppError('NOT_FOUND', 'This event has no banner.');
  }

  return object;
}
