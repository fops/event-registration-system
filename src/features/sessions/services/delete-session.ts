import { AppError } from '../../../shared/errors/app-error.js';
import type { Context } from '../../../shared/types/context.types.js';
import { parse, uuid } from '../../../shared/validation/parse.js';
import { EVENT_STATUS, ROW_LOCK } from '../../events/event.constants.js';
import { assertEditable } from '../../events/services/event.rules.js';
import { hasRegistrations } from '../../registrations/registration.queries.js';
import { deleteSessionById, findAnySessionOfEvent } from '../session.queries.js';
import { lockSession } from './lock-session.js';

export async function deleteSession({ db, log }: Context, sessionId: string): Promise<void> {
  const id = parse(uuid, sessionId);

  await db.transaction(async (trx) => {
    // 'update' on the event: two concurrent deletes must not both remove "one of two" sessions.
    const { event } = await lockSession(trx, id, ROW_LOCK.update);

    assertEditable(event);

    if (await hasRegistrations(trx, id)) {
      const message = 'A session with registration history cannot be deleted.';

      throw new AppError('RECORD_IN_USE', message);
    }

    const isPublished = event.status === EVENT_STATUS.published;

    if (isPublished && !(await findAnySessionOfEvent(trx, event.id, { excluding: id }))) {
      throw new AppError('RECORD_IN_USE', 'A published event must keep at least one session.');
    }

    await deleteSessionById(trx, id);
  });

  log.info({ sessionId: id }, 'session deleted');
}
