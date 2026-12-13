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

export const isUniqueViolation = (error: unknown) => errorCode(error) === '23505';
export const isForeignKeyViolation = (error: unknown) => errorCode(error) === '23503';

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
  if (isConnectionFailure(error)) {
    return new AppError('DATABASE_UNAVAILABLE', 'The database is temporarily unavailable.', {
      cause: error,
    });
  }
  return new AppError('INTERNAL_ERROR', 'Something went wrong. Please try again.', {
    cause: error,
  });
}
