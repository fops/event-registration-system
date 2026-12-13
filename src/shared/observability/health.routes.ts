import { Router } from 'express';
import type { Database } from '../../infrastructure/database/connection.js';

const READINESS_TIMEOUT_MS = 5_000;

export function healthRoutes(db: Database): Router {
  const router = Router();

  // Used by the host's health check: it must not wake a sleeping database.
  router.get('/live', (_req, res) => {
    res.json({ status: 'ok' });
  });

  router.get('/ready', async (req, res) => {
    try {
      await db.raw('SELECT 1').timeout(READINESS_TIMEOUT_MS, { cancel: true });
      res.json({ status: 'ready' });
    } catch (error) {
      req.log.error({ err: error }, 'readiness check failed');
      res.status(503).json({ status: 'unavailable' });
    }
  });

  return router;
}
