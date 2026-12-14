const { PrismaClient } = require('@prisma/client');

function quoteIdentifier(value) {
  return `"${value.replaceAll('"', '""')}"`;
}

async function inventory(databaseUrl, { fingerprints = false } = {}) {
  const url = new URL(databaseUrl);
  if (!['postgresql:', 'postgres:'].includes(url.protocol) ||
      !['localhost', '127.0.0.1', '[::1]'].includes(url.hostname) ||
      [...url.searchParams.keys()].some((key) => key.toLowerCase() === 'host')) {
    throw new Error('Explicit local PostgreSQL URL required for the rehearsal audit');
  }

  const prisma = new PrismaClient({ datasourceUrl: databaseUrl });
  try {
    return await prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SET TRANSACTION READ ONLY`;
      const [database] = await tx.$queryRaw`
        SELECT current_setting('server_version') AS version,
               current_setting('server_version_num')::int AS "versionNumber",
               current_setting('TimeZone') AS timezone,
               current_setting('search_path') AS "searchPath",
               current_setting('transaction_read_only') AS "readOnly",
               pg_database_size(current_database())::text AS bytes`;
      await tx.$executeRaw`SET LOCAL TIME ZONE 'UTC'`;
      const extensions = await tx.$queryRaw`
        SELECT e.extname AS name, e.extversion AS version, n.nspname AS schema
        FROM pg_extension e JOIN pg_namespace n ON n.oid = e.extnamespace ORDER BY 1`;
      const tables = await tx.$queryRaw`
        SELECT c.relname AS name, c.relrowsecurity AS rls
        FROM pg_class c JOIN pg_namespace n ON c.relnamespace = n.oid
        WHERE n.nspname = 'public' AND c.relkind IN ('r', 'p') ORDER BY 1`;
      const columns = await tx.$queryRaw`
        SELECT c.relname AS "table", a.attname AS name,
               format_type(a.atttypid, a.atttypmod) AS type,
               a.attnotnull AS "notNull", a.attidentity AS identity,
               pg_get_expr(d.adbin, d.adrelid) AS "defaultExpression"
        FROM pg_attribute a JOIN pg_class c ON a.attrelid = c.oid
        JOIN pg_namespace n ON c.relnamespace = n.oid
        LEFT JOIN pg_attrdef d ON d.adrelid = c.oid AND d.adnum = a.attnum
        WHERE n.nspname = 'public' AND c.relkind IN ('r', 'p')
          AND a.attnum > 0 AND NOT a.attisdropped ORDER BY 1, 2`;
      const constraints = await tx.$queryRaw`
        SELECT c.relname AS "table", x.conname AS name, x.contype::text AS type,
               x.convalidated AS validated, pg_get_constraintdef(x.oid) AS definition
        FROM pg_constraint x JOIN pg_class c ON x.conrelid = c.oid
        JOIN pg_namespace n ON c.relnamespace = n.oid
        WHERE n.nspname = 'public' AND c.relkind IN ('r', 'p') ORDER BY 1, 2`;
      const indexes = await tx.$queryRaw`
        SELECT t.relname AS "table", i.relname AS name, x.indisunique AS "unique",
               x.indisvalid AS valid, pg_get_indexdef(i.oid) AS definition
        FROM pg_index x JOIN pg_class i ON x.indexrelid = i.oid
        JOIN pg_class t ON x.indrelid = t.oid JOIN pg_namespace n ON t.relnamespace = n.oid
        WHERE n.nspname = 'public' AND t.relkind IN ('r', 'p') ORDER BY 1, 2`;
      const enums = await tx.$queryRaw`
        SELECT t.typname AS name, array_agg(e.enumlabel::text ORDER BY e.enumsortorder) AS labels
        FROM pg_enum e JOIN pg_type t ON e.enumtypid = t.oid
        JOIN pg_namespace n ON t.typnamespace = n.oid
        WHERE n.nspname = 'public' GROUP BY t.typname ORDER BY 1`;
      const sequences = await tx.$queryRaw`
        SELECT sequencename AS name, data_type::text AS type, start_value::text AS start,
               min_value::text AS min, max_value::text AS max, increment_by::text AS increment,
               cycle, cache_size::text AS cache, last_value::text AS last
        FROM pg_sequences WHERE schemaname = 'public' ORDER BY 1`;
      for (const sequence of sequences) {
        // The identifier comes from pg_catalog and is quoted before interpolation.
        const [state] = await tx.$queryRawUnsafe(
          `SELECT last_value::text AS last, is_called AS called FROM public.${quoteIdentifier(sequence.name)}`,
        );
        Object.assign(sequence, state);
      }

      const migrations = tables.some(({ name }) => name === '_prisma_migrations')
        ? await tx.$queryRaw`
            SELECT migration_name AS name, checksum, finished_at IS NOT NULL AS finished,
                   rolled_back_at IS NOT NULL AS "rolledBack", applied_steps_count AS steps
            FROM public._prisma_migrations ORDER BY migration_name, started_at`
        : [];

      const counts = {};
      for (const { name } of tables) {
        // Only digests leave PostgreSQL. Sorting row hashes makes the result independent of row order.
        const digest = fingerprints
          ? `, encode(sha256(convert_to(coalesce(string_agg(row_hash, '' ORDER BY row_hash), ''), 'UTF8')), 'hex') AS digest`
          : '';
        const column = fingerprints ? 'md5(to_jsonb(t)::text) AS row_hash' : '1';
        const [stats] = await tx.$queryRawUnsafe(`SELECT count(*)::int AS count${digest}
          FROM (SELECT ${column} FROM public.${quoteIdentifier(name)} AS t) AS rows`);
        counts[name] = stats;
      }

      return { database, extensions, tables, columns, constraints, indexes, enums, sequences, migrations, counts };
    }, { isolationLevel: 'RepeatableRead', timeout: 90_000 });
  } finally {
    await prisma.$disconnect();
  }
}

module.exports = { inventory };

if (require.main === module) {
  const databaseUrl = process.env.DATABASE_AUDIT_URL ?? process.env.DATABASE_URL;
  if (!databaseUrl) {
    console.error('Provide DATABASE_AUDIT_URL or DATABASE_URL explicitly.');
    process.exitCode = 2;
  } else {
    inventory(databaseUrl, { fingerprints: process.argv.includes('--fingerprints') })
      .then((result) => console.log(JSON.stringify(result, null, 2)))
      .catch((error) => {
        console.error(`Database audit failed (${error.code ?? error.name}).`);
        process.exitCode = 1;
      });
  }
}
