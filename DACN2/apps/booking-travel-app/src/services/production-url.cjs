/** @param {string | undefined} value @param {'api' | 'socket'} kind */
function productionServiceUrl(value, kind) {
  const name = kind === 'api' ? 'EXPO_PUBLIC_API_BASE_URL' : 'EXPO_PUBLIC_SOCKET_URL';
  const error = new Error(`${name} must be a public HTTPS ${kind === 'api' ? 'base URL with an API path' : 'origin'}.`);
  let url;
  try {
    url = new URL(value ?? '');
  } catch {
    throw error;
  }
  const host = url.hostname.toLowerCase().replace(/\.+$/, '');
  if (
    url.protocol !== 'https:' ||
    !host ||
    /(^|\.)localhost$|^127\.|^0\.|^\[::(?:1\]|\]|ffff:)/.test(host) ||
    url.username || url.password || url.search || url.hash ||
    (kind === 'api' ? url.pathname === '/' : url.pathname !== '/')
  ) {
    throw error;
  }
  return kind === 'api' ? url.origin + url.pathname.replace(/\/+$/, '') : url.origin;
}

module.exports = { productionServiceUrl };
