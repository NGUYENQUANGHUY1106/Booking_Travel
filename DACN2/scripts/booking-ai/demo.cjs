const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawn, spawnSync } = require('node:child_process');
const { randomBytes } = require('node:crypto');
const { setTimeout: delay } = require('node:timers/promises');
const root = path.resolve(__dirname, '../..');
const apiDir = path.join(root, 'apps/booking-travel-be');
const webDir = path.join(root, 'apps/booking-travel-app');
const runtime = path.join(root, '.booking-ai-demo');
const dist = path.join(runtime, 'web');
const statePath = path.join(runtime, 'processes.json');
const configPath = path.join(runtime, 'credentials.json');
const dsnBase = 'postgresql://postgres:';
const dbHost = '@127.0.0.1:15449/booking_ai_demo?schema=public';
const backend = 'http://127.0.0.1:3311';
const frontend = 'http://127.0.0.1:8182';
const dbContainer = 'booking-ai-demo-postgres';
const redisContainer = 'booking-ai-demo-redis';
fs.mkdirSync(runtime, { recursive: true });

function command(program, args, options = {}) {
  const result = spawnSync(program, args, { cwd: root, stdio: 'inherit', windowsHide: true, ...options });
  if (result.error || result.status !== 0) throw new Error(`Command failed: ${program} (code ${result.status ?? result.error?.code})`);
}

function capture(program, args) {
  return spawnSync(program, args, { cwd: root, encoding: 'utf8', windowsHide: true });
}

function config(create = false) {
  if (!fs.existsSync(configPath)) {
    if (!create) throw new Error('Run ai:setup first.');
    const random = () => randomBytes(32).toString('hex');
    fs.writeFileSync(configPath, JSON.stringify({ db: random(), access: random(), refresh: random(), quote: random() }), { flag: 'wx', mode: 0o600 });
  }
  return JSON.parse(fs.readFileSync(configPath, 'utf8'));
}

function environment(create = false) {
  const secrets = config(create);
  return {
    ...Object.fromEntries(['SystemRoot', 'WINDIR', 'PATH', 'PATHEXT', 'TMP', 'TEMP', 'USERPROFILE', 'LOCALAPPDATA', 'APPDATA', 'COMSPEC', 'HOME'].filter((key) => process.env[key]).map((key) => [key, process.env[key]])),
    NODE_ENV: 'development', BOOKING_AI_DEMO: '1', EXPO_PUBLIC_BOOKING_AI_DEMO: 'true', API_PREFIX: 'api', API_PORT: '3311',
    DATABASE_URL: dsnBase + secrets.db + dbHost, REDIS_URL: 'redis://127.0.0.1:16389',
    JWT_ACCESS_SECRET: secrets.access, JWT_REFRESH_SECRET: secrets.refresh, BOOKING_QUOTE_SECRET: secrets.quote,
    LOCAL_MEDIA_DIR: path.join(runtime, 'media'), PAYMENT_SIMULATOR_ENABLED: 'false',
    AI_PROVIDER: 'disabled', AI_API_KEY: '', AI_BASE_URL: '', AI_MODEL: '', GEMINI_API_KEY: '',
    R2_ENDPOINT: '', R2_ACCESS_KEY_ID: '', R2_SECRET_ACCESS_KEY: '', R2_BUCKET: '', R2_CHAT_BUCKET: '',
    AI_EMBEDDING_API_URL: '', AI_EMBEDDING_API_KEY: '',
    AI_TRAVEL_CHAT_PROVIDER: process.env.BOOKING_AI_DEMO_PROVIDER === 'disabled' ? 'disabled' : 'ollama',
    AI_TRAVEL_CHAT_OLLAMA_MODEL: process.env.AI_TRAVEL_CHAT_OLLAMA_MODEL || 'qwen3:1.7b',
    AI_EMBEDDING_ENABLED: 'false', GEMINI_REVIEW_ENABLED: 'false', GEMINI_TRAVEL_PLANNER_ENABLED: 'false',
    GEMINI_COMPARISON_ENABLED: 'false', EXPO_PUBLIC_API_BASE_URL: backend + '/api', EXPO_PUBLIC_SOCKET_URL: backend,
    EXPO_NO_DOTENV: '1',
  };
}

