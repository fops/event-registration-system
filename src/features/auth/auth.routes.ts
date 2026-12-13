import express, { type Request, type Response, Router } from 'express';
import { ipKeyGenerator, rateLimit } from 'express-rate-limit';
import type { Database } from '../../infrastructure/database/connection.js';
import { AppError } from '../../shared/errors/app-error.js';
import { CSRF_COOKIE, csrfProtection, csrfToken } from '../../shared/middleware/csrf.js';
import { SESSION_COOKIE } from '../../shared/middleware/session.js';
import type { KnexSessionStore } from '../../shared/middleware/session-store.js';
import { loginPage } from './login-page.js';
import { verifyCredentials } from './verify-credentials.js';

const WINDOW_MS = 15 * 60_000;

const promisify = (run: (done: (error: unknown) => void) => void) =>
  new Promise<void>((resolve, reject) => {
    run((error) => (error ? reject(error) : resolve()));
  });

export function authRoutes(options: {
  db: Database;
  store: KnexSessionStore;
  basePath: string;
}): Router {
  const { db, store, basePath } = options;
  const loginPath = `${basePath}/login`;
  const router = Router();

  const render = (req: Request, res: Response, status: number, error?: string) => {
    res.status(status).send(loginPage({ action: loginPath, csrfToken: csrfToken(req), error }));
  };

  // In memory: enough for the single instance this app runs as.
  const limiter = (limit: number, key: (req: Request) => string) =>
    rateLimit({
      windowMs: WINDOW_MS,
      limit,
      keyGenerator: key,
      skipSuccessfulRequests: true,
      standardHeaders: 'draft-8',
      legacyHeaders: false,
      handler: (req, res) => {
        req.log.warn('login rate limit reached');
        render(req, res, 429, 'Too many attempts. Try again in a few minutes.');
      },
    });
  const address = (req: Request) => ipKeyGenerator(req.ip ?? '');
  const account = (req: Request) => String(req.body?.email).trim().toLowerCase();

  router.get('/login', (req, res) => {
    render(req, res, 200);
  });

  router.post(
    '/login',
    express.urlencoded({ extended: false, limit: '4kb' }),
    limiter(30, address),
    limiter(10, (req) => `${address(req)}:${account(req)}`),
    // Guesses spread over many addresses still count against the account.
    limiter(50, account),
    csrfProtection,
    async (req, res) => {
      const user = await verifyCredentials({ db, log: req.log }, req.body);
      if (!user) return render(req, res, 401, 'Invalid email or password.');

      // A fresh session ID defeats session fixation.
      await promisify((done) => req.session.regenerate(done));
      req.session.userId = user.id;
      req.session.loginAt = Date.now();
      csrfToken(req, true);
      await promisify((done) => req.session.save(done));
      await store.removeExpired();
      req.log.info({ userId: user.id }, 'signed in');
      res.redirect(303, basePath);
    },
  );

  // AdminJS renders logout as a plain link, so this GET is protected by fetch metadata instead.
  router.get('/logout', async (req, res) => {
    const site = req.headers['sec-fetch-site'];
    if (site && site !== 'same-origin' && site !== 'none') {
      throw new AppError('FORBIDDEN', 'Cross-site sign-out was blocked.');
    }
    await promisify((done) => req.session.destroy(done));
    res.clearCookie(SESSION_COOKIE);
    res.clearCookie(CSRF_COOKIE);
    res.redirect(loginPath);
  });

  return router;
}
