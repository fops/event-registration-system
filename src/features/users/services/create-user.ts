import type { Context } from '../../../shared/types/context.types.js';
import { parse } from '../../../shared/validation/parse.js';
import { hashPassword } from '../../auth/services/password.js';
import { insertUser } from '../user.queries.js';
import { createUserInput } from '../user.schema.js';
import { rejectDuplicateUser } from './duplicate-email.js';

export async function createUser({ db, log }: Context, input: unknown): Promise<string> {
  const { password, ...values } = parse(createUserInput, input);
  const passwordHash = await hashPassword(password);

  const id = await insertUser(db, { ...values, password_hash: passwordHash }).catch(
    rejectDuplicateUser,
  );

  log.info({ targetUserId: id, role: values.role }, 'user created');

  return id;
}
