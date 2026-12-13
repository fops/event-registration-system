import type { Knex } from 'knex';
import { ROLE } from '../../../shared/auth/policy.constants.js';
import type { CurrentUser } from '../../../shared/auth/policy.types.js';
import { AppError } from '../../../shared/errors/app-error.js';
import type { Context } from '../../../shared/types/context.types.js';
import { parse, uuid } from '../../../shared/validation/parse.js';
import { findUserById, lockActiveAdminIds, updateUserById } from '../user.queries.js';
import { updateUserInput } from '../user.schema.js';
import type { UpdateUserInput } from '../user.types.js';
import { rejectDuplicateUser } from './duplicate-email.js';
import { revokeSessions } from './revoke-sessions.js';

/** Locking the active admins stops two of them from demoting each other at the same moment. */
async function assertActorStillAdmin(trx: Knex.Transaction, actorId: string): Promise<void> {
  const adminIds = await lockActiveAdminIds(trx);

  if (!adminIds.includes(actorId)) {
    throw new AppError('FORBIDDEN', 'Your administrator access has been removed.');
  }
}

function assertNotLockingSelfOut(
  actor: CurrentUser,
  targetId: string,
  values: UpdateUserInput,
): void {
  const losesAccess = values.role !== ROLE.admin || !values.is_active;

  if (targetId === actor.id && losesAccess) {
    throw new AppError('ACCOUNT_PROTECTED', 'You cannot demote or deactivate your own account.');
  }
}

/** The link was made by email, so a new address needs a new proof of identity. */
async function unlinkGithubIfEmailChanges(
  trx: Knex.Transaction,
  userId: string,
  nextEmail: string,
): Promise<void> {
  const current = await findUserById(trx, userId);

  if (current && current.email !== nextEmail) {
    await updateUserById(trx, userId, { github_id: null });
    await revokeSessions(trx, userId);
  }
}

export async function updateUser(
  { db, log }: Context,
  actor: CurrentUser,
  userId: string,
  input: unknown,
): Promise<void> {
  const id = parse(uuid, userId);
  const values = parse(updateUserInput, input);

  await db.transaction(async (trx) => {
    await assertActorStillAdmin(trx, actor.id);
    assertNotLockingSelfOut(actor, id, values);

    await unlinkGithubIfEmailChanges(trx, id, values.email);

    const changed = await updateUserById(trx, id, values).catch(rejectDuplicateUser);

    if (!changed) {
      throw new AppError('USER_NOT_FOUND', 'User not found.');
    }

    if (!values.is_active) {
      await revokeSessions(trx, id);
    }
  });

  log.info({ targetUserId: id, role: values.role, active: values.is_active }, 'user updated');
}
