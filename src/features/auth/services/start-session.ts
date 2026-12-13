import type { Request } from 'express';
import type { Database } from '../../../infrastructure/database/connection.js';
import { deleteExpiredSessions } from '../auth.queries.js';
import { csrfToken } from '../middleware/csrf.js';

function promisify(run: (done: (error: unknown) => void) => void): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    run((error) => {
      if (error) {
        reject(error);

        return;
      }

      resolve();
    });
  });
}

/** A fresh session ID and CSRF token on every sign-in defeats session fixation. */
export async function startSession(db: Database, req: Request, userId: string): Promise<void> {
  await promisify((done) => req.session.regenerate(done));

  req.session.userId = userId;
  req.session.loginAt = Date.now();
  csrfToken(req, true);

  await promisify((done) => req.session.save(done));
  await deleteExpiredSessions(db);
}

export async function endSession(req: Request): Promise<void> {
  await promisify((done) => req.session.destroy(done));
}
