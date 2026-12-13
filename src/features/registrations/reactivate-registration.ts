import type { Context } from '../../shared/context.js';
import { AppError } from '../../shared/errors/app-error.js';
import { parse, uuid } from '../../shared/validation/parse.js';
import { lockRegistration } from './lock-registration.js';
import { assertSeatCanBeTaken } from './registration.rules.js';

export async function reactivateRegistration(
  { db, log }: Context,
  registrationId: string,
): Promise<void> {
  const id = parse(uuid, registrationId);

  await db.transaction(async (trx) => {
    const { event, session, registration } = await lockRegistration(trx, id);
    if (registration.status !== 'cancelled') {
      throw new AppError('REGISTRATION_NOT_CANCELLED', 'This registration is already active.');
    }
    await assertSeatCanBeTaken(trx, event, session);
    await trx('registrations')
      .where({ id })
      .update({ status: 'confirmed', cancelled_at: null, updated_at: trx.fn.now() });
  });
  log.info({ registrationId: id }, 'registration reactivated');
}
