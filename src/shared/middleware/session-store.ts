import { type SessionData, Store } from 'express-session';
import type { Database } from '../../infrastructure/database/connection.js';

type Callback = (error?: unknown) => void;

const DEFAULT_TTL_MS = 3_600_000;

/**
 * express-session store on the application's own Knex pool. Every failure is handed to the
 * callback, so a dropped database connection fails one request instead of the process.
 */
export class KnexSessionStore extends Store {
  constructor(private readonly db: Database) {
    super();
  }

  override get(sid: string, callback: (error: unknown, data?: SessionData | null) => void): void {
    this.db('user_sessions')
      .where({ sid })
      .andWhere('expires_at', '>', this.db.fn.now())
      .first('sess')
      .then((row) => callback(null, row?.sess ?? null), callback);
  }

  override set(sid: string, data: SessionData, callback: Callback = ignore): void {
    this.db('user_sessions')
      .insert({ sid, sess: JSON.stringify(data), expires_at: expiryOf(data) })
      .onConflict('sid')
      .merge()
      .then(() => callback(), callback);
  }

  override destroy(sid: string, callback: Callback = ignore): void {
    this.db('user_sessions')
      .where({ sid })
      .delete()
      .then(() => callback(), callback);
  }

  override touch(sid: string, data: SessionData, callback: () => void = ignore): void {
    this.db('user_sessions')
      .where({ sid })
      .update({ expires_at: expiryOf(data) })
      // express-session offers no error argument here; report through the store's event.
      .then(callback, (error: unknown) => {
        this.emit('error', error);
        callback();
      });
  }

  /** Called on login rather than on a timer, so an idle app lets the database sleep. */
  async removeExpired(): Promise<void> {
    await this.db('user_sessions').where('expires_at', '<', this.db.fn.now()).delete();
  }
}

function ignore(): void {
  // express-session always passes a callback; this only satisfies the optional signature.
}

function expiryOf(data: SessionData): Date {
  return data.cookie.expires
    ? new Date(data.cookie.expires)
    : new Date(Date.now() + DEFAULT_TTL_MS);
}
