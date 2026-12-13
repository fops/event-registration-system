import { AppError } from '../../../shared/errors/app-error.js';
import type { Context } from '../../../shared/types/context.types.js';
import { parse, uuid } from '../../../shared/validation/parse.js';
import { REGISTRATION_STATUS } from '../registration.constants.js';
import { markRegistrationCancelled } from '../registration.queries.js';
import { lockRegistration } from './lock-registration.js';

/** Releases the seat. Allowed for any event state, so that records can always be corrected. */
export async function cancelRegistration(
  { db, log }: Context,
  registrationId: string,
): Promise<void> {
  const id = parse(uuid, registrationId);

  await db.transaction(async (trx) => {
    const { registration } = await lockRegistration(trx, id);

    if (registration.status === REGISTRATION_STATUS.cancelled) {
      const message = 'This registration is already cancelled.';

      throw new AppError('REGISTRATION_ALREADY_CANCELLED', message);
    }

    await markRegistrationCancelled(trx, id);
  });

  log.info({ registrationId: id }, 'registration cancelled');
}
