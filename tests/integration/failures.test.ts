import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { askAssistant } from '../../src/features/ai-assistant/services/ask-assistant.js';
import { buildSystemPrompt } from '../../src/features/ai-assistant/services/build-prompt.js';
import { createGeminiClient } from '../../src/features/ai-assistant/services/gemini-client.js';
import { uploadBanner } from '../../src/features/events/banner/services/upload-banner.js';
import type { ObjectStorage } from '../../src/infrastructure/storage/storage.types.js';
import { AppError } from '../../src/shared/errors/app-error.js';
import { createAccount, memoryStorage, PNG, signIn, testApp } from '../helpers/app.js';
import { testContext, truncateAll } from '../helpers/database.js';
import { insertEvent } from '../helpers/fixtures.js';

const context = testContext();
const { db } = context;

beforeEach(() => truncateAll(db));
afterAll(() => db.destroy());

const bannerKey = async (id: string) =>
  (await db('events').where({ id }).first('banner_key'))?.banner_key;

describe('banner consistency', () => {
  it('leaves the database untouched when the upload fails', async () => {
    const event = await insertEvent(db, { banner_key: 'banners/old.png' });
    const failing: ObjectStorage = {
      ...memoryStorage().storage,
      put: async () => {
        throw new AppError('STORAGE_UNAVAILABLE', 'down');
      },
    };
    await expect(uploadBanner(context, failing, event.id, PNG)).rejects.toMatchObject({
      code: 'STORAGE_UNAVAILABLE',
    });
    expect(await bannerKey(event.id)).toBe('banners/old.png');
  });

  it('keeps the old banner and removes the new object when the database update fails', async () => {
    const { storage, objects } = memoryStorage();
    const event = await insertEvent(db, { banner_key: 'banners/old.png' });
    objects.set('banners/old.png', PNG);
    await db.raw(`
      CREATE FUNCTION fail_update() RETURNS trigger LANGUAGE plpgsql
      AS $$ BEGIN RAISE EXCEPTION 'simulated failure'; END $$;
      CREATE TRIGGER fail_update BEFORE UPDATE ON events
      FOR EACH ROW EXECUTE FUNCTION fail_update();`);

    try {
      await expect(uploadBanner(context, storage, event.id, PNG)).rejects.toThrow('simulated');
    } finally {
      await db.raw('DROP TRIGGER fail_update ON events; DROP FUNCTION fail_update()');
    }

    expect(await bannerKey(event.id)).toBe('banners/old.png');
    expect([...objects.keys()]).toEqual(['banners/old.png']);
  });

  it('leaves exactly the referenced object after concurrent replacements', async () => {
    const { storage, objects } = memoryStorage();
    const event = await insertEvent(db);
    await Promise.all(
      Array.from({ length: 8 }, () => uploadBanner(context, storage, event.id, PNG)),
    );
    expect([...objects.keys()]).toEqual([await bannerKey(event.id)]);
  });

  it('succeeds even if the replaced object cannot be deleted', async () => {
    const { storage } = memoryStorage();
    const event = await insertEvent(db, { banner_key: 'banners/old.png' });
    const orphaning: ObjectStorage = {
      ...storage,
      delete: async () => {
        throw new Error('delete failed');
      },
    };
    const key = await uploadBanner(context, orphaning, event.id, PNG);
    expect(await bannerKey(event.id)).toBe(key);
  });
});

describe('unexpected errors', () => {
  it('returns a generic message without internal details', async () => {
    const storage: ObjectStorage = {
      ...memoryStorage().storage,
      get: async () => {
        throw new Error('connect to 10.0.0.1 failed for password hunter2');
      },
    };
    await createAccount(db, 'admin');
    const { agent } = await signIn(await testApp({ db, storage }), 'admin@example.test');
    const event = await insertEvent(db, { banner_key: 'banners/x.png' });
    const response = await agent.get(`/admin/api/banners/${event.id}`).expect(500);
    expect(response.body.error.code).toBe('INTERNAL_ERROR');
    expect(JSON.stringify(response.body)).not.toMatch(/hunter2|10\.0\.0\.1|at /);
  });
});

describe('assistant', () => {
  const question = { resource: 'sessions', question: 'What is capacity?' };
  const client = (fetchImplementation: typeof fetch, timeoutMs = 1000) =>
    createGeminiClient({
      apiKey: 'k',
      model: 'm',
      baseUrl: 'http://ai.invalid',
      timeoutMs,
      fetch: fetchImplementation,
    });
  const ask = (ai: ReturnType<typeof client> | null, dailyBudget = 10) =>
    askAssistant(context, { client: ai, dailyBudget }, 'staff', question);

  it('grounds the prompt in form metadata and the role, without database records', async () => {
    await insertEvent(db, { name: 'Secret event name' });
    const send = vi.fn<typeof fetch>(async () =>
      Response.json({ candidates: [{ content: { parts: [{ text: 'Number of seats.' }] } }] }),
    );
    await expect(ask(client(send))).resolves.toBe('Number of seats.');
    const body = String(send.mock.calls[0]?.[1]?.body);
    expect(body).toContain('Cannot be lower than the number of confirmed registrations');
    expect(body).toContain('can only view this form');
    expect(body).not.toContain('Secret event name');
    expect(buildSystemPrompt('sessions', 'admin')).not.toContain('can only view');
  });

  it('turns a timeout into a friendly error', async () => {
    const hanging: typeof fetch = (_url, init) =>
      new Promise((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => reject(init.signal?.reason));
      });
    await expect(ask(client(hanging, 20))).rejects.toMatchObject({
      code: 'AI_PROVIDER_UNAVAILABLE',
      message: expect.stringContaining('in time'),
    });
  });

  it('does not retry when the free quota is exhausted', async () => {
    const send = vi.fn<typeof fetch>(async () => new Response('', { status: 429 }));
    await expect(ask(client(send))).rejects.toMatchObject({ code: 'AI_PROVIDER_UNAVAILABLE' });
    expect(send).toHaveBeenCalledTimes(1);
  });

  it('enforces the daily budget across concurrent requests', async () => {
    const ai = { generate: async () => 'ok' };
    const results = await Promise.allSettled(Array.from({ length: 8 }, () => ask(ai, 3)));
    expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(3);
  });

  it('keeps the admin working when the provider is down or not configured', async () => {
    await createAccount(db, 'admin');
    const broken = {
      generate: async () => {
        throw new AppError('AI_PROVIDER_UNAVAILABLE', 'The assistant is unavailable right now.');
      },
    };

    for (const ai of [broken, null]) {
      const { agent, csrf } = await signIn(await testApp({ db, ai }), 'admin@example.test');
      const answer = await agent.post('/admin/api/assistant').set(csrf).send(question).expect(503);
      expect(answer.body.error.code).toBe('AI_PROVIDER_UNAVAILABLE');
      await agent.get('/admin/api/resources/events/actions/list').expect(200);
      await agent.get('/health/ready').expect(200);
    }
  });
});
