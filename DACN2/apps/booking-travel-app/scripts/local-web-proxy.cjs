const https = require('node:https');
const { renderOrigin, isLocalWebOrigin, isRenderService } = require('../src/services/local-web.cjs');

const loopback = new Set(['::1', '127.0.0.1', '::ffff:127.0.0.1']);
const forwardedHeaders = [
  'accept', 'content-type', 'content-length', 'authorization', 'idempotency-key',
  'x-recommendation-account', 'x-travel-history-account', 'range',
];

function withLocalWebProxy(metro, env) {
  const api = isRenderService(env.EXPO_PUBLIC_API_BASE_URL, 'api');
  const socket = isRenderService(env.EXPO_PUBLIC_SOCKET_URL, 'socket');
  if (env.NODE_ENV !== 'development' || (!api && !socket)) return metro;

  return (req, res, next) => {
    const prefix = api && req.url.startsWith('/api/') ? '/api/'
      : socket && req.url.startsWith('/socket.io/') ? '/socket.io/' : null;
    if (!prefix) return metro(req, res, next);

    // Metro also listens on LAN for Expo Go. Only browsers on this machine need the relay.
    const origin = 'http://' + req.headers.host;
    const site = req.headers['sec-fetch-site'];
    if (!loopback.has(req.socket.remoteAddress) || !isLocalWebOrigin(origin) ||
        (req.headers.origin && req.headers.origin !== origin) ||
        (site && site !== 'same-origin' && site !== 'none')) {
      return res.writeHead(403).end();
    }

    const target = new URL(req.url, renderOrigin);
    if (!target.pathname.startsWith(prefix)) return res.writeHead(400).end();

    const headers = {};
    for (const key of forwardedHeaders) {
      if (req.headers[key] !== undefined) headers[key] = req.headers[key];
    }
    const upstream = https.request(target, { method: req.method, headers }, (reply) => {
      const responseHeaders = {
        'cache-control': 'no-store',
        'x-content-type-options': 'nosniff',
        'content-security-policy': "default-src 'none'; sandbox",
      };
      for (const key of ['content-type', 'content-disposition', 'content-range', 'retry-after']) {
        if (reply.headers[key]) responseHeaders[key] = reply.headers[key];
      }
      res.writeHead(reply.statusCode, responseHeaders);
      reply.on('error', () => res.destroy());
      reply.pipe(res);
    });
    upstream.setTimeout(60_000, () => upstream.destroy());
    upstream.on('error', () => {
      if (!res.headersSent) res.writeHead(502).end();
      else res.destroy();
    });
    res.on('close', () => upstream.destroy());
    req.pipe(upstream);
  };
}

module.exports = { withLocalWebProxy };
