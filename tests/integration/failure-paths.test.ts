import { randomUUID } from 'node:crypto';
import { request as httpRequest } from 'node:http';
import type { AddressInfo } from 'node:net';
import { Readable } from 'node:stream';
import type { Express } from 'express';
import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { currentUser } from '../../src/admin/actions/action-context.js';
import { createActionHelpers } from '../../src/admin/actions/index.js';
import { askAssistant } from '../../src/features/ai-assistant/services/ask-assistant.js';
import { createGeminiClient } from '../../src/features/ai-assistant/services/gemini-client.js';
import { createAttendee } from '../../src/features/attendees/services/create-attendee.js';
import { deleteAttendee } from '../../src/features/attendees/services/delete-attendee.js';
import { updateAttendee } from '../../src/features/attendees/services/update-attendee.js';
import { uploadBanner } from '../../src/features/events/banner/services/upload-banner.js';
import { cancelEvent } from '../../src/features/events/services/cancel-event.js';
import { publishEvent } from '../../src/features/events/services/publish-event.js';
import { cancelRegistration } from '../../src/features/registrations/services/cancel-registration.js';
import { registerAttendee } from '../../src/features/registrations/services/register-attendee.js';
import { updateSession } from '../../src/features/sessions/services/update-session.js';
import { resetPassword } from '../../src/features/users/services/reset-password.js';
import { updateUser } from '../../src/features/users/services/update-user.js';
import { createDatabase } from '../../src/infrastructure/database/connection.js';
import { toAppError } from '../../src/shared/errors/postgres.js';
import {
  attemptLogin,
  createAccount,
  memoryStorage,
  PASSWORD,
  PNG,
  signIn,
  testApp,
} from '../helpers/app.js';
import { silentLog, testContext, truncateAll } from '../helpers/database.js';
import { insertAttendee, insertEvent, insertSession } from '../helpers/fixtures.js';

const context = testContext();
const { db } = context;
let adminId: string;

beforeEach(async () => {
  await truncateAll(db);
  adminId = await createAccount(db, 'admin');
});
afterAll(() => db.destroy());

const actor = () => ({ id: adminId, email: 'admin@example.test', role: 'admin' as const });

describe('records that do not exist', () => {
  const missing = randomUUID();
  const details = { first_name: 'A', last_name: 'B', email: 'a@example.test' };

  it.each([
    ['EVENT_NOT_FOUND', () => publishEvent(context, missing)],
    ['REGISTRATION_NOT_FOUND', () => cancelRegistration(context, missing)],
    ['ATTENDEE_NOT_FOUND', () => updateAttendee(context, missing, details)],
    ['ATTENDEE_NOT_FOUND', () => deleteAttendee(context, missing)],
    ['USER_NOT_FOUND', () => resetPassword(context, missing, { password: 'long-enough-password' })],
    ['VALIDATION_ERROR', () => publishEvent(context, 'not-a-uuid')],
    ['VALIDATION_ERROR', () => registerAttendee(context, {})],
  ])('reports %s', async (code, run) => {
    await expect(run()).rejects.toMatchObject({ code });
  });
});

