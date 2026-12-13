import type { Express } from 'express';
import request from 'supertest';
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
import { insertAttendee, insertEvent, insertSession } from '../helpers/fixtures.js';

const { db } = testContext();
const { storage, objects } = memoryStorage();
let app: Express;
let adminId: string;
let staffId: string;

beforeAll(async () => {
  await truncateAll(db);
  app = await testApp({ db, storage });
});
beforeEach(async () => {
  await truncateAll(db);
  objects.clear();
  adminId = await createAccount(db, 'admin');
  staffId = await createAccount(db, 'staff');
});
afterAll(() => db.destroy());

const api = '/admin/api/resources';
const eventForm = {
  name: 'Injected',
  location: 'Berlin',
  starts_at: '2030-01-01T10:00:00.000Z',
  ends_at: '2030-01-02T10:00:00.000Z',
};

describe('authentication', () => {
  it('rejects unauthenticated access', async () => {
    await request(app).get(`${api}/events/actions/list`).expect(401);
    await request(app).put(`/admin/api/banners/${adminId}`).send(PNG).expect(401);
    await request(app).post('/admin/api/assistant').send({}).expect(401);
    const page = await request(app).get('/admin').expect(302);
    expect(page.headers.location).toBe('/admin/login');
  });

  it('gives the same answer for a wrong password and an unknown email', async () => {
    const wrong = await attemptLogin(app, 'admin@example.test', 'wrong-password-123');
    const unknown = await attemptLogin(app, 'nobody@example.test', 'wrong-password-123');

    for (const { response } of [wrong, unknown]) {
      expect(response.status).toBe(401);
      expect(response.text).toContain('Invalid email or password.');
    }
  });

  it('issues a new, HttpOnly session cookie on sign-in', async () => {
    const agent = request.agent(app);
    const page = await agent.get('/admin/login');
    const before = String(page.headers['set-cookie']);
    const token = /name="_csrf" value="([^"]+)"/.exec(page.text)?.[1];
    const login = await agent
      .post('/admin/login')
      .type('form')
      .send({ email: 'admin@example.test', password: PASSWORD, _csrf: token })
      .expect(303);
    const after = String(login.headers['set-cookie']);
    expect(after).toContain('HttpOnly');
    expect(after).toContain('SameSite=Lax');
    expect(after.match(/sid=([^;]+)/)?.[1]).not.toBe(before.match(/sid=([^;]+)/)?.[1]);
  });

  it('shows a fresh login form when the page has gone stale', async () => {
    const agent = request.agent(app);
    await agent.get('/admin/login');
    const response = await agent
      .post('/admin/login')
      .set('accept', 'text/html')
      .type('form')
      .send({ email: 'admin@example.test', password: PASSWORD, _csrf: 'stale' })
      .expect(403);

    expect(response.text).toContain('This page expired');
    expect(response.text).toMatch(/name="_csrf" value="[^"]+"/);
  });

  it('rate limits repeated failures', async () => {
    const limited = await testApp({ db });
    let status = 0;

    for (let attempt = 0; attempt < 11; attempt += 1) {
      ({
        response: { status },
      } = await attemptLogin(limited, 'admin@example.test', 'nope'));
    }

    expect(status).toBe(429);
  });

  it('invalidates the session on logout', async () => {
    const { agent, response } = await attemptLogin(app, 'admin@example.test', PASSWORD);
    const cookie = String(response.headers['set-cookie']).split(';')[0] ?? '';
    await agent.get('/admin/logout').expect(302);
    await request(app).get(`${api}/events/actions/list`).set('cookie', cookie).expect(401);
  });

  it('blocks a cross-site logout', async () => {
    const { agent } = await signIn(app, 'admin@example.test');
    await agent.get('/admin/logout').set('sec-fetch-site', 'cross-site').expect(403);
    await agent.get(`${api}/events/actions/list`).expect(200);
  });

  it('applies deactivation and demotion to existing sessions', async () => {
    const admin = await signIn(app, 'admin@example.test');
    await db('users').where({ id: adminId }).update({ role: 'staff' });
    await admin.agent.get(`${api}/users/actions/list`).expect(403);
    await db('users').where({ id: adminId }).update({ is_active: false });
    await admin.agent.get(`${api}/events/actions/list`).expect(401);
  });
});

