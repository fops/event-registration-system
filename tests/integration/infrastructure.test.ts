import { once } from 'node:events';
import { buffer } from 'node:stream/consumers';
import { CreateBucketCommand } from '@aws-sdk/client-s3';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { KnexSessionStore } from '../../src/features/auth/middleware/session-store.js';
import { createDatabase } from '../../src/infrastructure/database/connection.js';
import { runMigrations } from '../../src/infrastructure/database/run-migrations.js';
import { createS3Client, createS3Storage } from '../../src/infrastructure/storage/s3-storage.js';
import { testContext } from '../helpers/database.js';

const { db } = testContext();
afterAll(() => db.destroy());

const config = {
  endpoint: process.env.TEST_S3_ENDPOINT ?? 'http://localhost:8333',
  region: 'us-east-1',
  bucket: 'test-bucket',
  accessKeyId: process.env.TEST_S3_ACCESS_KEY_ID ?? 'local-access-key',
  secretAccessKey: process.env.TEST_S3_SECRET_ACCESS_KEY ?? 'local-secret-key',
  forcePathStyle: true,
};

describe('object storage against a real S3 server', () => {
  const storage = createS3Storage(config);

  beforeAll(async () => {
    const client = createS3Client(config);
    await client.send(new CreateBucketCommand({ Bucket: config.bucket })).catch((error: Error) => {
      if (!error.name.startsWith('BucketAlready')) {
        throw error;
      }
    });
    client.destroy();
  });

  it('stores, returns and deletes an object', async () => {
    await storage.put('banners/a.png', Buffer.from('image-bytes'), 'image/png');
    const found = await storage.get('banners/a.png');
    expect(found?.contentType).toBe('image/png');
    expect(found && (await buffer(found.body)).toString()).toBe('image-bytes');
    await storage.delete('banners/a.png');
    expect(await storage.get('banners/a.png')).toBeNull();
  });

  it('reports wrong credentials and unreachable servers as unavailable', async () => {
    const wrong = createS3Storage({ ...config, secretAccessKey: 'wrong' });
    const unreachable = createS3Storage({ ...config, endpoint: 'http://127.0.0.1:1' });

    for (const broken of [wrong, unreachable]) {
      await expect(broken.put('k', Buffer.from('x'), 'image/png')).rejects.toMatchObject({
        code: 'STORAGE_UNAVAILABLE',
      });
      await expect(broken.get('k')).rejects.toMatchObject({ code: 'STORAGE_UNAVAILABLE' });
      await expect(broken.delete('k')).rejects.toMatchObject({ code: 'STORAGE_UNAVAILABLE' });
    }
  });
});

describe('session store during a database outage', () => {
  const offline = createDatabase({ url: 'postgres://u:p@127.0.0.1:1/none', poolMax: 1 });
  const store = new KnexSessionStore(offline);
  const session = { cookie: { originalMaxAge: null } } as never;
  afterAll(() => offline.destroy());

  it('hands every failure to the caller instead of crashing the process', async () => {
    const failure = (run: (done: (error?: unknown) => void) => void) =>
      new Promise((resolve) => run(resolve));
    expect(await failure((done) => store.get('s', done))).toBeInstanceOf(Error);
    expect(await failure((done) => store.set('s', session, done))).toBeInstanceOf(Error);
    expect(await failure((done) => store.destroy('s', done))).toBeInstanceOf(Error);

    const reported = once(store, 'error');
    store.touch('s', session);
    const [error] = await reported;
    expect(error).toBeInstanceOf(Error);
  });
});

describe('migrations', () => {
  it('roll back completely and apply again', async () => {
    const tables = async () => {
      const { rows } = await db.raw(
        "SELECT table_name FROM information_schema.tables WHERE table_schema = 'public'",
      );

      return rows.map((row: { table_name: string }) => row.table_name);
    };
    const before = await tables();
    expect(before).toEqual(expect.arrayContaining(['events', 'registrations', 'users']));

    await db.raw('DROP SCHEMA public CASCADE; CREATE SCHEMA public');
    expect(await runMigrations(db)).toHaveLength(2);
    expect(await runMigrations(db)).toHaveLength(0);
    expect((await tables()).sort()).toEqual(before.sort());
  });
});
