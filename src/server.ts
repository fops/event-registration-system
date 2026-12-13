import { createApp } from './app.js';
import { loadConfig } from './config/env.js';
import { createGeminiClient } from './features/ai-assistant/gemini-client.js';
import { createDatabase } from './infrastructure/database/connection.js';
import { createS3Storage } from './infrastructure/storage/s3-storage.js';
import { createLogger } from './shared/observability/logger.js';

const SHUTDOWN_TIMEOUT_MS = 10_000;

const config = loadConfig();
const log = createLogger({ level: config.logLevel, pretty: config.env === 'development' });
const db = createDatabase(config.database);
const { apiKey, model, timeoutMs } = config.ai;

const app = await createApp({
  config,
  db,
  storage: createS3Storage(config.storage),
  ai: apiKey ? createGeminiClient({ apiKey, model, timeoutMs }) : null,
  log,
});

const server = app.listen(config.port, (error) => {
  if (error) throw error;
  log.info({ port: config.port, assistant: Boolean(apiKey) }, 'server started');
});

function shutdown(signal: string): void {
  log.info({ signal }, 'shutting down');
  const deadline = setTimeout(() => process.exit(1), SHUTDOWN_TIMEOUT_MS);
  deadline.unref();
  server.close(async () => {
    await db.destroy();
    log.info('shutdown complete');
    process.exit(0);
  });
  server.closeIdleConnections();
}

process.once('SIGTERM', () => shutdown('SIGTERM'));
process.once('SIGINT', () => shutdown('SIGINT'));
