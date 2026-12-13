import { describe, expect, it } from 'vitest';
import { loadConfig } from '../../src/config/env.js';
import { detectImageType } from '../../src/features/events/banner/services/image-type.js';
import { eventInput } from '../../src/features/events/event.schema.js';
import { canTransition } from '../../src/features/events/services/event.rules.js';
import { can } from '../../src/shared/auth/policy.js';

describe('event status transitions', () => {
  it.each([
    ['draft', 'published', true],
    ['draft', 'cancelled', true],
    ['published', 'cancelled', true],
    ['published', 'draft', false],
    ['cancelled', 'published', false],
  ] as const)('%s -> %s: %s', (from, to, allowed) => {
    expect(canTransition(from, to)).toBe(allowed);
  });
});

describe('event input', () => {
  const valid = {
    name: 'Meetup',
    location: 'Oslo',
    starts_at: '2030-01-01T10:00:00Z',
    ends_at: '2030-01-01T12:00:00Z',
  };

  it('requires dates, in order', () => {
    expect(eventInput.safeParse(valid).success).toBe(true);
    expect(eventInput.safeParse({ ...valid, starts_at: '' }).success).toBe(false);
    expect(eventInput.safeParse({ ...valid, ends_at: valid.starts_at }).success).toBe(false);
  });

  it('drops fields that are not allowlisted', () => {
    const parsed = eventInput.parse({ ...valid, status: 'published', banner_key: 'x' });
    expect(parsed).not.toHaveProperty('status');
    expect(parsed).not.toHaveProperty('banner_key');
  });
});

describe('role policy', () => {
  it('keeps staff away from event changes and users', () => {
    expect(can('staff', 'events', 'list')).toBe(true);
    expect(can('staff', 'events', 'publish')).toBe(false);
    expect(can('staff', 'users', 'list')).toBe(false);
    expect(can('admin', 'users', 'new')).toBe(true);
  });

  it('denies unknown resources to everyone', () => {
    expect(can('admin', 'user_sessions', 'list')).toBe(false);
    expect(can('staff', 'constructor', 'list')).toBe(false);
  });
});

describe('image detection', () => {
  it('goes by content, not by name', () => {
    expect(detectImageType(Buffer.from([0xff, 0xd8, 0xff, 0]))?.extension).toBe('jpg');
    expect(detectImageType(Buffer.from('RIFF0000WEBPxx'))?.extension).toBe('webp');
    expect(detectImageType(Buffer.from('<svg/>'))).toBeNull();
    expect(detectImageType(Buffer.from('GIF89a'))).toBeNull();
  });
});

describe('configuration', () => {
  const env = {
    DATABASE_URL: 'postgres://u:p@db/app',
    SESSION_SECRET: 'local-dev-only-placeholder-for-this-check',
    S3_ENDPOINT: 'http://storage:8333',
    S3_BUCKET: 'b',
    S3_ACCESS_KEY_ID: 'a',
    S3_SECRET_ACCESS_KEY: 's',
  };

  it('fails fast when infrastructure settings are missing', () => {
    expect(() => loadConfig({ ...env, DATABASE_URL: undefined })).toThrow('DATABASE_URL');
    expect(() => loadConfig({ ...env, S3_BUCKET: undefined })).toThrow('S3_BUCKET');
  });

  it('refuses the placeholder secret with production cookies', () => {
    expect(() => loadConfig({ ...env, NODE_ENV: 'production' })).toThrow('placeholder');
  });
});

describe('GitHub configuration', () => {
  const env = {
    DATABASE_URL: 'postgres://u:p@db/app',
    SESSION_SECRET: 'a-test-session-secret-of-sufficient-length',
    S3_ENDPOINT: 'http://storage:8333',
    S3_BUCKET: 'b',
    S3_ACCESS_KEY_ID: 'a',
    S3_SECRET_ACCESS_KEY: 's',
  };
  const github = { GITHUB_CLIENT_ID: 'id', GITHUB_CLIENT_SECRET: 'secret' };

  it('is off by default and refuses to start half-configured', () => {
    expect(loadConfig(env).github).toBeNull();
    expect(() => loadConfig({ ...env, GITHUB_CLIENT_ID: 'id' })).toThrow('GitHub sign-in needs');
    expect(() => loadConfig({ ...env, ...github })).toThrow('APP_URL');
  });

  it("falls back to the host's public URL", () => {
    const config = loadConfig({ ...env, ...github, RENDER_EXTERNAL_URL: 'https://x.onrender.com' });
    expect(config.github?.appUrl).toBe('https://x.onrender.com');
  });
});
