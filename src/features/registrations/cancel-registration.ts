import type { Context } from '../../shared/context.js';
import { AppError } from '../../shared/errors/app-error.js';
import { parse, uuid } from '../../shared/validation/parse.js';
import { lockRegistration } from './lock-registration.js';

/** Releases the seat. Allowed for any event state, so that records can always be corrected. */
export async function cancelRegistration(
  { db, log }: Context,
  registrationId: string,
): Promise<void> {
  const id = parse(uuid, registrationId);

  await db.transaction(async (trx) => {
    const { registration } = await lockRegistration(trx, id);
    if (registration.status === 'cancelled') {
      const message = 'This registration is already cancelled.';
      throw new AppError('REGISTRATION_ALREADY_CANCELLED', message);
    }
    await trx('registrations')
      .where({ id })
      .update({ status: 'cancelled', cancelled_at: trx.fn.now(), updated_at: trx.fn.now() });
  });
  log.info({ registrationId: id }, 'registration cancelled');
}
