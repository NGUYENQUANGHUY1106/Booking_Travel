const { spawnSync } = require('node:child_process');
const { createHash } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const BUFFER_LIMIT = 128 * 1024 * 1024;
const LABEL = 'booking.travel.deploy-phase';

function run(program, args, options = {}) {
  const result = spawnSync(program, args, { maxBuffer: BUFFER_LIMIT, timeout: 180_000, ...options });
  if (result.status !== 0 || result.error) {
    const diagnostic = result.stderr?.toString('utf8').match(
      /ERROR:\s+((?:schema|relation|type|extension|table|sequence|function) "[A-Za-z0-9_.]+" (?:already exists|does not exist))/,
    )?.[1];
    throw new Error(`${program} ${options.operation ?? args[0]} failed (${result.error?.code ?? result.status}).${diagnostic ? ` ${diagnostic}.` : ''}`);
  }
  return result.stdout;
}

function inspect(container) {
  const [item] = JSON.parse(run('docker', ['inspect', '--type', 'container', container]));
  if (!item?.State?.Running) throw new Error('The named PostgreSQL container must be running.');
  return item;
}

function endpoint(container, value) {
  if (!value) throw new Error('Provide the explicit PostgreSQL URL.');
  const url = new URL(value);
  if (!['postgres:', 'postgresql:'].includes(url.protocol) ||
      !['127.0.0.1', 'localhost'].includes(url.hostname) || !url.port) {
    throw new Error('Archive rehearsal requires a PostgreSQL URL mapped to a loopback port.');
  }
  const item = inspect(container);
  const mappings = item.NetworkSettings.Ports['5432/tcp'] ?? [];
  if (!mappings.some(({ HostIp, HostPort }) => HostIp === '127.0.0.1' && HostPort === url.port)) {
    throw new Error('URL does not match the loopback port of the named container.');
  }
  const database = decodeURIComponent(url.pathname.slice(1));
  const user = decodeURIComponent(url.username);
  // libpq treats a database argument containing a URI or key=value as a connection string.
  if (!/^[A-Za-z0-9_][A-Za-z0-9_.-]*$/.test(database) || !user || !url.password) {
    throw new Error('A plain database name, user and password are required.');
  }

  return {
    container,
    item,
    database,
    args: ['-h', '127.0.0.1', '-p', '5432', '-U', user, '-d', database],
    env: { ...process.env, PGPASSWORD: decodeURIComponent(url.password), PGOPTIONS: '' },
  };
}

function pg(target, command, args, options = {}) {
  return run('docker', ['exec', '-i', '-e', 'PGPASSWORD', '-e', 'PGOPTIONS', target.container, command, ...args], {
    operation: command,
    env: { ...target.env, PGOPTIONS: options.readOnly ? '-c default_transaction_read_only=on' : '' },
    input: options.input,
  });
}

function query(target, sql) {
  return pg(target, 'psql', [...target.args, '-XAtqw', '-v', 'ON_ERROR_STOP=1', '-c', sql], { readOnly: true })
    .toString('utf8').trim();
}

function majorVersion(target) {
  const version = Number(query(target, "SELECT current_setting('server_version_num')::int / 10000"));
  const tool = Number(pg(target, 'pg_dump', ['--version']).toString('utf8').match(/\b(\d+)\.\d+/)?.[1]);
  if (!Number.isInteger(version) || tool !== version) throw new Error('Match pg_dump major version to the rehearsal server.');
  return version;
}

function archivePath(argument) {
  if (!argument || !path.isAbsolute(argument) || !argument.endsWith('.pgdump.dpapi')) {
    throw new Error('Supply an absolute .pgdump.dpapi path in an access-restricted directory outside Git.');
  }
  const folder = fs.realpathSync(path.dirname(argument));
  const repoRoot = fs.realpathSync(path.resolve(__dirname, '../../..'));
  const relative = path.relative(repoRoot, folder);
  if (!relative || (!relative.startsWith(`..${path.sep}`) && relative !== '..' && !path.isAbsolute(relative))) {
    throw new Error('Archive directory must be outside the repository.');
  }
  return path.join(folder, path.basename(argument));
}

function protect(data, operation) {
  const method = operation === 'encrypt' ? 'Protect' : 'Unprotect';
  const script = `Add-Type -AssemblyName System.Security; $b=[Convert]::FromBase64String([Console]::In.ReadToEnd()); ` +
    `[Console]::Write([Convert]::ToBase64String([Security.Cryptography.ProtectedData]::${method}($b,$null,[Security.Cryptography.DataProtectionScope]::CurrentUser)));`;
  return Buffer.from(run('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', script], {
    operation,
    input: data.toString('base64'),
  }).toString('ascii').trim(), 'base64');
}

