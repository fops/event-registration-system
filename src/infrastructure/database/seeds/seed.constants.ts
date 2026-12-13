import { DAY_MS, HOUR_MS, MINUTE_MS } from '../../../shared/constants/time.constants.js';

export const FAKER_SEED = 42;

export const COUNTS = {
  events: 500,
  sessionsPerEvent: 5,
  attendees: 15_000,
  extraStaff: 11,
  bannerEvents: 40,
} as const;

/** Events are spread evenly from half this many days ago to half ahead. */
export const EVENT_SPAN_DAYS = 360;

export const EVENT_SHAPE = {
  firstHourMs: 9 * HOUR_MS,
  minDays: 1,
  maxDays: 3,
  dayLengthMs: 9 * HOUR_MS,
  /** Out of every ten events, this many positions become cancelled or draft. */
  statusCycle: 10,
  lastDraftPosition: 3,
} as const;

export const SESSION_SHAPE = {
  durationMs: HOUR_MS,
  gapMs: 90 * MINUTE_MS,
  emptyEvery: 10,
  fullEvery: 7,
  confirmed: { min: 10, max: 38 },
  cancelled: { min: 0, max: 6 },
  spareSeats: { min: 5, max: 60 },
} as const;

export const REGISTRATION_SHAPE = {
  latestBeforeStartMs: HOUR_MS,
  earliestDaysBefore: 60,
  cancelledAfterMs: DAY_MS / 2,
} as const;

export const BATCH_SIZE = {
  attendees: 1_000,
  events: 500,
  sessions: 500,
  registrations: 2_000,
} as const;

export const LOCAL_DATABASE_HOSTS: ReadonlySet<string> = new Set(['localhost', '127.0.0.1', 'db']);

export const BANNER_SIZE = { width: 900, height: 300 } as const;

export const BANNER_PALETTE: [number, number, number][] = [
  [48, 64, 208],
  [0, 150, 136],
  [216, 67, 21],
  [123, 31, 162],
];

export const TOPICS = [
  'Cloud',
  'Data',
  'Design',
  'Security',
  'Product',
  'DevOps',
  'AI',
  'Web',
  'Mobile',
];
export const FORMATS = ['Summit', 'Conference', 'Days', 'Forum', 'Meetup', 'Bootcamp'];
export const SESSION_KINDS = ['Keynote', 'Workshop', 'Talk', 'Panel', 'Lab', 'Clinic'];
