import type { Context } from '../../../shared/types/context.types.js';
import { parse } from '../../../shared/validation/parse.js';
import { ROW_LOCK } from '../../events/event.constants.js';
import { assertEditable } from '../../events/services/event.rules.js';
import { lockEvent } from '../../events/services/lock-event.js';
import { insertSession } from '../session.queries.js';
import { createSessionInput } from '../session.schema.js';
import type { SessionRow } from '../session.types.js';
import { assertWithinEvent } from './session.rules.js';

export async function createSession({ db, log }: Context, input: unknown): Promise<SessionRow> {
  const values = parse(createSessionInput, input);

  const created = await db.transaction(async (trx) => {
    const event = await lockEvent(trx, values.event_id, ROW_LOCK.share);
    assertEditable(event);
    assertWithinEvent(values, event);

    const session = await insertSession(trx, values);

    return session;
  });

  log.info({ sessionId: created.id, eventId: created.event_id }, 'session created');

  return created;
}
