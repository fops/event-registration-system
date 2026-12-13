import { z } from 'zod';

export const REGISTRATION_STATUSES = ['confirmed', 'cancelled'] as const;

export type RegistrationRow = {
  id: string;
  session_id: string;
  attendee_id: string;
  status: (typeof REGISTRATION_STATUSES)[number];
  registered_at: Date;
  cancelled_at: Date | null;
  updated_at: Date;
};

export const registerInput = z.object({
  session_id: z.uuid('select a session'),
  attendee_id: z.uuid('select an attendee'),
});
