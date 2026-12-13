import { type SessionData, Store } from 'express-session';
import type { Database } from '../../../infrastructure/database/connection.js';
import { SESSION_TIMEOUTS } from '../auth.constants.js';
import { deleteSession, extendSession, findSessionData, saveSession } from '../auth.queries.js';

type Callback = (error?: unknown) => void;

function ignore(): void {
  // express-session always passes a callback; this only satisfies the optional signature.
}

function expiryOf(data: SessionData): Date {
  if (data.cookie.expires) {
    return new Date(data.cookie.expires);
  }

  return new Date(Date.now() + SESSION_TIMEOUTS.fallbackMs);
}

/**
 * express-session store on the application's own Knex pool. Every failure is handed to the
 * callback, so a dropped database connection fails one request instead of the process.
 */
export class KnexSessionStore extends Store {
  constructor(private readonly db: Database) {
    super();
  }

  override get(sid: string, callback: (error: unknown, data?: SessionData | null) => void): void {
    findSessionData(this.db, sid).then(
      (data) => callback(null, (data as SessionData | undefined) ?? null),
      callback,
    );
  }

  override set(sid: string, data: SessionData, callback: Callback = ignore): void {
    saveSession(this.db, sid, data, expiryOf(data)).then(() => callback(), callback);
  }

  override destroy(sid: string, callback: Callback = ignore): void {
    deleteSession(this.db, sid).then(() => callback(), callback);
  }

  override touch(sid: string, data: SessionData, callback: () => void = ignore): void {
    // express-session offers no error argument here; report through the store's event.
    extendSession(this.db, sid, expiryOf(data)).then(callback, (error: unknown) => {
      this.emit('error', error);
      callback();
    });
  }
}
