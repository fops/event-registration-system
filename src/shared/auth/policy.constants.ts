export const ROLE = {
  admin: 'admin',
  staff: 'staff',
} as const;

export const ROLES = [ROLE.admin, ROLE.staff] as const;

/** AdminJS resource ids; they are also the table names. */
export const RESOURCE = {
  events: 'events',
  sessions: 'sessions',
  attendees: 'attendees',
  registrations: 'registrations',
  users: 'users',
} as const;

export const ACTION = {
  list: 'list',
  show: 'show',
  search: 'search',
  new: 'new',
  edit: 'edit',
  delete: 'delete',
  bulkDelete: 'bulkDelete',
  publish: 'publish',
  cancelEvent: 'cancelEvent',
  bulkPublish: 'bulkPublish',
  eventSessions: 'sessions',
  registerAttendee: 'registerAttendee',
  register: 'register',
  cancelRegistration: 'cancelRegistration',
  reactivate: 'reactivate',
  resetPassword: 'resetPassword',
} as const;

const READ_ACTIONS = [ACTION.list, ACTION.show, ACTION.search];

/** Staff permissions. Anything not listed is denied; admins may do everything. */
export const STAFF_PERMISSIONS: Record<string, readonly string[]> = {
  [RESOURCE.events]: [...READ_ACTIONS, ACTION.eventSessions],
  [RESOURCE.sessions]: [...READ_ACTIONS, ACTION.registerAttendee],
  [RESOURCE.attendees]: [...READ_ACTIONS, ACTION.new, ACTION.edit, ACTION.register],
  [RESOURCE.registrations]: [
    ...READ_ACTIONS,
    ACTION.new,
    ACTION.cancelRegistration,
    ACTION.reactivate,
  ],
  [RESOURCE.users]: [],
};
