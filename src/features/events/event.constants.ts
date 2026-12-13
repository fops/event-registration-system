export const EVENT_STATUS = {
  draft: 'draft',
  published: 'published',
  cancelled: 'cancelled',
} as const;

export const EVENT_STATUSES = [
  EVENT_STATUS.draft,
  EVENT_STATUS.published,
  EVENT_STATUS.cancelled,
] as const;

export const EVENT_TRANSITIONS = {
  [EVENT_STATUS.draft]: [EVENT_STATUS.published, EVENT_STATUS.cancelled],
  [EVENT_STATUS.published]: [EVENT_STATUS.cancelled],
  [EVENT_STATUS.cancelled]: [],
} as const;

export const EVENT_LIMITS = {
  nameLength: 200,
  locationLength: 200,
  descriptionLength: 5_000,
} as const;

export const ROW_LOCK = {
  /** The operation depends on event state but touches one session. */
  share: 'share',
  /** The operation changes event state or relies on its whole set of sessions. */
  update: 'update',
} as const;
