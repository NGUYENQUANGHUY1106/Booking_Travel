const renderOrigin = 'https://booking-travel-api.onrender.com';

/** @param {string} origin */
function isLocalWebOrigin(origin) {
  return /^http:\/\/(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/.test(origin);
}

/** @param {string | undefined} target @param {'api' | 'socket'} kind */
function isRenderService(target, kind) {
  return target?.replace(/\/+$/, '') === renderOrigin + (kind === 'api' ? '/api' : '');
}

module.exports = { renderOrigin, isLocalWebOrigin, isRenderService };
