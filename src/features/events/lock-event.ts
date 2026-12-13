import type { Knex } from 'knex';
import { AppError } from '../../shared/errors/app-error.js';
import type { EventRow } from './event.schema.js';

/*
 * Locking protocol (always in the order event -> session -> registration):
 *
 * - 'share': the operation depends on event state (status, dates) but touches one session.
 *   Holders of 'share' run concurrently, so different sessions do not block each other.
 * - 'update': the operation changes event state or relies on its whole set of sessions.
 *   It excludes every 'share' holder, so it sees a stable picture until commit.
 */
export async function lockEvent(
  trx: Knex.Transaction,
  eventId: string,
  mode: 'share' | 'update',
): Promise<EventRow> {
  const query = trx<EventRow>('events').where({ id: eventId }).first();
  const event = await (mode === 'share' ? query.forShare() : query.forUpdate());
  if (!event) throw new AppError('EVENT_NOT_FOUND', 'Event not found.');
  return event;
}
