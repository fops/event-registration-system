import { hashPassword } from '../src/features/auth/services/password.js';
import { createDatabase } from '../src/infrastructure/database/connection.js';
import { runMigrations } from '../src/infrastructure/database/run-migrations.js';
import {
  E2E_ADMIN,
  E2E_DATABASE,
  E2E_DATABASE_SERVER,
  E2E_PASSWORD,
  E2E_STAFF,
} from './e2e.constants.js';

const DAY_MS = 86_400_000;
const inDays = (days: number) => new Date(Date.now() + days * DAY_MS);

async function createE2eDatabase(): Promise<void> {
  const server = createDatabase({ url: `${E2E_DATABASE_SERVER}/events`, poolMax: 1 });
  const existing = await server('pg_database').where({ datname: E2E_DATABASE }).first('datname');

  if (!existing) {
    await server.raw(`CREATE DATABASE ${E2E_DATABASE}`);
  }

  await server.destroy();
}

/** A small, known data set: the browser tests assert on these names. */
async function insertFixtures(): Promise<void> {
  const db = createDatabase({ url: `${E2E_DATABASE_SERVER}/${E2E_DATABASE}`, poolMax: 2 });
  await db.raw('DROP SCHEMA public CASCADE; CREATE SCHEMA public');
  await runMigrations(db);

  const password_hash = await hashPassword(E2E_PASSWORD);
  await db('users').insert([
    { email: E2E_ADMIN, role: 'admin', password_hash },
    { email: E2E_STAFF, role: 'staff', password_hash },
  ]);

  const event = (name: string, status: string) => ({
    name,
    location: 'Oslo',
    status,
    starts_at: inDays(10),
    ends_at: inDays(12),
  });
  const events: { id: string; name: string }[] = await db('events')
    .insert([
      event('Live Conference', 'published'),
      event('Draft Alpha', 'draft'),
      event('Draft Beta', 'draft'),
    ])
    .returning(['id', 'name']);

  const sessions = events.map(({ id, name }) => ({
    event_id: id,
    title: `${name} keynote`,
    starts_at: inDays(11),
    ends_at: inDays(11.05),
    capacity: 10,
  }));
  await db('sessions').insert(sessions);
  // Its own event, so the session editor tests do not disturb the others.
  const [sandbox] = await db('events').insert(event('Editor Sandbox', 'published')).returning('id');
  const slot = (title: string, day: number, description: string) => ({
    event_id: sandbox.id,
    title,
    description,
    starts_at: inDays(day),
    ends_at: inDays(day + 0.05),
    capacity: 10,
  });
  await db('sessions').insert([
    slot('Morning', 10.5, 'Bring a laptop.'),
    slot('Afternoon', 11.5, ''),
  ]);
  await db('attendees').insert({
    first_name: 'Grace',
    last_name: 'Hopper',
    email: 'grace@example.test',
  });

  await db.destroy();
}

await createE2eDatabase();
await insertFixtures();
