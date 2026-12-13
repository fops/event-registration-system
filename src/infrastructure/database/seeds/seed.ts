import { loadConfig } from '../../../config/env.js';
import { hashPassword } from '../../../features/auth/services/password.js';
import { BANNER_KEY_PREFIX } from '../../../features/events/banner/banner.constants.js';
import { EVENT_STATUS } from '../../../features/events/event.constants.js';
import { TABLES } from '../../../shared/constants/database.constants.js';
import { createLogger } from '../../../shared/observability/logger.js';
import { createS3Storage } from '../../storage/s3-storage.js';
import type { ObjectStorage } from '../../storage/storage.types.js';
import { createDatabase, type Database } from '../connection.js';
import { seedAccounts } from './accounts.js';
import { buildDemoData } from './demo-data.js';
import { gradientPng } from './png.js';
import { BANNER_PALETTE, BATCH_SIZE, COUNTS, LOCAL_DATABASE_HOSTS } from './seed.constants.js';
import type { DemoAccount, DemoEvent } from './seed.types.js';

async function uploadBanners(storage: ObjectStorage, events: DemoEvent[], reference: Date) {
  const upcoming = events
    .filter((event) => event.status === EVENT_STATUS.published && event.starts_at > reference)
    .slice(0, COUNTS.bannerEvents);

  for (const [index, event] of upcoming.entries()) {
    const from = BANNER_PALETTE[index % BANNER_PALETTE.length];
    const to = BANNER_PALETTE[(index + 1) % BANNER_PALETTE.length];

    if (!from || !to) {
      continue;
    }

    event.banner_key = `${BANNER_KEY_PREFIX}/seed/${event.id}.png`;
    await storage.put(event.banner_key, gradientPng(from, to), 'image/png');
  }
}

async function hashAccounts(accounts: DemoAccount[]) {
  const hashed = accounts.map(async ({ password, ...user }) => ({
    ...user,
    password_hash: await hashPassword(password),
  }));

  return Promise.all(hashed);
}

/** Replaces all data in one transaction: a failure leaves the database as it was. */
async function replaceData(
  db: Database,
  accounts: DemoAccount[],
  data: ReturnType<typeof buildDemoData>,
): Promise<void> {
  const users = await hashAccounts(accounts);
  const tables = Object.values(TABLES).join(', ');

  await db.transaction(async (trx) => {
    await trx.raw(`TRUNCATE ${tables}`);
    await trx(TABLES.users).insert(users);
    await trx.batchInsert(TABLES.attendees, data.attendees, BATCH_SIZE.attendees);
    await trx.batchInsert(TABLES.events, data.events, BATCH_SIZE.events);
    await trx.batchInsert(TABLES.sessions, data.sessions, BATCH_SIZE.sessions);
    await trx.batchInsert(TABLES.registrations, data.registrations, BATCH_SIZE.registrations);
  });
}

function referenceDate(env: NodeJS.ProcessEnv): Date {
  if (env.SEED_REFERENCE_DATE) {
    return new Date(env.SEED_REFERENCE_DATE);
  }

  const today = new Date();
  today.setUTCHours(0, 0, 0, 0);

  return today;
}

const config = loadConfig();
const log = createLogger({ level: config.logLevel, pretty: false });
const isLocal = LOCAL_DATABASE_HOSTS.has(new URL(config.database.url).hostname);
const reset = process.argv.includes('--reset');
const accounts = seedAccounts(process.env, isLocal);

if (reset && !isLocal && process.env.ALLOW_DESTRUCTIVE_RESET !== 'true') {
  throw new Error('Refusing to reset a remote database without ALLOW_DESTRUCTIVE_RESET=true');
}

const db = createDatabase(config.database);

try {
  const hasData = Boolean(await db(TABLES.users).first('id'));

  if (hasData && !reset) {
    throw new Error('The database already has data. Use `pnpm db:seed --reset` to replace it.');
  }

  const reference = referenceDate(process.env);
  const data = buildDemoData(reference);

  await uploadBanners(createS3Storage(config.storage), data.events, reference);
  await replaceData(db, accounts, data);

  log.info(
    {
      events: data.events.length,
      sessions: data.sessions.length,
      attendees: data.attendees.length,
      registrations: data.registrations.length,
      users: accounts.length,
    },
    'demo data seeded',
  );
} finally {
  await db.destroy();
}
