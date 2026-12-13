import { z } from 'zod';
import { ROLES } from '../../shared/auth/policy.constants.js';
import { email } from '../../shared/validation/parse.js';
import { PASSWORD_LIMITS } from './user.constants.js';

export const password = z
  .string()
  .min(PASSWORD_LIMITS.minLength, `must be at least ${PASSWORD_LIMITS.minLength} characters`)
  .max(PASSWORD_LIMITS.maxLength);

export const createUserInput = z.object({ email, password, role: z.enum(ROLES) });

/** AdminJS submits form booleans as strings. */
const formBoolean = z.union([
  z.boolean(),
  z.enum(['true', 'false']).transform((value) => value === 'true'),
]);

export const updateUserInput = z.object({ email, role: z.enum(ROLES), is_active: formBoolean });

export const resetPasswordInput = z.object({ password });
