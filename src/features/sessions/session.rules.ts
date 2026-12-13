import { AppError } from '../../shared/errors/app-error.js';
import type { EventRow } from '../events/event.schema.js';

export function assertWithinEvent(
  session: { starts_at: Date; ends_at: Date },
  event: EventRow,
): void {
  if (session.starts_at < event.starts_at || session.ends_at > event.ends_at) {
    const window = `${event.starts_at.toISOString()} and ${event.ends_at.toISOString()}`;
    throw new AppError('SESSION_OUTSIDE_EVENT', `The session must take place between ${window}.`);
  }
}
