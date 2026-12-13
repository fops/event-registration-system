import type { z } from 'zod';
import type { REGISTRATION_STATUSES } from './registration.constants.js';
import type { registerInput } from './registration.schema.js';

export type RegistrationStatus = (typeof REGISTRATION_STATUSES)[number];

export type RegisterInput = z.output<typeof registerInput>;

export type RegistrationRow = {
  id: string;
  session_id: string;
  attendee_id: string;
  status: RegistrationStatus;
  registered_at: Date;
  cancelled_at: Date | null;
  updated_at: Date;
};
