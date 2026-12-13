import AdminJSExpress from '@adminjs/express';
import type AdminJS from 'adminjs';
import { Router } from 'express';
import { ADMIN_PATHS } from '../admin/admin.constants.js';
import type { AppDependencies } from '../app.types.js';
import { assistantRoutes } from '../features/ai-assistant/assistant.routes.js';
import { authRoutes } from '../features/auth/auth.routes.js';
import { csrfCookie, csrfProtection } from '../features/auth/middleware/csrf.js';
import { requireAuth } from '../features/auth/middleware/require-auth.js';
import { sessionMiddleware } from '../features/auth/middleware/session.js';
import { KnexSessionStore } from '../features/auth/middleware/session-store.js';
import { bannerRoutes } from '../features/events/banner/banner.routes.js';
import { parseAdminForm } from '../shared/middleware/admin-body.js';
import { adminApiGuard } from '../shared/middleware/authorize.js';
import { noStore } from '../shared/middleware/no-store.js';

/** Order matters: session, then public sign-in, then everything that needs a user. */
export function adminRouter(admin: AdminJS, dependencies: AppDependencies): Router {
  const { config, db, storage, ai, github, log } = dependencies;
  const { secret, cookieSecure } = config.session;

  const store = new KnexSessionStore(db);
  store.on('error', (error) => {
    log.warn({ err: error }, 'session store error');
  });

  const router = Router();

  router.use(noStore);
  router.use(sessionMiddleware({ store, secret, secure: cookieSecure }));
  router.use(authRoutes({ db, basePath: ADMIN_PATHS.root, github }));

  router.use(requireAuth(db, ADMIN_PATHS.login));
  router.use(csrfProtection);
  router.use(csrfCookie(cookieSecure));

  router.use(ADMIN_PATHS.bannerApi, bannerRoutes({ db, storage }));
  router.use(
    ADMIN_PATHS.assistantApi,
    assistantRoutes({ db, client: ai, dailyBudget: config.ai.dailyBudget }),
  );

  router.use(adminApiGuard());
  router.use(parseAdminForm());
  router.use(AdminJSExpress.buildRouter(admin));

  return router;
}
