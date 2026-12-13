import express, { type ErrorRequestHandler, type Request, type Response, Router } from 'express';
import { ipKeyGenerator, rateLimit } from 'express-rate-limit';
import type { Database } from '../../infrastructure/database/connection.js';
import { HTTP_STATUS } from '../../shared/constants/http.constants.js';
import { AppError } from '../../shared/errors/app-error.js';
import {
  AUTH_ROUTES,
  CSRF_COOKIE,
  LOGIN_BODY_LIMIT,
  LOGIN_MESSAGES,
  LOGIN_RATE_LIMIT,
  SESSION_COOKIE,
} from './auth.constants.js';
import { GITHUB_ROUTES } from './github/github.constants.js';
import { githubRoutes } from './github/github.routes.js';
import type { GithubClient } from './github/github.types.js';
import { csrfProtection, csrfToken, isCsrfError } from './middleware/csrf.js';
import { endSession, startSession } from './services/start-session.js';
import { verifyCredentials } from './services/verify-credentials.js';
import { loginPage } from './views/login-page.js';

function addressKey(req: Request): string {
  return ipKeyGenerator(req.ip ?? '');
}

function accountKey(req: Request): string {
  return String(req.body?.email).trim().toLowerCase();
}

function assertSameSite(req: Request): void {
  const site = req.headers['sec-fetch-site'];
  const isForeign = site && site !== 'same-origin' && site !== 'none';

  if (isForeign) {
    throw new AppError('FORBIDDEN', 'Cross-site sign-out was blocked.');
  }
}

export function authRoutes(options: {
  db: Database;
  basePath: string;
  github: GithubClient | null;
}): Router {
  const { db, basePath, github } = options;
  const githubPath = github ? `${basePath}${GITHUB_ROUTES.start}` : undefined;
  const loginPath = `${basePath}${AUTH_ROUTES.login}`;
  const router = Router();

  const render = (req: Request, res: Response, status: number, error?: string) => {
    const page = loginPage({ action: loginPath, csrfToken: csrfToken(req), error, githubPath });

    res.status(status).send(page);
  };

  // In memory: enough for the single instance this app runs as.
  const limiter = (limit: number, key: (req: Request) => string) =>
    rateLimit({
      windowMs: LOGIN_RATE_LIMIT.windowMs,
      limit,
      keyGenerator: key,
      skipSuccessfulRequests: true,
      standardHeaders: 'draft-8',
      legacyHeaders: false,
      handler: (req, res) => {
        req.log.warn('login rate limit reached');
        render(req, res, HTTP_STATUS.TOO_MANY_REQUESTS, LOGIN_MESSAGES.rateLimited);
      },
    });

  // A login page left open outlives its token: show the form again rather than an API error.
  const renderIfStale: ErrorRequestHandler = (error, req, res, next) => {
    if (!isCsrfError(error)) {
      next(error);

      return;
    }

    render(req, res, HTTP_STATUS.FORBIDDEN, LOGIN_MESSAGES.expired);
  };

  if (github) {
    router.use(githubRoutes({ db, client: github, basePath, renderLogin: render }));
  }

  router.get(AUTH_ROUTES.login, (req, res) => {
    render(req, res, HTTP_STATUS.OK);
  });

  router.post(
    AUTH_ROUTES.login,
    express.urlencoded({ extended: false, limit: LOGIN_BODY_LIMIT }),
    limiter(LOGIN_RATE_LIMIT.perAddress, addressKey),
    limiter(
      LOGIN_RATE_LIMIT.perAddressAndAccount,
      (req) => `${addressKey(req)}:${accountKey(req)}`,
    ),
    limiter(LOGIN_RATE_LIMIT.perAccount, accountKey),
    csrfProtection,
    renderIfStale,
    async (req: Request, res: Response) => {
      const user = await verifyCredentials({ db, log: req.log }, req.body);

      if (!user) {
        render(req, res, HTTP_STATUS.UNAUTHORIZED, LOGIN_MESSAGES.invalid);

        return;
      }

      await startSession(db, req, user.id);

      req.log.info({ userId: user.id }, 'signed in');
      res.redirect(HTTP_STATUS.SEE_OTHER, basePath);
    },
  );

  // AdminJS renders logout as a plain link, so this GET is protected by fetch metadata instead.
  router.get(AUTH_ROUTES.logout, async (req, res) => {
    assertSameSite(req);

    await endSession(req);

    res.clearCookie(SESSION_COOKIE);
    res.clearCookie(CSRF_COOKIE);
    res.redirect(loginPath);
  });

  return router;
}
