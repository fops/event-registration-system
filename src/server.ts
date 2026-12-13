import { ADMIN_PATHS } from './admin/admin.constants.js';
import { createApp } from './app.js';
import { loadConfig } from './config/env.js';
import { createGeminiClient } from './features/ai-assistant/services/gemini-client.js';
import { GITHUB_ROUTES } from './features/auth/github/github.constants.js';
import { createGithubClient } from './features/auth/github/github-client.js';
import { createDatabase } from './infrastructure/database/connection.js';
import { createS3Storage } from './infrastructure/storage/s3-storage.js';
import { createLogger } from './shared/observability/logger.js';
import { SHUTDOWN_TIMEOUT_MS } from './shared/observability/observability.constants.js';
import { registerProcessHandlers } from './shared/observability/process-handlers.js';

const config = loadConfig();
const log = createLogger({ level: config.logLevel, pretty: config.env === 'development' });
const db = createDatabase(config.database);
const { apiKey, model, timeoutMs, baseUrl } = config.ai;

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

const github = config.github
  ? createGithubClient({
      ...config.github,
      redirectUri: new URL(
        `${ADMIN_PATHS.root}${GITHUB_ROUTES.callback}`,
        config.github.appUrl,
      ).toString(),
    })
  : null;

const app = await createApp({
  config,
  db,
  storage: createS3Storage(config.storage),
  ai: apiKey ? createGeminiClient({ apiKey, model, timeoutMs, baseUrl }) : null,
  github,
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
