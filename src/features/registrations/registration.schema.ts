import { z } from 'zod';

export const registerInput = z.object({
  session_id: z.uuid('select a session'),
  attendee_id: z.uuid('select an attendee'),
});