function sha256(data) {
  return createHash('sha256').update(data).digest('hex');
}

function backup(container, output) {
  const source = endpoint(container, process.env.DATABASE_AUDIT_URL ?? process.env.DATABASE_URL);
  const archive = archivePath(output);
  if (fs.existsSync(archive) || fs.existsSync(`${archive}.sha256`)) throw new Error('Refusing to overwrite an existing backup.');
  const version = majorVersion(source);
  const dump = pg(source, 'pg_dump', [...source.args, '-Fc', '--schema=public', '--no-owner', '--no-privileges', '--no-tablespaces', '--no-password'], { readOnly: true });
  const toc = pg(source, 'pg_restore', ['--list'], { input: dump }).toString('utf8');
  if (!toc.includes('_prisma_migrations')) throw new Error('The archive does not contain Booking Travel migration history.');
  const encrypted = protect(dump, 'encrypt');
  if (!encrypted.length || sha256(protect(encrypted, 'decrypt')) !== sha256(dump)) throw new Error('DPAPI archive round-trip failed.');
  const digest = sha256(encrypted);
  fs.writeFileSync(archive, encrypted, { flag: 'wx' });
  fs.writeFileSync(`${archive}.sha256`, `${digest}\n`, { flag: 'wx' });
  console.log(JSON.stringify({ action: 'backup', major: version, bytes: encrypted.length, tocEntries: toc.split('\n').filter((line) => /^\d+;/.test(line)).length, digest }));
}

function restore(container, input) {
  const target = endpoint(container, process.env.REHEARSAL_TARGET_URL);
  if (target.item.Config.Labels?.[LABEL] !== '02.2' || !/^rehearsal_[a-z0-9_]+$/.test(target.database)) {
    throw new Error('Restore is restricted to a labeled phase 02.2 container and a rehearsal_* database.');
  }
  const version = majorVersion(target);
  const remaining = query(target, `SELECT count(*) FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
    WHERE n.nspname='public' AND c.relkind IN ('r','p','S','v','m','f') AND NOT EXISTS (
      SELECT 1 FROM pg_depend d WHERE d.classid='pg_class'::regclass AND d.objid=c.oid AND d.deptype='e')`);
  if (remaining !== '0') throw new Error('Refusing to restore into a database with existing public objects.');

  const archive = archivePath(input);
  const encrypted = fs.readFileSync(archive);
  if (sha256(encrypted) !== fs.readFileSync(`${archive}.sha256`, 'utf8').trim()) throw new Error('Backup SHA-256 mismatch.');
  const dump = protect(encrypted, 'decrypt');
  const toc = pg(target, 'pg_restore', ['--list'], { input: dump }).toString('utf8');
  const sourceMajor = Number(toc.match(/^;\s*Dumped from database version:\s*(\d+)/m)?.[1]);
  if (sourceMajor !== version) throw new Error('Archive and rehearsal server must use the same PostgreSQL major version.');
  // PostgreSQL creates public before extension setup. Skip only its CREATE SCHEMA entry.
  const restoreList = toc.replace(/^\d+;\s+\d+\s+\d+\s+SCHEMA\s+-\s+public(?:\s+[^\r\n]*)?$/gm, (line) => `;${line}`);
  const listFile = run('docker', ['exec', '-i', target.container, 'sh', '-c', 'umask 077; f=$(mktemp /tmp/booking-toc.XXXXXXXX) && cat > "$f" && printf %s "$f"'], { input: restoreList })
    .toString('utf8');
  if (!/^\/tmp\/booking-toc\.[a-zA-Z0-9]{8}$/.test(listFile)) throw new Error('Invalid temporary restore list path.');
  try {
    pg(target, 'pg_restore', [...target.args, '--use-list', listFile, '--single-transaction', '--exit-on-error', '--no-owner', '--no-privileges', '--no-tablespaces', '--no-password'], { input: dump });
  } finally {
    run('docker', ['exec', target.container, 'rm', '-f', '--', listFile]);
  }
  console.log(JSON.stringify({ action: 'restore', major: version, migrations: Number(query(target, 'SELECT count(*) FROM public._prisma_migrations')) }));
}

try {
  const [action, container, file] = process.argv.slice(2);
  if (process.platform !== 'win32' || !container || !/^[\w][\w.-]*$/.test(container) || !file) {
    throw new Error('Windows usage: node scripts/database/local-archive.cjs <backup|restore> <container> <absolute archive path>');
  }
  if (action === 'backup') backup(container, file);
  else if (action === 'restore') restore(container, file);
  else throw new Error('Specify backup or restore.');
} catch (error) {
  console.error(error instanceof URIError || error.code === 'ERR_INVALID_URL' ? 'Invalid PostgreSQL URL.' : error.message);
  process.exitCode = 1;
}
