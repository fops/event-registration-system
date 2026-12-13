import { z } from 'zod';
import { MAX_CALLBACK_VALUE_LENGTH } from './github.constants.js';

export const tokenResponse = z.object({ access_token: z.string().min(1) });

export const userResponse = z.object({ id: z.number().int().positive() });

export const emailsResponse = z.array(
  z.object({ email: z.string(), primary: z.boolean(), verified: z.boolean() }),
);

export const callbackQuery = z.object({
  code: z.string().min(1).max(MAX_CALLBACK_VALUE_LENGTH),
  state: z.string().min(1).max(MAX_CALLBACK_VALUE_LENGTH),
});
