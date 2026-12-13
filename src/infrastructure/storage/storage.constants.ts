import { SECOND_MS } from '../../shared/constants/time.constants.js';

export const S3_REQUEST_POLICY = {
  connectionTimeoutMs: 5 * SECOND_MS,
  requestTimeoutMs: 15 * SECOND_MS,
  maxAttempts: 2,
} as const;

export const FALLBACK_CONTENT_TYPE = 'application/octet-stream';
