import { AppError } from '../../../shared/errors/app-error.js';
import type { EventRow } from '../../events/event.types.js';
import type { TimeWindow } from '../session.types.js';

export function assertWithinEvent(session: TimeWindow, event: EventRow): void {
  const startsTooEarly = session.starts_at < event.starts_at;
  const endsTooLate = session.ends_at > event.ends_at;

  if (startsTooEarly || endsTooLate) {
    const window = `${event.starts_at.toISOString()} and ${event.ends_at.toISOString()}`;

    throw new AppError('SESSION_OUTSIDE_EVENT', `The session must take place between ${window}.`);
  }
}
