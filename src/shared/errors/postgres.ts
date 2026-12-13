import {
  DATA_EXCEPTION_CLASS,
  RETRYABLE_SQL_STATES,
  SQL_STATE,
} from '../constants/database.constants.js';
import { AppError } from './app-error.js';
import { CONNECTION_EXCEPTION_CLASS, CONNECTION_FAILURE_CODES } from './error.constants.js';

function errorCode(error: unknown): string | undefined {
  if (error instanceof Error && 'code' in error && typeof error.code === 'string') {
    return error.code;
  }

  return undefined;
}

export function isUniqueViolation(error: unknown): boolean {
  return errorCode(error) === SQL_STATE.uniqueViolation;
}

export function isForeignKeyViolation(error: unknown): boolean {
  return errorCode(error) === SQL_STATE.foreignKeyViolation;
}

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
  if (!(error instanceof Error)) {
    return false;
  }

  const code = errorCode(error) ?? '';
  const isConnectionCode =
    CONNECTION_FAILURE_CODES.has(code) || code.startsWith(CONNECTION_EXCEPTION_CLASS);

  return (
    isConnectionCode ||
    error.name === 'KnexTimeoutError' ||
    error.message.includes('Connection terminated')
  );
}

/** Turns anything thrown into an AppError without leaking internal details. */
export function toAppError(error: unknown): AppError {
  if (error instanceof AppError) {
    return error;
  }

  const known = fromSqlState(error);

  if (known) {
    return known;
  }

  if (isConnectionFailure(error)) {
    const message = 'The database is temporarily unavailable.';

    return new AppError('DATABASE_UNAVAILABLE', message, { cause: error });
  }

  return new AppError('INTERNAL_ERROR', 'Something went wrong. Please try again.', {
    cause: error,
  });
}
