import { create, isAxiosError, type InternalAxiosRequestConfig } from 'axios';
import Constants from 'expo-constants';
import { Platform } from 'react-native';
import { isLocalWebOrigin, isRenderService } from './local-web.cjs';
import { productionServiceUrl } from './production-url.cjs';

const DEFAULT_API_BASE_URL = 'http://localhost:3000/api';

const localWebOrigin = __DEV__ && Platform.OS === 'web' && typeof window !== 'undefined' &&
  isLocalWebOrigin(window.location.origin) ? window.location.origin : undefined;

function resolveDevelopmentUrl(configuredUrl: string) {
  if (Platform.OS === 'web') return configuredUrl;

  const expoHost = Constants.expoConfig?.hostUri?.replace(/^https?:\/\//, '').split(':')[0];

  if (!expoHost || !/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?(\/|$)/i.test(configuredUrl)) {
    return configuredUrl;
  }

  return configuredUrl.replace(/(localhost|127\.0\.0\.1)/i, expoHost);
}

export function isBookingAiPreview() {
  if (process.env.EXPO_PUBLIC_BOOKING_AI_DEMO !== 'true') return false;
  return __DEV__ || (
    Platform.OS === 'web' && typeof window !== 'undefined' &&
    ['localhost', '127.0.0.1', '[::1]'].includes(window.location.hostname)
  );
}

export function resolveApiBaseUrl() {
  const configured = process.env.EXPO_PUBLIC_API_BASE_URL;
  if (localWebOrigin && isRenderService(configured, 'api')) return localWebOrigin + '/api';
  return __DEV__ || isBookingAiPreview()
    ? resolveDevelopmentUrl(configured || DEFAULT_API_BASE_URL)
    : productionServiceUrl(configured, 'api');
}

// Metro's HTTP middleware forwards Socket.IO polling, not WebSocket upgrades.
const useLocalPolling = !!localWebOrigin && isRenderService(process.env.EXPO_PUBLIC_SOCKET_URL, 'socket');
export const socketTransport = useLocalPolling ? 'polling' : 'websocket';

export function resolveSocketUrl() {
  const configured = process.env.EXPO_PUBLIC_SOCKET_URL;
  if (localWebOrigin && useLocalPolling) return localWebOrigin;
  return __DEV__ || isBookingAiPreview()
    ? resolveDevelopmentUrl(configured || 'http://localhost:3000').replace(/\/api\/?$|\/$/, '')
    : productionServiceUrl(configured, 'socket');
}

export const apiClient = create({
  baseURL: resolveApiBaseUrl(),
  timeout: 15_000,
});

let refreshAccessToken: (() => Promise<string | undefined>) | undefined;

export function setApiRefreshHandler(handler: () => Promise<string | undefined>) {
  refreshAccessToken = handler;
}

apiClient.interceptors.response.use(undefined, async (error: unknown) => {
  if (!isAxiosError(error) || error.response?.status !== 401 || !error.config || error.config.url?.startsWith('/auth/')) {
    return Promise.reject(error);
  }
  const request = error.config as InternalAxiosRequestConfig & { _retry?: boolean };
  if (request._retry || !refreshAccessToken) return Promise.reject(error);
  request._retry = true;
  try {
    const token = await refreshAccessToken();
    if (!token) return Promise.reject(error);
    request.headers.Authorization = `Bearer ${token}`;
    return apiClient(request);
  } catch {
    return Promise.reject(error);
  }
});

export function setApiAccessToken(accessToken?: string) {
  if (accessToken) {
    apiClient.defaults.headers.common.Authorization = `Bearer ${accessToken}`;
    return;
  }

  delete apiClient.defaults.headers.common.Authorization;
}
