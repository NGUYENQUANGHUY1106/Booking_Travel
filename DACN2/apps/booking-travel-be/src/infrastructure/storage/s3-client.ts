import { S3Client, type S3ClientConfig } from '@aws-sdk/client-s3';

export function storageClientOptions(region?: string): S3ClientConfig {
  return region
    ? {
        region,
        forcePathStyle: true,
        requestChecksumCalculation: 'WHEN_REQUIRED',
        responseChecksumValidation: 'WHEN_REQUIRED',
        maxAttempts: 3,
      }
    : { region: 'auto', forcePathStyle: true };
}

export function createStorageClient(
  endpoint: string,
  accessKeyId: string,
  secretAccessKey: string,
  region?: string,
) {
  return new S3Client({
    ...(region ? storageClientOptions(region) : { region: 'auto' }),
    endpoint,
    credentials: { accessKeyId, secretAccessKey },
  });
}
