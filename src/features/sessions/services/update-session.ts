import { AppError } from '../../../shared/errors/app-error.js';
import type { Context } from '../../../shared/types/context.types.js';
import { parse, uuid } from '../../../shared/validation/parse.js';
import { assertEditable } from '../../events/services/event.rules.js';
import { countConfirmed } from '../../registrations/services/seats.js';
import { updateSessionById } from '../session.queries.js';
import { updateSessionInput } from '../session.schema.js';
import type { SessionRow } from '../session.types.js';
import { lockSession } from './lock-session.js';
import { assertWithinEvent } from './session.rules.js';

function assertSameEvent(requestedEventId: unknown, currentEventId: string): void {
  if (requestedEventId && requestedEventId !== currentEventId) {
    const message = 'A session cannot be moved to another event.';

    throw new AppError('VALIDATION_ERROR', message, { fields: { event_id: message } });
  }
}

export async function updateSession(
  { db, log }: Context,
  sessionId: string,
  input: { event_id?: unknown; [field: string]: unknown },
): Promise<SessionRow> {
  const id = parse(uuid, sessionId);
  const values = parse(updateSessionInput, input);

  const updated = await db.transaction(async (trx) => {
    const { event } = await lockSession(trx, id);

    assertSameEvent(input.event_id, event.id);
    assertEditable(event);
    assertWithinEvent(values, event);

    const confirmed = await countConfirmed(trx, id);

    if (values.capacity < confirmed) {
      const message = `Capacity cannot be lower than the ${confirmed} confirmed registrations.`;

      throw new AppError('CAPACITY_BELOW_REGISTRATIONS', message);
    }

    const session = await updateSessionById(trx, id, values);

    return session;
  });

  log.info({ sessionId: id }, 'session updated');

  return updated;
}
