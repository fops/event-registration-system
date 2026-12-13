import type { Express } from 'express';
import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import type { GithubClient, GithubIdentity } from '../../src/features/auth/github/github.types.js';
import { createGithubClient } from '../../src/features/auth/github/github-client.js';
import { createAccount, signIn, testApp } from '../helpers/app.js';
import { testContext, truncateAll } from '../helpers/database.js';

const { db } = testContext();
let identity: GithubIdentity;
let app: Express;

const fake: GithubClient = {
  authorizationUrl: ({ state }) => `https://github.test/authorize?state=${state}`,
  fetchIdentity: async () => identity,
};

beforeEach(async () => {
  // A new app each time, so one test's attempts do not count against another's rate limit.
  app = await testApp({ db, github: fake });
  await truncateAll(db);
  identity = { id: '1001', verifiedEmail: 'staff@example.test' };
  await createAccount(db, 'staff');
});
afterAll(() => db.destroy());

/** Starts a sign-in and comes back from the provider, like a browser would. */
async function signInThroughGithub(state?: string) {
  const agent = request.agent(app);
  const start = await agent.get('/admin/auth/github').expect(302);
  const issued = new URL(String(start.headers.location)).searchParams.get('state');
  const callback = await agent.get(`/admin/auth/github/callback?code=abc&state=${state ?? issued}`);

  return { agent, callback, issued };
}

const canReadEvents = async (agent: ReturnType<typeof request.agent>) =>
  (await agent.get('/admin/api/resources/events/actions/list')).status === 200;
const userRow = () => db('users').where({ email: 'staff@example.test' }).first();

