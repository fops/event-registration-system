import session from 'express-session';
import type { CurrentUser } from '../../../shared/auth/policy.types.js';
import { SESSION_COOKIE, SESSION_TIMEOUTS } from '../auth.constants.js';
import type { GithubAttempt } from '../github/github.types.js';
import type { KnexSessionStore } from './session-store.js';

declare module 'express-session' {
  interface SessionData {
    userId?: string;
    loginAt?: number;
    /** Read by AdminJS. Overwritten from the database on every request, never trusted. */
    adminUser?: CurrentUser;
    /** A GitHub sign-in in progress. */
    github?: GithubAttempt;
  }
}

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
      maxAge: SESSION_TIMEOUTS.idleMs,
    },
  });
}
