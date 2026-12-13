import { SECOND_MS } from './time.constants.js';

export const DATABASE_TIMEOUTS = {
  connectMs: 10 * SECOND_MS,
  acquireMs: 15 * SECOND_MS,
  idleConnectionMs: 10 * SECOND_MS,
  statementMs: 15 * SECOND_MS,
  lockMs: 5 * SECOND_MS,
  idleInTransactionMs: 15 * SECOND_MS,
} as const;

/** SQLSTATE codes the application reacts to. ER001 and ER002 are raised by our own triggers. */
export const SQL_STATE = {
  uniqueViolation: '23505',
  foreignKeyViolation: '23503',
  checkViolation: '23514',
  sessionFull: 'ER001',
  capacityBelowRegistrations: 'ER002',
} as const;

/** Failures that say nothing about the request itself: trying again is reasonable. */
export const RETRYABLE_SQL_STATES: ReadonlySet<string> = new Set([
  '40001', // serialization failure
  '40P01', // deadlock detected
  '55P03', // lock not available
  '57014', // statement cancelled by timeout
  '25P03', // idle in transaction timeout
]);

/** Class 22 is "data exception": the value itself cannot be stored. */
export const DATA_EXCEPTION_CLASS = '22';

export const TABLES = {
  users: 'users',
  events: 'events',
  sessions: 'sessions',
  attendees: 'attendees',
  registrations: 'registrations',
  userSessions: 'user_sessions',
  aiUsage: 'ai_usage',
} as const;
