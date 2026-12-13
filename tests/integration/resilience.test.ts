import { randomUUID } from 'node:crypto';
import type { Express } from 'express';
import { pino } from 'pino';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { uploadBanner } from '../../src/features/events/banner/services/upload-banner.js';
import { registerAttendee } from '../../src/features/registrations/services/register-attendee.js';
import { createSession } from '../../src/features/sessions/services/create-session.js';
import { createDatabase } from '../../src/infrastructure/database/connection.js';
import { toAppError } from '../../src/shared/errors/postgres.js';
import {
  attemptLogin,
  createAccount,
  memoryStorage,
  PNG,
  signIn,
  testApp,
} from '../helpers/app.js';
import { TEST_DATABASE_URL, testContext, truncateAll } from '../helpers/database.js';
import { hoursFromNow, insertAttendee, insertEvent, insertSession } from '../helpers/fixtures.js';

const context = testContext();
const { db } = context;
let app: Express;

beforeEach(async () => {
  await truncateAll(db);
  app ??= await testApp({ db });
  await createAccount(db, 'admin');
  await createAccount(db, 'staff');
});
afterAll(() => db.destroy());

const list = '/admin/api/resources';

async function withTrigger(sql: string, table: string, run: () => Promise<void>) {
  await db.raw(sql);

  try {
    await run();
  } finally {
    await db.raw(`DROP TRIGGER test_trigger ON ${table}; DROP FUNCTION test_trigger()`);
  }
}

describe('hostile list parameters', () => {
  it.each(['page=-1', 'perPage=0', 'perPage=abc', 'perPage=-5', 'page=abc'])(
    'stays paginated with %s',
    async (query) => {
      await insertEvent(db);
      await Promise.all(Array.from({ length: 12 }, () => insertEvent(db)));
      const { agent } = await signIn(app, 'admin@example.test');
      const response = await agent.get(`${list}/events/actions/list?${query}`).expect(200);
      expect(response.body.records.length).toBeLessThanOrEqual(10);
    },
  );

  it.each([
    'events/actions/list?filters.name=%00',
    'sessions/actions/list?filters.capacity=abc',
    'sessions/actions/list?filters.capacity=99999999999999',
    'users/actions/list?filters.is_active=abc',
    'events/actions/list?filters.starts_at~~from=%2B275000-01-01',
    'events/actions/list?filters.name[x]=1',
  ])('answers %s without a server error', async (path) => {
    const { agent } = await signIn(app, 'admin@example.test');
    await agent.get(`${list}/${path}`).expect(200);
  });

  it.each([
    { name: 'a\u0000b' },
    { starts_at: '+275000-01-01T00:00:00Z', ends_at: '+275000-01-02T00:00:00Z' },
  ])('reports %o as a validation error', async (override) => {
    const { agent, csrf } = await signIn(app, 'admin@example.test');
    const response = await agent
      .post(`${list}/events/actions/new`)
      .set(csrf)
      .send({
        name: 'Meetup',
        location: 'Oslo',
        starts_at: '2030-01-01T10:00:00Z',
        ends_at: '2030-01-01T12:00:00Z',
        ...override,
      })
      .expect(200);
    expect(Object.keys(response.body.record.errors).length).toBeGreaterThan(0);
  });
});

