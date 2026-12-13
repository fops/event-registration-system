import { AppError } from '../../../shared/errors/app-error.js';
import type { Context } from '../../../shared/types/context.types.js';
import { parse, uuid } from '../../../shared/validation/parse.js';
import { hashPassword } from '../../auth/services/password.js';
import { updateUserById } from '../user.queries.js';
import { resetPasswordInput } from '../user.schema.js';
import { revokeSessions } from './revoke-sessions.js';

export async function resetPassword(
  { db, log }: Context,
  userId: string,
  input: unknown,
): Promise<void> {
  const id = parse(uuid, userId);
  const values = parse(resetPasswordInput, input);
  const passwordHash = await hashPassword(values.password);

  await db.transaction(async (trx) => {
    const changed = await updateUserById(trx, id, { password_hash: passwordHash });

    if (!changed) {
      throw new AppError('USER_NOT_FOUND', 'User not found.');
    }

    await revokeSessions(trx, id);
  });

  log.info({ targetUserId: id }, 'password reset');
}
