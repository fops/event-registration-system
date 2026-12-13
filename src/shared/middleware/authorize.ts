import { type Request, type Response, Router } from 'express';
import { type CurrentUser, can } from '../auth/policy.js';
import { AppError } from '../errors/app-error.js';

export const currentUserOf = (res: Response): CurrentUser => res.locals.user;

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
  const check = (req: Request, res: Response, action: string) => {
    assertCan(res, String(req.params.resource), action);
  };

  router.all(
    [
      '/api/resources/:resource/actions/:action{/:query}',
      '/api/resources/:resource/records/:recordId/:action',
      '/api/resources/:resource/bulk/:action',
      '/resources/:resource/actions/:action',
      '/resources/:resource/records/:recordId/:action',
      '/resources/:resource/bulk/:action',
    ],
    (req, res, next) => {
      check(req, res, String(req.params.action));
      next();
    },
  );
  router.all('/api/resources/:resource/search{/:query}', (req, res, next) => {
    check(req, res, 'search');
    next();
  });
  return router;
}
