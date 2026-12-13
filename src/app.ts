import express, { type Express } from 'express';
import { ADMIN_PATHS } from './admin/admin.constants.js';
import { createAdmin } from './admin/admin.js';
import type { AppDependencies } from './app.types.js';
import { adminRouter } from './routes/admin.router.js';
import { adminAssetRoutes } from './routes/public.routes.js';
import { AppError } from './shared/errors/app-error.js';
import { errorHandler } from './shared/middleware/error-handler.js';
import { requestLogging } from './shared/middleware/request-logging.js';
import { securityHeaders } from './shared/middleware/security-headers.js';
import { healthRoutes } from './shared/observability/health.routes.js';

export async function createApp(dependencies: AppDependencies): Promise<Express> {
  const { config, db, storage, log } = dependencies;

  const admin = await createAdmin({ db, log, storage, databaseUrl: config.database.url });
  const app = express();

  app.disable('x-powered-by');
  app.set('trust proxy', config.trustProxy);

  app.use(requestLogging(log));
  app.use(securityHeaders({ secure: config.session.cookieSecure }));

  app.use('/health', healthRoutes(db));
  app.use(ADMIN_PATHS.root, adminAssetRoutes());
  app.use(ADMIN_PATHS.root, adminRouter(admin, dependencies));

  app.get('/', (_req, res) => {
    res.redirect(ADMIN_PATHS.root);
  });

  app.use(() => {
    throw new AppError('NOT_FOUND', 'Page not found.');
  });
  app.use(errorHandler(log));

  return app;
}
