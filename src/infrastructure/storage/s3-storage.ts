import { Readable } from 'node:stream';
import {
  DeleteObjectCommand,
  GetObjectCommand,
  NoSuchKey,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import type { Config } from '../../config/env.js';
import { AppError } from '../../shared/errors/app-error.js';
import type { ObjectStorage } from './storage.js';

export function createS3Client(config: Config['storage']): S3Client {
  return new S3Client({
    endpoint: config.endpoint,
    region: config.region,
    forcePathStyle: config.forcePathStyle,
    credentials: {
      accessKeyId: config.accessKeyId,
      secretAccessKey: config.secretAccessKey,
    },
    // Not every S3-compatible service implements the newer default checksums.
    requestChecksumCalculation: 'WHEN_REQUIRED',
    responseChecksumValidation: 'WHEN_REQUIRED',
    requestHandler: { connectionTimeout: 5_000, requestTimeout: 15_000 },
    maxAttempts: 2,
  });
}

const unavailable = (cause: unknown) =>
  new AppError('STORAGE_UNAVAILABLE', 'Image storage is temporarily unavailable.', { cause });

export function createS3Storage(config: Config['storage']): ObjectStorage {
  const client = createS3Client(config);
  const Bucket = config.bucket;

  return {
    async put(Key, Body, ContentType) {
      try {
        await client.send(new PutObjectCommand({ Bucket, Key, Body, ContentType }));
      } catch (error) {
        throw unavailable(error);
      }
    },
    async get(Key) {
      try {
        const result = await client.send(new GetObjectCommand({ Bucket, Key }));
        if (!(result.Body instanceof Readable)) throw new Error('Unexpected response body');
        return { body: result.Body, contentType: result.ContentType ?? 'application/octet-stream' };
      } catch (error) {
        if (error instanceof NoSuchKey) return null;
        throw unavailable(error);
      }
    },
    async delete(Key) {
      try {
        await client.send(new DeleteObjectCommand({ Bucket, Key }));
      } catch (error) {
        throw unavailable(error);
      }
    },
  };
}
