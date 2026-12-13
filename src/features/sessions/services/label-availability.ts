import type { Database } from '../../../infrastructure/database/connection.js';
import { EVENT_STATUS } from '../../events/event.constants.js';
import { countConfirmedBySession } from '../../registrations/registration.queries.js';
import { findSessionBookingStates } from '../session.queries.js';
import type { SessionBookingState } from '../session.types.js';

/** Follows the order of assertSeatCanBeTaken, so the label gives the reason booking would. */
function label(session: SessionBookingState, confirmed: number): string {
  if (session.status === EVENT_STATUS.cancelled) {
    return 'Cancelled';
  }

  if (session.status === EVENT_STATUS.draft) {
    return 'Draft';
  }

  if (session.starts_at <= new Date()) {
    return 'Started';
  }

  const left = session.capacity - confirmed;

  return left > 0 ? `Open, ${left} left` : 'Full';
}

/** Whether each session can be booked, as of now. For display only: booking checks again. */
export async function labelAvailability(
  db: Database,
  sessionIds: string[],
): Promise<Map<string, string>> {
  const sessions = await findSessionBookingStates(db, sessionIds);
  const confirmed = await countConfirmedBySession(db, sessionIds);

  return new Map(
    sessions.map((session) => [session.id, label(session, confirmed.get(session.id) ?? 0)]),
  );
}
