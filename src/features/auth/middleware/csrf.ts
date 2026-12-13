import { csrfSync } from 'csrf-sync';
import type { RequestHandler } from 'express';
import { CSRF_COOKIE, CSRF_ERROR_CODE, CSRF_HEADER } from '../auth.constants.js';

/**
 * Synchronizer token kept in the session. AdminJS uses axios, which copies the XSRF-TOKEN cookie
 * into the X-XSRF-TOKEN header on same-origin requests; the login form posts a hidden field.
 */
const { csrfSynchronisedProtection, generateToken } = csrfSync({
  getTokenFromRequest: (req) => {
    const header = req.headers[CSRF_HEADER];

    return typeof header === 'string' ? header : req.body?._csrf;
  },
});

export const csrfProtection = csrfSynchronisedProtection;
export const csrfToken = generateToken;

export function isCsrfError(error: unknown): boolean {
  return error instanceof Error && 'code' in error && error.code === CSRF_ERROR_CODE;
}

export function csrfCookie(secure: boolean): RequestHandler {
  return (req, res, next) => {
    if (req.method === 'GET') {
      res.cookie(CSRF_COOKIE, generateToken(req), { sameSite: 'lax', secure, path: '/' });
    }

    next();
  };
}
