import { randomUUID } from 'node:crypto';
import type { Database } from '../../src/infrastructure/database/connection.js';

const HOUR = 3_600_000;

export const hoursFromNow = (hours: number) => new Date(Date.now() + hours * HOUR);

export async function insertEvent(db: Database, overrides: Record<string, unknown> = {}) {
  const [row] = await db('events')
    .insert({
      name: 'Conference',
      location: 'Berlin',
      starts_at: hoursFromNow(-24),
      ends_at: hoursFromNow(72),
      status: 'published',
      ...overrides,
    })
    .returning('*');

  return row;
}

export async function insertSession(
  db: Database,
  eventId: string,
  overrides: Record<string, unknown> = {},
) {
  const [row] = await db('sessions')
    .insert({
      event_id: eventId,
      title: 'Keynote',
      starts_at: hoursFromNow(24),
      ends_at: hoursFromNow(25),
      capacity: 5,
      ...overrides,
    })
    .returning('*');

  return row;
}

export async function insertAttendees(db: Database, count: number): Promise<string[]> {
  const rows = Array.from({ length: count }, () => ({
    first_name: 'Test',
    last_name: 'Attendee',
    email: `${randomUUID()}@example.test`,
  }));
  const inserted: { id: string }[] = await db('attendees').insert(rows).returning('id');

  return inserted.map((row) => row.id);
}

export async function insertAttendee(db: Database): Promise<string> {
  const [id] = await insertAttendees(db, 1);

  if (!id) {
    throw new Error('No attendee inserted');
  }

  return id;
}

export async function confirmedCount(db: Database, sessionId: string): Promise<number> {
  const row = await db('registrations')
    .where({ session_id: sessionId, status: 'confirmed' })
    .count<{ count: string }>('*')
    .first();

  return Number(row?.count ?? 0);
}

/** Error codes of the rejected promises, so tests can assert on expected domain errors. */
export function rejectionCodes(results: PromiseSettledResult<unknown>[]): string[] {
  return results.flatMap((result) =>
    result.status === 'rejected' ? [result.reason?.code ?? String(result.reason)] : [],
  );
}
