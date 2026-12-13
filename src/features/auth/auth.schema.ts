import { z } from 'zod';
import { email } from '../../shared/validation/parse.js';
import { CREDENTIAL_LIMITS } from './auth.constants.js';

export const credentialsInput = z.object({
  email,
  password: z.string().min(1).max(CREDENTIAL_LIMITS.passwordLength),
});
