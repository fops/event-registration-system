import { readFileSync } from 'node:fs';
import { parseEnv } from 'node:util';

/*
 * The generated local secrets. Parsed rather than loaded, so that container settings such as
 * NODE_ENV=production do not leak into the test process.
 */
const local = parseEnv(readFileSync('docker/local.env', 'utf8'));

function required(key: string): string {
  const value = local[key];

  if (!value) {
    throw new Error(`${key} is missing: run "node scripts/setup-local.mjs"`);
  }

  return value;
}

export const DATABASE_SERVER = `postgres://app:${required('POSTGRES_PASSWORD')}@localhost:54320`;

export const S3_CREDENTIALS = {
  accessKeyId: required('S3_ACCESS_KEY_ID'),
  secretAccessKey: required('S3_SECRET_ACCESS_KEY'),
};
