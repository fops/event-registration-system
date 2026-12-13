import type { Context } from '../../shared/context.js';
import { parse } from '../../shared/validation/parse.js';
import { type EventRow, eventInput } from './event.schema.js';

export async function createEvent({ db, log }: Context, input: unknown): Promise<EventRow> {
  const values = parse(eventInput, input);
  const [event] = await db<EventRow>('events').insert(values).returning('*');
  if (!event) throw new Error('Insert returned no row');
  log.info({ eventId: event.id }, 'event created');
  return event;
}
