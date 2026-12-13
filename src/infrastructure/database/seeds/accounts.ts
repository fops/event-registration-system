import { PASSWORD_LIMITS } from '../../../features/users/user.constants.js';
import { ROLE } from '../../../shared/auth/policy.constants.js';
import type { Role } from '../../../shared/auth/policy.types.js';
import { COUNTS } from './seed.constants.js';
import type { DemoAccount } from './seed.types.js';

/** Credentials always come from the environment; none are built into the code. */
function fromEnvironment(role: Role, env: NodeJS.ProcessEnv): DemoAccount {
  const prefix = `SEED_${role.toUpperCase()}`;
  const email = env[`${prefix}_EMAIL`];
  const password = env[`${prefix}_PASSWORD`];

  if (!email || !password || password.length < PASSWORD_LIMITS.minLength) {
    const need = `at least ${PASSWORD_LIMITS.minLength} characters`;

    throw new Error(`Set ${prefix}_EMAIL and ${prefix}_PASSWORD (${need})`);
  }

  return { email: email.toLowerCase(), password, role, is_active: true };
}

/**
 * Extra staff accounts give the user list something to page and filter. They share the demo
 * password, so they are created for local databases only. The last one is deactivated.
 */
function extraStaff(staff: DemoAccount): DemoAccount[] {
  return Array.from({ length: COUNTS.extraStaff }, (_, index) => ({
    ...staff,
    email: `staff${index + 1}@example.test`,
    is_active: index !== COUNTS.extraStaff - 1,
  }));
}

export function seedAccounts(env: NodeJS.ProcessEnv, isLocal: boolean): DemoAccount[] {
  const admin = fromEnvironment(ROLE.admin, env);
  const staff = fromEnvironment(ROLE.staff, env);
  const extras = isLocal ? extraStaff(staff) : [];

  return [admin, staff, ...extras];
}
