import type { Context } from '../../shared/context.js';
import { AppError } from '../../shared/errors/app-error.js';
import { parse, uuid } from '../../shared/validation/parse.js';
import { lockSession } from './lock-session.js';

export async function deleteSession({ db, log }: Context, sessionId: string): Promise<void> {
  const id = parse(uuid, sessionId);

  await db.transaction(async (trx) => {
    // 'update' on the event: two concurrent deletes must not both remove "one of two" sessions.
    const { event } = await lockSession(trx, id, 'update');

    if (await trx('registrations').where({ session_id: id }).first('id')) {
      throw new AppError('RECORD_IN_USE', 'A session with registration history cannot be deleted.');
    }
    if (event.status === 'published') {
      const other = await trx('sessions')
        .where({ event_id: event.id })
        .whereNot({ id })
        .first('id');
      if (!other) {
        throw new AppError('RECORD_IN_USE', 'A published event must keep at least one session.');
      }
    }
    await trx('sessions').where({ id }).delete();
  });
  log.info({ sessionId: id }, 'session deleted');
}
