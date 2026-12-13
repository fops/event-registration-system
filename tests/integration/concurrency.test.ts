import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { cancelEvent } from '../../src/features/events/services/cancel-event.js';
import { updateEvent } from '../../src/features/events/services/update-event.js';
import { cancelRegistration } from '../../src/features/registrations/services/cancel-registration.js';
import { registerAttendee } from '../../src/features/registrations/services/register-attendee.js';
import { createSession } from '../../src/features/sessions/services/create-session.js';
import { updateSession } from '../../src/features/sessions/services/update-session.js';
import { testContext, truncateAll } from '../helpers/database.js';
import {
  confirmedCount,
  hoursFromNow,
  insertAttendee,
  insertAttendees,
  insertEvent,
  insertSession,
  rejectionCodes,
} from '../helpers/fixtures.js';

const context = testContext();
const { db } = context;

beforeEach(() => truncateAll(db));
afterAll(() => db.destroy());

async function setup(capacity = 5) {
  const event = await insertEvent(db);
  const session = await insertSession(db, event.id, { capacity });

  return { event, session };
}

const register = (session_id: string, attendee_id: string) =>
  registerAttendee(context, { session_id, attendee_id });

// Each test asserts invariants that must hold for every interleaving, never a particular order.
describe('concurrent operations', () => {
  it('never oversells: 30 attendees for 5 seats', async () => {
    const { session } = await setup(5);
    const attendees = await insertAttendees(db, 30);

    const results = await Promise.allSettled(attendees.map((id) => register(session.id, id)));

    expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(5);
    expect(rejectionCodes(results)).toEqual(Array(25).fill('SESSION_FULL'));
    expect(await confirmedCount(db, session.id)).toBe(5);
  });

  it('registers the same attendee only once', async () => {
    const { session } = await setup();
    const attendeeId = await insertAttendee(db);

    const results = await Promise.allSettled(
      Array.from({ length: 10 }, () => register(session.id, attendeeId)),
    );

    expect(rejectionCodes(results)).toEqual(Array(9).fill('ALREADY_REGISTERED'));
    expect(await confirmedCount(db, session.id)).toBe(1);
  });

  it('stays within capacity while seats are cancelled and taken', async () => {
    const { session } = await setup(5);
    const holders = await insertAttendees(db, 5);
    const registrations = await Promise.all(holders.map((id) => register(session.id, id)));
    const waiting = await insertAttendees(db, 10);

    const results = await Promise.allSettled([
      ...registrations.map((registration) => cancelRegistration(context, registration.id)),
      ...waiting.map((id) => register(session.id, id)),
    ]);

    expect(rejectionCodes(results).every((code) => code === 'SESSION_FULL')).toBe(true);
    expect(await confirmedCount(db, session.id)).toBeLessThanOrEqual(5);
  });

  it('keeps capacity and registrations consistent during a capacity reduction', async () => {
    const { session } = await setup(10);
    const attendees = await insertAttendees(db, 10);

    const results = await Promise.allSettled([
      ...attendees.map((id) => register(session.id, id)),
      updateSession(context, session.id, {
        title: session.title,
        starts_at: session.starts_at,
        ends_at: session.ends_at,
        capacity: 3,
      }),
    ]);

    const { capacity } = await db('sessions').where({ id: session.id }).first();
    expect(await confirmedCount(db, session.id)).toBeLessThanOrEqual(capacity);
    const allowed = ['SESSION_FULL', 'CAPACITY_BELOW_REGISTRATIONS'];
    expect(rejectionCodes(results).every((code) => allowed.includes(code))).toBe(true);
  });

  it('stays consistent when an event is cancelled during a rush of registrations', async () => {
    const { event, session } = await setup(50);
    const attendees = await insertAttendees(db, 20);

    const results = await Promise.allSettled([
      ...attendees.slice(0, 10).map((id) => register(session.id, id)),
      cancelEvent(context, event.id),
      ...attendees.slice(10).map((id) => register(session.id, id)),
    ]);

    expect(rejectionCodes(results).every((code) => code === 'EVENT_NOT_PUBLISHED')).toBe(true);
    const succeeded = results.filter((result) => result.status === 'fulfilled').length - 1;
    expect(await confirmedCount(db, session.id)).toBe(succeeded);
  });

  // Timestamps cannot show commit order (now() is when a transaction began), so this test
  // forces the interleaving: a cancellation is written but not yet committed.
  it('makes a registration wait for a cancellation in progress, then refuses it', async () => {
    const { event, session } = await setup();
    const attendeeId = await insertAttendee(db);
    const cancelling = await db.transaction();
    await cancelling('events').where({ id: event.id }).forUpdate().first();
    await cancelling('events').where({ id: event.id }).update({ status: 'cancelled' });

    try {
      const attempt = register(session.id, attendeeId).then(
        () => 'registered',
        (error: { code: string }) => error.code,
      );
      await vi.waitFor(async () => {
        const { rows } = await db.raw('SELECT 1 FROM pg_locks WHERE NOT granted');
        expect(rows.length).toBeGreaterThan(0);
      });
      await cancelling.commit();

      expect(await attempt).toBe('EVENT_NOT_PUBLISHED');
      expect(await confirmedCount(db, session.id)).toBe(0);
    } finally {
      // A failed expectation must not leave the lock held for the rest of the run.
      if (!cancelling.isCompleted()) {
        await cancelling.rollback();
      }
    }
  });

  it('never leaves a session outside its event when both change at once', async () => {
    for (let attempt = 0; attempt < 10; attempt += 1) {
      const event = await insertEvent(db);
      await Promise.allSettled([
        createSession(context, {
          event_id: event.id,
          title: 'Late session',
          starts_at: hoursFromNow(60),
          ends_at: hoursFromNow(61),
          capacity: 5,
        }),
        updateEvent(context, event.id, {
          name: event.name,
          location: event.location,
          starts_at: event.starts_at,
          ends_at: hoursFromNow(48),
        }),
      ]);
    }

    const stray = await db('sessions')
      .join('events', 'events.id', 'sessions.event_id')
      .whereRaw('sessions.ends_at > events.ends_at')
      .first('sessions.id');
    expect(stray).toBeUndefined();
  });
});
