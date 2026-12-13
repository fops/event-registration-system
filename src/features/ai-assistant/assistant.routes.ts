import express, { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import type { Database } from '../../infrastructure/database/connection.js';
import { AppError } from '../../shared/errors/app-error.js';
import { currentUserOf } from '../../shared/middleware/authorize.js';
import { AI_LIMITS, AI_MESSAGES } from './ai.constants.js';
import type { AiSettings } from './ai.types.js';
import { askAssistant } from './services/ask-assistant.js';

export function assistantRoutes(options: { db: Database } & AiSettings): Router {
  const router = Router();

  const perUser = rateLimit({
    windowMs: AI_LIMITS.userWindowMs,
    limit: AI_LIMITS.requestsPerUser,
    keyGenerator: (_req, res) => currentUserOf(res).id,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    handler: () => {
      throw new AppError('RATE_LIMITED', AI_MESSAGES.userLimit);
    },
  });

  router.post('/', express.json({ limit: AI_LIMITS.bodySize }), perUser, async (req, res) => {
    const context = { db: options.db, log: res.locals.log };
    const answer = await askAssistant(context, options, currentUserOf(res).role, req.body);

    res.json({ answer });
  });

  return router;
}
