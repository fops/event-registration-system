import type { Context } from '../../shared/context.js';
import { AppError } from '../../shared/errors/app-error.js';
import { parse, uuid } from '../../shared/validation/parse.js';
import { assertEditable } from '../events/event.rules.js';
import { countConfirmed } from '../registrations/seats.js';
import { lockSession } from './lock-session.js';
import { assertWithinEvent } from './session.rules.js';
import { type SessionRow, updateSessionInput } from './session.schema.js';

export async function updateSession(
  { db, log }: Context,
  sessionId: string,
  input: { event_id?: unknown; [field: string]: unknown },
): Promise<SessionRow> {
  const id = parse(uuid, sessionId);
  const values = parse(updateSessionInput, input);

  const updated = await db.transaction(async (trx) => {
    const { event } = await lockSession(trx, id);
    const requestedEvent = input.event_id;
    if (requestedEvent && requestedEvent !== event.id) {
      const message = 'A session cannot be moved to another event.';
      throw new AppError('VALIDATION_ERROR', message, { fields: { event_id: message } });
    }
    assertEditable(event);
    assertWithinEvent(values, event);

    const confirmed = await countConfirmed(trx, id);
    if (values.capacity < confirmed) {
      throw new AppError(
        'CAPACITY_BELOW_REGISTRATIONS',
        `Capacity cannot be lower than the ${confirmed} confirmed registrations.`,
      );
    }

    const [session] = await trx<SessionRow>('sessions')
      .where({ id })
      .update({ ...values, updated_at: trx.fn.now() })
      .returning('*');
    if (!session) throw new Error('Update returned no row');
    return session;
  });

  log.info({ sessionId: id }, 'session updated');
  return updated;
}
