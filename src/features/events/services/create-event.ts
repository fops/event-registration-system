import type { Context } from '../../../shared/types/context.types.js';
import { parse } from '../../../shared/validation/parse.js';
import { insertEvent } from '../event.queries.js';
import { eventInput } from '../event.schema.js';
import type { EventRow } from '../event.types.js';

export async function createEvent({ db, log }: Context, input: unknown): Promise<EventRow> {
  const values = parse(eventInput, input);
  const event = await insertEvent(db, values);

  log.info({ eventId: event.id }, 'event created');

  return event;
}
