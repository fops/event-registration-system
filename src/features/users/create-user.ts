import type { Context } from '../../shared/context.js';
import { AppError } from '../../shared/errors/app-error.js';
import { isUniqueViolation } from '../../shared/errors/postgres.js';
import { parse } from '../../shared/validation/parse.js';
import { hashPassword } from '../auth/password.js';
import { createUserInput } from './user.schema.js';

export async function createUser({ db, log }: Context, input: unknown): Promise<string> {
  const { password, ...values } = parse(createUserInput, input);
  const [row] = await db('users')
    .insert({ ...values, password_hash: await hashPassword(password) })
    .returning('id')
    .catch((error: unknown) => {
      if (!isUniqueViolation(error)) throw error;
      throw new AppError('EMAIL_TAKEN', 'A user with this email already exists.', { cause: error });
    });
  log.info({ targetUserId: row.id, role: values.role }, 'user created');
  return row.id;
}
