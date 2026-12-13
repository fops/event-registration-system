import { AppError } from '../../shared/errors/app-error.js';
import { canTransition, type EventRow, type EventStatus } from './event.schema.js';

export function assertTransition(event: EventRow, to: EventStatus): void {
  if (!canTransition(event.status, to)) {
    throw new AppError(
      'INVALID_STATUS_TRANSITION',
      `An event that is ${event.status} cannot become ${to}.`,
    );
  }
}

/** Cancelled events are kept for history and are read-only. */
export function assertEditable(event: EventRow): void {
  if (event.status === 'cancelled') {
    throw new AppError('EVENT_CANCELLED', 'This event is cancelled and can no longer be changed.');
  }
}
