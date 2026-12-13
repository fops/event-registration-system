import { type Request, type Response, Router } from 'express';
import { ACTION } from '../auth/policy.constants.js';
import { can } from '../auth/policy.js';
import type { CurrentUser } from '../auth/policy.types.js';
import { AppError } from '../errors/app-error.js';

/** Every URL shape through which AdminJS can run an action on a resource. */
const ACTION_ROUTES = [
  '/api/resources/:resource/actions/:action{/:query}',
  '/api/resources/:resource/records/:recordId/:action',
  '/api/resources/:resource/bulk/:action',
  '/resources/:resource/actions/:action',
  '/resources/:resource/records/:recordId/:action',
  '/resources/:resource/bulk/:action',
];

const SEARCH_ROUTE = '/api/resources/:resource/search{/:query}';

export function currentUserOf(res: Response): CurrentUser {
  return res.locals.user;
}

export function assertCan(res: Response, resource: string, action: string): void {
  if (!can(currentUserOf(res).role, resource, action)) {
    res.locals.log.warn({ resource, action }, 'forbidden request');

    throw new AppError('FORBIDDEN', 'You do not have permission to do that.');
  }
}

/**
 * Rejects direct calls to the AdminJS API with a real 403, using the same policy that hides the
 * buttons. AdminJS checks it again inside each action.
 */
export function adminApiGuard(): Router {
  const router = Router();

  router.all(ACTION_ROUTES, (req: Request, res, next) => {
    assertCan(res, String(req.params.resource), String(req.params.action));
    next();
  });

  router.all(SEARCH_ROUTE, (req: Request, res, next) => {
    assertCan(res, String(req.params.resource), ACTION.search);
    next();
  });

  return router;
}
