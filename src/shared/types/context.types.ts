import type { Database } from '../../infrastructure/database/connection.js';
import type { Logger } from '../observability/logger.js';

/** What every service receives: the database and a logger carrying the request context. */
export type Context = {
  db: Database;
  log: Logger;
};