describe('authorisation', () => {
  it('refuses privileged mutations sent directly by staff', async () => {
    const { agent, csrf } = await signIn(app, 'staff@example.test');
    const event = await insertEvent(db, { status: 'draft' });
    const session = await insertSession(db, event.id);
    const attempts = [
      agent.post(`${api}/events/actions/new`).send(eventForm),
      agent.post(`${api}/events/records/${event.id}/edit`).send(eventForm),
      agent.post(`${api}/events/records/${event.id}/publish`),
      agent.post(`${api}/events/records/${event.id}/delete`),
      agent.post(`${api}/events/bulk/bulkPublish?recordIds=${event.id}`),
      agent.post(`${api}/sessions/records/${session.id}/edit`).send({ capacity: 1 }),
      agent.post(`${api}/users/actions/new`).send({ email: 'x@example.test', role: 'admin' }),
      agent.post(`${api}/users/records/${staffId}/edit`).send({ role: 'admin' }),
      agent.put(`/admin/api/banners/${event.id}`).set('content-type', 'image/png').send(PNG),
      agent.delete(`/admin/api/banners/${event.id}`),
    ];

    for (const attempt of attempts) {
      expect((await attempt.set(csrf)).status).toBe(403);
    }

    await agent.get(`${api}/users/actions/list`).expect(403);
    expect(await db('events')).toMatchObject([{ status: 'draft', name: 'Conference' }]);
    expect(await db('users').where({ role: 'admin' })).toHaveLength(1);
    expect(objects.size).toBe(0);
  });

  it('lets staff manage attendees and registrations', async () => {
    const { agent, csrf } = await signIn(app, 'staff@example.test');
    const event = await insertEvent(db);
    const session = await insertSession(db, event.id);
    const attendee = await agent
      .post(`${api}/attendees/actions/new`)
      .set(csrf)
      .send({ first_name: 'Ada', last_name: 'Lovelace', email: 'Ada@Example.test', id: staffId })
      .expect(200);
    expect(attendee.body.record.params.email).toBe('ada@example.test');
    expect(attendee.body.record.id).not.toBe(staffId);
    const registration = await agent
      .post(`${api}/registrations/actions/new`)
      .set(csrf)
      .send({ session_id: session.id, attendee_id: attendee.body.record.id })
      .expect(200);
    expect(registration.body.notice.type).toBe('success');
  });

  it('reports business errors as notices and ignores fields that are not allowed', async () => {
    const { agent, csrf } = await signIn(app, 'admin@example.test');
    const event = await insertEvent(db, { status: 'draft' });

    const publish = await agent.post(`${api}/events/records/${event.id}/publish`).set(csrf);
    expect(publish.body.notice).toMatchObject({ type: 'error' });
    expect(publish.body.notice.message).toContain('has no sessions');

    await agent
      .post(`${api}/events/records/${event.id}/edit`)
      .set(csrf)
      .send({ ...eventForm, status: 'published', banner_key: 'banners/forged' })
      .expect(200);
    expect(await db('events').first()).toMatchObject({ status: 'draft', banner_key: null });

    const self = await agent
      .post(`${api}/users/records/${adminId}/edit`)
      .set(csrf)
      .send({ email: 'admin@example.test', role: 'staff', is_active: 'true' });
    expect(self.body.notice.message).toContain('your own account');
  });

  it('does not change anything on GET', async () => {
    const { agent } = await signIn(app, 'admin@example.test');
    const event = await insertEvent(db, { status: 'draft' });
    await insertSession(db, event.id);
    await agent.get(`${api}/events/records/${event.id}/publish`).expect(200);
    expect(await db('events').first('status')).toEqual({ status: 'draft' });
  });

  it('never exposes password hashes, directly or through filters', async () => {
    const { agent } = await signIn(app, 'admin@example.test');
    const list = await agent.get(`${api}/users/actions/list`).expect(200);
    const shown = await agent.get(`${api}/users/records/${adminId}/show`).expect(200);
    expect(JSON.stringify([list.body, shown.body])).not.toMatch(/password_hash|\$argon2/);
    const probe = await agent
      .get(`${api}/users/actions/list?filters.password_hash=zzzz&sortBy=password_hash`)
      .expect(200);
    expect(probe.body.records).toHaveLength(2);
  });
});

describe('request protection', () => {
  it('rejects state changes without a valid CSRF token', async () => {
    const { agent } = await signIn(app, 'admin@example.test');
    await agent.post(`${api}/events/actions/new`).send(eventForm).expect(403);
    await agent
      .post(`${api}/events/actions/new`)
      .set('x-xsrf-token', 'forged')
      .send(eventForm)
      .expect(403);
    await request(app)
      .post('/admin/login')
      .type('form')
      .send({ email: 'admin@example.test', password: PASSWORD })
      .expect(403);
    expect(await db('events')).toHaveLength(0);
  });

  it('validates uploads by content and size', async () => {
    const { agent, csrf } = await signIn(app, 'admin@example.test');
    const event = await insertEvent(db);
    const upload = (body: Buffer) =>
      agent
        .put(`/admin/api/banners/${event.id}`)
        .set(csrf)
        .set('content-type', 'image/png')
        .send(body);

    await upload(Buffer.from('<svg onload="alert(1)"/>')).expect(400);
    await upload(Buffer.concat([PNG, Buffer.alloc(5 * 1024 * 1024)])).expect(413);
    expect(objects.size).toBe(0);

    await upload(PNG).expect(201);
    expect(objects.size).toBe(1);
    const served = await agent.get(`/admin/api/banners/${event.id}`).expect(200);
    expect(served.headers['content-type']).toBe('image/png');
  });

  it('refuses files and oversized bodies on AdminJS routes', async () => {
    const { agent, csrf } = await signIn(app, 'admin@example.test');
    const file = await agent
      .post(`${api}/events/actions/new`)
      .set(csrf)
      .attach('name', PNG, 'name.png');
    expect([400, 413]).toContain(file.status);
    await agent
      .post(`${api}/attendees/actions/new`)
      .set(csrf)
      .send({ first_name: 'x'.repeat(200_000) })
      .expect(413);
  });

  it('sends security headers and a request id', async () => {
    const response = await request(app).get('/admin/login').set('x-request-id', 'trace-12345678');
    expect(response.headers['content-security-policy']).toContain("default-src 'self'");
    expect(response.headers['x-content-type-options']).toBe('nosniff');
    expect(response.headers['x-request-id']).toBe('trace-12345678');
  });

  it('answers health checks', async () => {
    await request(app).get('/health/live').expect(200);
    await request(app).get('/health/ready').expect(200);
  });

  it('keeps registration history when an attendee is deleted', async () => {
    const { agent, csrf } = await signIn(app, 'admin@example.test');
    const event = await insertEvent(db);
    const session = await insertSession(db, event.id);
    const attendeeId = await insertAttendee(db);
    await db('registrations').insert({ session_id: session.id, attendee_id: attendeeId });
    const response = await agent
      .post(`${api}/attendees/records/${attendeeId}/delete`)
      .set(csrf)
      .expect(200);
    expect(response.body.notice.message).toContain('registration history');
    expect(await db('attendees')).toHaveLength(1);
  });
});
