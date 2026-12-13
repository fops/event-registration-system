import {
  JPEG_SIGNATURE,
  PNG_SIGNATURE,
  WEBP_FORMAT_TAG,
  WEBP_RIFF_TAG,
} from '../banner.constants.js';
import type { ImageType } from '../banner.types.js';

function startsWith(bytes: Buffer, signature: number[]): boolean {
  return bytes.subarray(0, signature.length).equals(Buffer.from(signature));
}

function hasTag(bytes: Buffer, tag: { text: string; start: number; end: number }): boolean {
  return bytes.toString('ascii', tag.start, tag.end) === tag.text;
}

/** Decides the type from the file's own bytes; client-supplied names and headers are ignored. */
export function detectImageType(bytes: Buffer): ImageType | null {
  if (startsWith(bytes, PNG_SIGNATURE)) {
    return { contentType: 'image/png', extension: 'png' };
  }

  if (startsWith(bytes, JPEG_SIGNATURE)) {
    return { contentType: 'image/jpeg', extension: 'jpg' };
  }

  if (hasTag(bytes, WEBP_RIFF_TAG) && hasTag(bytes, WEBP_FORMAT_TAG)) {
    return { contentType: 'image/webp', extension: 'webp' };
  }

  return null;
}
