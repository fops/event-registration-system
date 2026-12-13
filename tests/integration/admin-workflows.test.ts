import { randomUUID } from 'node:crypto';
import type { Express } from 'express';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  attemptLogin,
  createAccount,
  memoryStorage,
  PASSWORD,
  PNG,
  signIn,
  testApp,
} from '../helpers/app.js';
import { testContext, truncateAll } from '../helpers/database.js';
import {
  confirmedCount,
  hoursFromNow,
  insertAttendee,
  insertEvent,
  insertSession,
} from '../helpers/fixtures.js';

const { db } = testContext();
const { storage, objects } = memoryStorage();
const api = '/admin/api/resources';
let app: Express;
let admin: Awaited<ReturnType<typeof signIn>>;

beforeAll(async () => {
  app = await testApp({ db, storage });
});
beforeEach(async () => {
  await truncateAll(db);
  objects.clear();
  await createAccount(db, 'admin');
  admin = await signIn(app, 'admin@example.test');
});
afterAll(() => db.destroy());

/** Posts an AdminJS action as the signed-in administrator and returns its JSON. */
async function act(path: string, body: object = {}) {
  const response = await admin.agent.post(`${api}/${path}`).set(admin.csrf).send(body);
  expect(response.status).toBe(200);

  return response.body;
}

const eventForm = () => ({
  name: 'Winter Meetup',
  location: 'Oslo',
  starts_at: hoursFromNow(24).toISOString(),
  ends_at: hoursFromNow(48).toISOString(),
});

describe('an administrator sets up an event', () => {
  it('creates it, adds a session, publishes it and takes a registration', async () => {
    const event = await act('events/actions/new', eventForm());
    const session = await act('sessions/actions/new', {
      event_id: event.record.id,
      title: 'Opening',
      starts_at: hoursFromNow(25).toISOString(),
      ends_at: hoursFromNow(26).toISOString(),
      capacity: '2',
    });
    await act(`events/records/${event.record.id}/publish`);
    const attendee = await act('attendees/actions/new', {
      first_name: 'Grace',
      last_name: 'Hopper',
      email: 'grace@example.test',
    });
    const booked = await act(`attendees/records/${attendee.record.id}/register`, {
      session_id: session.record.id,
    });
    expect(booked.notice.type).toBe('success');

    const inline = await admin.agent
      .get(`${api}/events/records/${event.record.id}/sessions`)
      .expect(200);
    expect(inline.body.sessions).toMatchObject([{ title: 'Opening', confirmed: 1, available: 1 }]);
  });

  it('registers from the session page and reactivates after a cancellation', async () => {
    const event = await insertEvent(db);
    const session = await insertSession(db, event.id, { capacity: 1 });
    const attendee_id = await insertAttendee(db);
    await act(`sessions/records/${session.id}/registerAttendee`, { attendee_id });
    const { id } = await db('registrations').first();

    await act(`registrations/records/${id}/cancelRegistration`);
    expect(await confirmedCount(db, session.id)).toBe(0);
    const again = await act(`registrations/records/${id}/cancelRegistration`);
    expect(again.notice.message).toContain('already cancelled');

    await act(`registrations/records/${id}/reactivate`);
    expect(await confirmedCount(db, session.id)).toBe(1);
    const twice = await act(`registrations/records/${id}/reactivate`);
    expect(twice.notice.message).toContain('already active');
  });
});

describe('editing a session', () => {
  it('keeps a description that is not sent, and clears one sent empty', async () => {
    const event = await insertEvent(db);
    const session = await insertSession(db, event.id, { description: 'Bring a laptop.' });
    const form = {
      title: 'Renamed',
      starts_at: session.starts_at.toISOString(),
      ends_at: session.ends_at.toISOString(),
      capacity: '5',
    };
    const description = async () => (await db('sessions').first()).description;

    await act(`sessions/records/${session.id}/edit`, form);
    expect(await description()).toBe('Bring a laptop.');
    await act(`sessions/records/${session.id}/edit`, { ...form, description: '' });
    expect(await description()).toBe('');
  });
});

