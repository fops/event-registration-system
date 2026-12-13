import type { Knex } from 'knex';
import { AppError } from '../../shared/errors/app-error.js';
import type { EventRow } from '../events/event.schema.js';
import { lockEvent } from '../events/lock-event.js';
import type { SessionRow } from './session.schema.js';

const notFound = () => new AppError('SESSION_NOT_FOUND', 'Session not found.');

/**
 * Locks the parent event, then the session. The session lock serialises everything that reads or
 * changes its seat count. See lock-event.ts for the protocol.
 */
export async function lockSession(
  trx: Knex.Transaction,
  sessionId: string,
  eventMode: 'share' | 'update' = 'share',
): Promise<{ event: EventRow; session: SessionRow }> {
  // Unlocked read is safe: a session never moves to another event.
  const reference = await trx<SessionRow>('sessions').where({ id: sessionId }).first('event_id');
  if (!reference) throw notFound();

  const event = await lockEvent(trx, reference.event_id, eventMode);
  const session = await trx<SessionRow>('sessions').where({ id: sessionId }).forUpdate().first();
  if (!session) throw notFound();
  return { event, session };
}
