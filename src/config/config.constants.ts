export const CONFIG_DEFAULTS = {
  port: 3000,
  databasePoolMax: 5,
  maxDatabasePool: 50,
  logLevel: 'info',
  s3Region: 'us-east-1',
} as const;

export const MIN_SESSION_SECRET_LENGTH = 32;

/** Marks the secret shipped for local use, which must never reach production. */
export const DEV_SECRET_MARKER = 'local-dev-only';
