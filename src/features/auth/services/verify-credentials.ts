import type { CurrentUser } from '../../../shared/auth/policy.types.js';
import type { Context } from '../../../shared/types/context.types.js';
import { findActiveUserByEmail } from '../../users/user.queries.js';
import { credentialsInput } from '../auth.schema.js';
import { hashPassword, verifyPassword } from './password.js';

// Verified when the email is unknown, so response time does not reveal which accounts exist.
const dummyHash = hashPassword('no-account-has-this-password');

export async function verifyCredentials(
  { db, log }: Context,
  input: unknown,
): Promise<CurrentUser | null> {
  const parsed = credentialsInput.safeParse(input);

  if (!parsed.success) {
    return null;
  }

  const user = await findActiveUserByEmail(db, parsed.data.email);
  const expectedHash = user?.password_hash ?? (await dummyHash);
  const matches = await verifyPassword(expectedHash, parsed.data.password);

  if (!user || !matches) {
    log.warn('failed login attempt');

    return null;
  }

  return { id: user.id, email: user.email, role: user.role };
}