describe('choosing a session', () => {
  it('tags each option with whether it can be booked', async () => {
    const open = await insertEvent(db);
    const draft = await insertEvent(db, { status: 'draft' });
    const cancelled = await insertEvent(db, { status: 'cancelled' });
    await insertSession(db, open.id, { title: 'Free', capacity: 3 });
    const full = await insertSession(db, open.id, { title: 'Busy', capacity: 1 });
    await insertSession(db, open.id, { title: 'Earlier', starts_at: hoursFromNow(-2) });
    await insertSession(db, draft.id, { title: 'Unpublished' });
    await insertSession(db, cancelled.id, { title: 'Dropped' });
    await db('registrations').insert({
      session_id: full.id,
      attendee_id: await insertAttendee(db),
    });

    const found = await admin.agent.get(`${api}/sessions/actions/search`).expect(200);
    const tags = found.body.records.map(
      (record: { title: string; params: Record<string, string> }) => [
        record.title,
        record.params.availability,
      ],
    );

    expect(Object.fromEntries(tags)).toEqual({
      Dropped: 'Cancelled',
      Unpublished: 'Draft',
      Busy: 'Full',
      Free: 'Open, 3 left',
      Earlier: 'Started',
    });
  });
});

describe('bulk publishing', () => {
  it('publishes what it can and explains what it cannot', async () => {
    const ready = await insertEvent(db, { status: 'draft', name: 'Ready' });
    await insertSession(db, ready.id);
    const empty = await insertEvent(db, { status: 'draft', name: 'Empty' });

    const result = await act(`events/bulk/bulkPublish?recordIds=${ready.id},${empty.id}`);

    expect(result.notice.message).toContain('Published 1 of 2.');
    expect(result.notice.message).toContain('"Empty" cannot be published');
    expect(await db('events').where({ status: 'published' })).toMatchObject([{ name: 'Ready' }]);
  });

  it('will not publish an event that is over', async () => {
    const past = await insertEvent(db, {
      status: 'draft',
      starts_at: hoursFromNow(-48),
      ends_at: hoursFromNow(-24),
    });
    const result = await act(`events/records/${past.id}/publish`);
    expect(result.notice.message).toContain('already ended');
  });
});

describe('deleting', () => {
  it('removes an unused draft together with its banner', async () => {
    const draft = await insertEvent(db, { status: 'draft', banner_key: 'banners/x.png' });
    objects.set('banners/x.png', PNG);
    await act(`events/records/${draft.id}/delete`);
    expect(await db('events')).toHaveLength(0);
    expect(objects.size).toBe(0);
  });

  it.each(['published', 'cancelled'])('keeps a %s event', async (status) => {
    const event = await insertEvent(db, { status });
    const result = await act(`events/records/${event.id}/delete`);
    expect(result.notice.message).toContain('Only draft events');
  });

  it('protects sessions that have history or are the last of a published event', async () => {
    const event = await insertEvent(db);
    const booked = await insertSession(db, event.id);
    const spare = await insertSession(db, event.id, { title: 'Spare' });
    await db('registrations').insert({
      session_id: booked.id,
      attendee_id: await insertAttendee(db),
    });

    const history = await act(`sessions/records/${booked.id}/delete`);
    expect(history.notice.message).toContain('registration history');
    await act(`sessions/records/${spare.id}/delete`);
    await db('registrations').delete();
    const last = await act(`sessions/records/${booked.id}/delete`);
    expect(last.notice.message).toContain('at least one session');
  });

  it('keeps the sessions of a cancelled event', async () => {
    const event = await insertEvent(db, { status: 'cancelled' });
    const session = await insertSession(db, event.id);

    const result = await act(`sessions/records/${session.id}/delete`);

    expect(result.notice.message).toContain('cancelled');
    expect(await db('sessions')).toHaveLength(1);
  });

  it('removes an attendee who never registered', async () => {
    const id = await insertAttendee(db);
    await act(`attendees/records/${id}/delete`);
    expect(await db('attendees')).toHaveLength(0);
  });
});

describe('attendees', () => {
  const ada = { first_name: 'Ada', last_name: 'Lovelace', email: 'ada@example.test' };

  it('edits an attendee and refuses a duplicate email, keeping what was typed', async () => {
    await act('attendees/actions/new', ada);
    const other = await insertAttendee(db);
    const renamed = await act(`attendees/records/${other}/edit`, {
      ...ada,
      first_name: 'Augusta',
      email: 'augusta@example.test',
    });
    expect(renamed.notice.type).toBe('success');

    const clash = await act(`attendees/records/${other}/edit`, ada);
    expect(clash.record.errors.email.message).toBe('is already in use');
    expect(clash.record.params.first_name).toBe('Ada');
    const duplicate = await act('attendees/actions/new', ada);
    expect(duplicate.notice.message).toContain('already uses this email');
  });
});

