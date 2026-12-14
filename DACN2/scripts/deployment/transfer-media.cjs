const fs = require('node:fs/promises');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { setTimeout: delay } = require('node:timers/promises');

const LIMIT = 10 * 1024 * 1024;
const MIME = {
  'image/jpeg': (b) => b.subarray(0, 3).equals(Buffer.from([255, 216, 255])),
  'image/png': (b) => b.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])),
  'image/webp': (b) => b.toString('ascii', 0, 4) === 'RIFF' && b.toString('ascii', 8, 12) === 'WEBP',
  'application/pdf': (b) => b.toString('ascii', 0, 5) === '%PDF-',
};
const groupToBucket = { public: 'R2_PUBLIC_BUCKET', private: 'R2_BUCKET', chat: 'R2_CHAT_BUCKET' };
const digest = (bytes) => createHash('sha256').update(bytes).digest('hex');

async function inspect(root, entry) {
  if (!Object.hasOwn(groupToBucket, entry.group) || !Object.hasOwn(MIME, entry.mime) ||
      typeof entry.key !== 'string' || entry.key.length > 512 ||
      entry.key.split('/').some((part) => !/^[a-z0-9][a-z0-9_.-]*$/i.test(part)) ||
      !/^[a-f0-9]{64}$/.test(entry.sha256)) throw Error('INVALID_MANIFEST_ENTRY');
  if (entry.group === 'public' && (!entry.mime.startsWith('image/') ||
      !/^(?:pilot-catalog|owner-applications|avatars|review-images)\//.test(entry.key)))
    throw Error('PUBLIC_OBJECT_TYPE_REJECTED');
  if (typeof entry.file !== 'string' || path.isAbsolute(entry.file)) throw Error('INVALID_SOURCE_PATH');
  const file = await fs.realpath(path.resolve(root, entry.file));
  const relative = path.relative(root, file);
  if (!relative || relative === '..' || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative))
    throw Error('SOURCE_OUTSIDE_ROOT');
  const stat = await fs.stat(file);
  if (!stat.isFile() || stat.size < 8 || stat.size > LIMIT ||
      (entry.key.startsWith('avatars/') && stat.size > LIMIT / 2)) throw Error('INVALID_SIZE');
  const bytes = await fs.readFile(file);
  if (bytes.length !== stat.size || digest(bytes) !== entry.sha256 || !MIME[entry.mime](bytes))
    throw Error('MIME_OR_CHECKSUM_MISMATCH');
  return bytes;
}

async function request(url, headers, options) {
  for (let attempt = 0; ; attempt++) {
    try {
      const response = await fetch(url, { ...options, headers, redirect: 'error', signal: AbortSignal.timeout(15_000) });
      if (attempt >= 2 || ![429, 500, 502, 503, 504].includes(response.status)) return response;
      const retrySeconds = Number(response.headers.get('retry-after'));
      await response.body?.cancel();
      await delay(Math.min(10_000, Math.max(500 * (2 ** attempt), (retrySeconds || 0) * 1000)));
      if (retrySeconds > 10) throw Error('REMOTE_QUOTA');
    } catch (error) {
      if (attempt >= 2 || error.message === 'REMOTE_QUOTA') throw error;
      await delay(500 * (2 ** attempt));
    }
  }
}

async function existing(url, headers, entry, expectedBytes) {
  const response = await request(url, headers, { method: 'GET' });
  if (response.status === 404) return false;
  if (!response.ok) throw Error('REMOTE_READ_HTTP_' + response.status);
  if (response.headers.get('content-type')?.split(';')[0] !== entry.mime) throw Error('REMOTE_MIME_CONFLICT');
  const hash = createHash('sha256');
  let total = 0;
  for await (const chunk of response.body) {
    total += chunk.length;
    if (total > expectedBytes) throw Error('REMOTE_SIZE_CONFLICT');
    hash.update(chunk);
  }
  if (total !== expectedBytes || hash.digest('hex') !== entry.sha256) throw Error('REMOTE_CHECKSUM_CONFLICT');
  return true;
}

async function upload(url, headers, entry, bytes) {
  if (await existing(url, headers, entry, bytes.length)) return 'unchanged';
  const created = await request(url, { ...headers, 'content-type': entry.mime, 'x-upsert': 'false' },
    { method: 'POST', body: bytes });
  // Storage versions can return 400/409 on duplicates. An exact read-back is the only success signal.
  if (!created.ok && ![400, 409].includes(created.status)) throw Error('REMOTE_WRITE_HTTP_' + created.status);
  await created.body?.cancel();
  if (!(await existing(url, headers, entry, bytes.length))) throw Error('REMOTE_OBJECT_MISSING');
  return created.ok ? 'uploaded' : 'unchanged';
}

async function main() {
  const [sourceRoot, file, flag, project] = process.argv.slice(2);
  if (!sourceRoot || !file || (flag && flag !== '--apply') || (flag && !project))
    throw Error('Usage: node scripts/deployment/transfer-media.cjs <source-dir> <manifest.json> [--apply <project-ref>]');
  const root = await fs.realpath(sourceRoot);
  const manifest = JSON.parse(await fs.readFile(file, 'utf8'));
  if (manifest.version !== 1 || !Array.isArray(manifest.entries) || !manifest.entries.length || manifest.entries.length > 10000)
    throw Error('INVALID_MANIFEST');
  const unique = new Set();
  const totals = { planned: 0, bytes: 0, uploaded: 0, unchanged: 0 };
  for (const entry of manifest.entries) {
    const bytes = await inspect(root, entry);
    const name = entry.group + '/' + entry.key;
    if (unique.has(name)) throw Error('DUPLICATE_TARGET');
    unique.add(name);
    totals.planned++;
    totals.bytes += bytes.length;
    if (totals.bytes > 256 * 1024 * 1024) throw Error('BATCH_TOO_LARGE');
  }
  if (flag) {
    const key = process.env.SUPABASE_MEDIA_SERVICE_ROLE_KEY?.trim();
    const buckets = Object.values(groupToBucket).map((variable) => process.env[variable]);
    if (!/^[a-z0-9]{20}$/.test(project) || project !== manifest.projectRef ||
        project !== process.env.SUPABASE_MEDIA_PROJECT_REF || !key ||
        buckets.some((bucket) => !/^[a-z0-9][a-z0-9-]{1,62}$/.test(bucket ?? '')) ||
        new Set(buckets).size !== buckets.length) throw Error('UNAPPROVED_TRANSFER_TARGET');
    if (manifest.entries.some((entry) => entry.approved !== true ||
        (entry.group !== 'public' && process.env.MEDIA_PRIVATE_IMPORT_APPROVED !== project)))
      throw Error('UNAPPROVED_MEDIA');
    const headers = { apikey: key, Authorization: 'Bearer ' + key };
    for (const entry of manifest.entries) {
      const bucket = process.env[groupToBucket[entry.group]];
      const keyPath = entry.key.split('/').map(encodeURIComponent).join('/');
      const url = `https://${project}.supabase.co/storage/v1/object/${bucket}/${keyPath}`;
      totals[await upload(url, headers, entry, await inspect(root, entry))]++;
    }
  }
  console.log(JSON.stringify({ dryRun: !flag, ...totals }));
}

if (require.main === module) {
  main().catch((error) => {
    const message = typeof error.message === 'string' && /^[A-Z0-9_]+$/.test(error.message)
      ? error.message : error.code ?? error.name;
    console.error('Media transfer stopped: ' + message);
    process.exitCode = 1;
  });
}
module.exports = { inspect, upload };
