import type { Knex } from 'knex';
import { AppError } from '../../../shared/errors/app-error.js';
import { findEventRowForLock } from '../event.queries.js';
import type { EventRow, RowLock } from '../event.types.js';

/*
 * Locking protocol (always in the order event -> session -> registration):
 *
 * - 'share' holders run concurrently, so different sessions do not block each other.
 * - 'update' excludes every 'share' holder, so it sees a stable picture until commit.
 */
export async function lockEvent(
  trx: Knex.Transaction,
  eventId: string,
  lock: RowLock,
): Promise<EventRow> {
  const event = await findEventRowForLock(trx, eventId, lock);

  if (!event) {
    throw new AppError('EVENT_NOT_FOUND', 'Event not found.');
  }

  return event;
}