function ensureContainer(name, args) {
  const inspected = capture('docker', ['inspect', '--type', 'container', '--format',
    '{{ index .Config.Labels "booking.ai.demo" }} {{.State.Running}}', name]);
  if (inspected.status === 0) {
    if (!inspected.stdout.startsWith('true ')) throw new Error('Unexpected container: ' + name);
    if (!inspected.stdout.includes(' true')) command('docker', ['start', name]);
  } else command('docker', ['run', '-d', '--name', name, '--label', 'booking.ai.demo=true', ...args]);
}

async function waitFor(check, message, count = 55) {
  for (let i = 0; i < count; i++) {
    try { if (await check()) return; } catch {}
    await delay(1000);
  }
  throw new Error(message);
}
async function healthy(url) {
  try { return (await fetch(url, { signal: AbortSignal.timeout(2500) })).ok; } catch { return false; }
}

async function database(create = false) {
  const env = environment(create);
  const dbImage = 'booking-travel-postgres18-vector:local';
  if (capture('docker', ['image', 'inspect', dbImage]).status !== 0) {
    command('docker', ['build', '-t', dbImage, 'infra/postgres']);
  }
  ensureContainer(dbContainer, ['-p', '127.0.0.1:15449:5432', '-v', 'booking-ai-demo-pg:/var/lib/postgresql',
    '-e', 'POSTGRES_DB=booking_ai_demo', '-e', 'POSTGRES_PASSWORD=' + config().db, dbImage]);
  ensureContainer(redisContainer, ['-p', '127.0.0.1:16389:6379', '-v', 'booking-ai-demo-cache:/data', 'redis:7-alpine', 'redis-server', '--appendonly', 'yes']);
  await waitFor(() => capture('docker', ['exec', dbContainer, 'pg_isready', '-U', 'postgres', '-d', 'booking_ai_demo']).status === 0, 'Demo PostgreSQL unavailable');
  return env;
}

async function setup() {
  const env = await database(true);
  command(process.execPath, [path.join(root, 'node_modules/prisma/build/index.js'), 'migrate', 'deploy'], { cwd: apiDir, env });
  const marker = path.join(runtime, 'baseline-seeded');
  if (!fs.existsSync(marker)) {
    command(process.execPath, ['-r', 'ts-node/register', 'prisma/seed.ts'], { cwd: apiDir, env });
    fs.writeFileSync(marker, new Date().toISOString());
  }
  command(process.execPath, ['-r', 'ts-node/register', 'prisma/seed-travel-ai.ts'], { cwd: apiDir, env });
}

function launch(name, args, cwd, env) {
  const log = fs.openSync(path.join(runtime, name + '.log'), 'a');
  const child = spawn(process.execPath, args, { cwd, env, windowsHide: true, detached: true, stdio: ['ignore', log, log] });
  fs.closeSync(log);
  child.unref();
  return { pid: child.pid, name };
}

function records() {
  return fs.existsSync(statePath) ? JSON.parse(fs.readFileSync(statePath, 'utf8')) : [];
}

function ensureOwned(record) {
  let args;
  if (process.platform === 'win32') {
    const result = capture('powershell.exe', ['-NoProfile', '-Command',
      `(Get-CimInstance Win32_Process -Filter 'ProcessId = ${Number(record.pid)}').CommandLine`]);
    args = result.stdout;
  } else args = capture('ps', ['-p', String(record.pid), '-o', 'args=']).stdout;
  return !!args && (record.name === 'api' ? args.includes(path.join(apiDir, 'dist/src/main.js')) : args.includes(path.join(__dirname, 'static.cjs')));
}

async function stop() {
  for (const record of records()) {
    if (Number.isInteger(record.pid) && record.pid > 0 && ensureOwned(record)) process.kill(record.pid);
  }
  fs.writeFileSync(statePath, '[]');
  for (const container of [dbContainer, redisContainer]) {
    const inspected = capture('docker', ['inspect', '--type', 'container', '--format', '{{ index .Config.Labels "booking.ai.demo" }} {{.State.Running}}', container]);
    if (inspected.status === 0 && inspected.stdout.trim() === 'true true') command('docker', ['stop', container]);
  }
}

