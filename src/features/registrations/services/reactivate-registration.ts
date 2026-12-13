import { AppError } from '../../../shared/errors/app-error.js';
import type { Context } from '../../../shared/types/context.types.js';
import { parse, uuid } from '../../../shared/validation/parse.js';
import { REGISTRATION_STATUS } from '../registration.constants.js';
import { confirmRegistration } from '../registration.queries.js';
import { lockRegistration } from './lock-registration.js';
import { assertSeatCanBeTaken } from './seats.js';

export async function reactivateRegistration(
  { db, log }: Context,
  registrationId: string,
): Promise<void> {
  const id = parse(uuid, registrationId);

  await db.transaction(async (trx) => {
    const { event, session, registration } = await lockRegistration(trx, id);

    if (registration.status !== REGISTRATION_STATUS.cancelled) {
      throw new AppError('REGISTRATION_NOT_CANCELLED', 'This registration is already active.');
    }

    await assertSeatCanBeTaken(trx, event, session);
    await confirmRegistration(trx, id);
  });

  log.info({ registrationId: id }, 'registration reactivated');
}
