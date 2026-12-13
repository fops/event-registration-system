import { AppError } from '../../../shared/errors/app-error.js';
import { isUniqueViolation } from '../../../shared/errors/postgres.js';

export function rejectDuplicateEmail(error: unknown): never {
  if (!isUniqueViolation(error)) {
    throw error;
  }

  throw new AppError('EMAIL_TAKEN', 'Another attendee already uses this email address.', {
    cause: error,
    fields: { email: 'is already in use' },
  });
}
