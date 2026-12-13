import type { RequestHandler } from 'express';

/** Authenticated pages and data must not linger in browser or proxy caches. */
export const noStore: RequestHandler = (_req, res, next) => {
  res.setHeader('cache-control', 'no-store');
  next();
};
