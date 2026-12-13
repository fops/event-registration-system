import session from 'express-session';
import type { CurrentUser } from '../auth/policy.js';
import type { KnexSessionStore } from './session-store.js';

declare module 'express-session' {
  interface SessionData {
    userId?: string;
    loginAt?: number;
    /** Read by AdminJS. Overwritten from the database on every request, never trusted. */
    adminUser?: CurrentUser;
  }
}

export const SESSION_COOKIE = 'sid';
const IDLE_TIMEOUT_MS = 8 * 3_600_000;
export const ABSOLUTE_TIMEOUT_MS = 24 * 3_600_000;

export function sessionMiddleware(options: {
  store: KnexSessionStore;
  secret: string;
  secure: boolean;
}) {
  return session({
    store: options.store,
    secret: options.secret,
    name: SESSION_COOKIE,
    resave: false,
    saveUninitialized: false,
    rolling: true,
    cookie: {
      httpOnly: true,
      secure: options.secure,
      sameSite: 'lax',
      maxAge: IDLE_TIMEOUT_MS,
    },
  });
}
