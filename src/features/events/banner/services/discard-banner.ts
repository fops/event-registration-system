import type { ObjectStorage } from '../../../../infrastructure/storage/storage.types.js';
import type { Context } from '../../../../shared/types/context.types.js';

/**
 * Removes an object nothing references any more. A failure leaves an orphaned file, which is
 * logged and accepted: the database is already correct, so the request must not fail.
 */
export async function discardBanner(
  { log }: Context,
  storage: ObjectStorage,
  key: string,
): Promise<void> {
  try {
    await storage.delete(key);
  } catch (error) {
    log.warn({ err: error, key }, 'orphaned banner object');
  }
}