async function demo(rebuild = true) {
  const env = await database();
  if (!fs.existsSync(path.join(runtime, 'baseline-seeded'))) throw new Error('Run ai:setup first.');
  const existing = records();
  if (existing.some(ensureOwned)) throw new Error('Demo already has running processes. Use ai:stop to restart.');
  if (await healthy(backend + '/api/health') || await healthy(frontend)) throw new Error('Demo port is already in use.');
  const entry = path.join(apiDir, 'dist/src/main.js');
  if (rebuild) {
    command(process.execPath, [path.join(root, 'node_modules/@nestjs/cli/bin/nest.js'), 'build'], { cwd: apiDir, env });
    command(process.execPath, [path.join(root, 'node_modules/expo/bin/cli'), 'export', '--platform', 'web', '--output-dir', dist], { cwd: webDir, env });
  } else if (!fs.existsSync(entry) || !fs.existsSync(path.join(dist, 'index.html'))) {
    throw new Error('Build the API and Web with ai:demo before resuming.');
  }
  const running = [launch('api', [entry], apiDir, env),
    launch('web', [path.join(__dirname, 'static.cjs'), dist], root, env)];
  fs.writeFileSync(statePath, JSON.stringify(running));
  await waitFor(() => healthy(backend + '/api/health/database'), 'API unavailable. See .booking-ai-demo/api.log.');
  await waitFor(() => healthy(frontend), 'Web unavailable. See .booking-ai-demo/web.log.');
  console.log('Booking Travel AI · ' + frontend + '/user/screen/travel-chat');
  console.log('Health · ' + backend + '/api/health/database');
}

async function restartApi() {
  const existing = records();
  const api = existing.find(({ name }) => name === 'api');
  if (!api || !ensureOwned(api)) throw new Error('Start the demo with ai:demo first.');
  const env = await database();
  command(process.execPath, [path.join(root, 'node_modules/@nestjs/cli/bin/nest.js'), 'build'], { cwd: apiDir, env });
  if (!ensureOwned(api)) throw new Error('The demo API changed during build.');
  process.kill(api.pid);
  await waitFor(async () => !await healthy(backend + '/api/health'), 'The demo API is still running.');
  const next = launch('api', [path.join(apiDir, 'dist/src/main.js')], apiDir, env);
  fs.writeFileSync(statePath, JSON.stringify(existing.map((entry) => entry === api ? next : entry)));
  await waitFor(() => healthy(backend + '/api/health/database'), 'API unavailable. See .booking-ai-demo/api.log.');
  console.log('Booking Travel AI · ' + frontend + '/user/screen/travel-chat');
}

async function localSmoke() {
  const url = 'http://127.0.0.1:3312';
  if (await healthy(url + '/api/health')) throw new Error('Port 3312 is already in use.');
  const env = { ...await database(), API_PORT: '3312', AI_TRAVEL_CHAT_PROVIDER: 'ollama' };
  const child = launch('llm-probe', [path.join(apiDir, 'dist/src/main.js')], apiDir, env);
  const evidence = [];
  try {
    await waitFor(() => healthy(url + '/api/health/database'), 'LLM smoke API unavailable.');
    const warmStart = Date.now();
    const warm = await fetch('http://127.0.0.1:11435/api/chat', { method: 'POST', headers: { 'content-type': 'application/json' },
      signal: AbortSignal.timeout(90000), body: JSON.stringify({ model: 'qwen3:1.7b', think: false, stream: false,
        keep_alive: '5m', messages: [{ role: 'user', content: 'Nói xin chào.' }], options: { num_ctx: 2048, num_predict: 12 } }) });
    if (!warm.ok) throw new Error('Ollama warmup HTTP ' + warm.status);
    await warm.json();
    const warmupMs = Date.now() - warmStart;
    for (const message of ['Đà Nẵng có gì chơi?', 'Lịch trình Huế 3 ngày cho 2 người, ngân sách 3 triệu', 'Viết chương trình Java']) {
      const start = Date.now();
      const response = await fetch(url + '/api/ai/travel-chat/messages', { method: 'POST', headers: { 'content-type': 'application/json' },
        signal: AbortSignal.timeout(22000), body: JSON.stringify({ message, clientMessageId: require('node:crypto').randomUUID() }) });
      if (!response.ok) throw new Error('LLM smoke HTTP ' + response.status);
      const item = await response.json();
      evidence.push({ message, mode: item.mode, intent: item.intent,
        sources: item.sources?.map((source) => source.id), days: item.itinerary?.length, latencyMs: Date.now() - start });
    }
    const pass = evidence[0].mode === 'local_llm' && evidence[1].mode === 'local_llm' && evidence[1].days === 3 && evidence[2].intent === 'OUT_OF_SCOPE';
    fs.writeFileSync(path.join(root, 'docs/AI/evidence/local-llm.json'), JSON.stringify({ pass, model: 'qwen3:1.7b', warmupMs, evidence }, null, 2));
    console.log(JSON.stringify({ pass, evidence }));
    if (!pass) process.exitCode = 1;
  } finally {
    if (child.pid) process.kill(child.pid);
  }
}

