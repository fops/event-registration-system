import { ACTION, RESOURCE, ROLE } from '../shared/auth/policy.constants.js';
import { can } from '../shared/auth/policy.js';
import { currentUser } from './actions/action-context.js';
import { ADMIN_PATHS } from './admin.constants.js';
import type { DashboardData } from './admin.types.js';

const LABELS: Record<string, string> = {
  [RESOURCE.events]: 'Events',
  [RESOURCE.sessions]: 'Sessions',
  [RESOURCE.attendees]: 'Attendees',
  [RESOURCE.registrations]: 'Registrations',
  [RESOURCE.users]: 'Users',
};

/** Only links the signed-in role may open, decided by the same policy as everything else. */
export async function dashboardHandler(
  _request: unknown,
  _response: unknown,
  context: { currentAdmin?: Parameters<typeof currentUser>[0] },
): Promise<DashboardData> {
  const user = currentUser(context.currentAdmin);
  const isAdmin = user.role === ROLE.admin;

  const abilities = isAdmin
    ? 'You can manage events, sessions, attendees, registrations and users.'
    : 'You can manage attendees and registrations. Events and sessions are read-only.';

  const links = Object.entries(LABELS)
    .filter(([resource]) => can(user.role, resource, ACTION.list))
    .map(([resource, label]) => ({ label, href: `${ADMIN_PATHS.resources}/${resource}` }));

  return {
    message: `Signed in as ${user.email} (${isAdmin ? 'Admin' : 'Staff'}). ${abilities}`,
    links,
  };
}
