import { z } from 'zod';
import { dateTime, optionalText, requiredText, timeRange } from '../../shared/validation/parse.js';

export const EVENT_STATUSES = ['draft', 'published', 'cancelled'] as const;
export type EventStatus = (typeof EVENT_STATUSES)[number];

export type EventRow = {
  id: string;
  name: string;
  description: string;
  location: string;
  starts_at: Date;
  ends_at: Date;
  status: EventStatus;
  banner_key: string | null;
  created_at: Date;
  updated_at: Date;
};

export const eventInput = z
  .object({
    name: requiredText(200),
    description: optionalText(5000),
    location: requiredText(200),
    starts_at: dateTime,
    ends_at: dateTime,
  })
  .refine(timeRange.check, timeRange.params);

const ALLOWED_TRANSITIONS: Record<EventStatus, readonly EventStatus[]> = {
  draft: ['published', 'cancelled'],
  published: ['cancelled'],
  cancelled: [],
};

export const canTransition = (from: EventStatus, to: EventStatus) =>
  ALLOWED_TRANSITIONS[from].includes(to);
