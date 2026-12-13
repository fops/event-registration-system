import type { CurrentUser } from '../../shared/auth/policy.js';
import type { Context } from '../../shared/context.js';
import { AppError } from '../../shared/errors/app-error.js';
import { isUniqueViolation } from '../../shared/errors/postgres.js';
import { parse, uuid } from '../../shared/validation/parse.js';
import { revokeSessions } from './revoke-sessions.js';
import { updateUserInput } from './user.schema.js';

export async function updateUser(
  { db, log }: Context,
  actor: CurrentUser,
  userId: string,
  input: unknown,
): Promise<void> {
  const id = parse(uuid, userId);
  const values = parse(updateUserInput, input);

  await db.transaction(async (trx) => {
    // Locking the active admins stops two of them from demoting each other at the same moment.
    const admins: { id: string }[] = await trx('users')
      .where({ role: 'admin', is_active: true })
      .orderBy('id')
      .forUpdate()
      .select('id');
    if (!admins.some((admin) => admin.id === actor.id)) {
      throw new AppError('FORBIDDEN', 'Your administrator access has been removed.');
    }
    if (id === actor.id && (values.role !== 'admin' || !values.is_active)) {
      throw new AppError('ACCOUNT_PROTECTED', 'You cannot demote or deactivate your own account.');
    }

    const updated = await trx('users')
      .where({ id })
      .update({ ...values, updated_at: trx.fn.now() })
      .catch((error: unknown) => {
        if (!isUniqueViolation(error)) throw error;
        throw new AppError('EMAIL_TAKEN', 'A user with this email already exists.', {
          cause: error,
        });
      });
    if (!updated) throw new AppError('USER_NOT_FOUND', 'User not found.');
    if (!values.is_active) await revokeSessions(trx, id);
  });
  log.info({ targetUserId: id, role: values.role, active: values.is_active }, 'user updated');
}
