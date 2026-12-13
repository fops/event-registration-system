import { createApp } from './app.js';
import { loadConfig } from './config/env.js';
import { createGeminiClient } from './features/ai-assistant/gemini-client.js';
import { createDatabase } from './infrastructure/database/connection.js';
import { createS3Storage } from './infrastructure/storage/s3-storage.js';
import { SECOND_MS } from './shared/constants/time.constants.js';
import { createLogger } from './shared/observability/logger.js';
import { registerProcessHandlers } from './shared/observability/process-handlers.js';

const SHUTDOWN_TIMEOUT_MS = 10 * SECOND_MS;

const config = loadConfig();
const log = createLogger({ level: config.logLevel, pretty: config.env === 'development' });
const db = createDatabase(config.database);
const { apiKey, model, timeoutMs } = config.ai;

let stopServer = (done: () => void) => {
  done();
};
let stopping = false;

function shutdown(reason: string, exitCode: number): void {
  if (stopping) {
    return;
  }
  stopping = true;
  log.info({ reason }, 'shutting down');

  const deadline = setTimeout(() => process.exit(1), SHUTDOWN_TIMEOUT_MS);
  deadline.unref();

  stopServer(() => {
    db.destroy()
      .then(() => {
        log.info('shutdown complete');
        process.exit(exitCode);
      })
      .catch((error: unknown) => {
        log.error({ err: error }, 'shutdown failed');
        process.exit(1);
      });
  });
}

registerProcessHandlers(process, log, shutdown);

const app = await createApp({
  config,
  db,
  storage: createS3Storage(config.storage),
  ai: apiKey ? createGeminiClient({ apiKey, model, timeoutMs }) : null,
  log,
});

const server = app.listen(config.port, (error) => {
  if (error) {
    throw error;
  }
  log.info({ port: config.port, assistant: Boolean(apiKey) }, 'server started');
});

stopServer = (done) => {
  server.close(done);
  server.closeIdleConnections();
};
