import { unlink } from 'node:fs/promises';
import type { RequestHandler } from 'express';
import formidable from 'express-formidable';
import { AppError } from '../errors/app-error.js';

const MAX_FORM_BYTES = 100 * 1024;

const tooLarge = (cause?: unknown) =>
  new AppError('PAYLOAD_TOO_LARGE', 'The request is too large.', { cause });

const limitSize: RequestHandler = (req, _res, next) => {
  if (req.method === 'GET' || req.method === 'HEAD') return next();
  const length = Number(req.headers['content-length'] ?? 0);
  if (req.headers['transfer-encoding'] || length > MAX_FORM_BYTES) throw tooLarge();
  next();
};

const rejectFiles: RequestHandler = async (req, _res, next) => {
  const files = Object.values((req as { files?: Record<string, { path: string }> }).files ?? {});
  if (files.length === 0) return next();
  await Promise.all(files.map((file) => unlink(file.path)));
  throw new AppError('VALIDATION_ERROR', 'File fields are not accepted here.');
};

/**
 * AdminJS parses forms with express-formidable, which streams file parts to disk. Admin forms
 * never carry files (banners have their own in-memory route), so we run the parser first with
 * tight limits and refuse any file; AdminJS then skips parsing an already parsed request.
 */
export function parseAdminForm(): RequestHandler[] {
  const parser = formidable({ maxFileSize: 1, maxFieldsSize: MAX_FORM_BYTES });
  const parse: RequestHandler = (req, res, next) => {
    let settled = false;
    // express-formidable reports a parse error twice (event and callback); continue only once.
    parser(req, res, (error?: unknown) => {
      if (settled) return;
      settled = true;
      next(error ? tooLarge(error) : undefined);
    });
  };
  return [limitSize, parse, rejectFiles];
}
