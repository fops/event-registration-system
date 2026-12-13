import { MINUTE_MS, SECOND_MS } from '../../../shared/constants/time.constants.js';

export const GITHUB_URLS = {
  authorize: 'https://github.com/login/oauth/authorize',
  token: 'https://github.com/login/oauth/access_token',
  api: 'https://api.github.com',
} as const;

/** Read the profile id and verified email addresses; nothing else. */
export const GITHUB_SCOPE = 'read:user user:email';

export const GITHUB_ROUTES = {
  start: '/auth/github',
  callback: '/auth/github/callback',
} as const;

export const GITHUB_USER_AGENT = 'event-registration';
export const GITHUB_REQUEST_TIMEOUT_MS = 10 * SECOND_MS;

/** How long a started sign-in may take to come back. */
export const GITHUB_ATTEMPT_TTL_MS = 10 * MINUTE_MS;
export const GITHUB_RANDOM_BYTES = 32;

export const GITHUB_RATE_LIMIT = {
  windowMs: 15 * MINUTE_MS,
  perAddress: 30,
} as const;

export const GITHUB_MESSAGES = {
  refused: 'No active account matches this GitHub identity. Ask an administrator to invite you.',
  failed: 'GitHub sign-in could not be completed. Please try again.',
  unavailable: 'GitHub sign-in is temporarily unavailable.',
  rateLimited: 'Too many attempts. Try again in a few minutes.',
} as const;

export const MAX_CALLBACK_VALUE_LENGTH = 500;
