import type { ErrorRequestHandler, Request } from 'express';
import { CSRF_ERROR_CODE } from '../../features/auth/auth.constants.js';
import { HTTP_STATUS } from '../constants/http.constants.js';
import { AppError } from '../errors/app-error.js';
import { toAppError } from '../errors/postgres.js';
import type { Logger } from '../observability/logger.js';
import { errorPage } from './error-page.js';

const BODY_PARSER_ERRORS: Record<string, AppError> = {
  'entity.too.large': new AppError('PAYLOAD_TOO_LARGE', 'The request is too large.'),
  'entity.parse.failed': new AppError('VALIDATION_ERROR', 'The request body is malformed.'),
};

function normalise(error: { code?: string; type?: string }): AppError {
  if (error?.code === CSRF_ERROR_CODE) {
    const message = 'Your security token is invalid. Reload the page and retry.';

    return new AppError('FORBIDDEN', message);
  }

  return BODY_PARSER_ERRORS[error?.type ?? ''] ?? toAppError(error);
}

/** A person navigating gets a page; the AdminJS frontend and scripts get JSON. */
function isNavigation(req: Request): boolean {
  return req.method === 'GET' && req.accepts(['json', 'html']) === 'html';
}

/** The one place where errors become HTTP responses; unexpected ones are logged here once. */
export function errorHandler(logger: Logger): ErrorRequestHandler {
  return (error, req, res, next) => {
    if (res.headersSent) {
      next(error);

      return;
    }

    const appError = normalise(error);

    if (appError.status >= HTTP_STATUS.INTERNAL_SERVER_ERROR) {
      const log = res.locals.log ?? req.log ?? logger;

      log.error({ err: error }, 'request failed');
    }

    res.status(appError.status);

    if (isNavigation(req)) {
      res.send(errorPage(appError.message));

      return;
    }

    res.json({
      error: { code: appError.code, message: appError.message, requestId: req.id },
    });
  };
}
