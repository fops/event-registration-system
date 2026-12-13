import { z } from 'zod';
import { dateTime, optionalText, requiredText, timeRange } from '../../shared/validation/parse.js';

export const MAX_CAPACITY = 100_000;

export type SessionRow = {
  id: string;
  event_id: string;
  title: string;
  description: string;
  starts_at: Date;
  ends_at: Date;
  capacity: number;
  created_at: Date;
  updated_at: Date;
};

const fields = {
  title: requiredText(200),
  description: optionalText(5000),
  starts_at: dateTime,
  ends_at: dateTime,
  capacity: z.coerce
    .number('must be a number')
    .int('must be a whole number')
    .positive('must be greater than zero')
    .max(MAX_CAPACITY),
};

export const createSessionInput = z
  .object({ ...fields, event_id: z.uuid('select an event') })
  .refine(timeRange.check, timeRange.params);

/** A session cannot move to another event, so event_id is not accepted here. */
export const updateSessionInput = z.object(fields).refine(timeRange.check, timeRange.params);
