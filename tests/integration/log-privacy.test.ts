import { pino } from 'pino';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createAttendee } from '../../src/features/attendees/services/create-attendee.js';
import { REDACTED_PATHS } from '../../src/shared/observability/observability.constants.js';
import { testContext, truncateAll } from '../helpers/database.js';

const { db } = testContext();

beforeEach(() => truncateAll(db));
afterAll(() => db.destroy());

describe('personal data in logs', () => {
  it('is not carried along with an unexpected database error', async () => {
    const lines: string[] = [];
    const log = pino({ redact: REDACTED_PATHS }, { write: (line: string) => lines.push(line) });
    await db.raw(`
      CREATE FUNCTION test_trigger() RETURNS trigger LANGUAGE plpgsql
      AS $$ BEGIN
        RAISE EXCEPTION 'simulated failure' USING DETAIL = 'row was ' || NEW.email;
      END $$;
      CREATE TRIGGER test_trigger BEFORE INSERT ON attendees
      FOR EACH ROW EXECUTE FUNCTION test_trigger();`);

    try {
      await createAttendee(
        { db, log },
        { first_name: 'Privatename', last_name: 'Surname', email: 'private@example.test' },
      ).catch((error: unknown) => log.error({ err: error }, 'request failed'));
    } finally {
      await db.raw('DROP TRIGGER test_trigger ON attendees; DROP FUNCTION test_trigger()');
    }

    const written = lines.join('');
    expect(written).toContain('simulated failure');
    expect(written).not.toContain('private@example.test');
    expect(written).not.toContain('Privatename');
  });
});
