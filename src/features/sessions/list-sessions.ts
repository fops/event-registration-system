import type { Database } from '../../infrastructure/database/connection.js';
import { countConfirmedBySession } from '../registrations/seats.js';
import type { SessionRow } from './session.schema.js';

export type SessionWithSeats = SessionRow & { confirmed: number; available: number };

export async function listEventSessions(
  db: Database,
  eventId: string,
): Promise<SessionWithSeats[]> {
  const sessions = await db<SessionRow>('sessions')
    .where({ event_id: eventId })
    .orderBy(['starts_at', 'title']);
  const confirmed = await countConfirmedBySession(
    db,
    sessions.map((session) => session.id),
  );
  return sessions.map((session) => {
    const taken = confirmed.get(session.id) ?? 0;
    return { ...session, confirmed: taken, available: session.capacity - taken };
  });
}
