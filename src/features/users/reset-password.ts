import { z } from 'zod';
import type { Context } from '../../shared/context.js';
import { AppError } from '../../shared/errors/app-error.js';
import { parse, uuid } from '../../shared/validation/parse.js';
import { hashPassword } from '../auth/password.js';
import { revokeSessions } from './revoke-sessions.js';
import { password } from './user.schema.js';

export async function resetPassword(
  { db, log }: Context,
  userId: string,
  input: unknown,
): Promise<void> {
  const id = parse(uuid, userId);
  const values = parse(z.object({ password }), input);
  const password_hash = await hashPassword(values.password);

  await db.transaction(async (trx) => {
    const updated = await trx('users')
      .where({ id })
      .update({ password_hash, updated_at: trx.fn.now() });
    if (!updated) throw new AppError('USER_NOT_FOUND', 'User not found.');
    await revokeSessions(trx, id);
  });
  log.info({ targetUserId: id }, 'password reset');
}
