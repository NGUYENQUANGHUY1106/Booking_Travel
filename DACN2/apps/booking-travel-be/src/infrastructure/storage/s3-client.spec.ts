import { GetObjectCommand, PutObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { createStorageClient } from './s3-client';

it('signs Supabase S3 paths with the supplied region and without optional checksums', async () => {
  const client = createStorageClient(
    'https://test.supabase.co/storage/v1/s3',
    'fixture-id',
    'fixture-value',
    'ap-southeast-1',
  );
  try {
    const put = new URL(
      await getSignedUrl(
        client,
        new PutObjectCommand({
          Bucket: 'public-images',
          Key: 'avatars/user/image.png',
          ContentType: 'image/png',
          ContentLength: 20,
        }),
        { expiresIn: 300 },
      ),
    );
    expect(put.pathname).toBe(
      '/storage/v1/s3/public-images/avatars/user/image.png',
    );
    expect(put.searchParams.get('X-Amz-Credential')).toContain(
      '/ap-southeast-1/s3/',
    );
    expect(put.searchParams.get('X-Amz-Expires')).toBe('300');
    expect(put.search).not.toMatch(/checksum-crc|sdk-checksum/i);
    const get = new URL(
      await getSignedUrl(
        client,
        new GetObjectCommand({
          Bucket: 'private-chat',
          Key: 'chat-media/reserved-id',
        }),
        { expiresIn: 120 },
      ),
    );
    expect(get.pathname).toBe(
      '/storage/v1/s3/private-chat/chat-media/reserved-id',
    );
    expect(get.searchParams.get('X-Amz-Expires')).toBe('120');
  } finally {
    client.destroy();
  }
});
