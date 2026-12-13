import type { Readable } from 'node:stream';

export type StoredObject = {
  body: Readable;
  contentType: string;
};

export type ObjectStorage = {
  put(key: string, body: Buffer, contentType: string): Promise<void>;
  get(key: string): Promise<StoredObject | null>;
  delete(key: string): Promise<void>;
};
