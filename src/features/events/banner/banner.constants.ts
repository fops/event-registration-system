import { MINUTE_MS, SECOND_MS } from '../../../shared/constants/time.constants.js';

const BYTES_PER_KILOBYTE = 1_024;

export const MAX_BANNER_BYTES = 5 * BYTES_PER_KILOBYTE * BYTES_PER_KILOBYTE;

export const BANNER_KEY_PREFIX = 'banners';

export const BANNER_CACHE_SECONDS = (5 * MINUTE_MS) / SECOND_MS;

export const BANNER_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;

export const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
export const JPEG_SIGNATURE = [0xff, 0xd8, 0xff];

/** WebP is a RIFF container: "RIFF", four size bytes, then "WEBP". */
export const WEBP_RIFF_TAG = { text: 'RIFF', start: 0, end: 4 };
export const WEBP_FORMAT_TAG = { text: 'WEBP', start: 8, end: 12 };
