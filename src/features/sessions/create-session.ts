import type { Context } from '../../shared/context.js';
import { parse } from '../../shared/validation/parse.js';
import { assertEditable } from '../events/event.rules.js';
import { lockEvent } from '../events/lock-event.js';
import { assertWithinEvent } from './session.rules.js';
import { createSessionInput, type SessionRow } from './session.schema.js';

export async function createSession({ db, log }: Context, input: unknown): Promise<SessionRow> {
  const values = parse(createSessionInput, input);

  return db.transaction(async (trx) => {
    const event = await lockEvent(trx, values.event_id, 'share');
    assertEditable(event);
    assertWithinEvent(values, event);
    const [session] = await trx<SessionRow>('sessions').insert(values).returning('*');
    if (!session) throw new Error('Insert returned no row');
    log.info({ sessionId: session.id, eventId: event.id }, 'session created');
    return session;
  });
}
