const { PrismaClient } = require('@prisma/client');
const fs = require('node:fs/promises');
const path = require('node:path');

async function localFile(file) {
  try {
    const stat = await fs.stat(file);
    return stat.isFile() ? stat.size : null;
  } catch (error) {
    if (error.code === 'ENOENT') return null;
    throw error;
  }
}

function mediaPath(value) {
  try {
    const url = new URL(value, 'http://local.invalid');
    const match = url.pathname.match(/^\/api\/(owner-covers|review-images|user-avatars)\/([a-z0-9-]+)\/content$/i);
    return match ? [match[1], match[2]] : null;
  } catch {
    return null;
  }
}

async function summarize(root, values) {
  const result = { referenced: values.length, localMatched: 0, localMissing: 0, externalOrOther: 0 };
  for (const value of values) {
    const segments = mediaPath(value);
    if (!segments) result.externalOrOther++;
    else if ((await localFile(path.join(root, ...segments))) === null) result.localMissing++;
    else result.localMatched++;
  }
  return result;
}

async function inventoryFiles(root) {
  const counts = { files: 0, bytes: 0 };
  for (const entry of await fs.readdir(root, { withFileTypes: true, recursive: true })) {
    if (!entry.isFile()) continue;
    const size = await localFile(path.join(entry.parentPath, entry.name));
    counts.files++;
    counts.bytes += size ?? 0;
  }
  return counts;
}

async function main() {
  const databaseUrl = process.env.MEDIA_AUDIT_URL ?? process.env.DATABASE_URL;
  const endpoint = new URL(databaseUrl);
  if (!['postgresql:', 'postgres:'].includes(endpoint.protocol) ||
      !['127.0.0.1', 'localhost', '[::1]'].includes(endpoint.hostname) ||
      [...endpoint.searchParams.keys()].some((key) => key.toLowerCase() === 'host'))
    throw Error('LOCAL_POSTGRES_REQUIRED');
  const root = await fs.realpath(process.argv[2] ?? '.local-media');
  const prisma = new PrismaClient({ datasourceUrl: databaseUrl });
  try {
    const report = await prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SET TRANSACTION READ ONLY`;
      const [hotels, applications, avatars, reviews, hotelMedia, privateObjects, chatObjects] = await Promise.all([
        tx.hotel.findMany({ where: { coverImageUrl: { not: null } }, select: { coverImageUrl: true } }),
        tx.hotelOwnerApplication.findMany({ where: { hotelCoverImageUrl: { not: null } }, select: { hotelCoverImageUrl: true } }),
        tx.user.findMany({ where: { avatarUrl: { not: null } }, select: { avatarUrl: true } }),
        tx.review.findMany({ select: { images: true } }),
        tx.hotelMedia.findMany({ select: { id: true, objectKey: true } }),
        tx.privateMediaObject.count(),
        tx.chatAttachment.count({ where: { objectKey: { not: null } } }),
      ]);
      let hotelFilesMatched = 0;
      for (const object of hotelMedia) {
        if (/^[a-z0-9]+$/i.test(object.id) && await localFile(path.join(root, object.id)) !== null)
          hotelFilesMatched++;
      }
      return {
        covers: await summarize(root, hotels.map((row) => row.coverImageUrl)),
        applicationCovers: await summarize(root, applications.map((row) => row.hotelCoverImageUrl)),
        avatars: await summarize(root, avatars.map((row) => row.avatarUrl)),
        reviews: await summarize(root, reviews.flatMap((row) => row.images)),
        hotelObjectKeys: hotelMedia.length,
        hotelFilesMatched,
        privateObjectKeys: privateObjects,
        chatObjectKeys: chatObjects,
      };
    }, { isolationLevel: 'RepeatableRead' });
    console.log(JSON.stringify({ ...report, local: await inventoryFiles(root) }, null, 2));
  } finally {
    await prisma.$disconnect();
  }
}
main().catch((error) => {
  console.error('Media inventory failed (' + (error.code ?? error.name) + ')');
  process.exitCode = 1;
});
