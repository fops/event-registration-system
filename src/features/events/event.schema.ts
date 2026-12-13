import { z } from 'zod';
import { dateTime, optionalText, requiredText, timeRange } from '../../shared/validation/parse.js';
import { EVENT_LIMITS } from './event.constants.js';

export const eventInput = z
  .object({
    name: requiredText(EVENT_LIMITS.nameLength),
    description: optionalText(EVENT_LIMITS.descriptionLength),
    location: requiredText(EVENT_LIMITS.locationLength),
    starts_at: dateTime,
    ends_at: dateTime,
  })
  .refine(timeRange.check, timeRange.params);
