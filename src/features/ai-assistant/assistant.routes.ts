import express, { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import type { Database } from '../../infrastructure/database/connection.js';
import { AppError } from '../../shared/errors/app-error.js';
import { currentUserOf } from '../../shared/middleware/authorize.js';
import type { AiClient } from './ai-client.js';
import { askAssistant } from './ask-assistant.js';

export function assistantRoutes(options: {
  db: Database;
  client: AiClient | null;
  dailyBudget: number;
}): Router {
  const router = Router();

  const perUser = rateLimit({
    windowMs: 60_000,
    limit: 5,
    keyGenerator: (_req, res) => currentUserOf(res).id,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    handler: () => {
      throw new AppError('RATE_LIMITED', 'Please wait a minute before asking again.');
    },
  });

  router.get('/', (_req, res) => {
    res.json({ enabled: options.client !== null });
  });

  router.post('/', express.json({ limit: '4kb' }), perUser, async (req, res) => {
    const context = { db: options.db, log: res.locals.log };
    const answer = await askAssistant(context, options, currentUserOf(res).role, req.body);
    res.json({ answer });
  });

  return router;
}