describe('consistency under failure', () => {
  it('reports a clean error if the attendee disappears during registration', async () => {
    const event = await insertEvent(db);
    const session = await insertSession(db, event.id);
    const attendeeId = await insertAttendee(db);
    const trigger = `
      CREATE FUNCTION test_trigger() RETURNS trigger LANGUAGE plpgsql
      AS $$ BEGIN NEW.attendee_id := gen_random_uuid(); RETURN NEW; END $$;
      CREATE TRIGGER test_trigger BEFORE INSERT ON registrations
      FOR EACH ROW EXECUTE FUNCTION test_trigger();`;
    await withTrigger(trigger, 'registrations', async () => {
      await expect(
        registerAttendee(context, { session_id: session.id, attendee_id: attendeeId }),
      ).rejects.toMatchObject({ code: 'ATTENDEE_NOT_FOUND' });
    });
  });

  it('keeps the new banner when the commit succeeded but its acknowledgement was lost', async () => {
    const { storage, objects } = memoryStorage();
    const event = await insertEvent(db);
    const lostAcknowledgement = new Proxy(db, {
      get(target, property) {
        if (property !== 'transaction') {
          return Reflect.get(target, property);
        }

        return async (work: Parameters<typeof db.transaction>[0]) => {
          await target.transaction(work);

          throw new Error('Connection terminated unexpectedly');
        };
      },
    });

    await expect(
      uploadBanner({ ...context, db: lostAcknowledgement }, storage, event.id, PNG),
    ).rejects.toThrow('Connection terminated');

    const { banner_key: key } = await db('events').where({ id: event.id }).first();
    expect(objects.has(key)).toBe(true);
  });

  it('does not log success for a change that failed to commit', async () => {
    const messages: string[] = [];
    const log = pino({ level: 'info' }, { write: (line) => messages.push(line) });
    const event = await insertEvent(db);
    const trigger = `
      CREATE FUNCTION test_trigger() RETURNS trigger LANGUAGE plpgsql
      AS $$ BEGIN RAISE EXCEPTION 'commit failed'; END $$;
      CREATE CONSTRAINT TRIGGER test_trigger AFTER INSERT ON sessions
      DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION test_trigger();`;
    await withTrigger(trigger, 'sessions', async () => {
      await expect(
        createSession(
          { db, log },
          {
            event_id: event.id,
            title: 'Talk',
            starts_at: hoursFromNow(1),
            ends_at: hoursFromNow(2),
            capacity: 1,
          },
        ),
      ).rejects.toThrow('commit failed');
    });
    expect(messages.join('')).not.toContain('session created');
  });

  it('gives up with a retryable error instead of waiting on a lock forever', async () => {
    const event = await insertEvent(db);
    const session = await insertSession(db, event.id);
    const attendeeId = await insertAttendee(db);
    const impatient = createDatabase({ url: TEST_DATABASE_URL, poolMax: 2, lockTimeoutMs: 200 });
    const holder = await db.transaction();

    try {
      await holder('events').where({ id: event.id }).forUpdate().first();
      const attempt = registerAttendee(
        { ...context, db: impatient },
        { session_id: session.id, attendee_id: attendeeId },
      );
      const error = await attempt.catch(toAppError);
      expect(error).toMatchObject({ code: 'BUSY', status: 503 });
    } finally {
      await holder.rollback();
      await impatient.destroy();
    }
  });

  it.each(['40001', '40P01'])('treats PostgreSQL %s as retryable', (code) => {
    const error = Object.assign(new Error('conflict'), { code });
    expect(toAppError(error)).toMatchObject({ code: 'BUSY', status: 503 });
  });

  it('enforces capacity in the database, even for writes that skip the application', async () => {
    const event = await insertEvent(db);
    const session = await insertSession(db, event.id, { capacity: 2 });
    const [first, second, third] = [
      await insertAttendee(db),
      await insertAttendee(db),
      await insertAttendee(db),
    ];
    await db('registrations').insert({ session_id: session.id, attendee_id: first });
    await db('registrations').insert({ session_id: session.id, attendee_id: second });

    await expect(
      db('registrations').insert({ session_id: session.id, attendee_id: third }),
    ).rejects.toMatchObject({ code: 'ER001' });
    await expect(
      db('sessions').where({ id: session.id }).update({ capacity: 1 }),
    ).rejects.toMatchObject({ code: 'ER002' });
  });

  it('holds capacity under concurrent raw inserts', async () => {
    const event = await insertEvent(db);
    const session = await insertSession(db, event.id, { capacity: 3 });
    const attendees = await Promise.all(Array.from({ length: 12 }, () => insertAttendee(db)));
    await Promise.allSettled(
      attendees.map((attendee_id) =>
        db('registrations').insert({ id: randomUUID(), session_id: session.id, attendee_id }),
      ),
    );
    expect(await db('registrations').where({ session_id: session.id })).toHaveLength(3);
  });
});

describe('sessions and authorisation feedback', () => {
  it('stays revoked even if an in-flight request writes the old session back', async () => {
    const { agent } = await signIn(app, 'staff@example.test');
    const stale = await db('user_sessions').whereRaw("sess->'userId' IS NOT NULL").first();
    const admin = await signIn(app, 'admin@example.test');
    const staff = await db('users').where({ email: 'staff@example.test' }).first();
    await admin.agent
      .post(`${list}/users/records/${staff.id}/resetPassword`)
      .set(admin.csrf)
      .send({ password: 'another-long-password' })
      .expect(200);
    await db('user_sessions')
      .insert({ ...stale, sess: JSON.stringify(stale.sess) })
      .onConflict('sid')
      .merge();
    await agent.get(`${list}/events/actions/list`).expect(401);
  });

  it('shows a readable page, not JSON, when a browser visits a forbidden page', async () => {
    const { agent } = await signIn(app, 'staff@example.test');
    const response = await agent
      .get('/admin/resources/users/actions/list')
      .set('accept', 'text/html,application/xhtml+xml')
      .expect(403);
    expect(response.headers['content-type']).toContain('text/html');
    expect(response.text).toContain('permission');
  });

  it('forbids caching of authenticated responses', async () => {
    const { agent } = await signIn(app, 'admin@example.test');
    const response = await agent.get(`${list}/events/actions/list`).expect(200);
    expect(response.headers['cache-control']).toBe('no-store');
  });

  it('limits guesses against one account across many addresses', async () => {
    const proxied = await testApp({ db, trustProxy: 1 });
    let status = 0;

    for (let attempt = 0; attempt < 60 && status !== 429; attempt += 1) {
      const result = await attemptLogin(
        proxied,
        'admin@example.test',
        'wrong',
        `10.0.0.${attempt}`,
      );
      status = result.response.status;
    }

    expect(status).toBe(429);
  });
});
