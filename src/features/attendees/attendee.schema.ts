import { z } from 'zod';
import { email, requiredText } from '../../shared/validation/parse.js';
import { ATTENDEE_LIMITS } from './attendee.constants.js';

export const attendeeInput = z.object({
  first_name: requiredText(ATTENDEE_LIMITS.nameLength),
  last_name: requiredText(ATTENDEE_LIMITS.nameLength),
  email,
});
