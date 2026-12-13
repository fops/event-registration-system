import { type Logger, pino } from 'pino';

export type { Logger };

const REDACTED_PATHS = [
  'password',
  '*.password',
  '*.password_hash',
  '*.apiKey',
  '*.secretAccessKey',
  'req.headers.authorization',
  'req.headers.cookie',
  'res.headers["set-cookie"]',
];

export function createLogger(options: { level: string; pretty: boolean }): Logger {
  return pino({
    level: options.level,
    redact: { paths: REDACTED_PATHS, censor: '[redacted]' },
    ...(options.pretty ? { transport: { target: 'pino-pretty' } } : {}),
  });
}
