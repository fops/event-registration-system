import { z } from 'zod';
import { dateTime, optionalText, requiredText, timeRange } from '../../shared/validation/parse.js';
import { SESSION_LIMITS } from './session.constants.js';

const fields = {
  title: requiredText(SESSION_LIMITS.titleLength),
  description: optionalText(SESSION_LIMITS.descriptionLength),
  starts_at: dateTime,
  ends_at: dateTime,
  capacity: z.coerce
    .number('must be a number')
    .int('must be a whole number')
    .positive('must be greater than zero')
    .max(SESSION_LIMITS.maxCapacity),
};

export const createSessionInput = z
  .object({ ...fields, event_id: z.uuid('select an event') })
  .refine(timeRange.check, timeRange.params);

/** A session cannot move to another event, so event_id is not accepted here. */
export const updateSessionInput = z.object(fields).refine(timeRange.check, timeRange.params);
