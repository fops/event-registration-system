import path from 'node:path';
import AdminJSExpress from '@adminjs/express';
import { Router as AdminRouter } from 'adminjs';
import express, { type Express, Router } from 'express';
import { ADMIN_PATH, createAdmin } from './admin/admin.js';
import type { Config } from './config/env.js';
import type { AiClient } from './features/ai-assistant/ai-client.js';
import { assistantRoutes } from './features/ai-assistant/assistant.routes.js';
import { authRoutes } from './features/auth/auth.routes.js';
import { bannerRoutes } from './features/events/banner/banner.routes.js';
import type { Database } from './infrastructure/database/connection.js';
import type { ObjectStorage } from './infrastructure/storage/storage.js';
import { AppError } from './shared/errors/app-error.js';
import { parseAdminForm } from './shared/middleware/admin-body.js';
import { adminApiGuard } from './shared/middleware/authorize.js';
import { csrfCookie, csrfProtection } from './shared/middleware/csrf.js';
import { errorHandler } from './shared/middleware/error-handler.js';
import { noStore } from './shared/middleware/no-store.js';
import { requestLogging } from './shared/middleware/request-logging.js';
import { requireAuth } from './shared/middleware/require-auth.js';
import { securityHeaders } from './shared/middleware/security-headers.js';
import { sessionMiddleware } from './shared/middleware/session.js';
import { KnexSessionStore } from './shared/middleware/session-store.js';
import { healthRoutes } from './shared/observability/health.routes.js';
import type { Logger } from './shared/observability/logger.js';

export type AppDependencies = {
  config: Config;
  db: Database;
  storage: ObjectStorage;
  ai: AiClient | null;
  log: Logger;
};

export async function createApp({
  config,
  db,
  storage,
  ai,
  log,
}: AppDependencies): Promise<Express> {
  const { secret, cookieSecure } = config.session;
  const admin = await createAdmin({ db, log, storage, databaseUrl: config.database.url });
  const store = new KnexSessionStore(db);
  store.on('error', (error) => log.warn({ err: error }, 'session store error'));

  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', config.trustProxy);
  app.use(requestLogging(log));
  app.use(securityHeaders({ secure: cookieSecure }));
  app.use('/health', healthRoutes(db));

  // Public: AdminJS's scripts and styles. Served here because express refuses, by default, to
  // send files from dot-directories, which is where pnpm and the AdminJS bundle live.
  const assets = Router();
  for (const asset of AdminRouter.assets) {
    assets.get(asset.path, (_req, res, next) => {
      res.sendFile(path.resolve(asset.src), { dotfiles: 'allow' }, (error) => {
        if (error) next(error);
      });
    });
  }
  app.use(ADMIN_PATH, assets);

  const adminRouter = Router();
  adminRouter.use(noStore);
  adminRouter.use(sessionMiddleware({ store, secret, secure: cookieSecure }));
  adminRouter.use(authRoutes({ db, store, basePath: ADMIN_PATH }));
  adminRouter.use(requireAuth(db, `${ADMIN_PATH}/login`));
  adminRouter.use(csrfProtection);
  adminRouter.use(csrfCookie(cookieSecure));
  adminRouter.use('/api/banners', bannerRoutes({ db, storage }));
  adminRouter.use(
    '/api/assistant',
    assistantRoutes({ db, client: ai, dailyBudget: config.ai.dailyBudget }),
  );
  adminRouter.use(adminApiGuard());
  adminRouter.use(parseAdminForm());
  adminRouter.use(AdminJSExpress.buildRouter(admin));
  app.use(ADMIN_PATH, adminRouter);

  app.get('/', (_req, res) => {
    res.redirect(ADMIN_PATH);
  });
  app.use(() => {
    throw new AppError('NOT_FOUND', 'Page not found.');
  });
  app.use(errorHandler(log));
  return app;
}
