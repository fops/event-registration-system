import { randomUUID } from 'node:crypto';
import { pinoHttp } from 'pino-http';
import type { Logger } from '../observability/logger.js';

const SAFE_REQUEST_ID = /^[A-Za-z0-9_-]{8,64}$/;

export function requestLogging(logger: Logger) {
  return pinoHttp({
    logger,
    genReqId: (req, res) => {
      const supplied = req.headers['x-request-id'];
      const id =
        typeof supplied === 'string' && SAFE_REQUEST_ID.test(supplied) ? supplied : randomUUID();
      res.setHeader('x-request-id', id);
      return id;
    },
    // Path only: query strings carry search terms such as attendee emails.
    serializers: {
      req: (req) => ({ id: req.id, method: req.method, path: String(req.url).split('?')[0] }),
      res: (res) => ({ status: res.statusCode }),
    },
    customProps: (_req, res) => ({
      userId: (res as { locals?: { user?: { id: string } } }).locals?.user?.id,
    }),
    customLogLevel: (_req, res, error) => {
      if (error || res.statusCode >= 500) return 'error';
      if (res.statusCode >= 400) return 'warn';
      return 'info';
    },
    autoLogging: { ignore: (req) => Boolean(req.url?.startsWith('/health/')) },
  });
}
