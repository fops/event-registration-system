import type { Knex } from 'knex';
import { AppError } from '../../shared/errors/app-error.js';
import type { EventRow } from '../events/event.schema.js';
import type { SessionRow } from '../sessions/session.schema.js';
import { countConfirmed } from './seats.js';

/** The rules for taking a seat, shared by registration and reactivation. */
export async function assertSeatCanBeTaken(
  trx: Knex.Transaction,
  event: EventRow,
  session: SessionRow,
): Promise<void> {
  if (event.status !== 'published') {
    const reason = `Registration is closed: the event is ${event.status}.`;
    throw new AppError('EVENT_NOT_PUBLISHED', reason);
  }
  if (session.starts_at <= new Date()) {
    throw new AppError('SESSION_ALREADY_STARTED', 'This session has already started.');
  }
  if ((await countConfirmed(trx, session.id)) >= session.capacity) {
    throw new AppError('SESSION_FULL', 'This session is fully booked.');
  }
}
