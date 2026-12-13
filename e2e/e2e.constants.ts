import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { parseEnv } from 'node:util';

// Credentials come from the generated, git-ignored file; none are written here.
const local = parseEnv(readFileSync('docker/local.env', 'utf8'));
const SECRET_BYTES = 32;

export const E2E_PORT = 3100;

export const E2E_DATABASE = 'events_e2e';

export const E2E_DATABASE_SERVER = `postgres://app:${local.POSTGRES_PASSWORD}@localhost:54320`;

export const E2E_PASSWORD = String(local.SEED_ADMIN_PASSWORD);

export const E2E_ADMIN = 'admin@example.test';
export const E2E_STAFF = 'staff@example.test';

export const E2E_ENV = {
  NODE_ENV: 'production',
  ADMIN_JS_SKIP_BUNDLE: 'true',
  PORT: String(E2E_PORT),
  DATABASE_URL: `${E2E_DATABASE_SERVER}/${E2E_DATABASE}`,
  SESSION_SECRET: randomBytes(SECRET_BYTES).toString('hex'),
  COOKIE_SECURE: 'false',
  S3_ENDPOINT: 'http://localhost:8333',
  S3_BUCKET: 'event-banners',
  S3_ACCESS_KEY_ID: String(local.S3_ACCESS_KEY_ID),
  S3_SECRET_ACCESS_KEY: String(local.S3_SECRET_ACCESS_KEY),
  LOG_LEVEL: 'warn',
};
