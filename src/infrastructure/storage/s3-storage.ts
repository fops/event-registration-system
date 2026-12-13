import { Readable } from 'node:stream';
import {
  DeleteObjectCommand,
  GetObjectCommand,
  NoSuchKey,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import type { Config } from '../../config/config.types.js';
import { AppError } from '../../shared/errors/app-error.js';
import { FALLBACK_CONTENT_TYPE, S3_REQUEST_POLICY } from './storage.constants.js';
import type { ObjectStorage, StoredObject } from './storage.types.js';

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
    requestHandler: {
      connectionTimeout: S3_REQUEST_POLICY.connectionTimeoutMs,
      requestTimeout: S3_REQUEST_POLICY.requestTimeoutMs,
    },
    maxAttempts: S3_REQUEST_POLICY.maxAttempts,
  });
}

function unavailable(cause: unknown): AppError {
  const message = 'Image storage is temporarily unavailable.';

  return new AppError('STORAGE_UNAVAILABLE', message, { cause });
}

export function createS3Storage(config: Config['storage']): ObjectStorage {
  const client = createS3Client(config);
  const Bucket = config.bucket;

  const put = async (Key: string, Body: Buffer, ContentType: string) => {
    try {
      await client.send(new PutObjectCommand({ Bucket, Key, Body, ContentType }));
    } catch (error) {
      throw unavailable(error);
    }
  };

  const get = async (Key: string): Promise<StoredObject | null> => {
    try {
      const result = await client.send(new GetObjectCommand({ Bucket, Key }));

      if (!(result.Body instanceof Readable)) {
        throw new Error('Unexpected response body');
      }

      const contentType = result.ContentType ?? FALLBACK_CONTENT_TYPE;

      return { body: result.Body, contentType };
    } catch (error) {
      if (error instanceof NoSuchKey) {
        return null;
      }

      throw unavailable(error);
    }
  };

  const remove = async (Key: string) => {
    try {
      await client.send(new DeleteObjectCommand({ Bucket, Key }));
    } catch (error) {
      throw unavailable(error);
    }
  };

  return { put, get, delete: remove };
}
