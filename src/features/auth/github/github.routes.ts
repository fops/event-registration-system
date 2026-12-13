import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { type Request, type Response, Router } from 'express';
import { ipKeyGenerator, rateLimit } from 'express-rate-limit';
import type { Database } from '../../../infrastructure/database/connection.js';
import { HTTP_STATUS } from '../../../shared/constants/http.constants.js';
import { AppError } from '../../../shared/errors/app-error.js';
import { startSession } from '../services/start-session.js';
import {
  GITHUB_ATTEMPT_TTL_MS,
  GITHUB_MESSAGES,
  GITHUB_RANDOM_BYTES,
  GITHUB_RATE_LIMIT,
  GITHUB_ROUTES,
} from './github.constants.js';
import { callbackQuery } from './github.schema.js';
import type { GithubAttempt, GithubClient } from './github.types.js';
import { signInWithGithub } from './sign-in-with-github.js';

type RenderLogin = (req: Request, res: Response, status: number, error: string) => void;

const randomValue = () => randomBytes(GITHUB_RANDOM_BYTES).toString('base64url');

function sameState(expected: string, received: string): boolean {
  const left = Buffer.from(expected);
  const right = Buffer.from(received);

  return left.length === right.length && timingSafeEqual(left, right);
}

function startAttempt(req: Request, client: GithubClient): string {
  const attempt: GithubAttempt = {
    state: randomValue(),
    codeVerifier: randomValue(),
    startedAt: Date.now(),
  };
  req.session.github = attempt;

  const codeChallenge = createHash('sha256').update(attempt.codeVerifier).digest('base64url');

  return client.authorizationUrl({ state: attempt.state, codeChallenge });
}

/** Returns the code and verifier only for a fresh attempt this browser started. */
function finishAttempt(req: Request): { code: string; codeVerifier: string } | null {
  const attempt = req.session.github;
  const query = callbackQuery.safeParse(req.query);

  // Single use: a callback URL cannot be replayed.
  delete req.session.github;

  if (!attempt || !query.success) {
    return null;
  }

  const isFresh = Date.now() - attempt.startedAt < GITHUB_ATTEMPT_TTL_MS;

  if (!isFresh || !sameState(attempt.state, query.data.state)) {
    return null;
  }

  return { code: query.data.code, codeVerifier: attempt.codeVerifier };
}

export function githubRoutes(options: {
  db: Database;
  client: GithubClient;
  basePath: string;
  renderLogin: RenderLogin;
}): Router {
  const { db, client, basePath, renderLogin } = options;
  const router = Router();

  const limiter = rateLimit({
    windowMs: GITHUB_RATE_LIMIT.windowMs,
    limit: GITHUB_RATE_LIMIT.perAddress,
    keyGenerator: (req) => ipKeyGenerator(req.ip ?? ''),
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    handler: (req, res) => {
      renderLogin(req, res, HTTP_STATUS.TOO_MANY_REQUESTS, GITHUB_MESSAGES.rateLimited);
    },
  });

  router.get(GITHUB_ROUTES.start, limiter, (req, res) => {
    res.redirect(startAttempt(req, client));
  });

  router.get(GITHUB_ROUTES.callback, limiter, async (req, res) => {
    const attempt = finishAttempt(req);

    if (!attempt) {
      renderLogin(req, res, HTTP_STATUS.UNAUTHORIZED, GITHUB_MESSAGES.failed);

      return;
    }

    try {
      const identity = await client.fetchIdentity(attempt.code, attempt.codeVerifier);
      const user = await signInWithGithub({ db, log: req.log }, identity);

      if (!user) {
        renderLogin(req, res, HTTP_STATUS.UNAUTHORIZED, GITHUB_MESSAGES.refused);

        return;
      }

      await startSession(db, req, user.id);
      req.log.info({ userId: user.id }, 'signed in with GitHub');
      res.redirect(HTTP_STATUS.SEE_OTHER, basePath);
    } catch (error) {
      if (!(error instanceof AppError)) {
        throw error;
      }

      req.log.warn({ err: error }, 'GitHub sign-in failed');
      renderLogin(req, res, error.status, error.message);
    }
  });

  return router;
}
