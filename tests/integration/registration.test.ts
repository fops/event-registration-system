import { randomUUID } from 'node:crypto';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { cancelEvent } from '../../src/features/events/services/cancel-event.js';
import { publishEvent } from '../../src/features/events/services/publish-event.js';
import { updateEvent } from '../../src/features/events/services/update-event.js';
import { cancelRegistration } from '../../src/features/registrations/services/cancel-registration.js';
import { reactivateRegistration } from '../../src/features/registrations/services/reactivate-registration.js';
import { registerAttendee } from '../../src/features/registrations/services/register-attendee.js';
import { createSession } from '../../src/features/sessions/services/create-session.js';
import { updateSession } from '../../src/features/sessions/services/update-session.js';
import { testContext, truncateAll } from '../helpers/database.js';
import {
  confirmedCount,
  hoursFromNow,
  insertAttendee,
  insertEvent,
  insertSession,
} from '../helpers/fixtures.js';

const context = testContext();
const { db } = context;

beforeEach(() => truncateAll(db));
afterAll(() => db.destroy());

async function setup(eventOverrides = {}, sessionOverrides = {}) {
  const event = await insertEvent(db, eventOverrides);
  const session = await insertSession(db, event.id, sessionOverrides);
  const attendeeId = await insertAttendee(db);

  return { event, session, attendeeId };
}

const register = (session_id: string, attendee_id: string) =>
  registerAttendee(context, { session_id, attendee_id });

describe('registration rules', () => {
  it('registers an attendee for a published, upcoming session', async () => {
    const { session, attendeeId } = await setup();
    const registration = await register(session.id, attendeeId);
    expect(registration.status).toBe('confirmed');
  });

  it('rejects a duplicate registration', async () => {
    const { session, attendeeId } = await setup();
    await register(session.id, attendeeId);
    await expect(register(session.id, attendeeId)).rejects.toMatchObject({
      code: 'ALREADY_REGISTERED',
    });
  });

  it('rejects a fully booked session', async () => {
    const { session, attendeeId } = await setup({}, { capacity: 1 });
    await register(session.id, attendeeId);
    await expect(register(session.id, await insertAttendee(db))).rejects.toMatchObject({
      code: 'SESSION_FULL',
    });
  });

  it.each(['draft', 'cancelled'])('rejects a %s event', async (status) => {
    const { session, attendeeId } = await setup({ status });
    await expect(register(session.id, attendeeId)).rejects.toMatchObject({
      code: 'EVENT_NOT_PUBLISHED',
    });
  });

  it('rejects a session that has already started', async () => {
    const { session, attendeeId } = await setup({}, { starts_at: hoursFromNow(-1) });
    await expect(register(session.id, attendeeId)).rejects.toMatchObject({
      code: 'SESSION_ALREADY_STARTED',
    });
  });

  it('rejects unknown sessions and attendees', async () => {
    const { session, attendeeId } = await setup();
    await expect(register(randomUUID(), attendeeId)).rejects.toMatchObject({
      code: 'SESSION_NOT_FOUND',
    });
    await expect(register(session.id, randomUUID())).rejects.toMatchObject({
      code: 'ATTENDEE_NOT_FOUND',
    });
  });
});

describe('cancellation and reactivation', () => {
  it('cancelling releases the seat for someone else', async () => {
    const { session, attendeeId } = await setup({}, { capacity: 1 });
    const registration = await register(session.id, attendeeId);
    await cancelRegistration(context, registration.id);
    await register(session.id, await insertAttendee(db));
    expect(await confirmedCount(db, session.id)).toBe(1);
  });

  it('reactivation respects capacity', async () => {
    const { session, attendeeId } = await setup({}, { capacity: 1 });
    const registration = await register(session.id, attendeeId);
    await cancelRegistration(context, registration.id);
    await register(session.id, await insertAttendee(db));
    await expect(reactivateRegistration(context, registration.id)).rejects.toMatchObject({
      code: 'SESSION_FULL',
    });
  });

  it('registering again revives the cancelled registration instead of duplicating it', async () => {
    const { session, attendeeId } = await setup();
    const first = await register(session.id, attendeeId);
    await cancelRegistration(context, first.id);
    const second = await register(session.id, attendeeId);
    expect(second.id).toBe(first.id);
    expect(second.cancelled_at).toBeNull();
  });
});

describe('session and event invariants', () => {
  const input = (session: { starts_at: Date; ends_at: Date }, capacity: number) => ({
    title: 'Keynote',
    starts_at: session.starts_at,
    ends_at: session.ends_at,
    capacity,
  });

  it('does not allow capacity below the confirmed registrations', async () => {
    const { session, attendeeId } = await setup();
    await register(session.id, attendeeId);
    await register(session.id, await insertAttendee(db));
    await expect(updateSession(context, session.id, input(session, 1))).rejects.toMatchObject({
      code: 'CAPACITY_BELOW_REGISTRATIONS',
    });
    await expect(updateSession(context, session.id, input(session, 2))).resolves.toBeDefined();
  });

  it('keeps sessions inside the event window, from both directions', async () => {
    const { event, session } = await setup();
    const outside = { starts_at: hoursFromNow(100), ends_at: hoursFromNow(101), capacity: 5 };
    await expect(
      createSession(context, { event_id: event.id, title: 'Late', ...outside }),
    ).rejects.toMatchObject({ code: 'SESSION_OUTSIDE_EVENT' });

    await expect(
      updateEvent(context, event.id, {
        name: event.name,
        location: event.location,
        starts_at: event.starts_at,
        ends_at: new Date(session.starts_at),
      }),
    ).rejects.toMatchObject({ code: 'SESSION_OUTSIDE_EVENT' });
  });

  it('publishes only drafts that have sessions', async () => {
    const event = await insertEvent(db, { status: 'draft' });
    await expect(publishEvent(context, event.id)).rejects.toMatchObject({
      code: 'EVENT_NOT_PUBLISHABLE',
    });
    await insertSession(db, event.id);
    await publishEvent(context, event.id);
    await expect(publishEvent(context, event.id)).rejects.toMatchObject({
      code: 'INVALID_STATUS_TRANSITION',
    });
  });

  it('cancelling keeps existing registrations and blocks new ones', async () => {
    const { event, session, attendeeId } = await setup();
    await register(session.id, attendeeId);
    await cancelEvent(context, event.id);
    expect(await confirmedCount(db, session.id)).toBe(1);
    await expect(register(session.id, await insertAttendee(db))).rejects.toMatchObject({
      code: 'EVENT_NOT_PUBLISHED',
    });
    await expect(publishEvent(context, event.id)).rejects.toMatchObject({
      code: 'INVALID_STATUS_TRANSITION',
    });
  });

  it('enforces invariants in the database even without the application', async () => {
    const { session, attendeeId } = await setup();
    await db('registrations').insert({ session_id: session.id, attendee_id: attendeeId });
    await expect(
      db('registrations').insert({ session_id: session.id, attendee_id: attendeeId }),
    ).rejects.toMatchObject({ code: '23505' });
    await expect(
      db('sessions').where({ id: session.id }).update({ capacity: 0 }),
    ).rejects.toThrow();
    await expect(db('sessions').where({ id: session.id }).delete()).rejects.toMatchObject({
      code: '23503',
    });
  });
});
