export const ROLES = ['admin', 'staff'] as const;
export type Role = (typeof ROLES)[number];

export type CurrentUser = { id: string; email: string; role: Role };

const READ = ['list', 'show', 'search'];

/** Staff permissions. Anything not listed is denied; admins may do everything. */
const STAFF_ALLOWED: Record<string, readonly string[]> = {
  events: [...READ, 'sessions'],
  sessions: [...READ, 'registerAttendee'],
  attendees: [...READ, 'new', 'edit', 'register'],
  registrations: [...READ, 'new', 'cancelRegistration', 'reactivate'],
  users: [],
};

/**
 * The single source of truth for authorisation. AdminJS uses it to decide what to show, and the
 * HTTP guard uses it to reject direct requests.
 */
export function can(role: Role, resource: string, action: string): boolean {
  if (!Object.hasOwn(STAFF_ALLOWED, resource)) return false;
  if (role === 'admin') return true;
  return STAFF_ALLOWED[resource]?.includes(action) ?? false;
}
