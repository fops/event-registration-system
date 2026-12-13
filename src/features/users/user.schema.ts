import { z } from 'zod';
import { ROLES } from '../../shared/auth/policy.js';
import { email } from '../../shared/validation/parse.js';
import { MIN_PASSWORD_LENGTH } from '../auth/password.js';

export const password = z
  .string()
  .min(MIN_PASSWORD_LENGTH, `must be at least ${MIN_PASSWORD_LENGTH} characters`)
  .max(200);

export const createUserInput = z.object({ email, password, role: z.enum(ROLES) });

export const updateUserInput = z.object({
  email,
  role: z.enum(ROLES),
  // AdminJS submits form booleans as strings.
  is_active: z.union([z.boolean(), z.enum(['true', 'false']).transform((v) => v === 'true')]),
});
