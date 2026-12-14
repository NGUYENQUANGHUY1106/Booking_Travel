const assert = require('node:assert/strict');
const { test } = require('node:test');
const { createHash } = require('node:crypto');
const { inspect, upload } = require('./transfer-media.cjs');
const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');

const bytes = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
const manifest = {
  group: 'public', key: 'pilot-catalog/test.png', file: 'fixture.png',
  sha256: createHash('sha256').update(bytes).digest('hex'), mime: 'image/png',
};

test('validates local MIME, source root and bytes before any upload', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'booking-test-media-'));
  const file = path.join(root, 'fixture.png');
  try {
    await fs.writeFile(file, bytes);
    assert.deepEqual(await inspect(root, manifest), bytes);
    await assert.rejects(inspect(root, { ...manifest, sha256: '0'.repeat(64) }), /CHECKSUM/);
    await assert.rejects(inspect(root, { ...manifest, mime: 'image/jpeg' }), /MIME/);
    await assert.rejects(inspect(root, { ...manifest, file: file }), /SOURCE_PATH/);
  } finally {
    await fs.unlink(file);
    await fs.rmdir(root);
  }
});

test('posts with x-upsert disabled and verifies content before subsequent skip', async (t) => {
  const url = 'https://test.supabase.co/storage/v1/object/public-images/pilot-catalog/test.png';
  const fetch = t.mock.method(global, 'fetch');
  fetch.mock.mockImplementationOnce(() => Promise.resolve(new Response(null, { status: 404 })), 0);
  fetch.mock.mockImplementationOnce((_url, input) => {
    assert.equal(input.headers['x-upsert'], 'false');
    return Promise.resolve(new Response(null, { status: 200 }));
  }, 1);
  fetch.mock.mockImplementation(() => Promise.resolve(new Response(bytes, {
    headers: { 'content-type': 'image/png' },
  })));
  assert.equal(await upload(url, {}, manifest, bytes), 'uploaded');
  assert.equal(await upload(url, {}, manifest, bytes), 'unchanged');
  assert.equal(fetch.mock.callCount(), 4);
});
