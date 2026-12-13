import type { ErrorRequestHandler } from 'express';
import { AppError } from '../errors/app-error.js';
import { toAppError } from '../errors/postgres.js';
import type { Logger } from '../observability/logger.js';
import { errorPage } from './error-page.js';

const BODY_PARSER_ERRORS: Record<string, AppError> = {
  'entity.too.large': new AppError('PAYLOAD_TOO_LARGE', 'The request is too large.'),
  'entity.parse.failed': new AppError('VALIDATION_ERROR', 'The request body is malformed.'),
};

/** The one place where errors become HTTP responses; unexpected ones are logged here once. */
export function errorHandler(logger: Logger): ErrorRequestHandler {
  return (error, req, res, next) => {
    if (res.headersSent) return next(error);

    const isCsrfFailure = error?.code === 'EBADCSRFTOKEN';
    const appError = isCsrfFailure
      ? new AppError('FORBIDDEN', 'Your security token is invalid. Reload the page and retry.')
      : (BODY_PARSER_ERRORS[error?.type] ?? toAppError(error));
    if (appError.status >= 500) {
      (res.locals.log ?? req.log ?? logger).error({ err: error }, 'request failed');
    }

    // A person navigating gets a page; the AdminJS frontend and scripts get JSON.
    const isNavigation = req.method === 'GET' && req.accepts(['json', 'html']) === 'html';
    if (isNavigation) {
      res.status(appError.status).send(errorPage(appError.message));
      return;
    }
    res.status(appError.status).json({
      error: { code: appError.code, message: appError.message, requestId: req.id },
    });
  };
}
