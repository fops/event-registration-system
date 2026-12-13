import type { Database } from '../../../infrastructure/database/connection.js';
import { countConfirmedBySession } from '../../registrations/registration.queries.js';
import { listSessionsOfEvent } from '../session.queries.js';
import type { SessionWithSeats } from '../session.types.js';

export async function listEventSessions(
  db: Database,
  eventId: string,
): Promise<SessionWithSeats[]> {
  const sessions = await listSessionsOfEvent(db, eventId);
  const sessionIds = sessions.map((session) => session.id);
  const confirmedBySession = await countConfirmedBySession(db, sessionIds);

  return sessions.map((session) => {
    const confirmed = confirmedBySession.get(session.id) ?? 0;

    return { ...session, confirmed, available: session.capacity - confirmed };
  });
}
