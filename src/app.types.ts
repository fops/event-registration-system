import type { Config } from './config/config.types.js';
import type { AiClient } from './features/ai-assistant/ai.types.js';
import type { GithubClient } from './features/auth/github/github.types.js';
import type { Database } from './infrastructure/database/connection.js';
import type { ObjectStorage } from './infrastructure/storage/storage.types.js';
import type { Logger } from './shared/observability/logger.js';

export type AppDependencies = {
  config: Config;
  db: Database;
  storage: ObjectStorage;
  ai: AiClient | null;
  github: GithubClient | null;
  log: Logger;
};
