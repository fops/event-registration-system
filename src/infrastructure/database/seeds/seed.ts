import { loadConfig } from '../../../config/env.js';
import { hashPassword } from '../../../features/auth/services/password.js';
import { PASSWORD_LIMITS } from '../../../features/users/user.constants.js';
import { createLogger } from '../../../shared/observability/logger.js';
import { createS3Storage } from '../../storage/s3-storage.js';
import { createDatabase } from '../connection.js';
import { buildDemoData } from './demo-data.js';
import { gradientPng } from './png.js';

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', 'db']);
const BANNER_COUNT = 12;
const PALETTE: [number, number, number][] = [
  [48, 64, 208],
  [0, 150, 136],
  [216, 67, 21],
  [123, 31, 162],
];

const config = loadConfig();
const log = createLogger({ level: config.logLevel, pretty: false });
const isLocal = LOCAL_HOSTS.has(new URL(config.database.url).hostname);
const reset = process.argv.includes('--reset');

/** Documented demo passwords work only against a local database. */
function account(role: 'admin' | 'staff', demoPassword: string) {
  const prefix = `SEED_${role.toUpperCase()}`;
  const email = process.env[`${prefix}_EMAIL`] || `${role}@example.test`;
  const password = process.env[`${prefix}_PASSWORD`] || (isLocal ? demoPassword : '');
  if (password.length < PASSWORD_LIMITS.minLength) {
    throw new Error(`Set ${prefix}_PASSWORD (at least ${PASSWORD_LIMITS.minLength} characters)`);
  }
  return { email: email.toLowerCase(), password, role };
}

const accounts = [
  account('admin', 'Admin-demo-pass-2026'),
  account('staff', 'Staff-demo-pass-2026'),
];
if (reset && !isLocal && process.env.ALLOW_DESTRUCTIVE_RESET !== 'true') {
  throw new Error('Refusing to reset a remote database without ALLOW_DESTRUCTIVE_RESET=true');
}

const db = createDatabase(config.database);
const storage = createS3Storage(config.storage);

try {
  const hasData = await db('users').first('id').then(Boolean);
  if (hasData && !reset) {
    throw new Error('The database already has data. Use `pnpm db:seed --reset` to replace it.');
  }

  const reference = process.env.SEED_REFERENCE_DATE
    ? new Date(process.env.SEED_REFERENCE_DATE)
    : new Date(new Date().toISOString().slice(0, 10));
  const data = buildDemoData(reference);

  const withBanners = data.events
    .filter((event) => event.status === 'published' && event.starts_at > reference)
    .slice(0, BANNER_COUNT);
  for (const [index, event] of withBanners.entries()) {
    const from = PALETTE[index % PALETTE.length] ?? [0, 0, 0];
    const to = PALETTE[(index + 1) % PALETTE.length] ?? [255, 255, 255];
    event.banner_key = `banners/seed/${event.id}.png`;
    await storage.put(event.banner_key, gradientPng(from, to), 'image/png');
  }

  const users = await Promise.all(
    accounts.map(async ({ password, ...user }) => ({
      ...user,
      password_hash: await hashPassword(password),
    })),
  );

  await db.transaction(async (trx) => {
    await trx.raw(
      'TRUNCATE registrations, sessions, events, attendees, users, user_sessions, ai_usage',
    );
    await trx('users').insert(users);
    await trx.batchInsert('attendees', data.attendees, 500);
    await trx.batchInsert('events', data.events, 200);
    await trx.batchInsert('sessions', data.sessions, 200);
    await trx.batchInsert('registrations', data.registrations, 1000);
  });

  log.info(
    {
      events: data.events.length,
      sessions: data.sessions.length,
      attendees: data.attendees.length,
      registrations: data.registrations.length,
      users: users.map((user) => user.email),
    },
    'demo data seeded',
  );
} finally {
  await db.destroy();
}
