const { getDefaultConfig } = require('expo/metro-config');
const { withLocalWebProxy } = require('./scripts/local-web-proxy.cjs');

const config = getDefaultConfig(__dirname);
const enhance = config.server.enhanceMiddleware;

config.server.enhanceMiddleware = (middleware, server) =>
  withLocalWebProxy(enhance ? enhance(middleware, server) : middleware, process.env);

module.exports = config;
