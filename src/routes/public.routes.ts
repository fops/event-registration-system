import path from 'node:path';
import { Router as AdminRouter } from 'adminjs';
import { Router } from 'express';

/**
 * AdminJS's scripts and styles. Served here because express refuses, by default, to send files
 * from dot-directories, which is where pnpm and the AdminJS bundle live.
 */
export function adminAssetRoutes(): Router {
  const router = Router();

  for (const asset of AdminRouter.assets) {
    router.get(asset.path, (_req, res, next) => {
      res.sendFile(path.resolve(asset.src), { dotfiles: 'allow' }, (error) => {
        if (error) {
          next(error);
        }
      });
    });
  }

  return router;
}
