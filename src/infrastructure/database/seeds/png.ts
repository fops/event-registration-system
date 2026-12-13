import { crc32, deflateSync } from 'node:zlib';
import { PNG_SIGNATURE } from '../../../features/events/banner/banner.constants.js';
import { BANNER_SIZE } from './seed.constants.js';

type Colour = [number, number, number];

/* Fixed by the PNG format. */
const UINT32_BYTES = 4;
const HEADER_BYTES = 13;
const BIT_DEPTH = 8;
const RGB_COLOUR_TYPE = 2;
const CHANNELS = 3;
/** Every scanline starts with one byte naming its filter (0 = none). */
const FILTER_BYTES = 1;

function chunk(type: string, data: Buffer): Buffer {
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const framed = Buffer.alloc(UINT32_BYTES + body.length + UINT32_BYTES);

  framed.writeUInt32BE(data.length, 0);
  body.copy(framed, UINT32_BYTES);
  framed.writeUInt32BE(crc32(body), UINT32_BYTES + body.length);

  return framed;
}

function header(width: number, height: number): Buffer {
  const data = Buffer.alloc(HEADER_BYTES);

  data.writeUInt32BE(width, 0);
  data.writeUInt32BE(height, UINT32_BYTES);
  data.set([BIT_DEPTH, RGB_COLOUR_TYPE], UINT32_BYTES + UINT32_BYTES);

  return data;
}

/** A diagonal gradient, so demo banners need no committed or third-party image files. */
export function gradientPng(from: Colour, to: Colour): Buffer {
  const { width, height } = BANNER_SIZE;
  const rowBytes = width * CHANNELS + FILTER_BYTES;
  const pixels = Buffer.alloc(rowBytes * height);

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const ratio = (x + y) / (width + height);
      const colour = from.map((value, index) =>
        Math.round(value + ((to[index] ?? 0) - value) * ratio),
      );

      pixels.set(colour, y * rowBytes + FILTER_BYTES + x * CHANNELS);
    }
  }

  return Buffer.concat([
    Buffer.from(PNG_SIGNATURE),
    chunk('IHDR', header(width, height)),
    chunk('IDAT', deflateSync(pixels)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}
