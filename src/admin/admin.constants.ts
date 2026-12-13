import { RESOURCE } from '../shared/auth/policy.constants.js';

const ROOT = '/admin';

export const ADMIN_PATHS = {
  root: ROOT,
  login: `${ROOT}/login`,
  logout: `${ROOT}/logout`,
  /** Relative to the admin root, for mounting routers. */
  bannerApi: '/api/banners',
  assistantApi: '/api/assistant',
  resources: `${ROOT}/resources`,
} as const;

export const PAGE_SIZE = {
  default: 10,
  max: 500,
  relatedRecords: 50,
} as const;

/** Largest value of a PostgreSQL integer column. */
export const MAX_DATABASE_INTEGER = 2_147_483_647;

export const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** AdminJS sends this marker for empty form values. */
export const NULL_MARKER = '__FORM_VALUE_NULL__';

export const BULK_FAILURES_SHOWN = 5;

export const NAVIGATION = {
  events: { name: 'Events', icon: 'Calendar' },
  people: { name: 'People', icon: 'Users' },
  administration: { name: 'Administration', icon: 'Shield' },
} as const;

/** `queryable` lists the only columns that may be filtered or sorted; `hidden` are never read. */
export const COLUMN_ACCESS: Record<string, { queryable: string[]; hidden?: string[] }> = {
  [RESOURCE.events]: {
    queryable: ['id', 'name', 'location', 'status', 'starts_at', 'ends_at', 'created_at'],
  },
  [RESOURCE.sessions]: {
    queryable: ['id', 'title', 'event_id', 'starts_at', 'ends_at', 'capacity', 'created_at'],
  },
  [RESOURCE.attendees]: {
    queryable: ['id', 'full_name', 'first_name', 'last_name', 'email', 'created_at'],
  },
  [RESOURCE.registrations]: {
    queryable: ['id', 'session_id', 'attendee_id', 'status', 'registered_at', 'cancelled_at'],
  },
  [RESOURCE.users]: {
    hidden: ['password_hash', 'github_id', 'sessions_valid_after'],
    queryable: ['id', 'email', 'role', 'is_active', 'created_at'],
  },
};
