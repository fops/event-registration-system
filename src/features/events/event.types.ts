import type { z } from 'zod';
import type { EVENT_STATUSES, ROW_LOCK } from './event.constants.js';
import type { eventInput } from './event.schema.js';

export type EventStatus = (typeof EVENT_STATUSES)[number];

export type RowLock = (typeof ROW_LOCK)[keyof typeof ROW_LOCK];

export type EventInput = z.output<typeof eventInput>;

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
