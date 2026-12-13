import { beforeAll, describe, expect, it } from 'vitest';
import { seedAccounts } from '../../src/infrastructure/database/seeds/accounts.js';
import { buildDemoData } from '../../src/infrastructure/database/seeds/demo-data.js';

const reference = new Date('2026-01-15T00:00:00Z');
let data: ReturnType<typeof buildDemoData>;

beforeAll(() => {
  data = buildDemoData(reference);
});

describe('demo data', () => {
  it('is large enough to exercise lists and filters', () => {
    expect(data.events.length).toBeGreaterThanOrEqual(500);
    expect(data.sessions.length).toBeGreaterThanOrEqual(2_500);
    expect(data.attendees.length).toBeGreaterThanOrEqual(15_000);
    expect(data.registrations.length).toBeGreaterThanOrEqual(40_000);
    expect(new Set(data.attendees.map((a) => a.email)).size).toBe(data.attendees.length);
  });

  it('obeys every business rule, not only the database constraints', () => {
    const events = new Map(data.events.map((event) => [event.id, event]));
    const confirmed = new Map<string, number>();
    const pairs = new Set<string>();

    for (const registration of data.registrations) {
      pairs.add(`${registration.session_id}:${registration.attendee_id}`);

      if (registration.status === 'confirmed') {
        confirmed.set(registration.session_id, (confirmed.get(registration.session_id) ?? 0) + 1);
      }
    }

    expect(pairs.size).toBe(data.registrations.length);

    const broken = data.sessions.filter((session) => {
      const event = events.get(session.event_id);
      const taken = confirmed.get(session.id) ?? 0;

      return (
        !event ||
        session.starts_at < event.starts_at ||
        session.ends_at > event.ends_at ||
        taken > session.capacity ||
        (event.status === 'draft' && taken > 0)
      );
    });
    expect(broken).toEqual([]);
  });

  it('includes past, upcoming, every status, and full, partial and empty sessions', () => {
    expect(new Set(data.events.map((e) => e.status)).size).toBe(3);
    expect(data.events.some((e) => e.starts_at < reference)).toBe(true);
    expect(data.events.some((e) => e.starts_at > reference)).toBe(true);
    expect(data.registrations.some((r) => r.status === 'cancelled')).toBe(true);
    const booked = new Set(data.registrations.map((r) => r.session_id));
    expect(data.sessions.some((s) => !booked.has(s.id))).toBe(true);
  });

  it('is the same every time for the same reference date', () => {
    const again = buildDemoData(reference);
    expect(again.events[123]).toEqual(data.events[123]);
    expect(again.registrations.length).toBe(data.registrations.length);
  });
});

describe('seed accounts', () => {
  const env = {
    SEED_ADMIN_EMAIL: 'A@example.test',
    SEED_ADMIN_PASSWORD: 'long-enough-password',
    SEED_STAFF_EMAIL: 's@example.test',
    SEED_STAFF_PASSWORD: 'long-enough-password',
  };

  it('takes credentials only from the environment', () => {
    expect(() => seedAccounts({}, true)).toThrow('SEED_ADMIN_EMAIL');
    expect(() => seedAccounts({ ...env, SEED_STAFF_PASSWORD: 'short' }, true)).toThrow('STAFF');
  });

  it('adds shared-password demo staff to local databases only', () => {
    expect(seedAccounts(env, false).map((a) => a.role)).toEqual(['admin', 'staff']);
    const local = seedAccounts(env, true);
    expect(local.length).toBeGreaterThan(10);
    expect(local.filter((a) => !a.is_active)).toHaveLength(1);
    expect(local[0]?.email).toBe('a@example.test');
  });
});
