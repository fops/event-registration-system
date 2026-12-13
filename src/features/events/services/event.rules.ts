import { AppError } from '../../../shared/errors/app-error.js';
import { EVENT_STATUS, EVENT_TRANSITIONS } from '../event.constants.js';
import type { EventRow, EventStatus } from '../event.types.js';

export function canTransition(from: EventStatus, to: EventStatus): boolean {
  const targets: readonly EventStatus[] = EVENT_TRANSITIONS[from];

  return targets.includes(to);
}

export function assertTransition(event: EventRow, to: EventStatus): void {
  if (!canTransition(event.status, to)) {
    const message = `An event that is ${event.status} cannot become ${to}.`;

    throw new AppError('INVALID_STATUS_TRANSITION', message);
  }
}

/** Cancelled events are kept for history and are read-only. */
export function assertEditable(event: EventRow): void {
  if (event.status === EVENT_STATUS.cancelled) {
    const message = 'This event is cancelled and can no longer be changed.';

    throw new AppError('EVENT_CANCELLED', message);
  }
}
