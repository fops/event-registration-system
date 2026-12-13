import type { Knex } from 'knex';
import { AppError } from '../../../shared/errors/app-error.js';
import { ROW_LOCK } from '../../events/event.constants.js';
import type { EventRow, RowLock } from '../../events/event.types.js';
import { lockEvent } from '../../events/services/lock-event.js';
import { findSessionEventId, findSessionForUpdate } from '../session.queries.js';
import type { SessionRow } from '../session.types.js';

function notFound(): AppError {
  return new AppError('SESSION_NOT_FOUND', 'Session not found.');
}

/**
 * Locks the parent event, then the session. The session lock serialises everything that reads or
 * changes its seat count. See lock-event.ts for the protocol.
 */
export async function lockSession(
  trx: Knex.Transaction,
  sessionId: string,
  eventLock: RowLock = ROW_LOCK.share,
): Promise<{ event: EventRow; session: SessionRow }> {
  // Unlocked read is safe: a session never moves to another event.
  const eventId = await findSessionEventId(trx, sessionId);

  if (!eventId) {
    throw notFound();
  }

  const event = await lockEvent(trx, eventId, eventLock);
  const session = await findSessionForUpdate(trx, sessionId);

  if (!session) {
    throw notFound();
  }

  return { event, session };
}
