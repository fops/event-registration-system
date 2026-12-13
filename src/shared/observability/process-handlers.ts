import type { Logger } from './logger.js';

export type Shutdown = (reason: string, exitCode: number) => void;

/**
 * Anything that reaches these handlers is a bug, and the process state can no longer be trusted:
 * log it with its cause, then stop so the platform starts a clean instance.
 */
export function registerProcessHandlers(
  target: NodeJS.EventEmitter,
  log: Logger,
  shutdown: Shutdown,
): void {
  target.on('unhandledRejection', (reason: unknown) => {
    log.fatal({ err: reason }, 'unhandled promise rejection');
    shutdown('unhandledRejection', 1);
  });
  target.on('uncaughtException', (error: unknown) => {
    log.fatal({ err: error }, 'uncaught exception');
    shutdown('uncaughtException', 1);
  });

  for (const signal of ['SIGTERM', 'SIGINT']) {
    target.once(signal, () => {
      shutdown(signal, 0);
    });
  }
}