describe('managing users', () => {
  const newUser = { email: 'New@Example.test', password: PASSWORD, role: 'staff' };
  const userId = async (email: string) => (await db('users').where({ email }).first()).id;

  it('creates a user who can sign in, and rejects a duplicate or weak password', async () => {
    await act('users/actions/new', newUser);
    await signIn(app, 'new@example.test');
    expect((await act('users/actions/new', newUser)).notice.message).toContain('already exists');
    const weak = await act('users/actions/new', { ...newUser, password: 'short' });
    expect(weak.record.errors.password.message).toContain('at least 12');
  });

  it('deactivates a user, which ends their session and blocks sign-in', async () => {
    await createAccount(db, 'staff');
    const staff = await signIn(app, 'staff@example.test');
    await act(`users/records/${await userId('staff@example.test')}/edit`, {
      email: 'staff@example.test',
      role: 'staff',
      is_active: 'false',
    });
    await staff.agent.get(`${api}/events/actions/list`).expect(401);
    const { response } = await attemptLogin(app, 'staff@example.test', PASSWORD);
    expect(response.status).toBe(401);
  });

  it('resets a password so that only the new one works', async () => {
    await createAccount(db, 'staff');
    const id = await userId('staff@example.test');
    await act(`users/records/${id}/resetPassword`, { password: 'a-brand-new-password' });
    expect((await attemptLogin(app, 'staff@example.test', PASSWORD)).response.status).toBe(401);
    const renewed = await attemptLogin(app, 'staff@example.test', 'a-brand-new-password');
    expect(renewed.response.status).toBe(303);
  });

  it('reports a user that no longer exists', async () => {
    const missing = randomUUID();
    const response = await admin.agent
      .post(`${api}/users/records/${missing}/resetPassword`)
      .set(admin.csrf)
      .send({ password: 'a-brand-new-password' })
      .expect(200);
    expect(response.body.notice.type).toBe('error');
  });
});

describe('banners and dashboard', () => {
  it('removes a banner and then reports that there is none', async () => {
    const event = await insertEvent(db);
    await admin.agent
      .put(`/admin/api/banners/${event.id}`)
      .set(admin.csrf)
      .set('content-type', 'image/png')
      .send(PNG)
      .expect(201);
    await admin.agent.delete(`/admin/api/banners/${event.id}`).set(admin.csrf).expect(204);
    expect(objects.size).toBe(0);
    await admin.agent.get(`/admin/api/banners/${event.id}`).expect(404);
    await admin.agent.get(`/admin/api/banners/${randomUUID()}`).expect(404);
  });

  it('refuses a banner for a cancelled or unknown event without leaving files behind', async () => {
    const cancelled = await insertEvent(db, { status: 'cancelled' });
    const upload = (id: string) =>
      admin.agent
        .put(`/admin/api/banners/${id}`)
        .set(admin.csrf)
        .set('content-type', 'image/png')
        .send(PNG);
    await upload(cancelled.id).expect(409);
    await upload(randomUUID()).expect(404);
    expect(objects.size).toBe(0);
  });

  it('shows each role only the links it may open', async () => {
    const forAdmin = await admin.agent.get('/admin/api/dashboard').expect(200);
    expect(forAdmin.body.links.map((l: { label: string }) => l.label)).toContain('Users');
    await createAccount(db, 'staff');
    const staff = await signIn(app, 'staff@example.test');
    const forStaff = await staff.agent.get('/admin/api/dashboard').expect(200);
    expect(forStaff.body.links.map((l: { label: string }) => l.label)).not.toContain('Users');
    expect(forStaff.body.message).toContain('read-only');
  });

  it('answers unknown pages with 404 and sends visitors at / to the admin', async () => {
    await admin.agent.get('/nothing-here').expect(404);
    const home = await admin.agent.get('/').expect(302);
    expect(home.headers.location).toBe('/admin');
    await admin.agent.get('/admin/frontend/assets/logo.svg').expect(200);
  });
});
