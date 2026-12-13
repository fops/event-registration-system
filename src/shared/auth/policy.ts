import { ROLE, STAFF_PERMISSIONS } from './policy.constants.js';
import type { Role } from './policy.types.js';

/**
 * The single source of truth for authorisation. AdminJS uses it to decide what to show, and the
 * HTTP guard uses it to reject direct requests.
 */
export function can(role: Role, resource: string, action: string): boolean {
  // hasOwn, so names like "constructor" are not mistaken for resources.
  if (!Object.hasOwn(STAFF_PERMISSIONS, resource)) {
    return false;
  }

  if (role === ROLE.admin) {
    return true;
  }

  const allowedActions = STAFF_PERMISSIONS[resource] ?? [];

  return allowedActions.includes(action);
}
