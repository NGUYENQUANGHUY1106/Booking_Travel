const { PrismaClient } = require('@prisma/client');
const { createHash } = require('node:crypto');
const { execFileSync, spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const backend = path.resolve(__dirname, '../../apps/booking-travel-be');
const workspace = path.resolve(backend, '../..');
const prismaCli = path.join(workspace, 'node_modules/prisma/build/index.js');
const migrationsDir = path.join(backend, 'prisma/migrations');
const extensions = ['postgis', 'vector', 'pg_trgm'];

function sha(sql) {
  return createHash('sha256').update(sql.replace(/\r\n/g, '\n')).digest('hex');
}

function configuration() {
  const project = process.env.SUPABASE_PROJECT_REF;
  const expectedHost = process.env.MIGRATION_EXPECTED_HOST;
  const expectedRole = process.env.MIGRATION_EXPECTED_ROLE;
  const expectedMajor = Number(process.env.MIGRATION_EXPECTED_MAJOR);
  const connection = process.env.MIGRATION_DATABASE_URL;
  if (!/^[a-z0-9]{20}$/.test(project ?? '') ||
      !/^[a-z_][a-z_0-9]*$/.test(expectedRole ?? '') ||
      ![17, 18].includes(expectedMajor) ||
      !connection) throw Error('MISSING_APPROVED_TARGET');
  const url = new URL(connection);
  const direct = url.hostname === `db.${project}.supabase.co` && url.username === expectedRole;
  const pooled = /^[a-z0-9.-]+\.pooler\.supabase\.com$/.test(url.hostname) &&
    url.username === `${expectedRole}.${project}`;
  if (!['postgresql:', 'postgres:'].includes(url.protocol) ||
      (!direct && !pooled) || url.hostname !== expectedHost || url.port !== '5432' ||
      url.pathname !== '/postgres' || !url.password ||
      url.searchParams.get('sslmode') !== 'require' || url.searchParams.get('sslaccept') !== 'strict' ||
      [...url.searchParams.keys()].some((key) => key.toLowerCase() === 'host'))
    throw Error('DATABASE_TARGET_REJECTED');
  return { connection, expectedRole, expectedMajor, project };
}

function localCatalog() {
  return new Map(fs.readdirSync(migrationsDir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .sort((a, b) => a.name.localeCompare(b.name))
    .map(({ name }) => [name, sha(fs.readFileSync(path.join(migrationsDir, name, 'migration.sql'), 'utf8'))]));
}

async function inspect(prisma, target, catalog) {
  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SET TRANSACTION READ ONLY`;
    const [identity] = await tx.$queryRaw`
      SELECT current_user AS role, current_database() AS database,
        current_setting('server_version_num')::int / 10000 AS major,
        current_schema() AS schema, current_setting('search_path') AS "searchPath",
        to_regtype('geography') IS NOT NULL AND to_regtype('vector') IS NOT NULL
          AND to_regprocedure('similarity(text,text)') IS NOT NULL AS "typesVisible",
        coalesce((SELECT ssl FROM pg_stat_ssl WHERE pid=pg_backend_pid()), false) AS tls,
        to_regclass('public._prisma_migrations') IS NOT NULL AS history`;
    if (identity.role !== target.expectedRole || identity.database !== 'postgres' ||
        identity.major !== target.expectedMajor || identity.schema !== 'public' ||
        !identity.typesVisible || !identity.tls) throw Error('DATABASE_IDENTITY_OR_EXTENSION_PATH_REJECTED');
    const installed = await tx.$queryRaw`SELECT extname AS name, n.nspname AS schema, extversion AS version
      FROM pg_extension e JOIN pg_namespace n ON n.oid=e.extnamespace ORDER BY extname`;
    if (!extensions.every((name) => installed.some((extension) => extension.name === name)))
      throw Error('EXTENSION_MISSING');
    const [{ count }] = await tx.$queryRaw`
      SELECT count(*)::int AS count FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
      WHERE n.nspname='public' AND c.relkind IN ('r','p','S','v','m','f')
      AND NOT EXISTS(SELECT 1 FROM pg_depend d WHERE d.classid='pg_class'::regclass AND d.objid=c.oid AND d.deptype='e')`;
    const applied = new Set();
    if (!identity.history && count !== 0) throw Error('PILOT_SCHEMA_NOT_EMPTY');
    if (identity.history) {
      const rows = await tx.$queryRaw`SELECT migration_name AS name, checksum,
        finished_at IS NOT NULL AS finished, rolled_back_at IS NOT NULL AS rolled_back FROM public._prisma_migrations`;
      for (const row of rows) {
        if (row.rolled_back || !row.finished || applied.has(row.name) ||
            catalog.get(row.name) !== row.checksum) throw Error('PILOT_HISTORY_NOT_CLEAN');
        applied.add(row.name);
      }
      const [{ sensitiveTable }] = await tx.$queryRaw`
        SELECT to_regclass('public."Booking"') IS NOT NULL AS "sensitiveTable"`;
      if (!sensitiveTable && applied.size === catalog.size) throw Error('APPLICATION_SCHEMA_MISSING');
    }
    return { role: identity.role, major: identity.major, tls: identity.tls,
      searchPath: identity.searchPath, installed: installed.filter((extension) => extensions.includes(extension.name)),
      publicRelations: count, applied: applied.size, pending: [...catalog.keys()].filter((name) => !applied.has(name)) };
  }, { isolationLevel: 'RepeatableRead' });
}

async function main() {
  const [verb = 'check', approval, ...rest] = process.argv.slice(2);
  if (rest.length || !['check', 'apply'].includes(verb) || (verb === 'check' && approval))
    throw Error('USE_CHECK_OR_APPLY_PROJECT_REF');
  const target = configuration();
  const catalog = localCatalog();
  const prisma = new PrismaClient({ datasourceUrl: target.connection });
  try {
    const before = await inspect(prisma, target, catalog);
    console.log(JSON.stringify({ phase: 'preflight', project: target.project, ...before }, null, 2));
    if (verb === 'check' || !before.pending.length) return;
    if (approval !== target.project || process.env.MIGRATION_APPROVED_PILOT !== 'true' ||
        before.applied !== 0 || before.publicRelations !== 0) throw Error('FRESH_PILOT_APPROVAL_REQUIRED');
    const commit = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: workspace, encoding: 'utf8' }).trim();
    const changes = execFileSync('git', ['status', '--porcelain', '--untracked-files=all', '--', 'prisma'], {
      cwd: backend, encoding: 'utf8',
    });
    if (commit !== process.env.MIGRATION_APPROVED_COMMIT || changes)
      throw Error('APPROVED_MIGRATION_COMMIT_REQUIRED');
    const result = spawnSync(process.execPath, [prismaCli, 'migrate', 'deploy', '--schema', 'prisma/schema.prisma'], {
      cwd: backend,
      env: { ...process.env, DATABASE_URL: target.connection },
      encoding: 'utf8',
      timeout: 180_000,
    });
    if (result.status !== 0 || result.error) throw Error('MIGRATION_FAILED_VERIFY_DATABASE');
    const after = await inspect(prisma, target, catalog);
    if (after.pending.length) throw Error('POST_MIGRATION_VERIFICATION_FAILED');
    console.log(JSON.stringify({ phase: 'verified', ...after }, null, 2));
  } finally {
    await prisma.$disconnect();
  }
}
main().catch((error) => {
  const message = typeof error.message === 'string' && /^[A-Z0-9_]+$/.test(error.message)
    ? error.message : error.code ?? error.name;
  console.error('Pilot migration stopped: ' + message);
  process.exitCode = 1;
});
