import { HOUR_MS, MINUTE_MS } from '../../shared/constants/time.constants.js';
import { PASSWORD_LIMITS } from '../users/user.constants.js';

export const SESSION_COOKIE = 'sid';
export const CSRF_COOKIE = 'XSRF-TOKEN';
export const CSRF_HEADER = 'x-xsrf-token';
export const CSRF_ERROR_CODE = 'EBADCSRFTOKEN';

export const SESSION_TIMEOUTS = {
  idleMs: 8 * HOUR_MS,
  absoluteMs: 24 * HOUR_MS,
  fallbackMs: HOUR_MS,
} as const;

export const LOGIN_RATE_LIMIT = {
  windowMs: 15 * MINUTE_MS,
  perAddress: 30,
  perAddressAndAccount: 10,
  /** Guesses spread over many addresses still count against the account. */
  perAccount: 50,
} as const;

export const LOGIN_BODY_LIMIT = '4kb';

export const CREDENTIAL_LIMITS = {
  passwordLength: PASSWORD_LIMITS.maxLength,
} as const;

/** OWASP's minimum Argon2id profile; small enough for a 512 MB instance. */
export const ARGON2_COST = {
  memoryCost: 19_456,
  timeCost: 2,
  parallelism: 1,
} as const;

export const AUTH_ROUTES = {
  login: '/login',
  logout: '/logout',
} as const;

export const LOGIN_MESSAGES = {
  invalid: 'Invalid email or password.',
  rateLimited: 'Too many attempts. Try again in a few minutes.',
  expired: 'This page expired. Please sign in again.',
} as const;
