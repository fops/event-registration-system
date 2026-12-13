import { z } from 'zod';
import { email, requiredText } from '../../shared/validation/parse.js';

export const attendeeInput = z.object({
  first_name: requiredText(100),
  last_name: requiredText(100),
  email,
});
