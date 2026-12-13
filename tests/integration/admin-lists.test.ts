import type { Express } from 'express';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createAccount, signIn, testApp } from '../helpers/app.js';
import { testContext, truncateAll } from '../helpers/database.js';
import { hoursFromNow, insertAttendee, insertEvent, insertSession } from '../helpers/fixtures.js';

const { db } = testContext();
let app: Express;
let list: (resource: string, query?: string) => Promise<Record<string, unknown>[]>;
let sessionId: string;

beforeAll(async () => {
  await truncateAll(db);
  app = await testApp({ db });
  await createAccount(db, 'admin');
  const event = await insertEvent(db, { name: 'Rust Summit', location: 'Oslo' });
  await insertEvent(db, {
    name: '100% Design',
    status: 'draft',
    starts_at: hoursFromNow(500),
    ends_at: hoursFromNow(501),
  });
  const session = await insertSession(db, event.id, { capacity: 3 });
  sessionId = session.id;
  await db('registrations').insert({
    session_id: session.id,
    attendee_id: await insertAttendee(db),
  });

  const { agent } = await signIn(app, 'admin@example.test');
  list = async (resource, query = '') => {
    const url = `/admin/api/resources/${resource}/actions/list?${query}`;
    const response = await agent.get(url).expect(200);

    return response.body.records.map((record: { params: unknown }) => record.params);
  };
});
afterAll(() => db.destroy());

describe('admin lists', () => {
  it('searches by name and location', async () => {
    expect(await list('events', 'filters.name=rust')).toMatchObject([{ name: 'Rust Summit' }]);
    expect(await list('events', 'filters.location=osl')).toMatchObject([{ name: 'Rust Summit' }]);
    // Wildcards typed by the user are matched literally.
    expect(await list('events', 'filters.name=%25')).toMatchObject([{ name: '100% Design' }]);
  });

  it('filters by status and by an open-ended date range', async () => {
    expect(await list('events', 'filters.status=draft')).toMatchObject([{ name: '100% Design' }]);
    const from = encodeURIComponent(hoursFromNow(400).toISOString());
    expect(await list('events', `filters.starts_at~~from=${from}`)).toMatchObject([
      { name: '100% Design' },
    ]);
  });

  it('adds computed counts', async () => {
    expect(await list('events', 'filters.name=rust')).toMatchObject([{ session_count: 1 }]);
    expect(await list('sessions')).toMatchObject([{ confirmed: 1, available: 2 }]);
  });

  it('filters registrations by session and tolerates malformed identifiers', async () => {
    expect(await list('registrations', `filters.session_id=${sessionId}`)).toHaveLength(1);
    expect(await list('registrations', 'filters.session_id=not-a-uuid')).toHaveLength(0);
  });
});
