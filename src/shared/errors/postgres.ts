import {
  DATA_EXCEPTION_CLASS,
  RETRYABLE_SQL_STATES,
  SQL_STATE,
} from '../constants/database.constants.js';
import { AppError } from './app-error.js';

const CONNECTION_FAILURE_CODES = new Set([
  'ECONNREFUSED',
  'ECONNRESET',
  'ETIMEDOUT',
  'ENOTFOUND',
  '57P01',
  '57P03',
  '53300',
]);

function errorCode(error: unknown): string | undefined {
  if (error instanceof Error && 'code' in error && typeof error.code === 'string') {
    return error.code;
  }
  return undefined;
}

export const isUniqueViolation = (error: unknown) => errorCode(error) === SQL_STATE.uniqueViolation;
export const isForeignKeyViolation = (error: unknown) =>
  errorCode(error) === SQL_STATE.foreignKeyViolation;

function fromSqlState(error: unknown): AppError | null {
  const code = errorCode(error);
  const cause = error;

  if (code === undefined) {
    return null;
  }
  if (RETRYABLE_SQL_STATES.has(code)) {
    return new AppError('BUSY', 'The system is busy. Please try again.', { cause });
  }
  if (code === SQL_STATE.sessionFull) {
    return new AppError('SESSION_FULL', 'This session is fully booked.', { cause });
  }
  if (code === SQL_STATE.capacityBelowRegistrations) {
    const message = 'Capacity cannot be lower than the confirmed registrations.';
    return new AppError('CAPACITY_BELOW_REGISTRATIONS', message, { cause });
  }
  if (code.startsWith(DATA_EXCEPTION_CLASS) || code === SQL_STATE.checkViolation) {
    return new AppError('VALIDATION_ERROR', 'One of the values is not allowed.', { cause });
  }
  return null;
}

function isConnectionFailure(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  const code = errorCode(error);
  if (code !== undefined && (CONNECTION_FAILURE_CODES.has(code) || code.startsWith('08'))) {
    return true;
  }
  return error.name === 'KnexTimeoutError' || error.message.includes('Connection terminated');
}

/** Turns anything thrown into an AppError without leaking internal details. */
export function toAppError(error: unknown): AppError {
  if (error instanceof AppError) return error;
  const known = fromSqlState(error);
  if (known) return known;
  if (isConnectionFailure(error)) {
    return new AppError('DATABASE_UNAVAILABLE', 'The database is temporarily unavailable.', {
      cause: error,
    });
  }
  return new AppError('INTERNAL_ERROR', 'Something went wrong. Please try again.', {
    cause: error,
  });
}
