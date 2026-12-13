const STATUS_BY_CODE = {
  VALIDATION_ERROR: 400,
  UNAUTHENTICATED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  EVENT_NOT_FOUND: 404,
  SESSION_NOT_FOUND: 404,
  ATTENDEE_NOT_FOUND: 404,
  REGISTRATION_NOT_FOUND: 404,
  USER_NOT_FOUND: 404,
  SESSION_FULL: 409,
  ALREADY_REGISTERED: 409,
  REGISTRATION_ALREADY_CANCELLED: 409,
  REGISTRATION_NOT_CANCELLED: 409,
  EVENT_NOT_PUBLISHED: 409,
  EVENT_CANCELLED: 409,
  SESSION_ALREADY_STARTED: 409,
  INVALID_STATUS_TRANSITION: 409,
  EVENT_NOT_PUBLISHABLE: 409,
  SESSION_OUTSIDE_EVENT: 409,
  CAPACITY_BELOW_REGISTRATIONS: 409,
  EMAIL_TAKEN: 409,
  RECORD_IN_USE: 409,
  ACCOUNT_PROTECTED: 409,
  PAYLOAD_TOO_LARGE: 413,
  RATE_LIMITED: 429,
  INTERNAL_ERROR: 500,
  DATABASE_UNAVAILABLE: 503,
  STORAGE_UNAVAILABLE: 503,
  BUSY: 503,
  AI_PROVIDER_UNAVAILABLE: 503,
} as const;

export type ErrorCode = keyof typeof STATUS_BY_CODE;

/** An expected failure whose message is safe to show to the user. */
export class AppError extends Error {
  readonly code: ErrorCode;
  readonly status: number;
  readonly fields: Record<string, string>;

  constructor(
    code: ErrorCode,
    message: string,
    options: { cause?: unknown; fields?: Record<string, string> } = {},
  ) {
    super(message, { cause: options.cause });
    this.name = 'AppError';
    this.code = code;
    this.status = STATUS_BY_CODE[code];
    this.fields = options.fields ?? {};
  }
}
