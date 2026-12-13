import type { STATUS_BY_CODE } from './error.constants.js';

export type ErrorCode = keyof typeof STATUS_BY_CODE;

export type AppErrorOptions = {
  cause?: unknown;
  fields?: Record<string, string>;
};
