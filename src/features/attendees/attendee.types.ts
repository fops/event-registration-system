import type { z } from 'zod';
import type { attendeeInput } from './attendee.schema.js';

export type AttendeeInput = z.output<typeof attendeeInput>;
