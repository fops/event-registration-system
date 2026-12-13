import { CreateBucketCommand, HeadBucketCommand } from '@aws-sdk/client-s3';
import { loadConfig } from '../../config/env.js';
import { createS3Client } from './s3-storage.js';

const { storage } = loadConfig();
const client = createS3Client(storage);
const Bucket = storage.bucket;

const exists = await client.send(new HeadBucketCommand({ Bucket })).then(
  () => true,
  (error: unknown) => {
    if (error instanceof Error && error.name === 'NotFound') {
      return false;
    }

    throw error;
  },
);

if (!exists) {
  await client.send(new CreateBucketCommand({ Bucket }));
}

console.log(`Bucket "${Bucket}" is ready`);
client.destroy();
