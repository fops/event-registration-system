import { randomUUID } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { pinoHttp } from 'pino-http';
import { HTTP_STATUS } from '../constants/http.constants.js';
import type { Logger } from '../observability/logger.js';
import { REQUEST_ID_HEADER, REQUEST_ID_PATTERN } from './middleware.constants.js';

function requestId(req: IncomingMessage, res: ServerResponse): string {
  const supplied = req.headers[REQUEST_ID_HEADER];
  const isSafe = typeof supplied === 'string' && REQUEST_ID_PATTERN.test(supplied);
  const id = isSafe ? supplied : randomUUID();

  res.setHeader(REQUEST_ID_HEADER, id);

  return id;
}

function levelFor(status: number, error?: Error): 'error' | 'warn' | 'info' {
  if (error || status >= HTTP_STATUS.INTERNAL_SERVER_ERROR) {
    return 'error';
  }

  if (status >= HTTP_STATUS.BAD_REQUEST) {
    return 'warn';
  }

  return 'info';
}

export function requestLogging(logger: Logger) {
  return pinoHttp({
    logger,
    genReqId: requestId,
    // Path only: query strings carry search terms such as attendee emails.
    serializers: {
      req: (req) => ({ id: req.id, method: req.method, path: String(req.url).split('?')[0] }),
      res: (res) => ({ status: res.statusCode }),
    },
    customProps: (_req, res) => ({
      userId: (res as { locals?: { user?: { id: string } } }).locals?.user?.id,
    }),
    customLogLevel: (_req, res, error) => levelFor(res.statusCode, error),
    autoLogging: {
      ignore: (req) => Boolean(req.url?.startsWith('/health/')),
    },
  });
}
