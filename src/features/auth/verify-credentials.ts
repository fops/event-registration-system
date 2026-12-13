import { z } from 'zod';
import type { CurrentUser, Role } from '../../shared/auth/policy.js';
import type { Context } from '../../shared/context.js';
import { email } from '../../shared/validation/parse.js';
import { hashPassword, verifyPassword } from './password.js';

const credentials = z.object({ email, password: z.string().min(1).max(200) });

// Verified when the email is unknown, so response time does not reveal which accounts exist.
const dummyHash = hashPassword('no-account-has-this-password');

export async function verifyCredentials(
  { db, log }: Context,
  input: unknown,
): Promise<CurrentUser | null> {
  const parsed = credentials.safeParse(input);
  if (!parsed.success) return null;

  const user: { id: string; email: string; role: Role; password_hash: string } | undefined =
    await db('users').where({ email: parsed.data.email, is_active: true }).first();
  const matches = await verifyPassword(
    user?.password_hash ?? (await dummyHash),
    parsed.data.password,
  );

  if (!user || !matches) {
    log.warn('failed login attempt');
    return null;
  }
  return { id: user.id, email: user.email, role: user.role };
}
