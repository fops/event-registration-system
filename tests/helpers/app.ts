import { randomUUID } from 'node:crypto';
import { Readable } from 'node:stream';
import type { Express } from 'express';
import request from 'supertest';
import { createApp } from '../../src/app.js';
import { loadConfig } from '../../src/config/env.js';
import type { AiClient } from '../../src/features/ai-assistant/ai.types.js';
import type { GithubClient } from '../../src/features/auth/github/github.types.js';
import { hashPassword } from '../../src/features/auth/services/password.js';
import type { Database } from '../../src/infrastructure/database/connection.js';
import type { ObjectStorage } from '../../src/infrastructure/storage/storage.types.js';
import type { Role } from '../../src/shared/auth/policy.types.js';
import { silentLog, TEST_DATABASE_URL } from './database.js';

/** New on every run; only ever stored in the throw-away test database. */
export const PASSWORD = randomUUID();
export const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3, 4]);

export function memoryStorage() {
  const objects = new Map<string, Buffer>();
  const storage: ObjectStorage = {
    put: async (key, body) => {
      objects.set(key, body);
    },
    get: async (key) => {
      const body = objects.get(key);

      return body ? { body: Readable.from(body), contentType: 'image/png' } : null;
    },
    delete: async (key) => {
      objects.delete(key);
    },
  };

  return { storage, objects };
}

export function testApp(options: {
  db: Database;
  storage?: ObjectStorage;
  ai?: AiClient | null;
  trustProxy?: number;
  github?: GithubClient | null;
}): Promise<Express> {
  const config = loadConfig({
    NODE_ENV: 'test',
    DATABASE_URL: TEST_DATABASE_URL,
    SESSION_SECRET: 'test-session-secret-that-is-long-enough',
    COOKIE_SECURE: 'false',
    S3_ENDPOINT: 'http://storage.invalid',
    S3_BUCKET: 'unused',
    S3_ACCESS_KEY_ID: 'unused',
    S3_SECRET_ACCESS_KEY: 'unused',
    TRUST_PROXY: String(options.trustProxy ?? 0),
  });

  return createApp({
    config,
    db: options.db,
    storage: options.storage ?? memoryStorage().storage,
    ai: options.ai ?? null,
    github: options.github ?? null,
    log: silentLog,
  });
}

export async function createAccount(db: Database, role: Role, email = `${role}@example.test`) {
  const [row] = await db('users')
    .insert({ email, role, password_hash: await hashPassword(PASSWORD) })
    .returning('id');

  return row.id as string;
}

const csrfFrom = (html: string) => /name="_csrf" value="([^"]+)"/.exec(html)?.[1] ?? '';

export async function attemptLogin(
  app: Express,
  email: string,
  password: string,
  address = '127.0.0.1',
) {
  const agent = request.agent(app).set('x-forwarded-for', address);
  const page = await agent.get('/admin/login');
  const response = await agent
    .post('/admin/login')
    .type('form')
    .send({ email, password, _csrf: csrfFrom(page.text) });

  return { agent, response };
}

/** A signed-in browser-like client plus the CSRF token it must send with mutations. */
export async function signIn(app: Express, email: string) {
  const { agent, response } = await attemptLogin(app, email, PASSWORD);

  if (response.status !== 303) {
    throw new Error(`Login failed with ${response.status}`);
  }

  const home = await agent.get('/admin');
  const cookies = ([] as string[]).concat(home.headers['set-cookie'] ?? []);
  const token = cookies.map((cookie) => /^XSRF-TOKEN=([^;]+)/.exec(cookie)?.[1]).find(Boolean);

  if (!token) {
    throw new Error('No CSRF cookie');
  }

  return { agent, csrf: { 'x-xsrf-token': decodeURIComponent(token) } };
}
