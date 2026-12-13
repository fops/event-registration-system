import { SECOND_MS } from '../constants/time.constants.js';

export const READINESS_TIMEOUT_MS = 5 * SECOND_MS;

export const SHUTDOWN_TIMEOUT_MS = 10 * SECOND_MS;

export const REDACTED_PATHS = [
  'password',
  '*.password',
  '*.password_hash',
  '*.apiKey',
  '*.secretAccessKey',
  'req.headers.authorization',
  'req.headers.cookie',
  'res.headers["set-cookie"]',
  // PostgreSQL quotes row values in these, e.g. "Key (email)=(...) already exists".
  'err.detail',
  'err.where',
];