async function fallbackSmoke() {
  const url = 'http://127.0.0.1:3312';
  if (await healthy(url + '/api/health')) throw new Error('Port 3312 is already in use.');
  const env = { ...await database(), API_PORT: '3312', AI_TRAVEL_CHAT_PROVIDER: 'disabled', BOOKING_AI_FALLBACK_PROBE: '1' };
  const child = launch('fallback-probe', [path.join(apiDir, 'dist/src/main.js')], apiDir, env);
  try {
    await waitFor(() => healthy(url + '/api/health/database'), 'Fallback API unavailable.');
    command(process.execPath, [path.join(__dirname, 'smoke.cjs')], { env });
  } finally {
    if (child.pid) process.kill(child.pid);
  }
}

async function regression() {
  const env = await database();
  const name = 'booking_ai_regression_' + Date.now();
  command('docker', ['exec', dbContainer, 'createdb', '-U', 'postgres', name]);
  env.DATABASE_URL = env.DATABASE_URL.replace('/booking_ai_demo?', '/' + name + '?');
  env.REDIS_URL += '/5';
  for (const key of ['PAYMENT', 'INVENTORY', 'HTL09', 'AUTH', 'AI01']) env['RUN_DB_' + key + '_E2E'] = '1';
  command(process.execPath, [path.join(root, 'node_modules/prisma/build/index.js'), 'migrate', 'deploy'], { cwd: apiDir, env });
  command(process.execPath, ['-r', 'ts-node/register', 'prisma/seed.ts'], { cwd: apiDir, env });
  command(process.execPath, [path.join(root, 'node_modules/jest/bin/jest.js'), '--config', 'test/jest-e2e.json',
    '--runInBand', '--testTimeout=30000', '--runTestsByPath', 'test/payments-db.e2e-spec.ts',
    'test/payment-webhook-db.e2e-spec.ts', 'test/room-inventory-db.e2e-spec.ts',
    'test/hotel-availability-db.e2e-spec.ts', 'test/authorization-db.e2e-spec.ts', 'test/ai-assistant.e2e-spec.ts'], { cwd: apiDir, env });
}

const mode = process.argv[2];
(async () => {
  if (mode === 'setup') return setup();
  if (mode === 'demo') return demo();
  if (mode === 'resume') return demo(false);
  if (mode === 'restart-api') return restartApi();
  if (mode === 'stop') return stop();
  if (mode === 'local-smoke') return localSmoke();
  if (mode === 'fallback-smoke') return fallbackSmoke();
  if (mode === 'regression') return regression();
  if (mode === 'doctor') {
    const model = path.join(apiDir, 'src/modules/ai/travel-chat/intent-model.json');
    console.log({ node: process.version, docker: capture('docker', ['info', '--format', '{{.ServerVersion}}']).status === 0,
      model: fs.existsSync(model), database: await healthy(backend + '/api/health/database'),
      web: await healthy(frontend) });
    return;
  }
  throw new Error('Use setup, demo, resume, restart-api, doctor or stop');
})().catch((error) => { console.error(error.message); process.exitCode = 1; });
