import assert from 'node:assert/strict';
import { test } from 'node:test';
import { productionServiceUrl } from '../src/services/production-url.cjs';

test('production API URL keeps the API path and normalizes trailing slashes', () => {
  assert.equal(productionServiceUrl('https://api.example.invalid/api/', 'api'), 'https://api.example.invalid/api');
});

test('production Socket.IO URL uses an HTTPS origin outside the REST path', () => {
  assert.equal(productionServiceUrl('https://socket.example.invalid/', 'socket'), 'https://socket.example.invalid');
  assert.throws(() => productionServiceUrl('https://socket.example.invalid/api', 'socket'), /EXPO_PUBLIC_SOCKET_URL/);
});

test('production never accepts missing, loopback, insecure or credential-bearing URLs', () => {
  for (const value of [
    undefined,
    'http://api.example.invalid/api',
    'https://localhost./api',
    'https://127.0.0.2/api',
    'https://[::1]/api',
    'https://user:password@api.example.invalid/api',
    'https://api.example.invalid/',
  ]) {
    assert.throws(() => productionServiceUrl(value, 'api'), /EXPO_PUBLIC_API_BASE_URL/);
  }
});