describe('GitHub sign-in', () => {
  it('signs in an invited user, keeps their role and links the identity', async () => {
    const { agent, callback } = await signInThroughGithub();
    expect(callback.status).toBe(303);
    expect(await canReadEvents(agent)).toBe(true);
    await agent.get('/admin/api/resources/users/actions/list').expect(403);
    expect(await userRow()).toMatchObject({ github_id: '1001', role: 'staff' });
  });

  it.each([
    ['nobody invited this email', { id: '7', verifiedEmail: 'stranger@example.test' }],
    ['the email is not verified', { id: '7', verifiedEmail: null }],
  ])('refuses when %s and creates no account', async (_reason, who) => {
    identity = who;
    const { agent, callback } = await signInThroughGithub();
    expect(callback.status).toBe(401);
    expect(await canReadEvents(agent)).toBe(false);
    expect(await db('users')).toHaveLength(1);
  });

  it('refuses a deactivated user, even once linked', async () => {
    await signInThroughGithub();
    await db('users').update({ is_active: false });
    const { callback } = await signInThroughGithub();
    expect(callback.status).toBe(401);
  });

  it('moves the identity from a deactivated account to a new invitation', async () => {
    await signInThroughGithub();
    await db('users').update({ is_active: false });
    await createAccount(db, 'staff', 'moved@example.test');
    identity = { id: '1001', verifiedEmail: 'moved@example.test' };

    expect((await signInThroughGithub()).callback.status).toBe(303);
    expect(await db('users').orderBy('email')).toMatchObject([
      { email: 'moved@example.test', github_id: '1001' },
      { email: 'staff@example.test', github_id: null },
    ]);
  });

  it('clears out expired login sessions', async () => {
    await db('user_sessions').insert({ sid: 'expired', sess: '{}', expires_at: new Date(0) });
    await signInThroughGithub();

    expect(await db('user_sessions').where({ sid: 'expired' })).toHaveLength(0);
  });

  it('follows the linked id, not the email, after the first sign-in', async () => {
    await signInThroughGithub();
    identity = { id: '2002', verifiedEmail: 'staff@example.test' };
    expect((await signInThroughGithub()).callback.status).toBe(401);
    identity = { id: '1001', verifiedEmail: 'moved@example.test' };
    expect((await signInThroughGithub()).callback.status).toBe(303);
  });

  it('unlinks the identity when an administrator changes the email', async () => {
    await signInThroughGithub();
    await createAccount(db, 'admin');
    const admin = await signIn(app, 'admin@example.test');
    const staff = await userRow();
    await admin.agent
      .post(`/admin/api/resources/users/records/${staff.id}/edit`)
      .set(admin.csrf)
      .send({ email: 'new-person@example.test', role: 'staff', is_active: 'true' })
      .expect(200);
    identity = { id: '1001', verifiedEmail: 'staff@example.test' };
    expect((await signInThroughGithub()).callback.status).toBe(401);
  });

  it('rejects a forged state and a replayed callback', async () => {
    expect((await signInThroughGithub('forged')).callback.status).toBe(401);
    const { agent, issued } = await signInThroughGithub();
    await agent.get(`/admin/auth/github/callback?code=abc&state=${issued}`).expect(401);
    await request(app).get('/admin/auth/github/callback?code=abc&state=x').expect(401);
  });

  it('offers the button only when configured', async () => {
    expect((await request(app).get('/admin/login')).text).toContain('Sign in with GitHub');
    const without = await testApp({ db });
    expect((await request(without).get('/admin/login')).text).not.toContain('GitHub');
  });

  it('slows repeated attempts from one address', async () => {
    const limited = await testApp({ db, github: fake });
    let status = 0;

    for (let attempt = 0; attempt < 40 && status !== 429; attempt += 1) {
      status = (await request(limited).get('/admin/auth/github')).status;
    }

    expect(status).toBe(429);
  });

  it('hides the details of an unexpected failure', async () => {
    const broken = await testApp({
      db,
      github: {
        ...fake,
        fetchIdentity: async () => {
          throw new Error('secret internals');
        },
      },
    });
    const agent = request.agent(broken);
    const start = await agent.get('/admin/auth/github');
    const state = new URL(String(start.headers.location)).searchParams.get('state');
    const callback = await agent.get(`/admin/auth/github/callback?code=a&state=${state}`);
    expect(callback.status).toBe(500);
    expect(callback.text).not.toContain('secret internals');
  });

  it('keeps password login working when GitHub is down', async () => {
    const down = await testApp({
      db,
      github: createGithubClient({
        clientId: 'id',
        clientSecret: 'secret',
        redirectUri: 'http://app.test/callback',
        fetch: async () => new Response('', { status: 500 }),
      }),
    });
    const agent = request.agent(down);
    const start = await agent.get('/admin/auth/github');
    const state = new URL(String(start.headers.location)).searchParams.get('state');
    const callback = await agent.get(`/admin/auth/github/callback?code=a&state=${state}`);
    expect(callback.status).toBe(503);
    expect(callback.text).toContain('temporarily unavailable');
    await signIn(down, 'staff@example.test');
  });
});

describe('GitHub client', () => {
  const respond =
    (emails: unknown): typeof fetch =>
    async (url) => {
      const path = String(url);

      if (path.endsWith('access_token')) {
        return Response.json({ access_token: 't' });
      }

      return Response.json(path.endsWith('/user') ? { id: 42 } : emails);
    };
  const client = (send: typeof fetch) =>
    createGithubClient({
      clientId: 'i',
      clientSecret: 's',
      redirectUri: 'http://a/cb',
      fetch: send,
    });

  it('trusts only the primary verified address', async () => {
    const send = respond([
      { email: 'other@example.test', primary: false, verified: true },
      { email: 'Main@Example.test', primary: true, verified: true },
    ]);
    await expect(client(send).fetchIdentity('c', 'v')).resolves.toEqual({
      id: '42',
      verifiedEmail: 'main@example.test',
    });
  });

  it('returns no email when the primary one is unverified', async () => {
    const send = respond([{ email: 'x@example.test', primary: true, verified: false }]);
    await expect(client(send).fetchIdentity('c', 'v')).resolves.toMatchObject({
      verifiedEmail: null,
    });
  });

  it('asks for the minimum scope with PKCE', () => {
    const url = new URL(client(fetch).authorizationUrl({ state: 's', codeChallenge: 'c' }));
    expect(url.searchParams.get('scope')).toBe('read:user user:email');
    expect(url.searchParams.get('code_challenge_method')).toBe('S256');
  });
});