describe('invalid changes', () => {
  it('does not cancel an event twice or move a session to another event', async () => {
    const event = await insertEvent(db);
    const session = await insertSession(db, event.id);
    const other = await insertEvent(db);
    await expect(
      updateSession(context, session.id, {
        event_id: other.id,
        title: 'Moved',
        starts_at: session.starts_at,
        ends_at: session.ends_at,
        capacity: 5,
      }),
    ).rejects.toMatchObject({ code: 'VALIDATION_ERROR' });
    await cancelEvent(context, event.id);
    await expect(cancelEvent(context, event.id)).rejects.toMatchObject({
      code: 'INVALID_STATUS_TRANSITION',
    });
  });

  it('stops an administrator who was demoted a moment ago', async () => {
    const staffId = await createAccount(db, 'staff');
    await db('users').where({ id: adminId }).update({ role: 'staff' });
    await expect(
      updateUser(context, actor(), staffId, {
        email: 'staff@example.test',
        role: 'admin',
        is_active: true,
      }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' });
  });

  it('refuses to give a user an email that is taken', async () => {
    const staffId = await createAccount(db, 'staff');
    await expect(
      updateUser(context, actor(), staffId, {
        email: 'admin@example.test',
        role: 'staff',
        is_active: true,
      }),
    ).rejects.toMatchObject({ code: 'EMAIL_TAKEN' });
  });

  it('keeps the new object if the reference cannot be checked after a failure', async () => {
    const { storage, objects } = memoryStorage();
    const event = await insertEvent(db);
    let failing = false;
    const flaky = new Proxy(db, {
      get: (target, property) => {
        if (property !== 'transaction') {
          return Reflect.get(target, property);
        }

        return async () => {
          failing = true;

          throw new Error('Connection terminated unexpectedly');
        };
      },
      apply: (target, thisArgument, args) => {
        if (failing) {
          throw new Error('still down');
        }

        return Reflect.apply(target, thisArgument, args);
      },
    });

    await expect(uploadBanner({ ...context, db: flaky }, storage, event.id, PNG)).rejects.toThrow(
      'Connection terminated',
    );
    expect(objects.size).toBe(1);
  });
});

describe('destructive actions opened with GET', () => {
  it('change nothing', async () => {
    const app = await testApp({ db });
    const { agent } = await signIn(app, 'admin@example.test');
    const draft = await insertEvent(db, { status: 'draft' });
    await insertSession(db, draft.id);
    const attendee = await insertAttendee(db);
    const api = '/admin/api/resources';

    await agent.get(`${api}/attendees/records/${attendee}/delete`).expect(200);
    await agent.get(`${api}/events/bulk/bulkPublish?recordIds=${draft.id}`).expect(200);

    expect(await db('attendees')).toHaveLength(1);
    expect(await db('events').first('status')).toEqual({ status: 'draft' });
  });
});

describe('assistant limits', () => {
  const question = { resource: 'events', question: 'What is a banner?' };
  const answering = { generate: async () => 'An image.' };

  it('answers, then slows a single user down', async () => {
    const app = await testApp({ db, ai: answering });
    const { agent, csrf } = await signIn(app, 'admin@example.test');
    const ask = () => agent.post('/admin/api/assistant').set(csrf).send(question);

    for (let attempt = 0; attempt < 5; attempt += 1) {
      expect((await ask()).body.answer).toBe('An image.');
    }

    expect((await ask()).status).toBe(429);
  });

  it('respects the daily limit, known forms and the role', async () => {
    const ai = { client: answering, dailyBudget: 0 };
    await expect(askAssistant(context, ai, 'admin', question)).rejects.toMatchObject({
      code: 'RATE_LIMITED',
    });
    const open = { client: answering, dailyBudget: 5 };
    await expect(
      askAssistant(context, open, 'staff', { resource: 'users', question: 'Roles?' }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(
      askAssistant(context, open, 'admin', { resource: 'nothing', question: 'x' }),
    ).rejects.toMatchObject({ code: 'VALIDATION_ERROR' });
  });

  it.each([
    ['a server error', async () => new Response('', { status: 500 }), 'unavailable right now'],
    ['a body that is not JSON', async () => new Response('<html>'), 'could not produce'],
    ['an empty answer', async () => Response.json({ candidates: [] }), 'could not produce'],
    [
      'blank text',
      async () => Response.json({ candidates: [{ content: { parts: [{}] } }] }),
      'could not produce',
    ],
    ['a network failure', async () => Promise.reject(new TypeError('offline')), 'in time'],
  ])('turns %s into a friendly message', async (_case, send, message) => {
    const client = createGeminiClient({
      apiKey: 'k',
      model: 'm',
      baseUrl: 'http://ai.invalid',
      timeoutMs: 1_000,
      fetch: vi.fn<typeof fetch>(send),
    });
    await expect(client.generate({ system: 's', question: 'q' })).rejects.toMatchObject({
      message: expect.stringContaining(message),
    });
  });
});

describe('an interrupted banner download', () => {
  /** Reads the first chunk, then drops the connection. Returns the status that was sent. */
  async function abandon(app: Express, path: string, cookie: string): Promise<number> {
    const server = app.listen(0);
    const { port } = server.address() as AddressInfo;
    const status = await new Promise<number>((resolve) => {
      const call = httpRequest({ port, path, headers: { cookie } }, (response) => {
        const done = () => {
          call.destroy();
          resolve(response.statusCode ?? 0);
        };
        response.once('data', done);
        response.once('error', done);
      });
      call.on('error', () => resolve(0));
      call.end();
    });
    await new Promise<void>((resolve) => server.close(() => resolve()));

    return status;
  }

  const sessionCookie = async (app: Express) => {
    const { response } = await attemptLogin(app, 'admin@example.test', PASSWORD);

    return String(response.headers['set-cookie']).split(';')[0] ?? '';
  };

  const bannerFrom = async (stream: () => Readable) => {
    const storage = {
      ...memoryStorage().storage,
      get: async () => ({ body: stream(), contentType: 'image/png' }),
    };
    const app = await testApp({ db, storage });
    const event = await insertEvent(db, { banner_key: 'banners/x.png' });

    return { app, path: `/admin/api/banners/${event.id}` };
  };

  it('is absorbed when the reader goes away', async () => {
    let opened: Readable | undefined;
    const { app, path } = await bannerFrom(() => {
      opened = new Readable({
        read() {
          this.push(Buffer.alloc(64 * 1024));
        },
      });

      return opened;
    });

    expect(await abandon(app, path, await sessionCookie(app))).toBe(200);
    await vi.waitFor(() => expect(opened?.destroyed).toBe(true));
  });

  it('closes the response if storage fails half way', async () => {
    const { app, path } = await bannerFrom(() => {
      let sent = false;

      return new Readable({
        read() {
          if (sent) {
            setImmediate(() => this.destroy(new Error('storage dropped')));

            return;
          }

          sent = true;
          this.push(Buffer.alloc(64 * 1024));
        },
      });
    });
    const cookie = await sessionCookie(app);

    await abandon(app, path, cookie);

    await request(app).get('/health/live').expect(200);
  });
});

describe('failures inside admin actions', () => {
  const offline = createDatabase({ url: 'postgres://u:p@127.0.0.1:1/none', poolMax: 1 });
  afterAll(() => offline.destroy());

  it('reports an outage as such, not as a duplicate email', async () => {
    const attempt = createAttendee(
      { ...context, db: offline },
      { first_name: 'A', last_name: 'B', email: 'a@example.test' },
    );
    await expect(attempt.catch(toAppError)).resolves.toMatchObject({
      code: 'DATABASE_UNAVAILABLE',
    });
  });

  it('still reports success when only the re-read after saving fails', async () => {
    const helpers = createActionHelpers({ db, log: silentLog });
    const adminContext = {
      currentAdmin: { id: adminId, email: 'admin@example.test', role: 'admin' },
      record: { id: () => adminId, toJSON: () => ({ params: { email: 'old' } }) },
      resource: {
        id: () => 'users',
        findOne: async () => {
          throw new Error('read failed');
        },
      },
      h: { recordActionUrl: () => '/next', resourceActionUrl: () => '/list' },
    } as never;

    const result = await helpers.record(async () => undefined, 'Saved')(
      { method: 'post', params: {} } as never,
      {},
      adminContext,
    );

    expect(result).toMatchObject({ notice: { type: 'success' }, redirectUrl: '/next' });
  });

  it('refuses to run without a signed-in user', () => {
    expect(() => currentUser(undefined)).toThrow('without an authenticated user');
  });
});
