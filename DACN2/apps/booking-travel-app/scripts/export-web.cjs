const { spawnSync } = require('node:child_process');
const { resolve } = require('node:path');
const { productionServiceUrl } = require('../src/services/production-url.cjs');

const env = {
  ...process.env,
  NODE_ENV: 'production',
  EXPO_NO_DOTENV: '1',
  EXPO_NO_CLIENT_ENV_VARS: '0',
  EXPO_PUBLIC_ENABLE_ADMIN_DEMO: 'false',
  EXPO_PUBLIC_BOOKING_AI_DEMO: 'false',
};

try {
  env.EXPO_PUBLIC_API_BASE_URL = productionServiceUrl(env.EXPO_PUBLIC_API_BASE_URL, 'api');
  env.EXPO_PUBLIC_SOCKET_URL = productionServiceUrl(env.EXPO_PUBLIC_SOCKET_URL, 'socket');
  const args = process.argv.slice(2);
  if (args.length && (args.length !== 2 || args[0] !== '--output-dir' || !args[1] || args[1].startsWith('-'))) {
    throw new Error('Usage: npm run build:web -- [--output-dir <path>]');
  }
  const result = spawnSync(process.execPath, [
    resolve(__dirname, '../../../node_modules/expo/bin/cli'),
    'export', '--platform', 'web', ...args,
  ], { cwd: resolve(__dirname, '..'), env, stdio: 'inherit' });
  if (result.error) throw result.error;
  process.exitCode = result.status ?? 1;
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
