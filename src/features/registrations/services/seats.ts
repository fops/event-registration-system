import type { Knex } from 'knex';
import { AppError } from '../../../shared/errors/app-error.js';
import { EVENT_STATUS } from '../../events/event.constants.js';
import type { EventRow } from '../../events/event.types.js';
import type { SessionRow } from '../../sessions/session.types.js';
import { countConfirmedBySession } from '../registration.queries.js';

/** Only meaningful for a decision while the caller holds the session lock. */
export async function countConfirmed(trx: Knex, sessionId: string): Promise<number> {
  const counts = await countConfirmedBySession(trx, [sessionId]);

  return counts.get(sessionId) ?? 0;
}

/** The rules for taking a seat, shared by registration and reactivation. */
export async function assertSeatCanBeTaken(
  trx: Knex.Transaction,
  event: EventRow,
  session: SessionRow,
): Promise<void> {
  if (event.status !== EVENT_STATUS.published) {
    const message = `Registration is closed: the event is ${event.status}.`;

    throw new AppError('EVENT_NOT_PUBLISHED', message);
  }

  if (session.starts_at <= new Date()) {
    throw new AppError('SESSION_ALREADY_STARTED', 'This session has already started.');
  }

  const confirmed = await countConfirmed(trx, session.id);

  if (confirmed >= session.capacity) {
    throw new AppError('SESSION_FULL', 'This session is fully booked.');
  }
}
