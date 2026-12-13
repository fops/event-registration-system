import { AppError } from '../../../shared/errors/app-error.js';
import { isUniqueViolation } from '../../../shared/errors/postgres.js';

export function rejectDuplicateUser(error: unknown): never {
  if (!isUniqueViolation(error)) {
    throw error;
  }

  throw new AppError('EMAIL_TAKEN', 'A user with this email already exists.', { cause: error });
}
