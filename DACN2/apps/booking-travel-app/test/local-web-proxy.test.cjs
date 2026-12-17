const { test } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const https = require('node:https');
const { once } = require('node:events');
const { withLocalWebProxy } = require('../scripts/local-web-proxy.cjs');

const env = {
  NODE_ENV: 'development',
  EXPO_PUBLIC_API_BASE_URL: 'https://booking-travel-api.onrender.com/api',
  EXPO_PUBLIC_SOCKET_URL: 'https://booking-travel-api.onrender.com',
};
const metro = (_req, res) => res.end('metro');

test('production and local backend configurations leave Metro unchanged', () => {
  assert.equal(withLocalWebProxy(metro, { ...env, NODE_ENV: 'production' }), metro);
  assert.equal(withLocalWebProxy(metro, {
    NODE_ENV: 'development',
    EXPO_PUBLIC_API_BASE_URL: 'http://localhost:3000/api',
  }), metro);
});

test('rejects LAN clients, untrusted origins, unrelated hosts and paths outside the API', () => {
  const handle = withLocalWebProxy(metro, env);
  function status(headers, remoteAddress = '127.0.0.1', url = '/api/health') {
    return handle({ url, headers: { host: 'localhost:8081', ...headers }, socket: { remoteAddress } },
      { writeHead: code => ({ end: () => code }) });
  }
  assert.equal(status({}, '192.168.1.2'), 403);
  assert.equal(status({ origin: 'http://localhost:8082' }), 403);
  assert.equal(status({ host: 'localhost.example.org' }), 403);
  assert.equal(status({ 'sec-fetch-site': 'cross-site' }), 403);
  assert.equal(status({}, '::1', '/api/../other'), 400);
});

async function listen(t, handler) {
  const server = http.createServer(handler).listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => server.close());
  return 'http://127.0.0.1:' + server.address().port;
}

test('web login and Socket.IO reach the fixed target without forwarding browser cookies', async t => {
  const echo = await listen(t, async (req, res) => {
    let body = '';
    for await (const chunk of req) body += chunk;
    res.writeHead(400, { 'content-type': 'application/json', 'set-cookie': 'ignored=1' });
    res.end(JSON.stringify({ url: req.url, method: req.method, headers: req.headers, body }));
  });
  t.mock.method(https, 'request', (target, options, callback) => {
    assert.equal(target.origin, env.EXPO_PUBLIC_SOCKET_URL);
    return http.request(echo + target.pathname + target.search, options, callback);
  });
  const origin = await listen(t, withLocalWebProxy(metro, env));
  assert.equal(await (await fetch(origin + '/auth/login')).text(), 'metro');
  const reply = await fetch(origin + '/api/auth/login', {
    method: 'POST', body: '{}',
    headers: { origin, cookie: 'local=1', 'content-type': 'application/json', 'idempotency-key': 'test' },
  });
  assert.equal(reply.status, 400);
  assert.equal(reply.headers.get('set-cookie'), null);
  const request = await reply.json();
  assert.equal(request.url, '/api/auth/login');
  assert.equal(request.method, 'POST');
  assert.equal(request.body, '{}');
  assert.equal(request.headers['idempotency-key'], 'test');
  assert.equal(request.headers.cookie, undefined);
  assert.equal(request.headers.origin, undefined);
  const polling = '/socket.io/?EIO=4&transport=polling';
  assert.equal((await (await fetch(origin + polling)).json()).url, polling);
});
