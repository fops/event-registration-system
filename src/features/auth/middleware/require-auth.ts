import type { Request, RequestHandler } from 'express';
import type { Database } from '../../../infrastructure/database/connection.js';
import type { CurrentUser } from '../../../shared/auth/policy.types.js';
import { AppError } from '../../../shared/errors/app-error.js';
import { findActiveUserById } from '../../users/user.queries.js';
import { SESSION_TIMEOUTS } from '../auth.constants.js';
import { endSession } from '../services/start-session.js';

function isApiCall(req: Request): boolean {
  return req.path.startsWith('/api/');
}

/**
 * Loads the user from the database on every request, so deactivation and role changes take
 * effect immediately rather than when the session expires.
 */
async function loadSessionUser(db: Database, req: Request): Promise<CurrentUser | null> {
  const { userId, loginAt } = req.session;
  const isExpired = !loginAt || Date.now() - loginAt >= SESSION_TIMEOUTS.absoluteMs;

  if (!userId || isExpired) {
    return null;
  }

  const user = await findActiveUserById(db, userId);
  const cutOff = user?.sessions_valid_after?.getTime() ?? 0;

  if (!user || cutOff >= loginAt) {
    return null;
  }

  return { id: user.id, email: user.email, role: user.role };
}

export function requireAuth(db: Database, loginPath: string): RequestHandler {
  return async (req, res, next) => {
    const user = await loadSessionUser(db, req);

    if (!user) {
      if (req.session.userId) {
        await endSession(req);
      }

      if (isApiCall(req)) {
        throw new AppError('UNAUTHENTICATED', 'Please sign in again.');
      }

      res.redirect(loginPath);

      return;
    }

    req.session.adminUser = user;
    res.locals.user = user;
    res.locals.log = req.log.child({ userId: user.id });
    next();
  };
}
