import type { EventRow } from '../../../features/events/event.types.js';
import type { RegistrationRow } from '../../../features/registrations/registration.types.js';
import type { SessionRow } from '../../../features/sessions/session.types.js';
import type { Role } from '../../../shared/auth/policy.types.js';

type Generated = 'created_at' | 'updated_at';

export type DemoAttendee = {
  id: string;
  first_name: string;
  last_name: string;
  email: string;
};

export type DemoEvent = Omit<EventRow, Generated>;

export type DemoSession = Omit<SessionRow, Generated>;

export type DemoRegistration = Omit<RegistrationRow, 'updated_at'>;

export type DemoAccount = {
  email: string;
  password: string;
  role: Role;
  is_active: boolean;
};
