import type { Request, RequestHandler } from 'express';
import type { Database } from '../../infrastructure/database/connection.js';
import type { CurrentUser } from '../auth/policy.js';
import { AppError } from '../errors/app-error.js';
import { ABSOLUTE_TIMEOUT_MS } from './session.js';

const isApiCall = (req: Request) => req.path.startsWith('/api/');

const destroy = (req: Request) =>
  new Promise<void>((resolve, reject) => {
    req.session.destroy((error) => (error ? reject(error) : resolve()));
  });

/**
 * Loads the user from the database on every request, so deactivation and role changes take
 * effect immediately rather than when the session expires.
 */
export function requireAuth(db: Database, loginPath: string): RequestHandler {
  return async (req, res, next) => {
    const { userId, loginAt } = req.session;
    let user: CurrentUser | undefined;
    if (userId && loginAt && Date.now() - loginAt < ABSOLUTE_TIMEOUT_MS) {
      const found = await db('users')
        .where({ id: userId, is_active: true })
        .first('id', 'email', 'role', 'sessions_valid_after');
      const revoked = found?.sessions_valid_after?.getTime() >= loginAt;
      if (found && !revoked) {
        user = { id: found.id, email: found.email, role: found.role };
      }
    }

    if (!user) {
      if (userId) await destroy(req);
      if (isApiCall(req)) throw new AppError('UNAUTHENTICATED', 'Please sign in again.');
      res.redirect(loginPath);
      return;
    }

    req.session.adminUser = user;
    res.locals.user = user;
    res.locals.log = req.log.child({ userId: user.id });
    next();
  };
}
