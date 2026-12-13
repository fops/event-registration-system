import { pipeline } from 'node:stream/promises';
import express, { Router } from 'express';
import type { Database } from '../../../infrastructure/database/connection.js';
import type { ObjectStorage } from '../../../infrastructure/storage/storage.js';
import { AppError } from '../../../shared/errors/app-error.js';
import { assertCan } from '../../../shared/middleware/authorize.js';
import { parse, uuid } from '../../../shared/validation/parse.js';
import { MAX_BANNER_BYTES } from './image-type.js';
import { removeBanner } from './remove-banner.js';
import { uploadBanner } from './upload-banner.js';

const isClientAbort = (error: unknown) =>
  error instanceof Error && 'code' in error && error.code === 'ERR_STREAM_PREMATURE_CLOSE';

export function bannerRoutes({ db, storage }: { db: Database; storage: ObjectStorage }): Router {
  const router = Router();

  router.get('/:eventId', async (req, res) => {
    assertCan(res, 'events', 'show');
    const id = parse(uuid, req.params.eventId);
    const event = await db('events').where({ id }).first('banner_key');
    const object = event?.banner_key ? await storage.get(event.banner_key) : null;
    if (!object) throw new AppError('NOT_FOUND', 'This event has no banner.');

    res.set({ 'content-type': object.contentType, 'cache-control': 'private, max-age=300' });
    try {
      await pipeline(object.body, res);
    } catch (error) {
      if (!isClientAbort(error)) {
        throw error;
      }
      req.log.debug('banner download aborted by the client');
    }
  });

  // The raw image is the request body: it stays in memory and never touches the disk.
  router.put(
    '/:eventId',
    (_req, res, next) => {
      assertCan(res, 'events', 'edit');
      next();
    },
    express.raw({ type: () => true, limit: MAX_BANNER_BYTES }),
    async (req, res) => {
      const file = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
      const context = { db, log: res.locals.log };
      const key = await uploadBanner(context, storage, String(req.params.eventId), file);
      res.status(201).json({ banner_key: key });
    },
  );

  router.delete('/:eventId', async (req, res) => {
    assertCan(res, 'events', 'edit');
    await removeBanner({ db, log: res.locals.log }, storage, String(req.params.eventId));
    res.status(204).end();
  });

  return router;
}
