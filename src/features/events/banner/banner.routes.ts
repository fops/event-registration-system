import { pipeline } from 'node:stream/promises';
import express, { type Response, Router } from 'express';
import type { Database } from '../../../infrastructure/database/connection.js';
import type { ObjectStorage } from '../../../infrastructure/storage/storage.types.js';
import { ACTION, RESOURCE } from '../../../shared/auth/policy.constants.js';
import { HTTP_STATUS } from '../../../shared/constants/http.constants.js';
import { assertCan } from '../../../shared/middleware/authorize.js';
import type { Context } from '../../../shared/types/context.types.js';
import { BANNER_CACHE_SECONDS, MAX_BANNER_BYTES } from './banner.constants.js';
import { getBanner } from './services/get-banner.js';
import { removeBanner } from './services/remove-banner.js';
import { uploadBanner } from './services/upload-banner.js';

function isClientAbort(error: unknown): boolean {
  return error instanceof Error && 'code' in error && error.code === 'ERR_STREAM_PREMATURE_CLOSE';
}

export function bannerRoutes({ db, storage }: { db: Database; storage: ObjectStorage }): Router {
  const router = Router();
  const contextFor = (res: Response): Context => ({ db, log: res.locals.log });

  router.get('/:eventId', async (req, res) => {
    assertCan(res, RESOURCE.events, ACTION.show);

    const object = await getBanner(contextFor(res), storage, req.params.eventId);

    res.set({
      'content-type': object.contentType,
      'cache-control': `private, max-age=${BANNER_CACHE_SECONDS}`,
    });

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
      assertCan(res, RESOURCE.events, ACTION.edit);
      next();
    },
    express.raw({ type: () => true, limit: MAX_BANNER_BYTES }),
    async (req, res) => {
      const file = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
      const eventId = String(req.params.eventId);
      const key = await uploadBanner(contextFor(res), storage, eventId, file);

      res.status(HTTP_STATUS.CREATED).json({ banner_key: key });
    },
  );

  router.delete('/:eventId', async (req, res) => {
    assertCan(res, RESOURCE.events, ACTION.edit);

    await removeBanner(contextFor(res), storage, req.params.eventId);

    res.status(HTTP_STATUS.NO_CONTENT).end();
  });

  return router;
}
